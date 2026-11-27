import { useEffect, useState } from 'react'
import { AdminCrudPage, type AdminField } from '@/components/admin/AdminCrudPage'
import { devotionalsService, studiesService } from '@/services/content.service'
import { createEvent, deleteEvent, listUpcomingEvents, updateEvent } from '@/services/events.service'
import { createProduct, deleteProduct, listProducts, updateProduct } from '@/services/products.service'
import { createPlan, deletePlan, listAllPlans, updatePlan } from '@/services/plans.service'
import { WEEKDAYS, isWeekly, weekdaysOf, type ChurchEvent } from '@/types/events'
import { scheduledSuffix } from '@/utils/publishing'
import { PRODUCT_CATEGORIES, PRODUCT_STATUSES } from '@/types/products'
import { useAuth } from '@/context/AuthContext'
import { PlanDaysEditor } from './PlanDaysEditor'
import { LessonsEditor } from './LessonsEditor'
import { LibraryAdminPanel } from './LibraryAdminPanel'
import { SignupEventsPanel } from './SignupEventsPanel'
import { IsbnScanButton } from './IsbnScanButton'
import { LiveSettingsEditor } from './LiveSettingsEditor'
import { EventsMonthManager } from './EventsMonthManager'
import styles from './AdminDashboard.module.css'

const TABS = ['Devocionales', 'Estudios', 'Planes', 'Cronograma', 'Inscripciones', 'Biblioteca', 'Librería', 'En vivo'] as const
type Tab = (typeof TABS)[number]

const devotionalFields: AdminField[] = [
  { key: 'title', label: 'Título', type: 'text' },
  { key: 'body', label: 'Contenido (markdown)', type: 'textarea' },
  { key: 'coverImage', label: 'Imagen de portada', type: 'image' },
  { key: 'publishAt', label: 'Publicar el (opcional, día y hora; vacío = ya mismo)', type: 'datetime', optional: true },
]

const studyFields: AdminField[] = [
  { key: 'title', label: 'Título', type: 'text' },
  { key: 'series', label: 'Serie', type: 'text' },
  { key: 'body', label: 'Contenido (markdown)', type: 'textarea' },
  { key: 'coverImage', label: 'Imagen de portada', type: 'image' },
  { key: 'publishAt', label: 'Publicar el (opcional, día y hora; vacío = ya mismo)', type: 'datetime', optional: true },
]

const planFields: AdminField[] = [
  { key: 'title', label: 'Título', type: 'text' },
  { key: 'description', label: 'Descripción', type: 'textarea' },
  { key: 'durationDays', label: 'Duración (días)', type: 'number' },
  { key: 'category', label: 'Categoría', type: 'text' },
  { key: 'coverImage', label: 'Imagen de portada', type: 'image' },
  { key: 'publishAt', label: 'Mostrar desde (opcional, día y hora; vacío = ya mismo)', type: 'datetime', optional: true },
  { key: 'published', label: 'Publicado (con fecha, se muestra recién desde ese día y hora)', type: 'checkbox' },
]

const eventFields: AdminField[] = [
  { key: 'title', label: 'Título', type: 'text' },
  { key: 'description', label: 'Descripción', type: 'textarea' },
  { key: 'weekdays', label: 'Repetición semanal (marcá los días; sin marcar = fecha puntual)', type: 'weekdays' },
  { key: 'startAt', label: 'Fecha y hora', type: 'datetime', optional: true, hidden: (form) => isWeeklyForm(form) },
  { key: 'time', label: 'Hora', type: 'time', hidden: (form) => !isWeeklyForm(form) },
  { key: 'suspendedDates', label: 'Fechas suspendidas (elegí el día en que no hay actividad)', type: 'dateList', hidden: (form) => !isWeeklyForm(form) },
  { key: 'location', label: 'Lugar', type: 'text' },
  { key: 'category', label: 'Categoría', type: 'text' },
  { key: 'bannerImage', label: 'Imagen RECTANGULAR 1200×500 px (semana, detalle del día y "Actividad para hoy")', type: 'image' },
  { key: 'bannerImageSquare', label: 'Imagen CUADRADA 800×800 px (calendario del mes)', type: 'image' },
  { key: 'textColor', label: 'Color del texto (número y nombre sobre la imagen; claro para fondos oscuros, oscuro para fondos claros)', type: 'color' },
  { key: 'replacesWeekly', label: 'Reemplaza las actividades semanales de ese día (si no, el día se divide)', type: 'checkbox', hidden: (form) => isWeeklyForm(form) },
  { key: 'suspended', label: 'Suspendida', type: 'checkbox', hidden: (form) => isWeeklyForm(form) },
]

function ScheduleAdmin({ readOnly }: { readOnly: boolean }) {
  const [events, setEvents] = useState<ChurchEvent[]>([])
  const [version, setVersion] = useState(0)

  useEffect(() => {
    listUpcomingEvents().then(setEvents)
  }, [version])

  return (
    <>
      <EventsMonthManager events={events} readOnly={readOnly} onChanged={() => setVersion((v) => v + 1)} />
      <AdminCrudPage
        key={version}
        title="Actividades"
        fields={eventFields}
        defaults={{ title: '', description: '', weekdays: [], startAt: '', time: '', suspendedDates: [], endAt: null, location: '', category: 'culto', replacesWeekly: false, suspended: false, textColor: '' }}
        service={{ list: listUpcomingEvents, create: createEvent, update: updateEvent, remove: deleteEvent }}
        labelOf={eventLabel}
        validate={validateEvent}
        readOnly={readOnly}
      />
    </>
  )
}

function isWeeklyForm(form: Record<string, unknown>) {
  return Array.isArray(form.weekdays) && form.weekdays.length > 0
}

function validateEvent(payload: Record<string, unknown>) {
  if (!Array.isArray(payload.weekdays) || payload.weekdays.length === 0) return payload.startAt ? null : 'Elegí la fecha y hora de la actividad.'
  if (!payload.time) return 'Elegí la hora de la actividad semanal.'
  return null
}

function eventLabel(item: ChurchEvent) {
  return isWeekly(item) ? `${item.title} (${weekdaysOf(item).map((d) => WEEKDAYS[d]).join(', ')}${item.time ? ` ${item.time}` : ''})` : item.title
}

const productFields: AdminField[] = [
  { key: 'name', label: 'Nombre', type: 'text' },
  { key: 'category', label: 'Categoría', type: 'select', options: [...PRODUCT_CATEGORIES] },
  { key: 'status', label: 'Disponibilidad', type: 'select', options: [...PRODUCT_STATUSES] },
  { key: 'originalPrice', label: 'Precio anterior (opcional, sale tachado)', type: 'number' },
  { key: 'price', label: 'Precio', type: 'number' },
  { key: 'imageURL', label: 'Imagen', type: 'image' },
  { key: 'description', label: 'Descripción', type: 'textarea' },
  { key: 'available', label: 'Disponible', type: 'checkbox' },
]

export function AdminDashboard() {
  const { profile } = useAuth()
  const [tab, setTab] = useState<Tab>('Devocionales')
  const isAdmin = profile?.role === 'admin'

  return (
    <div>
      <h1>Panel de administración</h1>
      <p style={{ color: 'var(--color-ink-400)', marginBottom: 16 }}>
        Hola {profile?.displayName}
        {isAdmin ? ', gestiona el contenido de Enciende.' : ', podés ver el contenido de Enciende (solo lectura).'}
      </p>

      <div className={styles.tabs}>
        {TABS.map((t) => (
          <button key={t} className={`${styles.tab} ${tab === t ? styles.active : ''}`} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>

      {tab === 'Devocionales' && (
        <AdminCrudPage
          title="Devocionales"
          fields={devotionalFields}
          defaults={{ title: '', body: '', coverImage: '', publishAt: '', authorId: profile?.uid, authorName: profile?.displayName, tags: [] }}
          service={devotionalsService}
          labelOf={(item) => item.title + scheduledSuffix(item)}
          readOnly={!isAdmin}
        />
      )}

      {tab === 'Estudios' && (
        <AdminCrudPage
          title="Estudios"
          fields={studyFields}
          defaults={{ title: '', series: '', body: '', coverImage: '', publishAt: '', authorId: profile?.uid, authorName: profile?.displayName }}
          service={studiesService}
          labelOf={(item) => item.title + scheduledSuffix(item)}
          readOnly={!isAdmin}
          keepEditingAfterCreate
          renderAfterField={(key, { editingId }) =>
            key === 'body' ? (
              editingId ? (
                <LessonsEditor studyId={editingId} />
              ) : (
                <p style={{ color: 'var(--color-ink-400)', fontSize: 13, margin: '4px 0 0' }}>
                  Creá el estudio para poder agregarle lecciones.
                </p>
              )
            ) : null
          }
        />
      )}

      {tab === 'Planes' && (
        <AdminCrudPage
          title="Planes de lectura"
          fields={planFields}
          defaults={{ title: '', description: '', durationDays: 7, category: '', coverImage: '', publishAt: '', published: false }}
          service={{ list: listAllPlans, create: createPlan, update: updatePlan, remove: deletePlan }}
          labelOf={(item) => item.title + scheduledSuffix(item)}
          readOnly={!isAdmin}
          keepEditingAfterCreate
          renderAfterField={(key, { form, editingId }) =>
            key === 'durationDays' ? (
              editingId ? (
                <PlanDaysEditor planId={editingId} durationDays={Number(form.durationDays) || 0} />
              ) : (
                <p style={{ color: 'var(--color-ink-400)', fontSize: 13, margin: '4px 0 0' }}>
                  Creá el plan para poder configurar sus días.
                </p>
              )
            ) : null
          }
        />
      )}

      {tab === 'Cronograma' && <ScheduleAdmin readOnly={!isAdmin} />}

      {tab === 'Inscripciones' && <SignupEventsPanel readOnly={!isAdmin} />}

      {tab === 'Biblioteca' && <LibraryAdminPanel />}

      {tab === 'Librería' && (
        <AdminCrudPage
          title="Productos"
          fields={productFields}
          defaults={{ name: '', category: PRODUCT_CATEGORIES[0], status: PRODUCT_STATUSES[0], originalPrice: '', price: '', imageURL: '', description: '', available: true }}
          service={{ list: listProducts, create: createProduct, update: updateProduct, remove: deleteProduct }}
          labelOf={(item) => item.name}
          readOnly={!isAdmin}
          renderBeforeNewForm={({ setFields }) => (
            <IsbnScanButton
              onResult={(book) =>
                setFields({
                  ...(book.title ? { name: book.title } : {}),
                  ...(book.coverImageUrl ? { imageURL: book.coverImageUrl } : {}),
                  ...(book.author || book.publisher
                    ? { description: [book.author, book.publisher].filter(Boolean).join(' · ') }
                    : {}),
                })
              }
            />
          )}
        />
      )}

      {tab === 'En vivo' && <LiveSettingsEditor readOnly={!isAdmin} />}
    </div>
  )
}
