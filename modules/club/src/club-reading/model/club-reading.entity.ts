import { DateOnly, Entity, EntityProps, Id, Result, TimeZone } from '@literaclubs/shared';
import { CLUB_READING_MATERIAL_LIMIT } from '../../club.constant';
import { ClubErrors } from '../../club.errors';
import { ClubReadingMaterialKind } from './club-reading-material-kind.enum';
import { ClubReadingMaterial, ClubReadingMaterialProps, MaterialDraft } from './club-reading-material.entity';
import { ClubReadingSchedule } from './club-reading-schedule.service';
import {
  CLUB_READING_INVALID,
  ClubReadingStage,
  ClubReadingStageProps,
  isPositiveInteger,
  isValidInstant,
  StageInput,
} from './club-reading-stage.entity';
import type { ScheduleViolation } from './schedule-violation.vo';

export interface ClubReadingProps extends EntityProps {
  clubId: string;
  slug: string;
  workId: string;
  editionId: string | null;
  /** The edition's page count when the book was chosen; `null` when the catalog does not know it (no ceiling). */
  totalPages: number | null;
  /** Club-zone calendar day the reading starts (`YYYY-MM-DD`). */
  startsOn: string;
  concludedAt: Date | null;
  createdBy: string;
  /** Ordered by `position`, `1..n` without gaps. */
  stages: ClubReadingStageProps[];
  materials: ClubReadingMaterialProps[];
}

/** A command that touches the schedule either yields the new reading or names the first broken rule. */
export type ScheduleOutcome =
  { kind: 'ok'; reading: ClubReading } | { kind: 'violation'; violation: ScheduleViolation };

export type ClubReadingBook = { workId: string; editionId: string | null; totalPages: number | null };

function isValidTotalPages(value: number | null): boolean {
  return value === null || isPositiveInteger(value);
}

/** Validates the input a person sends before the schedule rules run on it. */
function validateStageInput(stage: StageInput): Result<void> {
  return isValidInstant(stage?.discussionAt) ? Result.ok() : Result.fail(ClubErrors.CLUB_READING_DISCUSSION_INVALID);
}

function validateStartsOn(startsOn: string): Result<void> {
  const isDateShape = typeof startsOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(startsOn);
  return isDateShape && DateOnly.tryCreate(startsOn).isOk
    ? Result.ok()
    : Result.fail(ClubErrors.CLUB_READING_STARTS_ON_INVALID);
}

function validateTimeZone(timeZone: string): Result<void> {
  const zone = TimeZone.tryCreate(timeZone);
  return zone.isFailure ? Result.fail(zone.errors!) : Result.ok();
}

function stageProps(
  stage: StageInput,
  position: number,
  id: string,
  createdAt: Date,
  now: Date,
): ClubReadingStageProps {
  return {
    id,
    position,
    pageFrom: stage.pageFrom,
    pageTo: stage.pageTo,
    chapterFrom: stage.chapterFrom,
    chapterTo: stage.chapterTo,
    discussionAt: stage.discussionAt,
    createdAt,
    updatedAt: now,
  };
}

/** A book a club reads together, split in stages each closed by a discussion. */
export class ClubReading extends Entity<ClubReading, ClubReadingProps> {
  private constructor(props: ClubReadingProps) {
    super(props);
  }

  static create(props: ClubReadingProps): ClubReading {
    const result = ClubReading.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  /** Structure only (ids, positions `1..n`, at least one stage, pages, `startsOn`); schedule rules are not rerun. */
  static tryCreate(props: ClubReadingProps): Result<ClubReading> {
    const ids = Result.combine([
      Id.tryCreate(props.id),
      Id.tryCreate(props.clubId),
      Id.tryCreate(props.workId),
      Id.tryCreate(props.createdBy),
      props.editionId === null ? Result.ok() : Id.tryCreate(props.editionId),
    ]);
    if (ids.isFailure) {
      return Result.fail(ids.errors!);
    }
    if (typeof props.slug !== 'string' || props.slug.length === 0) {
      return Result.fail(CLUB_READING_INVALID);
    }
    if (!isValidTotalPages(props.totalPages)) {
      return Result.fail(ClubErrors.CLUB_READING_PAGES_INVALID);
    }
    const startsOn = validateStartsOn(props.startsOn);
    if (startsOn.isFailure) {
      return Result.fail(startsOn.errors!);
    }
    if (props.concludedAt !== null && !isValidInstant(props.concludedAt)) {
      return Result.fail(CLUB_READING_INVALID);
    }
    if (!Array.isArray(props.stages) || props.stages.length === 0 || !Array.isArray(props.materials)) {
      return Result.fail(CLUB_READING_INVALID);
    }

    const stages = props.stages.map((stage) => ClubReadingStage.tryCreate(stage));
    const stagesResult = Result.combine(stages);
    if (stagesResult.isFailure) {
      return Result.fail(stagesResult.errors!);
    }
    const materials = props.materials.map((material) => ClubReadingMaterial.tryCreate(material));
    const materialsResult = Result.combine(materials);
    if (materialsResult.isFailure) {
      return Result.fail(materialsResult.errors!);
    }
    const stageIds = new Set(props.stages.map((stage) => stage.id));
    if (
      materials.some(
        (material) => material.instance.props.stageId !== null && !stageIds.has(material.instance.props.stageId),
      )
    ) {
      return Result.fail(CLUB_READING_INVALID);
    }
    const ordered = stages
      .map((stage) => ({ ...stage.instance.props }))
      .sort((left, right) => left.position - right.position);
    if (!ordered.every((stage, index) => stage.position === index + 1)) {
      return Result.fail(CLUB_READING_INVALID);
    }

    return Result.ok(
      new ClubReading({
        ...props,
        id: ids.instance[0].value,
        stages: ordered,
        materials: materials.map((material) => ({ ...material.instance.props })),
      }),
    );
  }

  /** A new reading, already published, with its first stage. */
  static start(input: {
    clubId: string;
    slug: string;
    workId: string;
    editionId: string | null;
    totalPages: number | null;
    startsOn: string;
    firstStage: StageInput;
    createdBy: string;
    timeZone: string;
    now: Date;
  }): Result<ScheduleOutcome> {
    const valid = Result.combine([
      validateStartsOn(input.startsOn),
      validateStageInput(input.firstStage),
      validateTimeZone(input.timeZone),
    ]);
    if (valid.isFailure) {
      return Result.fail(valid.errors!);
    }
    if (!isValidTotalPages(input.totalPages)) {
      return Result.fail(ClubErrors.CLUB_READING_PAGES_INVALID);
    }
    const found = ClubReadingSchedule.check([input.firstStage], {
      startsOn: input.startsOn,
      totalPages: input.totalPages,
      timeZone: input.timeZone,
      changedPosition: 1,
    });
    if (found) {
      return Result.ok({ kind: 'violation', violation: found });
    }

    const created = ClubReading.tryCreate({
      id: Id.createUUID(),
      clubId: input.clubId,
      slug: input.slug,
      workId: input.workId,
      editionId: input.editionId,
      totalPages: input.totalPages,
      startsOn: input.startsOn,
      concludedAt: null,
      createdBy: input.createdBy,
      stages: [stageProps(input.firstStage, 1, Id.createUUID(), input.now, input.now)],
      materials: [],
      createdAt: input.now,
      updatedAt: input.now,
    });
    return ClubReading.outcomeOf(created);
  }

  get clubId(): string {
    return this.props.clubId;
  }

  get slug(): string {
    return this.props.slug;
  }

  get startsOn(): string {
    return this.props.startsOn;
  }

  get totalPages(): number | null {
    return this.props.totalPages;
  }

  get concludedAt(): Date | null {
    return this.props.concludedAt;
  }

  /** The stages in position order. */
  get stages(): readonly ClubReadingStageProps[] {
    return this.props.stages;
  }

  get materials(): readonly ClubReadingMaterialProps[] {
    return this.props.materials;
  }

  /** Appends a stage at position `n + 1`. */
  addStage(stage: StageInput, timeZone: string, now: Date): Result<ScheduleOutcome> {
    const allowed = Result.combine([this.ensureOpen(), validateStageInput(stage), validateTimeZone(timeZone)]);
    if (allowed.isFailure) {
      return Result.fail(allowed.errors!);
    }
    const position = this.props.stages.length + 1;
    const stages = [...this.props.stages, stageProps(stage, position, Id.createUUID(), now, now)];
    return this.reschedule(stages, this.props.startsOn, timeZone, position, { updatedAt: now });
  }

  /** Rewrites a stage; only stage 1 may also move `startsOn`. Past stages may be corrected under the same rules. */
  updateStage(
    stageId: string,
    stage: StageInput,
    timeZone: string,
    now: Date,
    startsOn?: string,
  ): Result<ScheduleOutcome> {
    const allowed = Result.combine([this.ensureOpen(), validateStageInput(stage), validateTimeZone(timeZone)]);
    if (allowed.isFailure) {
      return Result.fail(allowed.errors!);
    }
    const existing = this.props.stages.find((candidate) => candidate.id === stageId);
    if (!existing) {
      return Result.fail(ClubErrors.CLUB_READING_STAGE_NOT_FOUND);
    }
    if (startsOn !== undefined) {
      if (existing.position !== 1) {
        return Result.fail(ClubErrors.CLUB_READING_STARTS_ON_INVALID);
      }
      const validStart = validateStartsOn(startsOn);
      if (validStart.isFailure) {
        return Result.fail(validStart.errors!);
      }
    }
    const nextStartsOn = startsOn ?? this.props.startsOn;
    const stages = this.props.stages.map((candidate) =>
      candidate.id === stageId
        ? stageProps(stage, existing.position, existing.id!, existing.createdAt ?? now, now)
        : candidate,
    );
    return this.reschedule(stages, nextStartsOn, timeZone, existing.position, {
      startsOn: nextStartsOn,
      updatedAt: now,
    });
  }

  /** Removes a stage and its materials, renumbering the stages after it. */
  removeStage(
    stageId: string,
    now: Date,
  ): Result<{ reading: ClubReading; removedMaterials: ClubReadingMaterialProps[] }> {
    const open = this.ensureOpen();
    if (open.isFailure) {
      return Result.fail(open.errors!);
    }
    if (!this.props.stages.some((candidate) => candidate.id === stageId)) {
      return Result.fail(ClubErrors.CLUB_READING_STAGE_NOT_FOUND);
    }
    if (this.props.stages.length === 1) {
      return Result.fail(ClubErrors.CLUB_READING_LAST_STAGE);
    }
    const stages = this.props.stages
      .filter((candidate) => candidate.id !== stageId)
      .map((candidate, index) =>
        candidate.position === index + 1 ? candidate : { ...candidate, position: index + 1, updatedAt: now },
      );
    const removedMaterials = this.props.materials.filter((material) => material.stageId === stageId);
    const materials = this.props.materials.filter((material) => material.stageId !== stageId);
    const updated = this.cloneWith({ stages, materials, updatedAt: now });
    return updated.isFailure
      ? Result.fail(updated.errors!)
      : Result.ok({ reading: updated.instance, removedMaterials });
  }

  /** Everything `addMaterial` checks except the media id, so a file is stored only once the material is known valid. */
  validateMaterial(draft: MaterialDraft): Result<void> {
    const open = this.ensureOpen();
    if (open.isFailure) {
      return Result.fail(open.errors!);
    }
    const stageId = draft?.stageId ?? null;
    if (stageId !== null && !this.props.stages.some((stage) => stage.id === stageId)) {
      return Result.fail(ClubErrors.CLUB_READING_STAGE_NOT_FOUND);
    }
    const isFile = draft?.kind === ClubReadingMaterialKind.File;
    // A stand-in id for a file stands for the media the caller has yet to store; it only passes the shape check.
    const probe = ClubReadingMaterial.tryCreate({
      id: Id.createUUID(),
      stageId,
      kind: draft?.kind,
      title: draft?.title,
      description: draft?.description ?? null,
      url: draft?.url ?? null,
      mediaId: isFile ? Id.createUUID() : null,
      videoRole: draft?.videoRole ?? null,
      addedBy: Id.createUUID(),
    });
    if (probe.isFailure) {
      return Result.fail(probe.errors!);
    }
    const sameScope = this.props.materials.filter((material) => material.stageId === stageId).length;
    return sameScope >= CLUB_READING_MATERIAL_LIMIT ? Result.fail(ClubErrors.CLUB_READING_MATERIAL_LIMIT) : Result.ok();
  }

  addMaterial(
    draft: MaterialDraft & { mediaId: string | null; addedBy: string },
    now: Date,
  ): Result<{ reading: ClubReading; materialId: string }> {
    const valid = this.validateMaterial(draft);
    if (valid.isFailure) {
      return Result.fail(valid.errors!);
    }
    const created = ClubReadingMaterial.tryCreate({
      id: Id.createUUID(),
      stageId: draft.stageId ?? null,
      kind: draft.kind,
      title: draft.title,
      description: draft.description ?? null,
      url: draft.url ?? null,
      mediaId: draft.mediaId,
      videoRole: draft.videoRole ?? null,
      addedBy: draft.addedBy,
      createdAt: now,
      updatedAt: now,
    });
    if (created.isFailure) {
      return Result.fail(created.errors!);
    }
    const material = created.instance.props;
    const updated = this.cloneWith({ materials: [...this.props.materials, material], updatedAt: now });
    return updated.isFailure
      ? Result.fail(updated.errors!)
      : Result.ok({ reading: updated.instance, materialId: material.id! });
  }

  removeMaterial(materialId: string, now: Date): Result<{ reading: ClubReading; removed: ClubReadingMaterialProps }> {
    const open = this.ensureOpen();
    if (open.isFailure) {
      return Result.fail(open.errors!);
    }
    const removed = this.props.materials.find((material) => material.id === materialId);
    if (!removed) {
      return Result.fail(ClubErrors.CLUB_READING_MATERIAL_NOT_FOUND);
    }
    const materials = this.props.materials.filter((material) => material.id !== materialId);
    const updated = this.cloneWith({ materials, updatedAt: now });
    return updated.isFailure ? Result.fail(updated.errors!) : Result.ok({ reading: updated.instance, removed });
  }

  /** The club-zone day the material opens to members: `null` for a whole-reading material (always open). */
  materialAvailableOn(materialId: string, timeZone: string): Result<string | null> {
    const material = this.props.materials.find((candidate) => candidate.id === materialId);
    if (!material) {
      return Result.fail(ClubErrors.CLUB_READING_MATERIAL_NOT_FOUND);
    }
    if (material.stageId === null) {
      return Result.ok(null);
    }
    const zone = validateTimeZone(timeZone);
    if (zone.isFailure) {
      return Result.fail(zone.errors!);
    }
    const index = this.props.stages.findIndex((stage) => stage.id === material.stageId);
    return Result.ok(ClubReadingSchedule.stageStarts(this, timeZone)[index] ?? null);
  }

  /** Swaps the book while the reading is still scheduled; every stage must fit the new page count. */
  changeBook(book: ClubReadingBook, today: string, now: Date): Result<ScheduleOutcome> {
    const open = this.ensureOpen();
    if (open.isFailure) {
      return Result.fail(open.errors!);
    }
    if (today >= this.props.startsOn) {
      return Result.fail(ClubErrors.CLUB_READING_NOT_SCHEDULED);
    }
    if (!isValidTotalPages(book.totalPages)) {
      return Result.fail(ClubErrors.CLUB_READING_PAGES_INVALID);
    }
    // Only the page ceiling changes, so the page-count rule is the only one that can break.
    const beyond = this.props.stages.find((stage) => book.totalPages !== null && stage.pageTo > book.totalPages);
    if (beyond) {
      return Result.ok({
        kind: 'violation',
        violation: {
          code: ClubErrors.CLUB_READING_PAGE_BEYOND_END,
          details: { stage: beyond.position, totalPages: book.totalPages },
        },
      });
    }
    return ClubReading.outcomeOf(
      this.cloneWith({ workId: book.workId, editionId: book.editionId, totalPages: book.totalPages, updatedAt: now }),
    );
  }

  conclude(now: Date): Result<ClubReading> {
    const open = this.ensureOpen();
    if (open.isFailure) {
      return Result.fail(open.errors!);
    }
    return this.cloneWith({ concludedAt: now, updatedAt: now });
  }

  /** Soft delete, only while no discussion has happened (otherwise the reading is concluded instead). */
  remove(now: Date): Result<ClubReading> {
    const open = this.ensureOpen();
    if (open.isFailure) {
      return Result.fail(open.errors!);
    }
    if (ClubReadingSchedule.hasHistory(this, now)) {
      return Result.fail(ClubErrors.CLUB_READING_HAS_HISTORY);
    }
    return this.cloneWith({ deletedAt: now, updatedAt: now });
  }

  private ensureOpen(): Result<void> {
    return this.props.concludedAt === null ? Result.ok() : Result.fail(ClubErrors.CLUB_READING_CONCLUDED);
  }

  private reschedule(
    stages: ClubReadingStageProps[],
    startsOn: string,
    timeZone: string,
    changedPosition: number,
    changes: Partial<ClubReadingProps>,
  ): Result<ScheduleOutcome> {
    const totalPages = this.props.totalPages;
    const found = ClubReadingSchedule.check(stages, { startsOn, totalPages, timeZone, changedPosition });
    if (found) {
      return Result.ok({ kind: 'violation', violation: found });
    }
    return ClubReading.outcomeOf(this.cloneWith({ ...changes, stages }));
  }

  private static outcomeOf(result: Result<ClubReading>): Result<ScheduleOutcome> {
    return result.isFailure ? Result.fail(result.errors!) : Result.ok({ kind: 'ok', reading: result.instance });
  }
}
