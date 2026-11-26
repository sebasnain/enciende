import { useEffect, useState } from 'react'
import { listUpcomingEvents } from '@/services/events.service'
import type { ChurchEvent } from '@/types/events'
import { addDays } from '@/utils/agenda'
import { Spinner } from '@/components/ui/Spinner'
import { DayModal, MonthView, WeekView, YearView, periodLabel } from './AgendaViews'
import styles from './Schedule.module.css'

const TABS = ['Semana', 'Mes', 'Año'] as const
type Tab = (typeof TABS)[number]

export function Schedule() {
  const [events, setEvents] = useState<ChurchEvent[] | null>(null)
  const [tab, setTab] = useState<Tab>('Semana')
  const [cursor, setCursor] = useState(() => new Date())
  const [selected, setSelected] = useState<Date | null>(null)

  useEffect(() => {
    listUpcomingEvents().then(setEvents)
  }, [])

  function shift(direction: 1 | -1) {
    setCursor((c) => {
      if (tab === 'Semana') return addDays(c, 7 * direction)
      if (tab === 'Mes') return new Date(c.getFullYear(), c.getMonth() + direction, 1)
      return new Date(c.getFullYear() + direction, c.getMonth(), 1)
    })
  }

  if (!events) return <Spinner />

  return (
    <div>
      <h1>Cronograma</h1>
      <div className={styles.tabs}>
        {TABS.map((t) => (
          <button key={t} className={`${styles.tab} ${tab === t ? styles.tabActive : ''}`} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>

      <div className={styles.nav}>
        <button onClick={() => shift(-1)} aria-label="Anterior">
          ‹
        </button>
        <span>{periodLabel(tab, cursor)}</span>
        <button onClick={() => shift(1)} aria-label="Siguiente">
          ›
        </button>
      </div>

      {tab === 'Semana' && <WeekView events={events} cursor={cursor} onSelectDay={setSelected} />}
      {tab === 'Mes' && <MonthView events={events} cursor={cursor} onSelectDay={setSelected} />}
      {tab === 'Año' && (
        <YearView
          events={events}
          year={cursor.getFullYear()}
          onSelectMonth={(month) => {
            setCursor(new Date(cursor.getFullYear(), month, 1))
            setTab('Mes')
          }}
        />
      )}

      {selected && <DayModal events={events} date={selected} onClose={() => setSelected(null)} />}
    </div>
  )
}
