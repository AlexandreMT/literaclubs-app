import { describe, expect, test } from 'vitest';
import {
  formatDocumentSize,
  stageAnchorFor,
  suggestNextDiscussion,
  suggestNextPages,
  todayIn,
} from '../../data/club-reading-schedule.util';

describe('todayIn', () => {
  test('reads the calendar day in the club zone, not in UTC', () => {
    expect(todayIn('America/Sao_Paulo', new Date('2026-12-21T02:30:00Z'))).toBe('2026-12-20');
    expect(todayIn('UTC', new Date('2026-12-21T02:30:00Z'))).toBe('2026-12-21');
  });
});

describe('suggestNextDiscussion', () => {
  test('weekly adds 7 days and keeps the previous time', () => {
    expect(suggestNextDiscussion('weekly', { date: '2026-12-20', time: '19:30' }, '2026-12-01')).toEqual({
      date: '2026-12-27',
      time: '19:30',
    });
  });

  test('biweekly starts from the reading start for the first stage and defaults the time to 19:00', () => {
    expect(suggestNextDiscussion('biweekly', null, '2026-11-22')).toEqual({ date: '2026-12-06', time: '19:00' });
  });

  test('monthly adds a month, clamped to its last day', () => {
    expect(suggestNextDiscussion('monthly', { date: '2027-01-31', time: '20:00' }, '2027-01-01')).toEqual({
      date: '2027-02-28',
      time: '20:00',
    });
    expect(suggestNextDiscussion('monthly', { date: '2026-12-15', time: '20:00' }, '2026-12-01')?.date).toBe(
      '2027-01-15',
    );
  });

  test('no fixed date or no cadence suggests nothing', () => {
    expect(suggestNextDiscussion('no_fixed_date', { date: '2026-12-20', time: '19:30' }, '2026-12-01')).toBeNull();
    expect(suggestNextDiscussion(null, null, '2026-12-01')).toBeNull();
  });
});

describe('suggestNextPages', () => {
  test('starts after the last page and ends at the book end when known', () => {
    expect(suggestNextPages(148, 368)).toEqual({ pageFrom: 149, pageTo: 368 });
    expect(suggestNextPages(148, null)).toEqual({ pageFrom: 149, pageTo: null });
    expect(suggestNextPages(null, 368)).toEqual({ pageFrom: 1, pageTo: 368 });
  });
});

describe('stageAnchorFor', () => {
  test('names the field that shows each API error', () => {
    expect(stageAnchorFor('CLUB_READING_PAGES_INVALID')).toBe('pages');
    expect(stageAnchorFor('CLUB_READING_STAGE_OVERLAP')).toBe('pages');
    expect(stageAnchorFor('CLUB_READING_STAGE_OVERLAP_NEXT')).toBe('pages');
    expect(stageAnchorFor('CLUB_READING_PAGE_BEYOND_END')).toBe('pages');
    expect(stageAnchorFor('CLUB_READING_CHAPTERS_INVALID')).toBe('chapters');
    expect(stageAnchorFor('CLUB_READING_CHAPTER_OVERLAP')).toBe('chapters');
    expect(stageAnchorFor('CLUB_READING_DISCUSSION_OUT_OF_ORDER')).toBe('discussion');
    expect(stageAnchorFor('CLUB_READING_DISCUSSION_INVALID')).toBe('discussion');
    expect(stageAnchorFor('CLUB_READING_STARTS_ON_INVALID')).toBe('startsOn');
  });

  test('a code that names no field shows at the form', () => {
    expect(stageAnchorFor('CLUB_READING_CONFLICT')).toBe('form');
    expect(stageAnchorFor('CLUB_READING_CONCLUDED')).toBe('form');
    expect(stageAnchorFor('CLUB_READING_FORBIDDEN')).toBe('form');
    expect(stageAnchorFor('DEFAULT_API_ERROR')).toBe('form');
  });
});

describe('formatDocumentSize', () => {
  test('rounds up to one decimal in the locale', () => {
    expect(formatDocumentSize(1258291, 'pt-BR')).toBe('1,2 MB');
    expect(formatDocumentSize(10 * 1024 * 1024, 'pt-BR')).toBe('10 MB');
  });
});
