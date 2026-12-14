import { Entity, EntityProps, Id, Result } from '@literaclubs/shared';
import { CatalogErrors } from '../../catalog.errors';
import { GENRE_KEY_MAX_LENGTH } from '../../catalog.constant';
import { CatalogFields, CatalogTextNormalizer } from '../../record';
import { GenreName } from './genre-name.vo';

export type GenreTranslation = { locale: string; name: string };

export interface GenreProps extends EntityProps {
  key: string;
  parentGenreId: string | null;
  active: boolean;
  sortOrder: number;
  translations: GenreTranslation[];
}

const GENRE_KEY_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function validateKey(key: string): Result<string> {
  const valid = typeof key === 'string' && key.length <= GENRE_KEY_MAX_LENGTH && GENRE_KEY_PATTERN.test(key);
  return valid ? Result.ok(key) : Result.fail(CatalogErrors.GENRE_KEY_INVALID);
}

function validateTranslations(translations: GenreTranslation[]): Result<GenreTranslation[]> {
  if (!Array.isArray(translations) || translations.length === 0) {
    return Result.fail(CatalogErrors.GENRE_TRANSLATION_REQUIRED);
  }
  const valid: GenreTranslation[] = [];
  for (const translation of translations) {
    const locale = typeof translation?.locale === 'string' ? translation.locale.trim() : '';
    if (locale === '') return Result.fail(CatalogErrors.GENRE_TRANSLATION_REQUIRED);
    if (valid.some((item) => item.locale === locale)) return Result.fail(CatalogErrors.GENRE_TRANSLATION_DUPLICATE);
    const name = GenreName.tryCreate(translation.name);
    if (name.isFailure) return Result.fail(name.errors!);
    valid.push({ locale, name: name.instance.value });
  }
  return Result.ok(valid);
}

function validateSortOrder(sortOrder: number): Result<number> {
  return Number.isInteger(sortOrder) && sortOrder >= 0
    ? Result.ok(sortOrder)
    : Result.fail(CatalogErrors.GENRE_SORT_ORDER_INVALID);
}

/** A reading genre with one name per locale; clubs pick genres by id and never copy the names. */
export class Genre extends Entity<Genre, GenreProps> {
  private constructor(props: GenreProps) {
    super(props);
  }

  static create(props: GenreProps): Genre {
    const result = Genre.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(props: GenreProps): Result<Genre> {
    const id = Id.tryCreate(props.id);
    const key = validateKey(props.key);
    const parentGenreId = CatalogFields.optional(props.parentGenreId ?? undefined, CatalogFields.requiredId);
    const translations = validateTranslations(props.translations);
    const sortOrder = validateSortOrder(props.sortOrder);

    const combined = Result.combine([id, key, parentGenreId, translations, sortOrder]);
    if (combined.isFailure) return Result.fail(combined.errors!);
    if (parentGenreId.instance?.value === id.instance.value) return Result.fail(CatalogErrors.GENRE_PARENT_INVALID);

    return Result.ok(
      new Genre({
        ...props,
        id: id.instance.value,
        key: key.instance,
        parentGenreId: parentGenreId.instance?.value ?? null,
        active: props.active === true,
        sortOrder: sortOrder.instance,
        translations: translations.instance,
      }),
    );
  }

  get key(): string {
    return this.props.key;
  }

  get parentGenreId(): string | null {
    return this.props.parentGenreId;
  }

  get active(): boolean {
    return this.props.active;
  }

  get sortOrder(): number {
    return this.props.sortOrder;
  }

  get translations(): GenreTranslation[] {
    return this.props.translations;
  }

  nameIn(locale: string): string | null {
    return this.props.translations.find((item) => item.locale === locale)?.name ?? null;
  }

  /** The key genres are searched on; derived from the name, never stored apart from it. */
  normalizedNameIn(locale: string): string | null {
    const name = this.nameIn(locale);
    return name === null ? null : CatalogTextNormalizer.title(name);
  }
}
