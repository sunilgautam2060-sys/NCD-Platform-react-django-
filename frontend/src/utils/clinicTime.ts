export const CLINIC_TIME_ZONE = 'Asia/Kathmandu';

const clinicDateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: CLINIC_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function clinicDateTimeParts(date: Date): Record<string, string> {
  return Object.fromEntries(
    clinicDateTimeFormatter.formatToParts(date)
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, part.value]),
  );
}

/** Format a UTC/API datetime as a wall time in the clinic timezone. */
export function formatClinicDateTime(value: string | Date): string {
  return new Date(value).toLocaleString(undefined, { timeZone: CLINIC_TIME_ZONE });
}

/** Convert an instant into the value expected by a datetime-local control. */
export function toClinicDateTimeInput(value: Date = new Date()): string {
  const parts = clinicDateTimeParts(value);
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** Interpret a datetime-local value as clinic wall time and return its UTC ISO instant. */
export function clinicDateTimeInputToIso(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new Error('Enter a valid appointment date and time.');

  const [, year, month, day, hour, minute] = match;
  const targetAsUtc = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute));
  let instant = targetAsUtc;

  // Resolve the wall time through Intl so this remains independent of the browser timezone.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = clinicDateTimeParts(new Date(instant));
    const representedAsUtc = Date.UTC(
      Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute),
    );
    const adjustment = targetAsUtc - representedAsUtc;
    instant += adjustment;
    if (adjustment === 0) break;
  }

  const resolved = new Date(instant);
  if (toClinicDateTimeInput(resolved) !== value) {
    throw new Error('That local time is not valid in the clinic timezone.');
  }
  return resolved.toISOString();
}

export function clinicDateKey(value: string | Date): string {
  const parts = clinicDateTimeParts(new Date(value));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
