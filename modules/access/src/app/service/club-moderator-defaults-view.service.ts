import { ClubModeratorDefaults } from '../../club-moderator-default';
import type { ClubModeratorDefaultsDTO } from '../dto';

export class ClubModeratorDefaultsView {
  static of(defaults: ClubModeratorDefaults): ClubModeratorDefaultsDTO {
    return { delegable: defaults.entries(), ownerOnly: ClubModeratorDefaults.ownerOnly() };
  }
}
