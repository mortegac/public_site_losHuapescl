'use client'

import { useEffect, useState, useId } from 'react'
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

// ---------------------------------------------------------------------------
// Field components
// ---------------------------------------------------------------------------

interface FieldProps {
  id: string
  label: string
  required?: boolean
  error?: string
  children: React.ReactNode
}

function Field({ id, label, required, error, children }: FieldProps) {
  return (
    <div>
      <label htmlFor={id} className="block font-ui text-sm font-medium text-forest mb-2">
        {label} {required && <span className="text-ember" aria-hidden="true">*</span>}
      </label>
      {children}
      {error && (
        <span id={`${id}-error`} role="alert" className="mt-1 block font-ui text-xs text-ember">
          {error}
        </span>
      )}
    </div>
  )
}

const inputClass =
  'w-full border border-forest/20 bg-white px-4 py-3 font-body text-dark placeholder-muted/60 focus:border-ember focus:outline-none focus:ring-1 focus:ring-ember transition-colors duration-200 text-sm'

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function ReservaForm({
  programaSlug,
  programaNombre,
  precio,
  grupoMin = 5,
  grupoMax = 10,
  hasAsado = false,
}: ReservaFormProps) {
  const uid = useId()
  const id = (name: string) => `${uid}-${name}`

  // Availability loading
  const [fechas, setFechas] = useState<FechaDisponible[]>([])
  const [fechasLoading, setFechasLoading] = useState(true)
  const [fechasError, setFechasError] = useState<string | null>(null)

  // Form fields
  const [selectedFechaId, setSelectedFechaId] = useState<string>('')
  const [nombre, setNombre] = useState('')
  const [apellidos, setApellidos] = useState('')
  const [email, setEmail] = useState('')
  const [prefijo, setPrefijo] = useState('+56')
  const [telefono, setTelefono] = useState('')
  const [personas, setPersonas] = useState(grupoMin)
  const [asado, setAsado] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [consent, setConsent] = useState(false)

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

  // Auto-fill turno from selected fecha
  const turno = selectedFecha?.turno ?? ''

  function validate(): boolean {
    const next: Record<string, string> = {}
    if (!nombre.trim()) next.nombre = 'Ingresa tu nombre'
    if (!apellidos.trim()) next.apellidos = 'Ingresa tus apellidos'
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      next.email = 'Ingresa un correo válido'
    if (!telefono.trim()) next.telefono = 'Ingresa tu teléfono'
    if (personas < grupoMin || personas > grupoMax)
      next.personas = `El grupo debe ser entre ${grupoMin} y ${grupoMax} personas`
    if (!consent) next.consent = 'Debes aceptar la política de privacidad'
    // Para agregar al carro se requiere una fecha disponible seleccionada.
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
      nombre: nombre.trim(),
      apellidos: apellidos.trim(),
      email: email.trim(),
      prefijo: prefijo.trim(),
      telefono: telefono.trim(),
      personas,
      programaFechaId: selectedFecha.id,
      fecha: selectedFecha.fecha,
      turno: selectedFecha.turno,
      mensaje: mensaje.trim(),
      consent: true,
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
        // GA4: add_to_cart al agregar la experiencia al carro.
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

  // ── Redirecting to cart ───────────────────────────────────────────────────
  if (formState === 'redirecting') {
    return (
      <div className="bg-forest text-cream p-8" role="status" aria-live="polite">
        <p className="font-ui text-xs tracking-widest uppercase text-ember mb-4">
          Experiencia agregada
        </p>
        <h3 className="font-display text-2xl font-bold mb-3">
          Te llevamos a tu reserva…
        </h3>
        <p className="font-body text-cream/80 leading-relaxed">
          Agregamos esta experiencia a tu carro. Si no te redirige automáticamente,{' '}
          <Link href="/reservar/carro" className="text-ember underline">
            abre tu carro aquí
          </Link>
          .
        </p>
      </div>
    )
  }

  // ── Availability section ──────────────────────────────────────────────────
  const grouped = groupByMonth(fechas)
  const hasAvailability = fechas.length > 0

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-8">
      {/* ── Date picker ── */}
      <div>
        <p className="font-ui text-xs tracking-widest uppercase text-ember mb-4">
          Fechas disponibles
        </p>

        {fechasLoading && (
          <div className="flex items-center gap-3 py-4">
            <span className="h-4 w-4 rounded-full border-2 border-forest/30 border-t-ember animate-spin" />
            <span className="font-body text-sm text-muted">Cargando disponibilidad…</span>
          </div>
        )}

        {!fechasLoading && fechasError && (
          <div className="bg-ember/10 border-l-2 border-ember px-4 py-3">
            <p className="font-body text-sm text-dark/80">{fechasError}</p>
            <p className="font-body text-sm text-dark/60 mt-1">
              Puedes escribirnos a{' '}
              <a href="mailto:reservas@loshuapes.cl" className="text-ember underline">
                reservas@loshuapes.cl
              </a>{' '}
              o por{' '}
              <a
                href="https://wa.me/56997305358"
                target="_blank"
                rel="noopener noreferrer"
                className="text-ember underline"
              >
                WhatsApp
              </a>
              .
            </p>
          </div>
        )}

        {!fechasLoading && !fechasError && !hasAvailability && (
          <div className="bg-forest/5 border-l-2 border-forest/20 px-4 py-4">
            <p className="font-body text-sm text-dark/80 mb-2">
              No hay fechas disponibles publicadas para este programa en este momento.
            </p>
            <p className="font-body text-sm text-dark/60">
              Escríbenos directamente:{' '}
              <a href="mailto:reservas@loshuapes.cl" className="text-ember underline">
                reservas@loshuapes.cl
              </a>{' '}
              o por{' '}
              <a
                href="https://wa.me/56997305358"
                target="_blank"
                rel="noopener noreferrer"
                className="text-ember underline"
              >
                WhatsApp
              </a>
              .
            </p>
          </div>
        )}

        {!fechasLoading && !fechasError && hasAvailability && (
          <div className="space-y-5">
            {Array.from(grouped.entries()).map(([ym, items]) => (
              <div key={ym}>
                <p className="font-ui text-xs font-semibold tracking-widest uppercase text-muted mb-3">
                  {monthLabel(ym)}
                </p>
                <div className="flex flex-wrap gap-2">
                  {items.map((f) => {
                    const isSelected = selectedFechaId === f.id
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() =>
                          setSelectedFechaId((prev) => (prev === f.id ? '' : f.id))
                        }
                        className={cn(
                          'flex flex-col items-start gap-0.5 px-4 py-3 border text-left transition-colors duration-150',
                          isSelected
                            ? 'border-ember bg-ember text-cream'
                            : 'border-forest/20 bg-white text-dark hover:border-ember/60 hover:bg-ember/5'
                        )}
                        aria-pressed={isSelected}
                      >
                        <span className="font-ui text-xs font-semibold leading-none">
                          {formatFecha(f.fecha)}
                        </span>
                        <span
                          className={cn(
                            'font-ui text-[11px] leading-none',
                            isSelected ? 'text-cream/80' : 'text-muted'
                          )}
                        >
                          {TURNO_LABEL[f.turno] ?? f.turno} · {f.cuposDisponibles} cupo
                          {f.cuposDisponibles !== 1 ? 's' : ''}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}

            {selectedFecha && (
              <div className="flex items-center gap-2 font-ui text-xs text-forest/80">
                <span className="h-2 w-2 rounded-full bg-ember flex-shrink-0" aria-hidden="true" />
                Fecha seleccionada:{' '}
                <strong>{formatFecha(selectedFecha.fecha)}</strong> —{' '}
                {TURNO_LABEL[selectedFecha.turno] ?? selectedFecha.turno}
              </div>
            )}
          </div>
        )}

        {errors.fecha && (
          <span role="alert" className="mt-3 block font-ui text-xs text-ember">
            {errors.fecha}
          </span>
        )}
      </div>

      {/* ── Personal data ── */}
      <div className="space-y-5">
        <p className="font-ui text-xs tracking-widest uppercase text-ember">
          Tus datos
        </p>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field id={id('nombre')} label="Nombre" required error={errors.nombre}>
            <input
              id={id('nombre')}
              type="text"
              autoComplete="given-name"
              aria-required="true"
              aria-describedby={errors.nombre ? `${id('nombre')}-error` : undefined}
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Tu nombre"
              className={inputClass}
            />
          </Field>

          <Field id={id('apellidos')} label="Apellidos" required error={errors.apellidos}>
            <input
              id={id('apellidos')}
              type="text"
              autoComplete="family-name"
              aria-required="true"
              aria-describedby={errors.apellidos ? `${id('apellidos')}-error` : undefined}
              value={apellidos}
              onChange={(e) => setApellidos(e.target.value)}
              placeholder="Tus apellidos"
              className={inputClass}
            />
          </Field>
        </div>

        <Field id={id('email')} label="Correo electrónico" required error={errors.email}>
          <input
            id={id('email')}
            type="email"
            autoComplete="email"
            aria-required="true"
            aria-describedby={errors.email ? `${id('email')}-error` : undefined}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="tu@email.com"
            className={inputClass}
          />
        </Field>

        <div className="grid grid-cols-[100px_1fr] gap-3">
          <Field id={id('prefijo')} label="Prefijo">
            <select
              id={id('prefijo')}
              value={prefijo}
              onChange={(e) => setPrefijo(e.target.value)}
              className={inputClass}
            >
              <option value="+56">+56 🇨🇱</option>
              <option value="+54">+54 🇦🇷</option>
              <option value="+51">+51 🇵🇪</option>
              <option value="+57">+57 🇨🇴</option>
              <option value="+1">+1 🇺🇸</option>
              <option value="+34">+34 🇪🇸</option>
              <option value="+55">+55 🇧🇷</option>
            </select>
          </Field>

          <Field id={id('telefono')} label="Teléfono / WhatsApp" required error={errors.telefono}>
            <input
              id={id('telefono')}
              type="tel"
              autoComplete="tel"
              aria-required="true"
              aria-describedby={errors.telefono ? `${id('telefono')}-error` : undefined}
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              placeholder="9 1234 5678"
              className={inputClass}
            />
          </Field>
        </div>
      </div>

      {/* ── Program details ── */}
      <div className="space-y-5">
        <p className="font-ui text-xs tracking-widest uppercase text-ember">
          Detalles del programa
        </p>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field id={id('personas')} label="Número de personas" required error={errors.personas}>
            <input
              id={id('personas')}
              type="number"
              min={grupoMin}
              max={grupoMax}
              aria-required="true"
              aria-describedby={errors.personas ? `${id('personas')}-error` : undefined}
              value={personas}
              onChange={(e) => setPersonas(Number(e.target.value))}
              className={inputClass}
            />
            <span className="mt-1 block font-ui text-xs text-muted">
              Grupos de {grupoMin} a {grupoMax} personas
            </span>
          </Field>

          {turno && (
            <div>
              <span className="block font-ui text-sm font-medium text-forest mb-2">
                Turno
              </span>
              <div className="flex items-center gap-2 border border-forest/20 bg-white px-4 py-3">
                <span className="h-2 w-2 rounded-full bg-ember flex-shrink-0" aria-hidden="true" />
                <span className="font-body text-sm text-dark">
                  {TURNO_LABEL[turno] ?? turno}
                </span>
              </div>
              <input type="hidden" name="turno" value={turno} />
            </div>
          )}
        </div>

        {hasAsado && (
          <div className="border border-forest/15 bg-cream/60 px-5 py-4">
            <label
              htmlFor={id('asado')}
              className="flex items-start gap-3 cursor-pointer"
            >
              <input
                id={id('asado')}
                type="checkbox"
                checked={asado}
                onChange={(e) => setAsado(e.target.checked)}
                className="mt-0.5 accent-ember h-4 w-4 flex-shrink-0"
              />
              <span className="font-ui text-sm font-semibold text-forest leading-snug">
                Agregar asado acampado{' '}
                <span className="font-normal text-ember">(+$40.000 por persona)</span>
              </span>
            </label>
            <p className="mt-2 ml-7 font-body text-xs text-muted leading-relaxed">
              Cordero y estomaguillo al palo, preparado por De la Hoguera junto al río.
              El asado se cobra junto al total de tu reserva.
            </p>
          </div>
        )}

        <Field id={id('mensaje')} label="Mensaje (opcional)">
          <textarea
            id={id('mensaje')}
            rows={4}
            value={mensaje}
            onChange={(e) => setMensaje(e.target.value)}
            placeholder="Edades de los participantes, requerimientos especiales…"
            className={cn(inputClass, 'resize-none')}
          />
        </Field>
      </div>

      {/* ── Consent ── */}
      <div>
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            id={id('consent')}
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            aria-required="true"
            aria-describedby={errors.consent ? `${id('consent')}-error` : undefined}
            className="mt-1 accent-ember h-4 w-4 flex-shrink-0"
          />
          <span className="font-body text-sm text-dark/70">
            He leído y acepto la{' '}
            <Link href="/privacidad" className="text-ember underline hover:text-ember/80">
              política de privacidad
            </Link>{' '}
            del Fundo Los Huapes.{' '}
            <span className="text-ember" aria-hidden="true">*</span>
          </span>
        </label>
        {errors.consent && (
          <span id={`${id('consent')}-error`} role="alert" className="mt-1 block font-ui text-xs text-ember">
            {errors.consent}
          </span>
        )}
      </div>

      {/* ── Submit ── */}
      {submitError && (
        <div role="alert" className="bg-ember/10 border-l-2 border-ember px-4 py-3">
          <p className="font-body text-sm text-dark/80">{submitError}</p>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <button
          type="submit"
          disabled={formState === 'loading'}
          className={cn(
            'inline-flex items-center justify-center gap-2 font-ui font-medium tracking-wide text-sm uppercase px-8 py-4 transition-colors duration-200',
            'bg-ember text-cream hover:bg-ember/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-2',
            'disabled:opacity-60 disabled:pointer-events-none'
          )}
        >
          {formState === 'loading' && (
            <span
              className="h-4 w-4 rounded-full border-2 border-cream/30 border-t-cream animate-spin"
              aria-hidden="true"
            />
          )}
          {formState === 'loading' ? 'Agregando…' : 'Agregar a mi reserva'}
        </button>

        <span className="font-ui text-xs text-muted">
          Precio referencial:{' '}
          <strong className="text-forest">{precio}</strong> / persona
        </span>
      </div>
    </form>
  )
}
