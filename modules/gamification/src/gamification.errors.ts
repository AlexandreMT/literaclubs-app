export const GamificationErrors = {
  GOAL_TARGET_INVALID: 'GOAL_TARGET_INVALID',
  GOAL_YEAR_INVALID: 'GOAL_YEAR_INVALID',
} as const;

const GAMIFICATION_ERROR_CODES: readonly string[] = Object.values(GamificationErrors);

export function isGamificationErrorCode(code: string): boolean {
  return GAMIFICATION_ERROR_CODES.includes(code);
}
