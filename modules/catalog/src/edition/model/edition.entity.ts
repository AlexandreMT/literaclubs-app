import { Entity, EntityProps, Id, LanguageCode, PartialDate, Result } from '@literaclubs/shared';
import { CatalogErrors } from '../../catalog.errors';
import { CatalogFields, RecordSource, ReviewStatus, parseReviewStatus } from '../../record';
import { CoverUrl } from './cover-url.vo';
import { EditionFormat } from './edition-format.enum';
import { EditionSubtitle } from './edition-subtitle.vo';
import { EditionTitle } from './edition-title.vo';
import { Isbn } from './isbn.vo';
import { PageCount } from './page-count.vo';
import { PublisherName } from './publisher-name.vo';

export interface EditionProps extends EntityProps {
  workId: string;
  title: string;
  subtitle?: string;
  isbn10?: string;
  isbn13?: string;
  publisherName?: string;
  pageCount?: number;
  format?: string;
  language?: string;
  publishedOn?: string; // a PartialDate string: YYYY, YYYY-MM or YYYY-MM-DD
  coverUrl?: string;
  reviewStatus: string;
  source: { provider: string; externalId?: string | null };
  createdBy?: string;
}

function parseFormat(raw: string | undefined): Result<EditionFormat> {
  if (raw === undefined || raw === null) return Result.ok(EditionFormat.PHYSICAL); // a missing format is physical
  const format = Object.values(EditionFormat).find((candidate) => candidate === raw);
  return format === undefined ? Result.fail(CatalogErrors.EDITION_FORMAT_INVALID) : Result.ok(format);
}

// Both numbers are kept normalized; a lone ISBN-10 also gives the ISBN-13, and two that disagree fail.
function reconcileIsbns(rawIsbn10?: string, rawIsbn13?: string): Result<{ isbn10?: string; isbn13?: string }> {
  const isbn10 = CatalogFields.optional(rawIsbn10, Isbn.tryCreate);
  const isbn13 = CatalogFields.optional(rawIsbn13, Isbn.tryCreate);
  const combined = Result.combine([isbn10, isbn13]);
  if (combined.isFailure) return Result.fail(combined.errors!);

  const ten = isbn10.instance;
  const thirteen = isbn13.instance;
  if (ten !== null && thirteen !== null && ten.isbn13 !== thirteen.isbn13) {
    return Result.fail(CatalogErrors.ISBN_MISMATCH);
  }
  return Result.ok({ isbn10: ten?.isbn10, isbn13: (thirteen ?? ten)?.isbn13 });
}

/** One published edition of a work: the thing with an ISBN, a publisher and a page count. */
export class Edition extends Entity<Edition, EditionProps> {
  private constructor(props: EditionProps) {
    super(props);
  }

  static create(props: EditionProps): Edition {
    const result = Edition.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(props: EditionProps): Result<Edition> {
    const id = Id.tryCreate(props.id);
    const workId = CatalogFields.requiredId(props.workId);
    const title = EditionTitle.tryCreate(props.title);
    const subtitle = CatalogFields.optional(props.subtitle, (text) => EditionSubtitle.tryCreate(text));
    const isbns = reconcileIsbns(props.isbn10, props.isbn13);
    const publisherName = CatalogFields.optional(props.publisherName, (text) => PublisherName.tryCreate(text));
    const pageCount =
      props.pageCount === undefined || props.pageCount === null
        ? Result.ok(null)
        : PageCount.tryCreate(props.pageCount);
    const format = parseFormat(props.format);
    const language = CatalogFields.optional(props.language, LanguageCode.tryCreate);
    const publishedOn = CatalogFields.optional(props.publishedOn, PartialDate.tryCreate);
    const coverUrl = CatalogFields.optional(props.coverUrl, CoverUrl.tryCreate);
    const reviewStatus = parseReviewStatus(props.reviewStatus);
    const source = RecordSource.tryCreate(props.source);
    const createdBy = CatalogFields.optional(props.createdBy, CatalogFields.requiredId);

    const combined = Result.combine([
      id,
      workId,
      title,
      subtitle,
      isbns,
      publisherName,
      pageCount,
      format,
      language,
      publishedOn,
      coverUrl,
      reviewStatus,
      source,
      createdBy,
    ]);
    if (combined.isFailure) return Result.fail(combined.errors!);

    return Result.ok(
      new Edition({
        ...props,
        id: id.instance.value,
        workId: workId.instance.value,
        title: title.instance.value,
        subtitle: subtitle.instance?.value,
        isbn10: isbns.instance.isbn10,
        isbn13: isbns.instance.isbn13,
        publisherName: publisherName.instance?.value,
        pageCount: pageCount.instance?.value,
        format: format.instance,
        language: language.instance?.value,
        publishedOn: publishedOn.instance?.value,
        coverUrl: coverUrl.instance?.value,
        reviewStatus: reviewStatus.instance,
        source: source.instance.value,
        createdBy: createdBy.instance?.value,
      }),
    );
  }

  get workId(): string {
    return this.props.workId;
  }

  get title(): string {
    return this.props.title;
  }

  get subtitle(): string | undefined {
    return this.props.subtitle;
  }

  get isbn10(): string | undefined {
    return this.props.isbn10;
  }

  get isbn13(): string | undefined {
    return this.props.isbn13;
  }

  get publisherName(): string | undefined {
    return this.props.publisherName;
  }

  get pageCount(): number | undefined {
    return this.props.pageCount;
  }

  get format(): EditionFormat {
    return this.props.format as EditionFormat;
  }

  get language(): string | undefined {
    return this.props.language;
  }

  get publishedOn(): string | undefined {
    return this.props.publishedOn;
  }

  get coverUrl(): string | undefined {
    return this.props.coverUrl;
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
}
