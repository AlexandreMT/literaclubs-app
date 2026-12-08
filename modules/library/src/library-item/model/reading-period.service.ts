import { ReadingDate } from './reading-date.vo';

export interface ReadingPeriodEndpoint {
  startedOn?: string;
  finishedOn?: string;
  isOpen: boolean;
}

interface DayInterval {
  start: string;
  end: string | null;
}

function dayIntervalOf(reading: ReadingPeriodEndpoint): DayInterval | null {
  if (reading.startedOn === undefined) {
    return null;
  }

  const start = ReadingDate.tryCreate(reading.startedOn);
  if (start.isFailure || start.instance.precision !== 'day') {
    return null;
  }

  if (reading.finishedOn !== undefined) {
    const finish = ReadingDate.tryCreate(reading.finishedOn);
    if (finish.isFailure || finish.instance.precision !== 'day') {
      return null;
    }
    return { start: start.instance.value, end: finish.instance.value };
  }

  if (!reading.isOpen) {
    return null;
  }

  return { start: start.instance.value, end: null };
}

function isBeforeEnd(start: string, end: string | null): boolean {
  return end === null || start < end;
}

/** Pure domain rules for comparing and checking overlaps between reading periods. */
export class ReadingPeriod {
  static isOrdered(startedOn?: string, finishedOn?: string): boolean {
    if (startedOn === undefined || finishedOn === undefined) {
      return true;
    }

    const start = ReadingDate.tryCreate(startedOn);
    const finish = ReadingDate.tryCreate(finishedOn);
    if (start.isFailure || finish.isFailure) {
      return false;
    }

    return finish.instance.lastDay >= start.instance.firstDay;
  }

  static overlaps(a: ReadingPeriodEndpoint, b: ReadingPeriodEndpoint): boolean {
    const intervalA = dayIntervalOf(a);
    const intervalB = dayIntervalOf(b);
    if (intervalA === null || intervalB === null) {
      return false;
    }

    return isBeforeEnd(intervalA.start, intervalB.end) && isBeforeEnd(intervalB.start, intervalA.end);
  }
}
