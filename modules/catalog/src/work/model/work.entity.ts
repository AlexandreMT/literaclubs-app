import { Entity, EntityProps, Id, LanguageCode, Result } from '@literaclubs/shared';
import { CatalogErrors } from '../../catalog.errors';
import { EXTERNAL_ID_MAX_LENGTH, WORK_AUTHORS_MAX } from '../../catalog.constant';
import {
  CatalogFields,
  CatalogTextNormalizer,
  ExternalProvider,
  ExternalRef,
  RecordSource,
  ReviewStatus,
  parseReviewStatus,
} from '../../record';
import { WorkTitle } from './work-title.vo';

export interface WorkProps extends EntityProps {
  title: string;
  authorIds: string[];
  originalLanguage?: string;
  defaultEditionId?: string;
  externalRefs: ExternalRef[];
  reviewStatus: string;
  source: { provider: string; externalId?: string | null };
  createdBy?: string;
}

function validateExternalRefs(refs: ExternalRef[]): Result<ExternalRef[]> {
  const valid: ExternalRef[] = [];
  for (const ref of refs) {
    if (!Object.values(ExternalProvider).includes(ref.provider)) {
      return Result.fail(CatalogErrors.EXTERNAL_PROVIDER_INVALID);
    }
    const externalId = typeof ref.externalId === 'string' ? ref.externalId.trim() : '';
    if (externalId === '' || externalId.length > EXTERNAL_ID_MAX_LENGTH) {
      return Result.fail(CatalogErrors.EXTERNAL_ID_INVALID);
    }
    const known = valid.some((item) => item.provider === ref.provider && item.externalId === externalId);
    if (!known) valid.push({ provider: ref.provider, externalId });
  }
  return Result.ok(valid);
}

function validateAuthorIds(ids: string[]): Result<string[]> {
  if (ids.length === 0) return Result.fail(CatalogErrors.WORK_AUTHOR_REQUIRED);
  const parsed = ids.map((id) => CatalogFields.requiredId(id));
  const combined = Result.combine(parsed);
  if (combined.isFailure) return Result.fail(combined.errors!);
  const unique = [...new Set(combined.instance.map((id) => id.value))];
  return unique.length > WORK_AUTHORS_MAX ? Result.fail(CatalogErrors.WORK_AUTHORS_TOO_MANY) : Result.ok(unique);
}

/** A book as a creative work, apart from any edition of it; its authors are shared Author records. */
export class Work extends Entity<Work, WorkProps> {
  private constructor(props: WorkProps) {
    super(props);
  }

  static create(props: WorkProps): Work {
    const result = Work.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(props: WorkProps): Result<Work> {
    const id = Id.tryCreate(props.id);
    const title = WorkTitle.tryCreate(props.title);
    const authorIds = validateAuthorIds(props.authorIds ?? []);
    const originalLanguage = CatalogFields.optional(props.originalLanguage, LanguageCode.tryCreate);
    const defaultEditionId = CatalogFields.optional(props.defaultEditionId, CatalogFields.requiredId);
    const externalRefs = validateExternalRefs(props.externalRefs ?? []);
    const reviewStatus = parseReviewStatus(props.reviewStatus);
    const source = RecordSource.tryCreate(props.source);
    const createdBy = CatalogFields.optional(props.createdBy, CatalogFields.requiredId);

    const combined = Result.combine([
      id,
      title,
      authorIds,
      originalLanguage,
      defaultEditionId,
      externalRefs,
      reviewStatus,
      source,
      createdBy,
    ]);
    if (combined.isFailure) return Result.fail(combined.errors!);
    // A title with no letter or digit has no matching key.
    if (CatalogTextNormalizer.title(title.instance.value) === '')
      return Result.fail(CatalogErrors.WORK_TITLE_TOO_SHORT);

    return Result.ok(
      new Work({
        ...props,
        id: id.instance.value,
        title: title.instance.value,
        authorIds: authorIds.instance,
        originalLanguage: originalLanguage.instance?.value,
        defaultEditionId: defaultEditionId.instance?.value,
        externalRefs: externalRefs.instance,
        reviewStatus: reviewStatus.instance,
        source: source.instance.value,
        createdBy: createdBy.instance?.value,
      }),
    );
  }

  get title(): string {
    return this.props.title;
  }

  /** The key works are matched on; derived from the title, never stored apart from it. */
  get normalizedTitle(): string {
    return CatalogTextNormalizer.title(this.props.title);
  }

  get authorIds(): string[] {
    return this.props.authorIds;
  }

  get originalLanguage(): string | undefined {
    return this.props.originalLanguage;
  }

  get defaultEditionId(): string | undefined {
    return this.props.defaultEditionId;
  }

  get externalRefs(): ExternalRef[] {
    return this.props.externalRefs;
  }

  get reviewStatus(): ReviewStatus {
    return this.props.reviewStatus as ReviewStatus;
  }

  get source(): RecordSource['value'] {
    return RecordSource.tryCreate(this.props.source).instance.value;
  }

  get createdBy(): string | undefined {
    return this.props.createdBy;
  }

  withDefaultEdition(editionId: string): Result<Work> {
    return this.cloneWith({ defaultEditionId: editionId });
  }

  /** The same instance when the work already carries the ref. */
  addExternalRef(ref: ExternalRef): Result<Work> {
    const known = this.externalRefs.some(
      (item) => item.provider === ref.provider && item.externalId === ref.externalId.trim(),
    );
    if (known) return Result.ok(this);
    return this.cloneWith({ externalRefs: [...this.externalRefs, ref] });
  }
}
