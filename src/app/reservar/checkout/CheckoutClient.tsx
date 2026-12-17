'use client'

/**
 * CheckoutClient — guest checkout form (Paso 3 — Mis datos).
 *
 * Collects: nombre, apellidos, email, prefijo, telefono, observaciones, terms.
 * On submit → POST /api/order → redirect to /reservar/confirmacion?order=<publicCode>.
 *
 * Cart summary is rendered server-side and passed as props to prevent
 * client-side price manipulation.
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
    <div>
      <label htmlFor={id} className="block font-ui text-sm font-medium text-forest mb-2">
        {label}{' '}
        {required && (
          <span className="text-ember" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {error && (
        <span
          id={`${id}-error`}
          role="alert"
          className="mt-1 block font-ui text-xs text-ember"
        >
          {error}
        </span>
      )}
    </div>
  )
}

const inputClass =
  'w-full border border-forest/20 bg-white px-4 py-3 font-body text-dark placeholder-muted/60 focus:border-ember focus:outline-none focus:ring-1 focus:ring-ember transition-colors duration-200 text-sm'

// ---------------------------------------------------------------------------
// Cart summary sidebar
// ---------------------------------------------------------------------------

function CartSummaryPanel({ summary }: { summary: CartSummary }) {
  return (
    <div className="bg-white border border-forest/10 p-6">
      <p className="font-ui text-xs tracking-widest uppercase text-ember mb-5">
        Resumen del carro
      </p>

      <ul className="space-y-4 mb-6" aria-label="Líneas del carro">
        {summary.lines.map((line) => (
          <li
            key={line.id}
            className="flex items-start justify-between gap-3 pb-4 border-b border-forest/8 last:border-b-0 last:pb-0"
          >
            <div className="min-w-0">
              <p className="font-ui text-sm font-semibold text-forest leading-snug">
                {line.programaNombre}
              </p>
              <p className="font-ui text-xs text-muted mt-0.5">
                {formatFechaES(line.fecha)}
                {line.turno ? ` · ${TURNO_LABEL[line.turno] ?? line.turno}` : ''}
              </p>
              <p className="font-ui text-xs text-muted">
                {line.personas} pers. · {formatCLP(line.unitPriceCLP)} c/u
              </p>
            </div>
            <span className="font-ui text-sm font-semibold text-forest shrink-0">
              {formatCLP(line.subtotalCLP)}
            </span>
          </li>
        ))}
      </ul>

      <div className="border-t border-forest/10 pt-4 space-y-2">
        <div className="flex justify-between font-ui text-xs text-muted">
          <span>Subtotal</span>
          <span>{formatCLP(summary.subtotalCLP)}</span>
        </div>
        <div className="flex justify-between font-ui text-base font-bold text-forest pt-1 border-t border-forest/10">
          <span>Total</span>
          <span className="font-display text-xl">{formatCLP(summary.totalCLP)}</span>
        </div>
      </div>

      <Link
        href="/reservar/carro"
        aria-label="Editar carro de reserva"
        className="mt-5 block w-full text-center font-ui text-xs text-muted hover:text-forest underline underline-offset-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-1"
      >
        Editar carro
      </Link>
    </div>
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
  // Submit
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
        // Redirect to confirmation page
        window.location.href = `/reservar/confirmacion?order=${encodeURIComponent(data.publicCode)}`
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
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_320px]">
      {/* ── Form ── */}
      <div>
        <form onSubmit={handleSubmit} noValidate className="space-y-8" aria-label="Formulario de datos del titular de la reserva">
          {/* Personal data section */}
          <section aria-labelledby="datos-heading">
            <p
              id="datos-heading"
              className="font-ui text-xs tracking-widest uppercase text-ember mb-6"
            >
              Titular de la reserva
            </p>

            <div className="space-y-5">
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
                    className={inputClass}
                  />
                </Field>
              </div>

              <Field id={id('observaciones')} label="Observaciones (opcional)">
                <textarea
                  id={id('observaciones')}
                  rows={4}
                  value={observaciones}
                  onChange={(e) => setObservaciones(e.target.value)}
                  placeholder="Edades de los participantes, necesidades especiales, preguntas…"
                  className={cn(inputClass, 'resize-none')}
                />
              </Field>
            </div>
          </section>

          {/* Terms */}
          <section aria-labelledby="terms-heading">
            <p
              id="terms-heading"
              className="font-ui text-xs tracking-widest uppercase text-ember mb-4"
            >
              Términos y condiciones
            </p>

            <label className="flex items-start gap-3 cursor-pointer group">
              <input
                id={id('terms')}
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                aria-required="true"
                aria-describedby={errors.terms ? `${id('terms')}-error` : undefined}
                className="mt-1 h-4 w-4 accent-ember flex-shrink-0"
              />
              <span className="font-body text-sm text-dark/70 leading-relaxed">
                He leído y acepto los{' '}
                <Link
                  href="/terminos"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-ember underline hover:text-ember/80 transition-colors"
                >
                  términos y condiciones
                </Link>{' '}
                y la{' '}
                <Link
                  href="/privacidad"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-ember underline hover:text-ember/80 transition-colors"
                >
                  política de privacidad
                </Link>{' '}
                del Fundo Los Huapes.{' '}
                <span className="text-ember" aria-hidden="true">
                  *
                </span>
              </span>
            </label>
            {errors.terms && (
              <span
                id={`${id('terms')}-error`}
                role="alert"
                className="mt-2 block font-ui text-xs text-ember"
              >
                {errors.terms}
              </span>
            )}
          </section>

          {/* Submit error */}
          {submitError && (
            <div
              role="alert"
              className="bg-ember/8 border-l-2 border-ember px-4 py-3"
            >
              <p className="font-body text-sm text-dark/80">{submitError}</p>
            </div>
          )}

          {/* Payment note */}
          <div className="bg-forest/5 border-l-2 border-forest/30 px-4 py-4">
            <p className="font-ui text-xs font-semibold text-forest uppercase tracking-wide mb-1">
              Pago posterior
            </p>
            <p className="font-body text-sm text-dark/70 leading-relaxed">
              Al confirmar tu reserva quedarás en lista de espera. Te contactaremos
              dentro de las próximas 24 horas para coordinar el pago y confirmar tu
              cupo definitivamente.
            </p>
          </div>

          {/* Submit button */}
          <button
            type="submit"
            disabled={formState === 'loading'}
            className={cn(
              'w-full inline-flex items-center justify-center gap-2',
              'font-ui font-semibold tracking-wide text-sm uppercase px-8 py-4',
              'bg-ember text-cream hover:bg-ember/90 transition-colors duration-200',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-2',
              'disabled:opacity-60 disabled:pointer-events-none'
            )}
          >
            {formState === 'loading' && (
              <span
                className="h-4 w-4 rounded-full border-2 border-cream/30 border-t-cream animate-spin"
                aria-hidden="true"
              />
            )}
            {formState === 'loading' ? 'Procesando…' : 'Confirmar reserva'}
          </button>
        </form>
      </div>

      {/* ── Summary sidebar ── */}
      <aside aria-label="Resumen de tu reserva">
        <CartSummaryPanel summary={summary} />
      </aside>
    </div>
  )
}
