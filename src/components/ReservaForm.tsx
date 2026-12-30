'use client'

/**
 * ReservaForm — booking form for a single program.
 *
 * Visual design matches the demo panels:
 *   - "Selecciona tu fecha"  panel (date chips)
 *   - "Participantes"        panel (counter +/-)
 *   - "Complementa tu aventura" panel (asado add-on)
 *
 * Backend contract: POST /api/cart/add with ONLY:
 *   { programaSlug, personas, fecha, programaFechaId, turno, asado, mensaje }
 * No personal data here — that is collected at checkout.
 * On success → redirect to /reservar/carro.
 */

import { useEffect, useState, useId, useRef } from 'react'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { track } from '@/lib/ga'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface FechaDisponible {
  id: string
  fecha: string
  turno: string
  cuposDisponibles: number
}

interface FechasResponse {
  fechas: FechaDisponible[]
  error?: string
}

interface ReservaFormProps {
  programaSlug: string
  programaNombre: string
  precio: string
  /** e.g. ['MANANA', 'TARDE'] — used to filter date list display */
  turnos?: string[]
  grupoMin?: number
  grupoMax?: number
  /** Whether to show the asado add-on option */
  hasAsado?: boolean
}

type FormState = 'idle' | 'loading' | 'redirecting' | 'error'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const TURNO_LABEL: Record<string, string> = {
  MANANA: 'Mañana',
  TARDE: 'Tarde',
  DIA_COMPLETO: 'Día completo',
  DOS_DIAS: '2 días',
}

function formatFecha(iso: string): string {
  const [year, month, day] = iso.split('-')
  const months = [
    'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
  ]
  return `${parseInt(day)} de ${months[parseInt(month) - 1]} de ${year}`
}

function groupByMonth(fechas: FechaDisponible[]): Map<string, FechaDisponible[]> {
  const map = new Map<string, FechaDisponible[]>()
  for (const f of fechas) {
    const key = f.fecha.slice(0, 7) // "YYYY-MM"
    const existing = map.get(key)
    if (existing) {
      existing.push(f)
    } else {
      map.set(key, [f])
    }
  }
  return map
}

function monthLabel(ym: string): string {
  const [year, month] = ym.split('-')
  const months = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
  ]
  return `${months[parseInt(month) - 1]} ${year}`
}

/** Returns the Spanish weekday name for an ISO date string "YYYY-MM-DD". */
function weekdayES(iso: string): string {
  // Parse as local noon to avoid any UTC offset shifting the date
  const [year, month, day] = iso.split('-').map(Number)
  const date = new Date(year, month - 1, day, 12, 0, 0)
  const days = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
  return days[date.getDay()]
}

/** Returns the Spanish month name (lowercase) for an ISO date string "YYYY-MM-DD". */
function monthNameES(iso: string): string {
  const month = parseInt(iso.split('-')[1], 10)
  const months = [
    'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
  ]
  return months[month - 1]
}

/** Returns just the day-of-month number (no leading zero) from an ISO date string. */
function dayNumber(iso: string): string {
  return String(parseInt(iso.split('-')[2], 10))
}

/** Returns the 4-digit year from an ISO date string. */
function isoYear(iso: string): string {
  return iso.split('-')[0]
}

// ---------------------------------------------------------------------------
// Shield icon
// ---------------------------------------------------------------------------

function ShieldIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ width: 15, height: 15 }}
      aria-hidden="true"
    >
      <path d="M12 2l8 4v6c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  )
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function ReservaForm({
  programaSlug,
  programaNombre,
  precio,
  grupoMax = 10,
  hasAsado = false,
}: ReservaFormProps) {
  const uid = useId()
  const id = (name: string) => `${uid}-${name}`

  // Availability loading
  const [fechas, setFechas] = useState<FechaDisponible[]>([])
  const [fechasLoading, setFechasLoading] = useState(true)
  const [fechasError, setFechasError] = useState<string | null>(null)

  // Form fields — SOLO datos de la experiencia. Los datos del titular se piden
  // una sola vez en el paso "Mis datos" (checkout), no aquí.
  const [selectedFechaId, setSelectedFechaId] = useState<string>('')
  // Mínimo 1 participante (sin validación de rango que bloquee).
  const [personas, setPersonas] = useState(1)
  const [asado, setAsado] = useState(false)
  const [mensaje, setMensaje] = useState('')

  // Al elegir una fecha, desplaza la página hasta el panel "Participantes".
  const participantesRef = useRef<HTMLElement>(null)
  function selectFecha(fid: string) {
    setSelectedFechaId((prev) => {
      const next = prev === fid ? '' : fid
      if (next) {
        setTimeout(() => {
          participantesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }, 80)
      }
      return next
    })
  }

  // Validation errors
  const [errors, setErrors] = useState<Record<string, string>>({})

  // Submit state
  const [formState, setFormState] = useState<FormState>('idle')
  const [submitError, setSubmitError] = useState<string | null>(null)

  // GA4: view_item fires when the form mounts (user is viewing this program's reservation form)
  useEffect(() => {
    track('view_item', { item_name: programaNombre })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Fetch available dates on mount
  useEffect(() => {
    let cancelled = false

    async function fetchFechas() {
      setFechasLoading(true)
      setFechasError(null)
      try {
        const res = await fetch(`/api/fechas?slug=${encodeURIComponent(programaSlug)}`)
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = (await res.json()) as FechasResponse
        if (!cancelled) {
          setFechas(data.fechas ?? [])
        }
      } catch {
        if (!cancelled) {
          setFechasError('No se pudieron cargar las fechas disponibles.')
        }
      } finally {
        if (!cancelled) setFechasLoading(false)
      }
    }

    void fetchFechas()
    return () => { cancelled = true }
  }, [programaSlug])

  const selectedFecha = fechas.find((f) => f.id === selectedFechaId)
  const turno = selectedFecha?.turno ?? ''

  function validate(): boolean {
    const next: Record<string, string> = {}
    // Sin validación de rango de participantes (mínimo 1, sin bloqueo por máximo).
    if (!selectedFecha) next.fecha = 'Selecciona una fecha disponible'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!validate()) return
    if (!selectedFecha) return

    setFormState('loading')
    setSubmitError(null)

    const payload: Record<string, unknown> = {
      programaSlug,
      personas,
      programaFechaId: selectedFecha.id,
      fecha: selectedFecha.fecha,
      turno: selectedFecha.turno,
      mensaje: mensaje.trim(),
    }
    if (hasAsado) payload.asado = asado

    try {
      const res = await fetch('/api/cart/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = (await res.json()) as { success: boolean; error?: string; cartId?: string }
      if (data.success && data.cartId) {
        track('add_to_cart', { item_name: programaNombre, quantity: personas })
        setFormState('redirecting')
        window.location.href = '/reservar/carro'
      } else {
        setFormState('error')
        setSubmitError(data.error ?? 'No se pudo agregar al carro.')
      }
    } catch {
      setFormState('error')
      setSubmitError('Error de conexión. Intenta de nuevo.')
    }
  }

  // ── Redirecting state ───────────────────────────────────────────────────
  if (formState === 'redirecting') {
    return (
      <div className="rv-panel rv-flow" role="status" aria-live="polite">
        <p className="text-xs font-semibold uppercase tracking-widest text-[var(--rv-terra)] mb-3">
          Experiencia agregada
        </p>
        <h3 className="font-display text-xl font-bold text-[var(--rv-forest)] mb-2">
          Te llevamos a tu reserva…
        </h3>
        <p className="text-sm text-[var(--rv-muted)] leading-relaxed">
          Agregamos esta experiencia a tu carro. Si no te redirige automáticamente,{' '}
          <Link href="/reservar/carro" className="text-[var(--rv-terra)] underline">
            abre tu carro aquí
          </Link>
          .
        </p>
      </div>
    )
  }

  const grouped = groupByMonth(fechas)
  const hasAvailability = fechas.length > 0

  // ── Layout: panels stacked vertically + inline summary ──────────────────
  return (
    <form onSubmit={handleSubmit} noValidate className="rv-flow space-y-0">

      {/* ── Panel: Selecciona tu fecha ──────────────────────────────────── */}
      <section className="rv-panel mb-4" aria-labelledby={id('fecha-heading')}>
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 id={id('fecha-heading')} className="font-display text-[1.5rem] font-bold text-[var(--rv-forest)]">
            Selecciona tu fecha
          </h2>
        </div>

        {fechasLoading && (
          <div className="flex items-center gap-3 py-4">
            <span className="h-4 w-4 rounded-full border-2 border-[var(--rv-leaf)]/30 border-t-[var(--rv-terra)] animate-spin" />
            <span className="text-sm text-[var(--rv-muted)]">Cargando disponibilidad…</span>
          </div>
        )}

        {!fechasLoading && fechasError && (
          <div className="rv-notice rv-notice--error" role="alert">
            <span>{fechasError}</span>
            <span>
              {' '}Escríbenos a{' '}
              <a href="mailto:reservas@loshuapes.cl" className="underline">
                reservas@loshuapes.cl
              </a>
              {' '}o{' '}
              <a href="https://wa.me/56997305358" target="_blank" rel="noopener noreferrer" className="underline">
                WhatsApp
              </a>
              .
            </span>
          </div>
        )}

        {!fechasLoading && !fechasError && !hasAvailability && (
          <div className="rv-notice">
            <span>
              No hay fechas disponibles publicadas en este momento. Escríbenos:{' '}
              <a href="mailto:reservas@loshuapes.cl" className="underline text-[var(--rv-terra)]">
                reservas@loshuapes.cl
              </a>
              {' '}o{' '}
              <a href="https://wa.me/56997305358" target="_blank" rel="noopener noreferrer" className="underline text-[var(--rv-terra)]">
                WhatsApp
              </a>
              .
            </span>
          </div>
        )}

        {!fechasLoading && !fechasError && hasAvailability && (
          <div className="space-y-5">
            {Array.from(grouped.entries()).map(([ym, items]) => {
              // Detect year boundary: show year on cards whose year differs from
              // the month-group label year (edge case: group spans Dec→Jan).
              const groupYear = ym.split('-')[0]
              return (
                <div key={ym}>
                  <p className="text-xs font-semibold uppercase tracking-widest text-[var(--rv-muted)] mb-3">
                    {monthLabel(ym)}
                  </p>
                  <div className="rv-date-grid">
                    {items.map((f) => {
                      const isSelected = selectedFechaId === f.id
                      const weekday = weekdayES(f.fecha)
                      const day = dayNumber(f.fecha)
                      const month = monthNameES(f.fecha)
                      const year = isoYear(f.fecha)
                      const turnoLabel = TURNO_LABEL[f.turno] ?? f.turno
                      const cupos = f.cuposDisponibles
                      const accessibleName = `${weekday} ${day} de ${month}${year !== groupYear ? ` de ${year}` : ''}, ${turnoLabel}, ${cupos} cupo${cupos !== 1 ? 's' : ''}`

                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => selectFecha(f.id)}
                          className={cn('rv-date-card', isSelected && 'rv-date-card--selected')}
                          aria-pressed={isSelected}
                          aria-label={accessibleName}
                        >
                          {/* Top bar: weekday + decorative rings */}
                          <span className="rv-date-card__header" aria-hidden="true">
                            {/* Faux binder rings — purely decorative */}
                            <span className="rv-date-card__rings" aria-hidden="true">
                              <span className="rv-date-card__ring" />
                              <span className="rv-date-card__ring" />
                            </span>
                            <span className="rv-date-card__weekday">{weekday}</span>
                          </span>

                          {/* Body: big day number + "de mes" */}
                          <span className="rv-date-card__body" aria-hidden="true">
                            <span className="rv-date-card__day">{day}</span>
                            <span className="rv-date-card__month">
                              de {month}
                              {year !== groupYear && (
                                <span className="rv-date-card__year">{year}</span>
                              )}
                            </span>
                          </span>

                          {/* Footer pill: turno + cupos */}
                          <span className="rv-date-card__footer" aria-hidden="true">
                            <span className="rv-date-card__turno">{turnoLabel}</span>
                            <span className="rv-date-card__cupos">
                              {cupos} cupo{cupos !== 1 ? 's' : ''}
                            </span>
                          </span>

                          {/* Selected checkmark overlay */}
                          {isSelected && (
                            <span className="rv-date-card__check" aria-hidden="true">
                              <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" width={12} height={12}>
                                <path d="M2 6.5l3 3 5-5" />
                              </svg>
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })}

            {selectedFecha && (
              <div className="rv-notice">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="w-[19px] h-[19px] flex-none mt-0.5" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-8h.01" />
                </svg>
                <span>
                  <strong>{formatFecha(selectedFecha.fecha)}</strong>
                  {' '}·{' '}{TURNO_LABEL[selectedFecha.turno] ?? selectedFecha.turno}
                  {' '}·{' '}{selectedFecha.cuposDisponibles} cupo{selectedFecha.cuposDisponibles !== 1 ? 's' : ''} disponible{selectedFecha.cuposDisponibles !== 1 ? 's' : ''}
                </span>
              </div>
            )}
          </div>
        )}

        {errors.fecha && (
          <span role="alert" className="mt-3 block text-xs text-[#963a31]">
            {errors.fecha}
          </span>
        )}
      </section>

      {/* ── Panel: Participantes ────────────────────────────────────────── */}
      <section ref={participantesRef} className="rv-panel mb-4 scroll-mt-24" aria-labelledby={id('participantes-heading')}>
        <div className="flex items-center justify-between gap-4 mb-1">
          <div>
            <h2 id={id('participantes-heading')} className="font-display text-[1.5rem] font-bold text-[var(--rv-forest)]">
              Participantes
            </h2>
            <p className="text-sm text-[var(--rv-muted)] mt-1">
              Mínimo 1 · máximo {grupoMax} personas
            </p>
          </div>

          <div className="rv-counter" role="group" aria-labelledby={id('participantes-heading')}>
            <button
              type="button"
              className="rv-counter-btn"
              onClick={() => setPersonas((prev) => Math.max(1, prev - 1))}
              disabled={personas <= 1}
              aria-label="Disminuir número de participantes"
            >
              −
            </button>
            <output
              id={id('personas-output')}
              aria-live="polite"
              className="rv-counter-output"
            >
              {personas}
            </output>
            <button
              type="button"
              className="rv-counter-btn"
              onClick={() => setPersonas((prev) => Math.min(grupoMax, prev + 1))}
              disabled={personas >= grupoMax}
              aria-label="Aumentar número de participantes"
            >
              +
            </button>
          </div>
        </div>
      </section>

      {/* ── Panel: Complementa tu aventura (add-ons) ───────────────────── */}
      {hasAsado && (
        <section className="rv-panel mb-4" aria-labelledby={id('addons-heading')}>
          <h2 id={id('addons-heading')} className="font-display text-[1.5rem] font-bold text-[var(--rv-forest)] mb-4">
            Complementa tu aventura
          </h2>

          <label className="rv-addon" htmlFor={id('asado')}>
            <div className="rv-addon__copy">
              <b>Asado acampado adicional</b>
              <p>Comparte gastronomía de campo al aire libre junto al río.</p>
              <strong className="text-sm text-[var(--rv-terra)]">+ $40.000 / persona</strong>
            </div>
            <input
              id={id('asado')}
              type="checkbox"
              checked={asado}
              onChange={(e) => setAsado(e.target.checked)}
            />
          </label>
        </section>
      )}

      {/* ── Mensaje opcional ───────────────────────────────────────────── */}
      <section className="rv-panel mb-4">
        <div className="rv-field">
          <label htmlFor={id('mensaje')} className="text-sm font-semibold text-[var(--rv-text)]">
            Observaciones <span className="font-normal text-[var(--rv-muted)]">(opcional)</span>
          </label>
          <textarea
            id={id('mensaje')}
            rows={3}
            value={mensaje}
            onChange={(e) => setMensaje(e.target.value)}
            placeholder="Edades de los participantes, requerimientos especiales…"
            className="rv-input"
          />
        </div>
      </section>

      {/* ── Submit error ────────────────────────────────────────────────── */}
      {submitError && (
        <div role="alert" className="rv-notice rv-notice--error mb-4">
          {submitError}
        </div>
      )}

      {/* ── Submit button ───────────────────────────────────────────────── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <button
          type="submit"
          disabled={formState === 'loading'}
          className={cn('rv-btn', !selectedFecha && 'opacity-45 pointer-events-none')}
        >
          {formState === 'loading' && (
            <span
              className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin"
              aria-hidden="true"
            />
          )}
          {formState === 'loading' ? 'Agregando…' : 'Agregar a mi reserva'}
        </button>

        <span className="text-xs text-[var(--rv-muted)]">
          {precio} / persona
        </span>
      </div>

      {!selectedFecha && !fechasLoading && hasAvailability && (
        <p className="mt-2 text-xs text-[var(--rv-muted)]">
          Selecciona una fecha para continuar.
        </p>
      )}

      <div className="rv-secure mt-4">
        <ShieldIcon />
        Sin cobros hasta confirmar
      </div>

      {/* Hidden turno for accessibility/screen-reader */}
      {turno && <input type="hidden" name="turno" value={turno} />}
    </form>
  )
}
