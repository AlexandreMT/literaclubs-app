import { Result, type UseCase } from '@literaclubs/shared';
import type { ClubModeratorDefaultRepository } from '../../club-moderator-default';
import type { ClubModeratorDefaultsDTO } from '../dto';
import { ClubModeratorDefaultsView } from '../service';

/** The permissions a newly appointed club moderator gets, and the ones only the owner has. */
export class GetClubModeratorDefaults implements UseCase<void, ClubModeratorDefaultsDTO> {
  constructor(private readonly defaults: ClubModeratorDefaultRepository) {}

  async execute(): Promise<Result<ClubModeratorDefaultsDTO>> {
    const current = await this.defaults.load();
    if (current.isFailure) return Result.fail(current.errors!);
    return Result.ok(ClubModeratorDefaultsView.of(current.instance));
  }
}
