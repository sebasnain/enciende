import { useMemo, type CSSProperties } from 'react'
import { Modal } from '@/components/ui/Modal'
import { dateKey, WEEKDAYS, type ChurchEvent } from '@/types/events'
import { addDays, monthGrid, occurrencesOn, startOfDay, startOfWeek, type Occurrence } from '@/utils/agenda'
import styles from './Schedule.module.css'

const GRADIENTS = [
  'linear-gradient(135deg, #ff7a18, #d1502f 55%, #971a17)',
  'linear-gradient(135deg, #ff3d77, #c2255c 55%, #6a1b9a)',
  'linear-gradient(135deg, #ffb703, #fb8500 55%, #d1502f)',
  'linear-gradient(135deg, #7b2ff7, #4a2bb5 55%, #1f1d6b)',
  'linear-gradient(135deg, #00c2a8, #0a8f8f 55%, #0b4f6c)',
]

function gradientFor(id: string): string {
  let hash = 0
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return GRADIENTS[hash % GRADIENTS.length]
}

function isDarkColor(hex: string): boolean {
  const n = parseInt(hex.replace('#', ''), 16)
  if (Number.isNaN(n)) return false
  const luminance = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
  return luminance < 0.5
}

/** Fondo (imagen o degradé) y color de texto de una actividad. Suspendida: el texto usa el color apagado del CSS. */
export function tileBackground(event: ChurchEvent, shape: 'wide' | 'square' = 'wide', suspended = false): CSSProperties {
  const image = shape === 'square' ? event.bannerImageSquare || event.bannerImage : event.bannerImage || event.bannerImageSquare
  const color = !suspended && event.textColor ? event.textColor : undefined
  if (image) {
    // Con texto oscuro no se oscurece la imagen: se asume un fondo claro.
    const shade = color && isDarkColor(color) ? '' : 'linear-gradient(rgba(10,6,4,0.2), rgba(10,6,4,0.6)), '
    return { backgroundImage: `${shade}url("${image}")`, backgroundSize: 'cover', backgroundPosition: 'center', color }
  }
  return { backgroundImage: gradientFor(event.id), color }
}

const monthFormatter = new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric' })
const dayFormatter = new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long' })

export function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function periodLabel(tab: 'Semana' | 'Mes' | 'Año', cursor: Date): string {
  if (tab === 'Año') return String(cursor.getFullYear())
  if (tab === 'Mes') return capitalize(monthFormatter.format(cursor))
  const start = startOfWeek(cursor)
  const end = addDays(start, 6)
  const short = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' })
  return `${short.format(start)} – ${short.format(end)}`
}

interface ViewProps {
  events: ChurchEvent[]
  onSelectDay: (date: Date) => void
}

export function WeekView({ events, cursor, onSelectDay }: ViewProps & { cursor: Date }) {
  const start = startOfWeek(cursor)
  const todayKey = dateKey(new Date())
  return (
    <div className={styles.week}>
      {Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((date) => {
        const occs = occurrencesOn(events, date)
        return (
          <button
            key={dateKey(date)}
            className={`${styles.weekRow} ${dateKey(date) === todayKey ? styles.today : ''}`}
            onClick={() => onSelectDay(date)}
          >
            {occs.length === 0 && <div className={`${styles.segment} ${styles.empty}`} />}
            {occs.map((occ, i) => (
              <div
                key={occ.event.id}
                className={`${styles.segment} ${occ.suspended ? styles.suspended : ''} ${i === 0 ? styles.firstSegment : ''}`}
                style={tileBackground(occ.event, 'wide', occ.suspended)}
              >
                {occ.suspended && <span className={styles.badge}>Suspendido</span>}
                <span className={styles.segmentTitle}>{occ.event.title}</span>
                {occ.time && <span className={styles.segmentTime}>{occ.time} hs</span>}
              </div>
            ))}
            <div
              className={styles.dayLabel}
              style={occs[0] && !occs[0].suspended && occs[0].event.textColor ? { color: occs[0].event.textColor, textShadow: 'none' } : undefined}
            >
              <span className={styles.dayName}>{capitalize(WEEKDAYS[date.getDay()])}</span>
              <span className={styles.dayNumber}>{date.getDate()}</span>
            </div>
          </button>
        )
      })}
    </div>
  )
}

function DayCell({ date, occs, onClick }: { date: Date; occs: Occurrence[]; onClick: () => void }) {
  const first = occs[0]
  const isToday = dateKey(date) === dateKey(new Date())
  return (
    <button
      className={`${styles.cell} ${first ? '' : styles.empty} ${first?.suspended ? styles.suspended : ''} ${isToday ? styles.today : ''}`}
      style={first ? tileBackground(first.event, 'square', first.suspended) : undefined}
      onClick={onClick}
    >
      <span className={styles.cellNumber}>{date.getDate()}</span>
      {first?.suspended && <span className={styles.cellBadge}>Suspendido</span>}
      {first && <span className={styles.cellTitle}>{first.event.title}</span>}
      {occs.length > 1 && <span className={styles.cellMore}>+{occs.length - 1}</span>}
    </button>
  )
}

export function MonthView({ events, cursor, onSelectDay }: ViewProps & { cursor: Date }) {
  const weeks = useMemo(() => monthGrid(cursor.getFullYear(), cursor.getMonth()), [cursor])
  return (
    <div>
      <div className={styles.monthHead}>
        {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className={styles.monthGrid}>
        {weeks.flat().map((date, i) =>
          date ? <DayCell key={i} date={date} occs={occurrencesOn(events, date)} onClick={() => onSelectDay(date)} /> : <div key={i} />,
        )}
      </div>
    </div>
  )
}

export function YearView({ events, year, onSelectMonth }: { events: ChurchEvent[]; year: number; onSelectMonth: (month: number) => void }) {
  return (
    <div className={styles.yearGrid}>
      {Array.from({ length: 12 }, (_, month) => (
        <button key={month} className={styles.miniMonth} onClick={() => onSelectMonth(month)}>
          <span className={styles.miniTitle}>{capitalize(new Intl.DateTimeFormat('es', { month: 'long' }).format(new Date(year, month, 1)))}</span>
          <div className={styles.miniGrid}>
            {monthGrid(year, month)
              .flat()
              .map((date, i) => {
                if (!date) return <span key={i} />
                const occs = occurrencesOn(events, date)
                const active = occs.find((o) => !o.suspended)
                return (
                  <span
                    key={i}
                    className={`${styles.miniDay} ${active ? styles.miniActive : ''} ${occs.length && !active ? styles.miniSuspended : ''}`}
                    style={active ? tileBackground(active.event, 'square') : undefined}
                  >
                    {date.getDate()}
                  </span>
                )
              })}
          </div>
        </button>
      ))}
    </div>
  )
}

export function DayModal({ events, date, onClose }: { events: ChurchEvent[]; date: Date; onClose: () => void }) {
  const occs = occurrencesOn(events, startOfDay(date))
  return (
    <Modal title={capitalize(dayFormatter.format(date))} onClose={onClose}>
      {occs.length === 0 && <p>No hay actividades este día.</p>}
      {occs.map((occ) => (
        <div key={occ.event.id} className={`${styles.detail} ${occ.suspended ? styles.suspended : ''}`} style={tileBackground(occ.event, 'wide', occ.suspended)}>
          {occ.suspended && <span className={styles.badge}>Suspendido</span>}
          <p className={styles.detailTitle}>{occ.event.title}</p>
          {occ.time && <p>{occ.time} hs</p>}
          {occ.event.location && <p>{occ.event.location}</p>}
          {occ.event.description && <p>{occ.event.description}</p>}
        </div>
      ))}
    </Modal>
  )
}
