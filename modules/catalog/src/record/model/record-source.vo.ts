import { Result, ValueObject, ValueObjectConfig } from '@literaclubs/shared';
import { CatalogErrors } from '../../catalog.errors';
import { EXTERNAL_ID_MAX_LENGTH } from '../../catalog.constant';
import { ExternalProvider } from './external-provider.enum';
import { SourceProvider } from './source-provider.enum';

export type ExternalRef = { provider: ExternalProvider; externalId: string };

type RecordSourceValue = { provider: SourceProvider; externalId?: string };

/** Where a catalog record came from: an external source with the id it uses there, or a manual entry. */
export class RecordSource extends ValueObject<RecordSourceValue, ValueObjectConfig> {
  private constructor(value: RecordSourceValue) {
    super(value);
  }

  static tryCreate(input: { provider: string; externalId?: string | null }): Result<RecordSource> {
    const provider = Object.values(SourceProvider).find((candidate) => candidate === input.provider);
    if (provider === undefined) return Result.fail(CatalogErrors.RECORD_SOURCE_INVALID);

    const externalId = input.externalId?.trim() ?? '';
    if (provider === SourceProvider.MANUAL) {
      if (externalId !== '') return Result.fail(CatalogErrors.RECORD_SOURCE_INVALID);
      return Result.ok(new RecordSource({ provider }));
    }

    if (externalId === '' || externalId.length > EXTERNAL_ID_MAX_LENGTH) {
      return Result.fail(CatalogErrors.RECORD_SOURCE_INVALID);
    }
    return Result.ok(new RecordSource({ provider, externalId }));
  }

  get provider(): SourceProvider {
    return this.value.provider;
  }

  get externalId(): string | undefined {
    return this.value.externalId;
  }

  equals(other: RecordSource): boolean {
    return this.provider === other.provider && this.externalId === other.externalId;
  }
}
