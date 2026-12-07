import { Entity, EntityProps, Id, Result } from '@literaclubs/shared';
import { CatalogErrors } from '../../catalog.errors';
import { CatalogTextNormalizer, RecordSource } from '../../record';
import { AuthorName } from './author-name.vo';

export interface AuthorProps extends EntityProps {
  name: string;
  source: { provider: string; externalId?: string | null };
}

/** A person who wrote books; shared by every work that names them. */
export class Author extends Entity<Author, AuthorProps> {
  private constructor(props: AuthorProps) {
    super(props);
  }

  static create(props: AuthorProps): Author {
    const result = Author.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(props: AuthorProps): Result<Author> {
    const id = Id.tryCreate(props.id);
    const name = AuthorName.tryCreate(props.name);
    const source = RecordSource.tryCreate(props.source);

    const combined = Result.combine([id, name, source]);
    if (combined.isFailure) return Result.fail(combined.errors!);
    // A name with no letter or digit has no matching key, and would match every other such name.
    if (CatalogTextNormalizer.personName(name.instance.value) === '') {
      return Result.fail(CatalogErrors.AUTHOR_NAME_TOO_SHORT);
    }

    return Result.ok(
      new Author({
        ...props,
        id: id.instance.value,
        name: name.instance.value,
        source: source.instance.value,
      }),
    );
  }

  get name(): string {
    return this.props.name;
  }

  /** The key authors are matched on; derived from the name, never stored apart from it. */
  get normalizedName(): string {
    return CatalogTextNormalizer.personName(this.props.name);
  }

  get source(): RecordSource['value'] {
    return RecordSource.tryCreate(this.props.source).instance.value;
  }
}
