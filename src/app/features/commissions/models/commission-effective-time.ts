const UTC_INPUT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/;

/** Wall-clock fields on the commission screens are explicitly labeled UTC. */
export function commissionUtcTimestamp(input: string): string | null {
  if (!UTC_INPUT.test(input)) return null;

  const wholeSecond = input.length === 16 ? input + ':00' : input;
  const date = new Date(wholeSecond + 'Z');
  if (!Number.isFinite(date.getTime())) return null;

  const canonical = date.toISOString().slice(0, 19);
  return canonical === wholeSecond ? canonical + 'Z' : null;
}

export function commissionUtcInput(absolute: string | null | undefined): string {
  if (!absolute) return '';
  const date = new Date(absolute);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 19) : '';
}
