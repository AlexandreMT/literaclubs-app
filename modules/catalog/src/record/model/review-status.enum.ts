import { Result } from '@literaclubs/shared';
import { CatalogErrors } from '../../catalog.errors';

export enum ReviewStatus {
  UNREVIEWED = 'unreviewed',
  REVIEWED = 'reviewed',
}

export function parseReviewStatus(raw: string): Result<ReviewStatus> {
  const status = Object.values(ReviewStatus).find((candidate) => candidate === raw);
  return status === undefined ? Result.fail(CatalogErrors.REVIEW_STATUS_INVALID) : Result.ok(status);
}
