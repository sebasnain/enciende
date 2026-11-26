import { dateKey, isSuspendedOn, isWeekly, weekdaysOf, type ChurchEvent } from '@/types/events'

export interface Occurrence {
  event: ChurchEvent
  date: Date
  /** "HH:mm" o null si la actividad no tiene hora. */
  time: string | null
  suspended: boolean
}

const pad = (n: number) => String(n).padStart(2, '0')

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

function timeOfStart(startAt: number): string {
  const d = new Date(startAt)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Actividades de un día: semanales + puntuales, aplicando reemplazos y suspensiones. */
export function occurrencesOn(events: ChurchEvent[], date: Date): Occurrence[] {
  const key = dateKey(date)
  const oneOffs = events.filter((e) => !isWeekly(e) && typeof e.startAt === 'number' && dateKey(new Date(e.startAt)) === key)
  const replaced = oneOffs.some((e) => e.replacesWeekly)
  const weekly = replaced ? [] : events.filter((e) => weekdaysOf(e).includes(date.getDay()))
  const result: Occurrence[] = [
    ...weekly.map((event) => ({ event, date, time: event.time ?? null, suspended: isSuspendedOn(event, date) })),
    ...oneOffs.map((event) => ({ event, date, time: timeOfStart(event.startAt!), suspended: !!event.suspended })),
  ]
  return result.sort((a, b) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99'))
}

/** Lunes de la semana que contiene a `date`. */
export function startOfWeek(date: Date): Date {
  const d = startOfDay(date)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}

export function addDays(date: Date, n: number): Date {
  const d = new Date(date)
  d.setDate(d.getDate() + n)
  return d
}

/** Semanas (lunes a domingo) que cubren el mes; `null` rellena los días de otros meses. */
export function monthGrid(year: number, month: number): (Date | null)[][] {
  const first = new Date(year, month, 1)
  const days = new Date(year, month + 1, 0).getDate()
  const cells: (Date | null)[] = Array((first.getDay() + 6) % 7).fill(null)
  for (let d = 1; d <= days; d++) cells.push(new Date(year, month, d))
  while (cells.length % 7 !== 0) cells.push(null)
  const weeks: (Date | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}
