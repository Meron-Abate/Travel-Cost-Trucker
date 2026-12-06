import type { Trip, TripStatus } from '@/types'

const pad = (n: number) => String(n).padStart(2, '0')

/** Local calendar date as YYYY-MM-DD. */
export function toDateKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Local date-time as YYYY-MM-DDTHH:mm (the format of <input type="datetime-local">). */
export function toLocalDateTime(d: Date = new Date()): string {
  return `${toDateKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function dateKeyOf(dateTime: string): string {
  return dateTime.slice(0, 10)
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function isValidDateKey(key: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false
  return toDateKey(parseDateKey(key)) === key
}

export function addDays(key: string, days: number): string {
  const d = parseDateKey(key)
  d.setDate(d.getDate() + days)
  return toDateKey(d)
}

/** Number of calendar days from a to b, counting both ends. */
export function daysInclusive(a: string, b: string): number {
  const ms = parseDateKey(b).getTime() - parseDateKey(a).getTime()
  return Math.round(ms / 86_400_000) + 1
}

/** Every date key from start to end inclusive (capped to keep charts sane). */
export function eachDay(start: string, end: string, max = 366): string[] {
  const days: string[] = []
  if (start > end) return days
  let cur = start
  while (cur <= end && days.length < max) {
    days.push(cur)
    cur = addDays(cur, 1)
  }
  return days
}

export function deriveTripStatus(startDate: string, endDate: string, today = toDateKey()): TripStatus {
  if (today < startDate) return 'upcoming'
  if (today > endDate) return 'completed'
  return 'active'
}

export function tripStatus(trip: Pick<Trip, 'status' | 'startDate' | 'endDate'>, today = toDateKey()): TripStatus {
  return trip.status === 'auto' ? deriveTripStatus(trip.startDate, trip.endDate, today) : trip.status
}

const dayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
const shortFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
const longFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const dateTimeFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

export const formatDay = (key: string) => dayFmt.format(parseDateKey(key))
export const formatShortDate = (key: string) => shortFmt.format(parseDateKey(key))
export const formatLongDate = (key: string) => longFmt.format(parseDateKey(key))
export const formatTime = (dateTime: string) => dateTime.slice(11, 16)
export const formatTimestamp = (iso: string) => dateTimeFmt.format(new Date(iso))

export function formatDateRange(start: string, end: string): string {
  const s = parseDateKey(start)
  const e = parseDateKey(end)
  if (s.getFullYear() === e.getFullYear()) return `${shortFmt.format(s)} – ${longFmt.format(e)}`
  return `${longFmt.format(s)} – ${longFmt.format(e)}`
}

export function formatRelative(iso: string, now = Date.now()): string {
  const diff = Math.max(0, now - new Date(iso).getTime())
  const min = Math.round(diff / 60_000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min} min ago`
  const hours = Math.round(min / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.round(hours / 24)
  return `${days} day${days === 1 ? '' : 's'} ago`
}
