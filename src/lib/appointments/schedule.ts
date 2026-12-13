export const CLINIC_TIME_ZONE = "Asia/Kathmandu";
export const DAILY_PATIENT_CAPACITY = 50;
export const APPOINTMENT_SLOT_MINUTES = 10;
export const DEFAULT_DOCTOR_WORKDAYS = [0, 1, 2, 3, 4, 5] as const;

const OPEN_MINUTE = 7 * 60;
const CLOSE_MINUTE = 10 * 60;
export const CLINIC_OPEN_MINUTE = OPEN_MINUTE;
export const CLINIC_CLOSE_MINUTE = CLOSE_MINUTE;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_TIME_PATTERN = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/;

export function isClinicDateKey(dateKey: string) {
  const match = DATE_PATTERN.exec(dateKey);
  if (!match) return false;

  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return (
    date.getUTCFullYear() === Number(year) &&
    date.getUTCMonth() === Number(month) - 1 &&
    date.getUTCDate() === Number(day)
  );
}

function partsAt(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));

  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
  };
}

function clinicDateTimeToUtc(dateKey: string, hour: number, minute: number) {
  const dateMatch = DATE_PATTERN.exec(dateKey);
  if (!dateMatch) return null;

  const [, yearText, monthText, dayText] = dateMatch;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const desired = Date.UTC(year, month - 1, day, hour, minute);
  let candidate = desired;

  for (let attempt = 0; attempt < 3; attempt++) {
    const local = partsAt(new Date(candidate), CLINIC_TIME_ZONE);
    const represented = Date.UTC(
      local.year,
      local.month - 1,
      local.day,
      local.hour,
      local.minute
    );
    const difference = desired - represented;
    candidate += difference;
    if (difference === 0) break;
  }

  const result = new Date(candidate);
  const local = partsAt(result, CLINIC_TIME_ZONE);
  if (
    local.year !== year ||
    local.month !== month ||
    local.day !== day ||
    local.hour !== hour ||
    local.minute !== minute
  ) {
    return null;
  }
  return result;
}

export function getClinicDateKey(date: Date) {
  const parts = partsAt(date, CLINIC_TIME_ZONE);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(
    parts.day
  ).padStart(2, "0")}`;
}

export function getClinicDayBounds(dateKey: string) {
  if (!isClinicDateKey(dateKey)) {
    throw new Error("Invalid clinic date");
  }

  const [year, month, day] = dateKey.split("-").map(Number);
  const nextDate = new Date(Date.UTC(year, month - 1, day + 1));
  const nextDateKey = [
    nextDate.getUTCFullYear(),
    String(nextDate.getUTCMonth() + 1).padStart(2, "0"),
    String(nextDate.getUTCDate()).padStart(2, "0"),
  ].join("-");
  const start = clinicDateTimeToUtc(dateKey, 0, 0);
  const end = clinicDateTimeToUtc(nextDateKey, 0, 0);

  if (!start || !end) throw new Error("Unable to resolve clinic day");
  return { start, end };
}

export function getClinicTodayBounds(now = new Date()) {
  return getClinicDayBounds(getClinicDateKey(now));
}

export function getClinicWeekday(dateKey: string) {
  if (!isClinicDateKey(dateKey)) return null;

  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function isValidShiftRange(startMinute: number, endMinute: number) {
  return (
    Number.isInteger(startMinute) &&
    Number.isInteger(endMinute) &&
    startMinute >= OPEN_MINUTE &&
    endMinute <= CLOSE_MINUTE &&
    startMinute < endMinute &&
    startMinute % APPOINTMENT_SLOT_MINUTES === 0 &&
    endMinute % APPOINTMENT_SLOT_MINUTES === 0
  );
}

export function getAppointmentSlots(
  dateKey: string,
  startMinute = OPEN_MINUTE,
  endMinute = CLOSE_MINUTE
) {
  if (!isClinicDateKey(dateKey)) return [];
  const weekday = getClinicWeekday(dateKey);
  if (weekday === null || weekday === 6 || !isValidShiftRange(startMinute, endMinute)) {
    return [];
  }

  const slots: string[] = [];
  for (
    let minuteOfDay = startMinute;
    minuteOfDay + APPOINTMENT_SLOT_MINUTES <= endMinute;
    minuteOfDay += APPOINTMENT_SLOT_MINUTES
  ) {
    const hour = Math.floor(minuteOfDay / 60);
    const minute = minuteOfDay % 60;
    slots.push(`${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`);
  }
  return slots;
}

export function parseAppointmentSlot(
  value: string,
  startMinute = OPEN_MINUTE,
  endMinute = CLOSE_MINUTE
) {
  const match = DATE_TIME_PATTERN.exec(value);
  if (!match) return null;

  const [, dateKey, hourText, minuteText] = match;
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const time = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  if (!getAppointmentSlots(dateKey, startMinute, endMinute).includes(time)) {
    return null;
  }

  return clinicDateTimeToUtc(dateKey, hour, minute);
}
