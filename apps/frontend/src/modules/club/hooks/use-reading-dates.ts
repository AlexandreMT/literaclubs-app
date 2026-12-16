import { useFormatter, useTranslations } from 'next-intl';
import { CALENDAR_DAY_FORMAT, calendarDate, sameCalendarMonth } from '../data/club-reading-display.util';

/**
 * Dates of a club reading in words. Calendar dates (`YYYY-MM-DD`) show as they read, never converted; instants
 * go through the formatter's display zone (`DISPLAY_TIME_ZONE`).
 */
export function useReadingDates() {
  const format = useFormatter();
  const t = useTranslations('club.reading.dates');

  /** "20 de dezembro" for a calendar date. */
  const day = (date: string) => format.dateTime(calendarDate(date), CALENDAR_DAY_FORMAT);

  /** "7 a 20 de dezembro", or "22 de novembro a 17 de janeiro" across months. */
  const range = (start: string, end: string) =>
    sameCalendarMonth(start, end)
      ? t('rangeSameMonth', {
          startDay: format.dateTime(calendarDate(start), { day: 'numeric', timeZone: 'UTC' }),
          end: day(end),
        })
      : t('range', { start: day(start), end: day(end) });

  /** "20 de dezembro" for an instant. */
  const instantDay = (instant: string) => format.dateTime(new Date(instant), { day: 'numeric', month: 'long' });

  /** "19h" or "19h30" for an instant. */
  const time = (instant: string) => {
    const clock = format.dateTime(new Date(instant), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const [hour = clock, minute = '00'] = clock.split(/\D+/);
    return t('time', { hour: String(Number(hour)), minute });
  };

  /** "20 de dezembro, às 19h". */
  const dayAtTime = (instant: string) => t('dayAtTime', { day: instantDay(instant), time: time(instant) });

  /** "domingo, 20 de dezembro, às 19h". */
  const weekdayAtTime = (instant: string) =>
    t('dayAtTime', {
      day: format.dateTime(new Date(instant), { weekday: 'long', day: 'numeric', month: 'long' }),
      time: time(instant),
    });

  return { day, range, instantDay, dayAtTime, weekdayAtTime };
}
