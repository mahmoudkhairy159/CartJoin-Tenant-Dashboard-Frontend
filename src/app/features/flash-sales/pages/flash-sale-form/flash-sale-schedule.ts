const WALL_CLOCK = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const HOUR = 60 * 60 * 1000;

export function scheduleInputValue(instant: string | null, timeZone: string): string {
  if (!instant) return '';
  const date = new Date(instant);
  return Number.isNaN(date.getTime()) ? '' : format(date, timeZone);
}

export function scheduleInstant(value: string, timeZone: string, existing: string | null = null): string | null {
  if (!WALL_CLOCK.test(value)) return null;
  if (existing && scheduleInputValue(existing, timeZone) === value) return existing;

  const wallTime = Date.parse(value + 'Z');
  if (Number.isNaN(wallTime)) return null;

  // Nearby instants reveal the offsets on both sides of a daylight-saving transition.
  const candidates = new Set<number>();
  for (const hours of [-36, -12, 0, 12, 36]) {
    const probe = wallTime + hours * HOUR;
    const offset = Date.parse(format(new Date(probe), timeZone) + 'Z') - probe;
    const candidate = wallTime - offset;
    if (format(new Date(candidate), timeZone) === value) candidates.add(candidate);
  }

  // A missing wall time cannot be saved. For repeated times, enter the exact UTC instant.
  return candidates.size === 1 ? new Date([...candidates][0]!).toISOString() : null;
}

function format(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone,
    calendar: 'gregory',
    numberingSystem: 'latn',
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values['year']}-${values['month']}-${values['day']}T${values['hour']}:${values['minute']}`;
}
