import type { AccountDirectoryQuery } from '@literaclubs/account';
import type {
  EditionSummaryDTO,
  FindWorkEditionsQuery,
  FindWorkSummariesQuery,
  WorkSummaryDTO,
} from '@literaclubs/catalog';
import type { DocumentInfoDTO, FindDocumentInfoQuery } from '@literaclubs/media';
import { EmbeddedVideo, Result, TimeZone } from '@literaclubs/shared';
import { ClubErrors } from '../../club.errors';
import {
  ClubReading,
  ClubReadingMaterialKind,
  ClubReadingSchedule,
  ClubReadingState,
  ClubReadingVideoRole,
  type ClubReadingMaterialProps,
} from '../../club-reading';
import type {
  ClubReadingBookDTO,
  ClubReadingMaterialViewDTO,
  ClubReadingRecordDTO,
  ClubReadingStageViewDTO,
  ClubReadingSummaryDTO,
  ClubReadingViewDTO,
  ClubReadingViewer,
} from '../dto';

/** A material the viewer may see, with the day it opens to members when its stage has not started. */
type VisibleMaterial = { material: ClubReadingMaterialProps; availableOn: string | null };

/** The stage's materials as the viewer sees them: `null` hides them all, `[]` hides an upcoming stage's. */
type StageMaterials = VisibleMaterial[] | null;

type MaterialDetails = { files: Map<string, DocumentInfoDTO>; names: Map<string, string> };

/** Where a reading stands on the viewer's club-zone day. */
type ReadingMoment = {
  reading: ClubReading;
  today: string;
  timeZone: string;
  state: ClubReadingState;
  currentStagePosition: number | null;
};

/** Turns stored readings into what the reading page and the club's list show, hiding stage materials until their day. */
export class ClubReadingViewAssembler {
  constructor(
    private readonly works: FindWorkSummariesQuery,
    private readonly editions: FindWorkEditionsQuery,
    private readonly documents: FindDocumentInfoQuery,
    private readonly accounts: AccountDirectoryQuery,
  ) {}

  async view(record: ClubReadingRecordDTO, viewer: ClubReadingViewer, now: Date): Promise<Result<ClubReadingViewDTO>> {
    const moment = this.momentOf(record, viewer.timeZone, now);
    if (moment.isFailure) return Result.fail(moment.errors!);
    const books = await this.books([record]);
    if (books.isFailure) return Result.fail(books.errors!);

    const reading = moment.instance.reading;
    const starts = ClubReadingSchedule.stageStarts(reading, viewer.timeZone);
    const stageMaterials = reading.stages.map((stage, index) =>
      this.stageMaterials(reading, stage.id!, starts[index]!, viewer, moment.instance.today),
    );
    const wholeMaterials = viewer.isActiveMember ? this.materialsOf(reading, null, null) : null;
    const details = await this.materialDetails([
      ...stageMaterials.flatMap((materials) => materials ?? []),
      ...(wholeMaterials ?? []),
    ]);
    if (details.isFailure) return Result.fail(details.errors!);

    return Result.ok({
      id: record.id,
      slug: record.slug,
      clubSlug: viewer.clubSlug,
      state: moment.instance.state,
      book: books.instance.get(record.id)!,
      startsOn: record.startsOn,
      endsOn: TimeZone.create(viewer.timeZone).localDateOf(reading.stages[reading.stages.length - 1]!.discussionAt),
      concludedAt: record.concludedAt,
      timeZone: viewer.timeZone,
      meetingCadence: viewer.meetingCadence,
      currentStagePosition: moment.instance.currentStagePosition,
      nextDiscussionAt: this.nextDiscussionAt(moment.instance),
      stages: reading.stages.map((stage, index) =>
        this.stageView(moment.instance, index, starts[index]!, stageMaterials[index]!, details.instance),
      ),
      wholeReadingMaterials: wholeMaterials && this.materialViews(wholeMaterials, details.instance),
      canManage: viewer.canManage,
      canChangeBook: viewer.canManage && moment.instance.state === ClubReadingState.Scheduled,
      canRemove: viewer.canManage && reading.concludedAt === null && !ClubReadingSchedule.hasHistory(reading, now),
      updatedAt: record.updatedAt,
    });
  }

  /** The readings for the club's list, soonest next discussion first and those with none last. */
  async summaries(
    records: ClubReadingRecordDTO[],
    timeZone: string,
    now: Date,
  ): Promise<Result<ClubReadingSummaryDTO[]>> {
    const moments = Result.combine(records.map((record) => this.momentOf(record, timeZone, now)));
    if (moments.isFailure) return Result.fail(moments.errors!);
    const books = await this.books(records);
    if (books.isFailure) return Result.fail(books.errors!);

    const summaries = moments.instance.map((moment) => this.summaryOf(moment, books.instance.get(moment.reading.id)!));
    return Result.ok(summaries.sort((left, right) => this.bySoonestDiscussion(left, right)));
  }

  private momentOf(record: ClubReadingRecordDTO, timeZone: string, now: Date): Result<ReadingMoment> {
    const reading = this.toReading(record);
    if (reading.isFailure) return Result.fail(reading.errors!);
    const today = TimeZone.create(timeZone).localDateOf(now);
    return Result.ok({
      reading: reading.instance,
      today,
      timeZone,
      state: ClubReadingSchedule.state(reading.instance, today, timeZone),
      currentStagePosition: ClubReadingSchedule.currentStagePosition(reading.instance, today, timeZone),
    });
  }

  // Rebuilt as the aggregate so the calendar comes from `ClubReadingSchedule`, not a second copy of its rules.
  private toReading(record: ClubReadingRecordDTO): Result<ClubReading> {
    return ClubReading.tryCreate({
      id: record.id,
      clubId: record.clubId,
      slug: record.slug,
      workId: record.workId,
      editionId: record.editionId,
      totalPages: record.totalPages,
      startsOn: record.startsOn,
      concludedAt: record.concludedAt === null ? null : new Date(record.concludedAt),
      createdBy: record.createdBy,
      updatedAt: new Date(record.updatedAt),
      stages: record.stages.map((stage) => ({ ...stage, discussionAt: new Date(stage.discussionAt) })),
      materials: record.materials.map((material) => ({
        ...material,
        kind: material.kind as ClubReadingMaterialKind,
        videoRole: (material.videoRole as ClubReadingVideoRole | null) ?? null,
        createdAt: new Date(material.createdAt),
      })),
    });
  }

  /** The stage whose discussion comes next: stage 1 while scheduled; none once the last discussion is past. */
  private nextStage(moment: ReadingMoment): number | null {
    if (moment.state === ClubReadingState.Scheduled) return 1;
    return moment.state === ClubReadingState.InProgress ? moment.currentStagePosition : null;
  }

  private nextDiscussionAt(moment: ReadingMoment): string | null {
    const position = this.nextStage(moment);
    return position === null ? null : moment.reading.stages[position - 1]!.discussionAt.toISOString();
  }

  private stageMaterials(
    reading: ClubReading,
    stageId: string,
    startsOn: string,
    viewer: ClubReadingViewer,
    today: string,
  ): StageMaterials {
    if (!viewer.isActiveMember) return null;
    // A concluded reading opens every stage, whatever day its stages were planned to start.
    const upcoming = reading.concludedAt === null && startsOn > today;
    if (upcoming && !viewer.canManage) return [];
    return this.materialsOf(reading, stageId, upcoming ? startsOn : null);
  }

  private materialsOf(reading: ClubReading, stageId: string | null, availableOn: string | null): VisibleMaterial[] {
    return reading.materials
      .filter((material) => material.stageId === stageId)
      .map((material) => ({ material, availableOn }));
  }

  private stageView(
    moment: ReadingMoment,
    index: number,
    startsOn: string,
    materials: StageMaterials,
    details: MaterialDetails,
  ): ClubReadingStageViewDTO {
    const stage = moment.reading.stages[index]!;
    const zone = TimeZone.create(moment.timeZone);
    return {
      id: stage.id!,
      position: stage.position,
      pageFrom: stage.pageFrom,
      pageTo: stage.pageTo,
      chapterFrom: stage.chapterFrom,
      chapterTo: stage.chapterTo,
      discussionAt: stage.discussionAt.toISOString(),
      discussionLocal: { date: zone.localDateOf(stage.discussionAt), time: zone.localTimeOf(stage.discussionAt) },
      startsOn,
      commentsOpenOn: startsOn,
      status: ClubReadingSchedule.stageStatus(moment.reading, stage.position, moment.today, moment.timeZone),
      materialCount: materials?.length ?? 0,
      materials: materials && this.materialViews(materials, details),
    };
  }

  private materialViews(materials: VisibleMaterial[], details: MaterialDetails): ClubReadingMaterialViewDTO[] {
    return materials.map(({ material, availableOn }) => {
      const file = material.mediaId === null ? undefined : details.files.get(material.mediaId);
      const isVideo = material.kind === ClubReadingMaterialKind.Video;
      return {
        id: material.id!,
        kind: material.kind,
        title: material.title,
        description: material.description,
        url: material.url,
        file: file ? { mimeType: file.mimeType, byteSize: file.byteSize } : null,
        videoRole: isVideo ? (material.videoRole ?? null) : null,
        video: isVideo && material.url !== null ? EmbeddedVideo.create(material.url).toView() : null,
        addedBy: { id: material.addedBy, name: details.names.get(material.addedBy) ?? null },
        availableOn,
        createdAt: material.createdAt!.toISOString(),
      };
    });
  }

  /** File type and size, and the adders' names, for the materials the viewer sees (nothing is asked for none). */
  private async materialDetails(materials: VisibleMaterial[]): Promise<Result<MaterialDetails>> {
    const details: MaterialDetails = { files: new Map(), names: new Map() };
    if (materials.length === 0) return Result.ok(details);

    const mediaIds = materials.flatMap(({ material }) => (material.mediaId === null ? [] : [material.mediaId]));
    if (mediaIds.length > 0) {
      const files = await this.documents.execute(mediaIds);
      if (files.isFailure) return Result.fail(files.errors!);
      files.instance.forEach((file) => details.files.set(file.mediaId, file));
    }
    const adders = await this.accounts.findByIds([...new Set(materials.map(({ material }) => material.addedBy))]);
    if (adders.isFailure) return Result.fail(adders.errors!);
    adders.instance.forEach((account) => details.names.set(account.id, account.name));
    return Result.ok(details);
  }

  /** The book of each reading by reading id; a work the catalog no longer has fails `CLUB_READING_BOOK_NOT_FOUND`. */
  private async books(records: ClubReadingRecordDTO[]): Promise<Result<Map<string, ClubReadingBookDTO>>> {
    const books = new Map<string, ClubReadingBookDTO>();
    if (records.length === 0) return Result.ok(books);

    const works = await this.works.execute([...new Set(records.map((record) => record.workId))]);
    if (works.isFailure) return Result.fail(works.errors!);
    const editions = await this.chosenEditions(records);
    if (editions.isFailure) return Result.fail(editions.errors!);

    for (const record of records) {
      const work = works.instance.find((candidate) => candidate.workId === record.workId);
      if (work === undefined) return Result.fail(ClubErrors.CLUB_READING_BOOK_NOT_FOUND);
      books.set(record.id, this.bookOf(record, work, editions.instance.get(record.workId) ?? []));
    }
    return Result.ok(books);
  }

  /** The editions of each work whose reading names a chosen edition, to find that edition's cover. */
  private async chosenEditions(records: ClubReadingRecordDTO[]): Promise<Result<Map<string, EditionSummaryDTO[]>>> {
    const workIds = [...new Set(records.filter((record) => record.editionId !== null).map((record) => record.workId))];
    const found = await Promise.all(workIds.map((workId) => this.editions.execute(workId)));
    const failed = found.find((result) => result.isFailure);
    if (failed) return Result.fail(failed.errors!);
    return Result.ok(new Map(workIds.map((workId, index) => [workId, found[index]!.instance ?? []])));
  }

  private bookOf(
    record: ClubReadingRecordDTO,
    work: WorkSummaryDTO,
    editions: EditionSummaryDTO[],
  ): ClubReadingBookDTO {
    const chosen = editions.find((edition) => edition.editionId === record.editionId);
    return {
      workId: record.workId,
      editionId: record.editionId,
      title: work.title,
      authors: work.authors,
      coverUrl: chosen?.coverUrl ?? work.defaultEdition?.coverUrl ?? null,
      totalPages: record.totalPages,
    };
  }

  private summaryOf(moment: ReadingMoment, book: ClubReadingBookDTO): ClubReadingSummaryDTO {
    const stages = moment.reading.stages;
    const position = this.nextStage(moment) ?? stages.length;
    const current = stages[position - 1]!;
    return {
      slug: moment.reading.slug,
      state: moment.state,
      book,
      stageCount: stages.length,
      currentStage: {
        position: current.position,
        pageFrom: current.pageFrom,
        pageTo: current.pageTo,
        chapterFrom: current.chapterFrom,
        chapterTo: current.chapterTo,
      },
      nextDiscussionAt: this.nextDiscussionAt(moment),
      startsOn: moment.reading.startsOn,
    };
  }

  private bySoonestDiscussion(left: ClubReadingSummaryDTO, right: ClubReadingSummaryDTO): number {
    if (left.nextDiscussionAt === right.nextDiscussionAt) return 0;
    if (left.nextDiscussionAt === null) return 1;
    if (right.nextDiscussionAt === null) return -1;
    return left.nextDiscussionAt < right.nextDiscussionAt ? -1 : 1;
  }
}
