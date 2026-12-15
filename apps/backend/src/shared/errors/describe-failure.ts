/** Names an error by kind and code only; its message can quote recipients or other PII. */
export function describeFailure(error: unknown): string {
  if (error instanceof Error) return named(error.name, error);
  // pg-boss emits errors as plain objects ({ ...err, message, stack, queue }).
  if (typeof error === 'object' && error !== null) {
    const { name, code } = error as { name?: unknown; code?: unknown };
    if (typeof name === 'string' || typeof code === 'string')
      return named(typeof name === 'string' ? name : undefined, error);
  }
  return 'unknown error';
}

function named(name: string | undefined, error: object): string {
  const code = (error as { code?: unknown }).code;
  return [name, typeof code === 'string' ? code : undefined]
    .filter((part) => part !== undefined)
    .join(' ');
}
