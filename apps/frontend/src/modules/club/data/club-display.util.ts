import type { ClubStep, ClubViewDTO } from '@literaclubs/club';

// Mirrors `CLUB_STEP_ORDER` of `@literaclubs/club` so client components need no runtime domain import.
const STEP_ORDER = ['identity', 'audience', 'meetings', 'access', 'review'] as const satisfies readonly `${ClubStep}`[];

const BYTES_PER_KB = 1024;
const BYTES_PER_MB = 1024 * 1024;

/**
 * `9437184` → `9 MB`; the number follows the locale (`1,5 MB` in pt-BR). It rounds up to one decimal, so a file
 * just over a limit never reads as the limit itself ("5,1 MB", not "5 MB").
 */
export function formatByteSize(bytes: number, locale: string): string {
  const number = (value: number) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(Math.ceil(value * 10) / 10);
  if (bytes >= BYTES_PER_MB) return `${number(bytes / BYTES_PER_MB)} MB`;
  if (bytes >= BYTES_PER_KB) return `${number(bytes / BYTES_PER_KB)} KB`;
  return `${number(bytes)} B`;
}

/**
 * The step the wizard may show for `?step=`: never one past the furthest the draft reached, and the first
 * step when there is no draft. A missing or unknown value shows the furthest step.
 */
export function clampStep(requested: string | undefined, draft: ClubViewDTO | null): `${ClubStep}` {
  if (draft === null) return 'identity';
  const furthest = indexOfStep(draft.furthestStep);
  const wanted = requested === undefined ? -1 : indexOfStep(requested);
  const index = wanted === -1 || wanted > furthest ? furthest : wanted;
  return STEP_ORDER[index] ?? 'identity';
}

function indexOfStep(value: string): number {
  return STEP_ORDER.findIndex((step) => step === value);
}
