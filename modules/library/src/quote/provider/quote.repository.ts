import type { Result } from '@literaclubs/shared';
import type { Quote } from '../model';

export interface QuoteRepository {
  /** Loads a quote by id, including soft-deleted quotes so restore remains possible. */
  findById(id: string): Promise<Result<Quote | null>>;
  save(quote: Quote): Promise<Result<void>>;
}
