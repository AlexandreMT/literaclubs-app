import type { FieldPath, FieldValues, UseFormReturn } from 'react-hook-form';
import { getErrorMessage } from '@/shared/i18n';

/**
 * Puts each API error code under the field it belongs to (focusing the first one) and answers the codes
 * no field owns, which the caller shows in a toast.
 */
export function setServerErrors<T extends FieldValues>(
  form: UseFormReturn<T>,
  codes: string[],
  fieldByCode: Readonly<Record<string, FieldPath<T>>>,
): string[] {
  const unmapped: string[] = [];
  let focused = false;
  for (const code of codes) {
    const field = fieldByCode[code];
    if (!field) {
      unmapped.push(code);
      continue;
    }
    form.setError(field, { type: 'server', message: getErrorMessage({ errors: [code] }) }, { shouldFocus: !focused });
    focused = true;
  }
  return unmapped;
}
