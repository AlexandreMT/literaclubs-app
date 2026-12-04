import { expect, test } from 'vitest';
import type { ClubModeratorDefaultsDTO } from '@literaclubs/access';
import { changedDefaults, enabledChangesOf, knownDefaults } from '../../data/club-defaults.util';
import { asMap, savedDefaults as saved, UNKNOWN_CLUB_PERMISSION } from '../mock/club-defaults.mock';

test('changedDefaults lists what differs from the saved defaults', () =>
  expect(changedDefaults(saved, { ...asMap(saved), 'club.members.remove': true })).toEqual(['club.members.remove']));

test('an untouched or switched-back draft changes nothing', () => {
  expect(changedDefaults(saved, {})).toEqual([]);
  expect(changedDefaults(saved, { 'club.members.approve': true, 'club.settings.edit': false })).toEqual([]);
});

test('the changes come in screen order, whatever order they were made in', () =>
  expect(
    changedDefaults(saved, { 'club.settings.edit': true, 'club.members.remove': true, 'club.members.invite': false }),
  ).toEqual(['club.members.invite', 'club.members.remove', 'club.settings.edit']));

test('a permission that is not delegable never counts as a change', () =>
  expect(changedDefaults(saved, { 'club.delete': true })).toEqual([]));

test('enabledChangesOf sends only the switches that changed, with their new value', () =>
  expect(
    enabledChangesOf(saved, {
      'club.members.remove': true,
      'club.members.approve': true,
      'club.members.invite': false,
    }),
  ).toEqual({ 'club.members.invite': false, 'club.members.remove': true }));

test('knownDefaults drops the keys this build does not know, so the screen never looks them up', () => {
  const fromNewerApi: ClubModeratorDefaultsDTO = {
    delegable: [...saved.delegable, { permission: UNKNOWN_CLUB_PERMISSION, enabled: true }],
    ownerOnly: [UNKNOWN_CLUB_PERMISSION, ...saved.ownerOnly],
  };
  expect(knownDefaults(fromNewerApi)).toEqual(saved);
});
