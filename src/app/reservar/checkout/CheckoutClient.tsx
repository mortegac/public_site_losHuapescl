'use client'

/**
 * CheckoutClient — guest checkout form (Paso 3 — Mis datos).
 *
 * Visual design matches the demo's checkout view (.panel + .form-grid).
 * Uses rv-* CSS classes (reservation-flow scoped) from globals.css.
 *
 * Backend contract (unchanged):
 *   POST /api/order with { cartId, nombre, apellidos, email, telefono,
 *                          prefijo, termsVersion }
 *   On success → redirect to /reservar/confirmacion?order=<publicCode>
 *
 * Personal data collected here, NOT in ReservaForm.
 * Terms checkbox kept. Placeholders kept for E2E tests:
 *   "Tu nombre", "Tus apellidos", "tu@correo.cl", "9 1234 5678"
 * Submit button text: "Confirmar reserva"
 */

import { useState, useId, useEffect } from 'react'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { formatCLP, formatFechaES, TURNO_LABEL } from '@/lib/format'
import { track } from '@/lib/ga'
import type { CartSummary } from '../carro/CarroClient'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface OrderResponse {
  success: boolean
  orderId?: string
  publicCode?: string
  error?: string
}

type FormState = 'idle' | 'loading' | 'error'

// ---------------------------------------------------------------------------
// Field helper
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
    <div className="rv-field">
      <label htmlFor={id}>
        {label}{' '}
        {required && (
          <span className="text-[var(--rv-terra)]" aria-hidden="true">*</span>
        )}
      </label>
      {children}
      {error && (
        <span
          id={`${id}-error`}
          role="alert"
          className="mt-1 block text-xs text-[#963a31]"
        >
          {error}
        </span>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Cart summary sidebar
// ---------------------------------------------------------------------------

function CartSummaryPanel({ summary }: { summary: CartSummary }) {
  return (
    <aside className="rv-panel rv-summary" aria-label="Resumen de tu reserva">
      <h2 className="font-display text-[1.55rem] font-bold text-[var(--rv-forest)] mb-4">
        Resumen de tu reserva
      </h2>

      <ul className="space-y-3 mb-4" aria-label="Líneas del carro">
        {summary.lines.map((line) => (
          <li
            key={line.id}
            className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--rv-line)] last:border-b-0 last:pb-0"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--rv-forest)] leading-snug">
                {line.programaNombre}
              </p>
              <p className="text-xs text-[var(--rv-muted)] mt-0.5">
                {formatFechaES(line.fecha)}
                {line.turno ? ` · ${TURNO_LABEL[line.turno] ?? line.turno}` : ''}
              </p>
              <p className="text-xs text-[var(--rv-muted)]">
                {line.personas} pers. · {formatCLP(line.unitPriceCLP)} c/u
              </p>
            </div>
            <span className="text-sm font-semibold text-[var(--rv-forest)] shrink-0">
              {formatCLP(line.subtotalCLP)}
            </span>
          </li>
        ))}
      </ul>

      <div className="rv-divider" />

      <div className="rv-line">
        <span>Subtotal</span>
        <strong>{formatCLP(summary.subtotalCLP)}</strong>
      </div>

      <div className="rv-total">
        <span>Total</span>
        <strong>{formatCLP(summary.totalCLP)}</strong>
      </div>
      <p className="text-xs text-[var(--rv-muted)] mt-1 mb-4">Precio en pesos chilenos (CLP)</p>

      <Link
        href="/reservar/carro"
        aria-label="Editar carro de reserva"
        className="block w-full text-center text-xs text-[var(--rv-muted)] hover:text-[var(--rv-forest)] underline underline-offset-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rv-terra)] focus-visible:ring-offset-1"
      >
        Editar carro
      </Link>

      <div className="rv-secure mt-3">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" style={{ width: 15, height: 15 }} aria-hidden="true">
          <path d="M12 2l8 4v6c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6z"/>
          <path d="m9 12 2 2 4-4"/>
        </svg>
        No se solicitan datos de tarjeta
      </div>
    </aside>
  )
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

interface CheckoutClientProps {
  summary: CartSummary
  cartId: string
  termsVersion: string
}

export function CheckoutClient({ summary, cartId, termsVersion }: CheckoutClientProps) {
  const uid = useId()
  const id = (name: string) => `${uid}-${name}`

  // GA4: fire begin_checkout once on mount
  useEffect(() => {
    track('begin_checkout', {
      value: summary.totalCLP,
      currency: 'CLP',
      items: summary.lines.map((l) => ({
        item_name: l.programaNombre,
        quantity: l.personas,
        price: l.unitPriceCLP,
      })),
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Form fields
  const [nombre, setNombre] = useState('')
  const [apellidos, setApellidos] = useState('')
  const [email, setEmail] = useState('')
  const [prefijo, setPrefijo] = useState('+56')
  const [telefono, setTelefono] = useState('')
  const [observaciones, setObservaciones] = useState('')
  const [termsAccepted, setTermsAccepted] = useState(false)

  // Form state
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formState, setFormState] = useState<FormState>('idle')
  const [submitError, setSubmitError] = useState<string | null>(null)

  // ---------------------------------------------------------------------------
  // Validation
  // ---------------------------------------------------------------------------

  function validate(): boolean {
    const next: Record<string, string> = {}

    if (!nombre.trim()) next.nombre = 'Ingresa tu nombre'
    if (!apellidos.trim()) next.apellidos = 'Ingresa tus apellidos'
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = 'Ingresa un correo electrónico válido'
    }
    if (!telefono.trim()) next.telefono = 'Ingresa tu teléfono o WhatsApp'
    if (!termsAccepted) next.terms = 'Debes aceptar los términos para continuar'

    setErrors(next)
    return Object.keys(next).length === 0
  }

  // ---------------------------------------------------------------------------
  // Submit — backend contract unchanged
  // ---------------------------------------------------------------------------

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!validate()) return

    setFormState('loading')
    setSubmitError(null)

    const payload = {
      cartId,
      nombre: nombre.trim(),
      apellidos: apellidos.trim(),
      email: email.trim(),
      prefijo: prefijo.trim(),
      telefono: telefono.trim(),
      observaciones: observaciones.trim(),
      termsVersion,
      termsAcceptedAt: new Date().toISOString(),
    }

    try {
      const res = await fetch('/api/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = (await res.json()) as OrderResponse

      if (data.success && data.publicCode) {
        const code = data.publicCode
        // Si MercadoPago está habilitado, iniciamos el pago y redirigimos a la
        // pasarela. Si falla el inicio o no está habilitado, caemos al flujo
        // "pendiente de pago" (página de confirmación).
        if (process.env.NEXT_PUBLIC_MP_ENABLED === 'true') {
          try {
            const payRes = await fetch('/api/mercadopago/start', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ publicCode: code, email: email.trim() }),
            })
            const payData = (await payRes.json()) as { success: boolean; initPoint?: string }
            if (payData.success && payData.initPoint) {
              window.location.href = payData.initPoint
              return
            }
          } catch {
            // cae al flujo de confirmación pendiente
          }
        }
        window.location.href = `/reservar/confirmacion?order=${encodeURIComponent(code)}`
        return
      }

      setFormState('error')
      setSubmitError(data.error ?? 'No se pudo procesar la reserva. Intenta de nuevo.')
    } catch {
      setFormState('error')
      setSubmitError('Error de conexión. Verifica tu internet e intenta de nuevo.')
    }
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div className="rv-two-col">
      {/* ── Form ── */}
      <div>
        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-4"
          aria-label="Formulario de datos del titular de la reserva"
        >
          {/* Titular panel */}
          <section className="rv-panel" aria-labelledby="datos-heading">
            <div className="flex items-center justify-between gap-3 mb-5">
              <h2
                id="datos-heading"
                className="font-display text-[1.5rem] font-bold text-[var(--rv-forest)]"
              >
                Titular de la reserva
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                  className="rv-input"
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
                  className="rv-input"
                />
              </Field>

              <div className="sm:col-span-2">
                <Field
                  id={id('email')}
                  label="Correo electrónico"
                  required
                  error={errors.email}
                >
                  <input
                    id={id('email')}
                    type="email"
                    autoComplete="email"
                    aria-required="true"
                    aria-describedby={errors.email ? `${id('email')}-error` : undefined}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tu@correo.cl"
                    className="rv-input"
                  />
                </Field>
              </div>

              <div className={cn('grid gap-3', 'sm:col-span-2 grid-cols-[100px_1fr]')}>
                <Field id={id('prefijo')} label="Prefijo">
                  <select
                    id={id('prefijo')}
                    value={prefijo}
                    onChange={(e) => setPrefijo(e.target.value)}
                    className="rv-input"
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

                <Field
                  id={id('telefono')}
                  label="Teléfono / WhatsApp"
                  required
                  error={errors.telefono}
                >
                  <input
                    id={id('telefono')}
                    type="tel"
                    autoComplete="tel"
                    aria-required="true"
                    aria-describedby={
                      errors.telefono ? `${id('telefono')}-error` : undefined
                    }
                    value={telefono}
                    onChange={(e) => setTelefono(e.target.value)}
                    placeholder="9 1234 5678"
                    className="rv-input"
                  />
                </Field>
              </div>

              <div className="sm:col-span-2">
                <Field id={id('observaciones')} label="Observaciones (opcional)">
                  <textarea
                    id={id('observaciones')}
                    rows={4}
                    value={observaciones}
                    onChange={(e) => setObservaciones(e.target.value)}
                    placeholder="Edades de los participantes, necesidades especiales, preguntas…"
                    className="rv-input"
                    style={{ resize: 'none' }}
                  />
                </Field>
              </div>
            </div>
          </section>

          {/* Terms panel */}
          <section className="rv-panel" aria-labelledby="terms-heading">
            <h2
              id="terms-heading"
              className="font-display text-[1.3rem] font-bold text-[var(--rv-forest)] mb-4"
            >
              Términos y condiciones
            </h2>

            <label className="rv-checkbox-row cursor-pointer">
              <input
                id={id('terms')}
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                aria-required="true"
                aria-describedby={errors.terms ? `${id('terms')}-error` : undefined}
              />
              <span className="text-sm text-[var(--rv-text)]/80 leading-relaxed">
                He leído y acepto los{' '}
                <Link
                  href="/terminos"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--rv-terra)] underline hover:text-[var(--rv-terra-dk)] transition-colors"
                >
                  términos y condiciones
                </Link>{' '}
                y la{' '}
                <Link
                  href="/privacidad"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--rv-terra)] underline hover:text-[var(--rv-terra-dk)] transition-colors"
                >
                  política de privacidad
                </Link>{' '}
                del Fundo Los Huapes.{' '}
                <span className="text-[var(--rv-terra)]" aria-hidden="true">*</span>
              </span>
            </label>
            {errors.terms && (
              <span
                id={`${id('terms')}-error`}
                role="alert"
                className="mt-2 block text-xs text-[#963a31]"
              >
                {errors.terms}
              </span>
            )}

            {/* Payment note */}
            <div className="rv-notice mt-4">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="w-[19px] h-[19px] flex-none mt-0.5" aria-hidden="true">
                <circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>
              </svg>
              <span className="text-sm leading-relaxed">
                Al confirmar tu reserva quedarás en lista de espera. Te contactaremos
                dentro de las próximas 24 horas para coordinar el pago y confirmar tu
                cupo definitivamente.
              </span>
            </div>
          </section>

          {/* Submit error */}
          {submitError && (
            <div
              role="alert"
              className="rv-notice rv-notice--error"
            >
              {submitError}
            </div>
          )}

          {/* Actions row */}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <a
              href="/reservar/carro"
              className="text-sm text-[var(--rv-leaf)] underline underline-offset-2 hover:text-[var(--rv-forest)] transition-colors text-center"
            >
              Editar mi reserva
            </a>
            <button
              type="submit"
              disabled={formState === 'loading'}
              className={cn(
                'rv-btn flex-1 sm:flex-none sm:min-w-[200px]',
                formState === 'loading' && 'opacity-45 pointer-events-none'
              )}
            >
              {formState === 'loading' && (
                <span
                  className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin"
                  aria-hidden="true"
                />
              )}
              {formState === 'loading' ? 'Procesando…' : 'Confirmar reserva'}
            </button>
          </div>
        </form>
      </div>

      {/* ── Summary sidebar ── */}
      <CartSummaryPanel summary={summary} />
    </div>
  )
}
