export enum ReadingStatus {
  READING = 'reading',
  PAUSED = 'paused',
  ABANDONED = 'abandoned',
  FINISHED = 'finished',
}

export function isOpenStatus(status: ReadingStatus): boolean {
  return status === ReadingStatus.READING || status === ReadingStatus.PAUSED;
}
