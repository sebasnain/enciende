import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { Spinner } from '@/components/ui/Spinner'
import { Icon } from '@/components/ui/Icon'
import { SafeImage } from '@/components/ui/SafeImage'
import { uploadImage } from '@/services/storage.service'
import styles from './AdminCrudPage.module.css'

export type AdminField = {
  key: string
  label: string
  type: 'text' | 'textarea' | 'number' | 'checkbox' | 'datetime' | 'select' | 'image' | 'weekdays' | 'time' | 'color' | 'dateList'
  options?: string[]
  /** Solo para 'datetime': permite dejar la fecha vacía (se guarda como null). */
  optional?: boolean
  /** Oculta el campo según el estado del formulario. */
  hidden?: (form: Record<string, unknown>) => boolean
}

const WEEKDAY_NAMES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

function formatDateKey(key: string): string {
  const [y, m, d] = key.split('-').map(Number)
  return new Intl.DateTimeFormat('es', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(y, m - 1, d))
}

function toDatetimeLocalValue(raw: unknown): string {
  if (typeof raw === 'number') {
    const d = new Date(raw)
    if (Number.isNaN(d.getTime())) return ''
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
  }
  return typeof raw === 'string' ? raw : ''
}

function buildPayload(form: Record<string, unknown>, fields: AdminField[]): Record<string, unknown> {
  const payload = { ...form }
  for (const field of fields) {
    if (field.type === 'time') payload[field.key] = payload[field.key] || null
    if (field.type === 'datetime') {
      const raw = payload[field.key]
      // Una fecha ya guardada llega como número (ms): hay que conservarla, no pisarla con null.
      payload[field.key] = typeof raw === 'number' ? raw : typeof raw === 'string' && raw ? new Date(raw).getTime() : null
    }
    if (field.type === 'number') {
      const raw = payload[field.key]
      payload[field.key] = typeof raw === 'string' ? (raw === '' ? null : Number(raw)) : raw
    }
  }
  return payload
}

interface AdminCrudPageProps<T extends { id: string }> {
  title: string
  fields: AdminField[]
  defaults: Record<string, unknown>
  service: {
    list: () => Promise<T[]>
    create: (data: any) => Promise<unknown>
    update: (id: string, data: any) => Promise<unknown>
    remove: (id: string) => Promise<unknown>
  }
  labelOf: (item: T) => string
  /** Render extra content right after a given field (matched by key), e.g. a follow-up action tied to that field's value. */
  renderAfterField?: (key: string, ctx: { form: Record<string, unknown>; editingId: string | null }) => ReactNode
  /** After creating a new item, keep it open for editing instead of resetting the form. */
  keepEditingAfterCreate?: boolean
  /** Muestra el listado sin permitir crear, editar ni eliminar (p. ej. bibliotecario mirando otras pestañas). */
  readOnly?: boolean
  /** Devuelve un mensaje de error si los datos a guardar no son válidos. */
  validate?: (payload: Record<string, unknown>) => string | null
  /** Acciones extra en cada fila del listado, antes de Editar/Eliminar (no se muestran en modo solo lectura). */
  renderRowActions?: (item: T) => ReactNode
  /** Contenido extra arriba del formulario de "Nuevo", con acceso para prellenar campos (p. ej. un botón de escaneo). */
  renderBeforeNewForm?: (ctx: { setFields: (patch: Record<string, unknown>) => void }) => ReactNode
}

export function AdminCrudPage<T extends { id: string }>({
  title,
  fields,
  defaults,
  service,
  labelOf,
  renderAfterField,
  keepEditingAfterCreate,
  readOnly,
  validate,
  renderBeforeNewForm,
  renderRowActions,
}: AdminCrudPageProps<T>) {
  const [items, setItems] = useState<T[] | null>(null)
  const [form, setForm] = useState<Record<string, unknown>>(defaults)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [justSaved, setJustSaved] = useState(false)
  const [uploadingKey, setUploadingKey] = useState<string | null>(null)
  const inlineFormRef = useRef<HTMLFormElement>(null)

  async function reload() {
    setItems(await service.list())
  }

  useEffect(() => {
    reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (editingId) inlineFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [editingId])

  function startEdit(item: T) {
    setEditingId(item.id)
    setForm(item as unknown as Record<string, unknown>)
  }

  function resetForm() {
    setEditingId(null)
    setForm(defaults)
    setSaveError(null)
  }

  async function handleSubmit() {
    setSaving(true)
    setSaveError(null)
    try {
      const payload = buildPayload(form, fields)
      const invalid = validate?.(payload)
      if (invalid) {
        setSaveError(invalid)
        return
      }
      if (editingId) {
        await service.update(editingId, payload)
        resetForm()
      } else {
        const newId = await service.create(payload)
        if (keepEditingAfterCreate && typeof newId === 'string') {
          setEditingId(newId)
          setForm({ ...payload, id: newId })
        } else {
          resetForm()
        }
      }
      await reload()
      setJustSaved(true)
      setTimeout(() => setJustSaved(false), 2000)
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'No se pudo guardar.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: string) {
    await service.remove(id)
    await reload()
  }

  function submitLabel(idleLabel: string) {
    if (saving) return 'Guardando…'
    if (justSaved) return '✓ Guardado'
    return idleLabel
  }

  async function handleUpload(key: string, file: File | undefined) {
    if (!file) return
    setUploadingKey(key)
    setSaveError(null)
    try {
      const url = await uploadImage(file)
      setForm((f) => ({ ...f, [key]: url }))
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'No se pudo subir la imagen.')
    } finally {
      setUploadingKey(null)
    }
  }

  function renderFields() {
    return fields.filter((field) => !field.hidden?.(form)).map((field) => (
      <div key={field.key}>
        <label className={field.type === 'checkbox' ? styles.checkboxRow : undefined}>
          {field.type !== 'checkbox' && <span>{field.label}</span>}
          {field.type === 'color' ? (
            <span className={styles.checkboxRow}>
              <input
                type="color"
                value={(form[field.key] as string) || '#ffffff'}
                onChange={(e) => setForm((f) => ({ ...f, [field.key]: e.target.value }))}
              />
              <button type="button" className={styles.link} onClick={() => setForm((f) => ({ ...f, [field.key]: '' }))}>
                Restablecer (blanco)
              </button>
            </span>
          ) : field.type === 'dateList' ? (
            <>
              <input
                className={styles.input}
                type="date"
                value=""
                onChange={(e) => {
                  const value = e.target.value
                  if (!value) return
                  setForm((f) => {
                    const current = (f[field.key] as string[] | undefined) ?? []
                    return current.includes(value) ? f : { ...f, [field.key]: [...current, value].sort() }
                  })
                }}
              />
              {((form[field.key] as string[] | undefined) ?? []).map((key) => (
                <span key={key} className={styles.checkboxRow}>
                  {formatDateKey(key)}
                  <button
                    type="button"
                    className={styles.link}
                    onClick={() => setForm((f) => ({ ...f, [field.key]: ((f[field.key] as string[]) ?? []).filter((k) => k !== key) }))}
                  >
                    Quitar
                  </button>
                </span>
              ))}
            </>
          ) : field.type === 'weekdays' ? (
            <>
              {WEEKDAY_NAMES.map((name, i) => (
                <span key={name} className={styles.checkboxRow}>
                  <input
                    type="checkbox"
                    checked={((form[field.key] as number[] | undefined) ?? []).includes(i)}
                    onChange={(e) =>
                      setForm((f) => {
                        const current = (f[field.key] as number[] | undefined) ?? []
                        const next = e.target.checked ? [...current, i] : current.filter((d) => d !== i)
                        return { ...f, [field.key]: next.sort((a, b) => a - b) }
                      })
                    }
                  />
                  {name}
                </span>
              ))}
            </>
          ) : field.type === 'textarea' ? (
            <textarea
              className={styles.textarea}
              value={(form[field.key] as string) ?? ''}
              onChange={(e) => setForm((f) => ({ ...f, [field.key]: e.target.value }))}
            />
          ) : field.type === 'select' ? (
            <select
              className={styles.input}
              value={(form[field.key] as string) ?? ''}
              onChange={(e) => setForm((f) => ({ ...f, [field.key]: e.target.value }))}
            >
              {field.options?.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          ) : field.type === 'checkbox' ? (
            <>
              <input
                type="checkbox"
                checked={!!form[field.key]}
                onChange={(e) => setForm((f) => ({ ...f, [field.key]: e.target.checked }))}
              />
              {field.label}
            </>
          ) : field.type === 'image' ? (
            <>
              <input
                className={styles.input}
                type="text"
                placeholder="Pegá una URL o subí una foto"
                value={(form[field.key] as string) ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, [field.key]: e.target.value }))}
              />
              <input
                type="file"
                accept="image/*"
                disabled={uploadingKey === field.key}
                onChange={(e) => {
                  handleUpload(field.key, e.target.files?.[0])
                  e.target.value = ''
                }}
              />
              {uploadingKey === field.key && <small>Subiendo…</small>}
              {!!form[field.key] && (
                <SafeImage src={form[field.key] as string} alt="" style={{ maxWidth: 140, maxHeight: 140, borderRadius: 8, objectFit: 'cover' }} />
              )}
            </>
          ) : (
            <input
              className={styles.input}
              type={field.type === 'number' ? 'number' : field.type === 'datetime' ? 'datetime-local' : field.type === 'time' ? 'time' : 'text'}
              required={field.type === 'datetime' && !field.optional}
              value={field.type === 'datetime' ? toDatetimeLocalValue(form[field.key]) : ((form[field.key] as string | number) ?? '')}
              onChange={(e) => setForm((f) => ({ ...f, [field.key]: e.target.value }))}
            />
          )}
        </label>
        {renderAfterField?.(field.key, { form, editingId })}
      </div>
    ))
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault()
    handleSubmit()
  }

  return (
    <div className={styles.layout}>
      <h2>{title}</h2>

      {!editingId && !readOnly && renderBeforeNewForm?.({ setFields: (patch) => setForm((f) => ({ ...f, ...patch })) })}

      {!editingId && !readOnly && (
        <form className={styles.form} onSubmit={handleFormSubmit}>
          <p className={styles.modeNew}>
            <Icon name="plus-circle-fill" /> Nuevo
          </p>
          {renderFields()}
          <div className={styles.formActions}>
            <Button type="submit" disabled={saving || !!uploadingKey}>
              {submitLabel('Crear')}
            </Button>
          </div>
          {saveError && <p className={styles.saveError}>{saveError}</p>}
        </form>
      )}

      {!items && <Spinner />}
      {items?.map((item) => (
        <div key={item.id}>
          <div className={`${styles.row} ${editingId === item.id ? styles.rowEditing : ''}`}>
            <span>{labelOf(item)}</span>
            {!readOnly && (
              <span className={styles.rowActions}>
                {renderRowActions?.(item)}
                <button className={styles.link} onClick={() => (editingId === item.id ? resetForm() : startEdit(item))}>
                  {editingId === item.id ? 'Cerrar' : 'Editar'}
                </button>
                <button className={styles.link} onClick={() => handleDelete(item.id)}>
                  Eliminar
                </button>
              </span>
            )}
          </div>

          {!readOnly && editingId === item.id && (
            <form ref={inlineFormRef} className={styles.inlineForm} onSubmit={handleFormSubmit}>
              <p className={styles.modeEdit}>
                <Icon name="pencil-fill" /> Editando "{labelOf(item)}"
              </p>
              {renderFields()}
              <div className={styles.formActions}>
                <Button type="submit" disabled={saving || !!uploadingKey}>
                  {submitLabel('Guardar cambios')}
                </Button>
                <Button type="button" variant="ghost" onClick={resetForm}>
                  Cancelar
                </Button>
              </div>
              {saveError && <p className={styles.saveError}>{saveError}</p>}
            </form>
          )}
        </div>
      ))}
    </div>
  )
}
