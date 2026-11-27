import { useMemo, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { createEvent, deleteEvent, updateEvent } from '@/services/events.service'
import { uploadImage } from '@/services/storage.service'
import { dateKey, isWeekly, type ChurchEvent } from '@/types/events'
import { monthGrid, occurrencesOn, type Occurrence } from '@/utils/agenda'
import { capitalize, tileBackground } from '@/pages/schedule/AgendaViews'
import styles from './EventsMonthManager.module.css'

const monthFormatter = new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric' })
const dayFormatter = new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long' })

interface Props {
  events: ChurchEvent[]
  readOnly?: boolean
  onChanged: () => void
}

export function EventsMonthManager({ events, readOnly, onChanged }: Props) {
  const [cursor, setCursor] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [selected, setSelected] = useState<Date | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [time, setTime] = useState('')
  const [replaces, setReplaces] = useState(false)
  const [image, setImage] = useState('')
  const [imageSquare, setImageSquare] = useState('')
  const [uploading, setUploading] = useState(false)

  const weeks = useMemo(() => monthGrid(cursor.getFullYear(), cursor.getMonth()), [cursor])

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      onChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.')
    } finally {
      setBusy(false)
    }
  }

  function toggleSuspended(occ: Occurrence) {
    const { event, date } = occ
    if (isWeekly(event)) {
      const key = dateKey(date)
      const current = event.suspendedDates ?? []
      const suspendedDates = current.includes(key) ? current.filter((k) => k !== key) : [...current, key].sort()
      return run(() => updateEvent(event.id, { suspendedDates }))
    }
    return run(() => updateEvent(event.id, { suspended: !event.suspended }))
  }

  async function handleUpload(file: File | undefined, setUrl: (url: string) => void) {
    if (!file) return
    setUploading(true)
    setError(null)
    try {
      setUrl(await uploadImage(file))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo subir la imagen.')
    } finally {
      setUploading(false)
    }
  }

  function handleAdd(e: FormEvent) {
    e.preventDefault()
    if (!selected) return
    if (!title.trim()) {
      setError('Ponele un título a la actividad.')
      return
    }
    const [h, m] = (time || '00:00').split(':').map(Number)
    const startAt = new Date(selected.getFullYear(), selected.getMonth(), selected.getDate(), h, m).getTime()
    run(async () => {
      await createEvent({
        title: title.trim(),
        description: '',
        startAt,
        endAt: null,
        location: null,
        category: 'culto',
        weekdays: [],
        replacesWeekly: replaces,
        ...(image ? { bannerImage: image } : {}),
        ...(imageSquare ? { bannerImageSquare: imageSquare } : {}),
      })
      setTitle('')
      setTime('')
      setReplaces(false)
      setImage('')
      setImageSquare('')
    })
  }

  const selectedOccs = selected ? occurrencesOn(events, selected) : []

  return (
    <div className={styles.box}>
      <h3>Calendario del mes</h3>
      <p className={styles.hint}>Tocá un día para suspender una actividad, reemplazarla o agregar otra solo para ese día.</p>

      <div className={styles.nav}>
        <button onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))} aria-label="Mes anterior">
          ‹
        </button>
        <span>{capitalize(monthFormatter.format(cursor))}</span>
        <button onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))} aria-label="Mes siguiente">
          ›
        </button>
      </div>

      <div className={styles.grid}>
        {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => (
          <span key={i} className={styles.head}>
            {d}
          </span>
        ))}
        {weeks.flat().map((date, i) => {
          if (!date) return <span key={i} />
          const occs = occurrencesOn(events, date)
          const first = occs[0]
          const isSelected = selected && dateKey(selected) === dateKey(date)
          return (
            <button
              key={i}
              className={`${styles.day} ${first ? '' : styles.empty} ${first?.suspended ? styles.suspended : ''} ${isSelected ? styles.selected : ''}`}
              style={first ? tileBackground(first.event, 'square', first.suspended) : undefined}
              onClick={() => setSelected(date)}
            >
              {date.getDate()}
              {occs.length > 1 && <small>{occs.length}</small>}
            </button>
          )
        })}
      </div>

      {selected && (
        <div className={styles.panel}>
          <h4>{capitalize(dayFormatter.format(selected))}</h4>
          {selectedOccs.length === 0 && <p className={styles.hint}>Sin actividades este día.</p>}
          {selectedOccs.map((occ) => (
            <div key={occ.event.id} className={styles.occ}>
              <span>
                <strong>{occ.event.title}</strong>
                {occ.time ? ` · ${occ.time}` : ''}
                {isWeekly(occ.event) ? ' (semanal)' : ' (solo este día)'}
                {occ.suspended ? ' — SUSPENDIDO' : ''}
              </span>
              {!readOnly && (
                <span className={styles.actions}>
                  <button disabled={busy} onClick={() => toggleSuspended(occ)}>
                    {occ.suspended ? 'Reactivar' : 'Suspender'}
                  </button>
                  {!isWeekly(occ.event) && (
                    <button disabled={busy} onClick={() => run(() => deleteEvent(occ.event.id))}>
                      Eliminar
                    </button>
                  )}
                </span>
              )}
            </div>
          ))}

          {!readOnly && (
            <form className={styles.form} onSubmit={handleAdd}>
              <p className={styles.formTitle}>Agregar actividad solo para este día</p>
              <input placeholder="Título" value={title} onChange={(e) => setTitle(e.target.value)} />
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
              <label className={styles.check}>
                <input type="checkbox" checked={replaces} onChange={(e) => setReplaces(e.target.checked)} />
                Reemplaza las actividades semanales de este día (si no, el día se divide en dos)
              </label>
              <small>Imagen rectangular 1200×500 (opcional)</small>
              <input type="file" accept="image/*" disabled={uploading} onChange={(e) => handleUpload(e.target.files?.[0], setImage)} />
              {image && <small>Rectangular cargada ✓</small>}
              <small>Imagen cuadrada 800×800 (opcional)</small>
              <input type="file" accept="image/*" disabled={uploading} onChange={(e) => handleUpload(e.target.files?.[0], setImageSquare)} />
              {imageSquare && <small>Cuadrada cargada ✓</small>}
              {uploading && <small>Subiendo…</small>}
              <Button type="submit" disabled={busy || uploading}>
                {busy ? 'Guardando…' : 'Agregar'}
              </Button>
            </form>
          )}
          {error && <p className={styles.error}>{error}</p>}
        </div>
      )}
    </div>
  )
}
