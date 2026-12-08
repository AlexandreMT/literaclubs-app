import { Entity, EntityProps, Id, Result } from '@literaclubs/shared';
import { TOTAL_PAGES_MAX } from '../../library.constant';
import { LibraryErrors } from '../../library.errors';
import { optionalId, parseEnum, requiredId } from '../../library-item/model/reading.entity';
import { Visibility } from '../../library-item/model/visibility.enum';
import { QuoteText } from './quote-text.vo';

export interface QuoteProps extends EntityProps {
  id: string;
  accountId: string;
  libraryItemId: string;
  readingId?: string;
  text: string;
  page: number;
  visibility: Visibility;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export function validateQuotePage(raw: unknown): Result<number> {
  const valid = typeof raw === 'number' && Number.isInteger(raw) && raw >= 1 && raw <= TOTAL_PAGES_MAX;
  return valid ? Result.ok(raw) : Result.fail(LibraryErrors.QUOTE_PAGE_INVALID);
}

/** A book passage saved by a member with page number, visibility, and soft-delete lifecycle. */
export class Quote extends Entity<Quote, QuoteProps> {
  private constructor(props: QuoteProps) {
    super(props);
  }

  static create(props: QuoteProps): Quote {
    const result = Quote.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(props: QuoteProps): Result<Quote> {
    const id = Id.tryCreate(props.id);
    const accountId = requiredId(props.accountId);
    const libraryItemId = requiredId(props.libraryItemId);
    const readingId = optionalId(props.readingId);
    const text = QuoteText.tryCreate(props.text);
    const page = validateQuotePage(props.page);
    const visibility = parseEnum(Visibility, props.visibility, LibraryErrors.VISIBILITY_INVALID);

    const combined = Result.combine([id, accountId, libraryItemId, readingId, text, page, visibility]);
    if (combined.isFailure) {
      return Result.fail(combined.errors!);
    }

    return Result.ok(
      new Quote({
        ...props,
        id: id.instance.value,
        accountId: accountId.instance.value,
        libraryItemId: libraryItemId.instance.value,
        readingId: readingId.instance?.value,
        text: text.instance.value,
        page: page.instance,
        visibility: visibility.instance,
        deletedAt: props.deletedAt ?? undefined,
      }),
    );
  }

  get accountId(): string {
    return this.props.accountId;
  }

  get libraryItemId(): string {
    return this.props.libraryItemId;
  }

  get readingId(): string | undefined {
    return this.props.readingId;
  }

  get text(): string {
    return this.props.text;
  }

  get page(): number {
    return this.props.page;
  }

  get visibility(): Visibility {
    return this.props.visibility;
  }

  get isDeleted(): boolean {
    return this.deletedAt !== null;
  }

  edit(patch: { text?: string; page?: number; visibility?: Visibility }, now: Date): Result<Quote> {
    return this.cloneWith({
      ...(patch.text !== undefined ? { text: patch.text } : {}),
      ...(patch.page !== undefined ? { page: patch.page } : {}),
      ...(patch.visibility !== undefined ? { visibility: patch.visibility } : {}),
      updatedAt: now,
    });
  }

  softDelete(now: Date): Result<Quote> {
    if (this.deletedAt !== null) {
      return Result.ok(this);
    }
    return this.cloneWith({ deletedAt: now, updatedAt: now });
  }

  restore(now: Date): Result<Quote> {
    if (this.deletedAt === null) {
      return Result.ok(this);
    }
    return this.cloneWith({ deletedAt: undefined, updatedAt: now });
  }
}
