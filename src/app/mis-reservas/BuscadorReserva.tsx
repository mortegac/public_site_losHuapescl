'use client'

/**
 * BuscadorReserva — passwordless EMAIL + ACCESS-CODE flow for /mis-reservas.
 *
 * Step 1 — Email: guest enters their email → POST /api/mis-reservas/request-code
 * Step 2 — Code:  guest enters the 6-digit OTP → POST /api/mis-reservas/verify-code
 *
 * On success renders a list of rv-panel order cards.
 * Uses rv-* CSS classes (reservation-flow scoped) from globals.css.
 */

import { useState, useId, useRef, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { formatCLP, formatFechaES, TURNO_LABEL } from '@/lib/format'
import type { MisReservaOrder } from '@/app/api/mis-reservas/verify-code/route'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const CODE_REGEX = /^\d{6}$/
const RESEND_COOLDOWN_MS = 30_000

// ---------------------------------------------------------------------------
// Estado badge helpers
// ---------------------------------------------------------------------------

const ESTADO_LABELS: Record<string, string> = {
  AWAITING_PAYMENT: 'Pendiente de pago',
  PAID: 'Pagada',
  EXPIRED: 'Expirada',
  CANCELLED: 'Cancelada',
}

function estadoLabel(estado: string): string {
  return ESTADO_LABELS[estado] ?? estado
}

function estadoBadgeStyle(estado: string): React.CSSProperties {
  switch (estado) {
    case 'PAID':
      return { background: '#e2ecde', color: '#1a3428' }
    case 'CANCELLED':
    case 'EXPIRED':
      return { background: '#fce6e2', color: '#963a31' }
    default:
      // AWAITING_PAYMENT
      return { background: '#f5e5bd', color: '#76531d' }
  }
}

// ---------------------------------------------------------------------------
// Order line type (parsed from linesJson)
// ---------------------------------------------------------------------------

interface OrderLine {
  programa: string
  fecha: string
  turno: string | null
  personas: number
  asadoAcampado: boolean
  subtotalCLP: number
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function OrderLineRow({ line }: { line: OrderLine }) {
  const turnoLabel = line.turno ? (TURNO_LABEL[line.turno] ?? line.turno) : null

  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 py-3 border-b border-[var(--rv-line)] last:border-b-0">
      <div>
        <p className="text-sm font-semibold text-[var(--rv-forest)]">{line.programa}</p>
        <p className="text-xs text-[var(--rv-muted)]">
          {line.fecha ? formatFechaES(line.fecha) : '—'}
          {turnoLabel ? ` · ${turnoLabel}` : ''}
        </p>
      </div>
      <p className="text-xs text-[var(--rv-muted)] shrink-0">
        {line.personas} {line.personas === 1 ? 'persona' : 'personas'}
      </p>
    </div>
  )
}

interface OrderCardProps {
  order: MisReservaOrder
}

function OrderCard({ order }: OrderCardProps) {
  let lines: OrderLine[] = []
  if (order.linesJson) {
    try {
      lines = JSON.parse(order.linesJson) as OrderLine[]
    } catch {
      lines = []
    }
  }

  return (
    <section
      aria-label={`Reserva ${order.publicCode}`}
      className="rv-panel overflow-hidden p-0"
      style={{ borderRadius: 'var(--rv-radius)', boxShadow: 'var(--rv-shadow)' }}
    >
      {/* Top bar */}
      <div
        className="bg-[var(--rv-forest)] px-6 py-5 flex items-center justify-between"
        style={{ borderRadius: 'var(--rv-radius) var(--rv-radius) 0 0' }}
      >
        <div>
          <p className="text-xs tracking-widest uppercase text-[var(--rv-terra)] mb-1">
            Fundo Los Huapes
          </p>
          <p className="font-display text-lg font-bold text-[var(--rv-ivory)]">
            Detalle de reserva
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-[var(--rv-ivory)]/50 mb-1">Código</p>
          <p className="font-mono text-[var(--rv-ivory)] font-bold tracking-widest text-sm">
            {order.publicCode}
          </p>
        </div>
      </div>

      {/* Body */}
      <div className="p-6 lg:p-8 bg-[var(--rv-paper)]">
        {/* Estado badge */}
        <span
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full mb-6"
          style={estadoBadgeStyle(order.estado)}
        >
          {estadoLabel(order.estado)}
        </span>

        {/* Lines */}
        {lines.length > 0 && (
          <div className="mb-6">
            <p className="text-xs tracking-widest uppercase text-[var(--rv-muted)] mb-3">
              Experiencias
            </p>
            <div>
              {lines.map((line, idx) => (
                <OrderLineRow key={idx} line={line} />
              ))}
            </div>
          </div>
        )}

        {/* Total */}
        <div className="rv-divider" />
        <div className="rv-total">
          <span>Total</span>
          <strong>{formatCLP(order.totalCLP)}</strong>
        </div>
      </div>

      {/* Footer */}
      <div
        className="bg-[var(--rv-ivory)] border-t border-[var(--rv-line)] px-6 py-4"
        style={{ borderRadius: '0 0 var(--rv-radius) var(--rv-radius)' }}
      >
        <p className="text-xs text-[var(--rv-muted)]">
          ¿Tienes dudas?{' '}
          <a
            href="https://wa.me/56997305358"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--rv-terra)] underline underline-offset-2 hover:text-[var(--rv-terra-dk)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rv-terra)] focus-visible:ring-offset-1"
          >
            Escríbenos por WhatsApp
          </a>
        </p>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------------------
// Step 1 — Email form
// ---------------------------------------------------------------------------

interface Step1Props {
  onCodeSent: (email: string) => void
}

function Step1Email({ onCodeSent }: Step1Props) {
  const uid = useId()
  const emailId = `${uid}-email`
  const errorId = `${uid}-email-error`

  const [email, setEmail] = useState('')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [fetchError, setFetchError] = useState<string | null>(null)

  function validate(value: string): string | null {
    if (!value.trim()) return 'Ingresa tu correo electrónico'
    if (!EMAIL_REGEX.test(value.trim())) return 'Ingresa un correo electrónico válido'
    return null
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setFetchError(null)

    const trimmed = email.trim()
    const error = validate(trimmed)
    if (error) {
      setFieldError(error)
      return
    }
    setFieldError(null)
    setLoading(true)

    try {
      const res = await fetch('/api/mis-reservas/request-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed }),
      })
      if (res.status === 429) {
        setFetchError('Demasiadas solicitudes. Espera un momento e intenta de nuevo.')
        return
      }
      // Uniform response — always advance (even on network error shape)
      onCodeSent(trimmed)
    } catch {
      setFetchError('No se pudo enviar el código. Revisa tu conexión e intenta de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="Solicitar código de acceso">
      <div className="rv-field">
        <label htmlFor={emailId}>
          Correo electrónico{' '}
          <span className="text-[var(--rv-terra)]" aria-hidden="true">*</span>
        </label>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <div className="flex-1">
            <input
              id={emailId}
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                if (fieldError) setFieldError(null)
                if (fetchError) setFetchError(null)
              }}
              placeholder="tu@correo.cl"
              autoComplete="email"
              inputMode="email"
              aria-required="true"
              aria-describedby={fieldError ? errorId : undefined}
              aria-invalid={fieldError ? 'true' : undefined}
              className="rv-input"
            />
            {fieldError && (
              <span
                id={errorId}
                role="alert"
                className="mt-1.5 block text-xs text-[#963a31]"
              >
                {fieldError}
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={loading}
            className="rv-btn shrink-0"
          >
            {loading && (
              <span
                className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin"
                aria-hidden="true"
              />
            )}
            {loading ? 'Enviando…' : 'Enviar código'}
          </button>
        </div>
      </div>

      {fetchError && (
        <div role="alert" className="rv-notice rv-notice--error mt-4">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="w-[19px] h-[19px] flex-none mt-0.5" aria-hidden="true">
            <circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-8h.01" />
          </svg>
          <span className="text-sm leading-relaxed">{fetchError}</span>
        </div>
      )}
    </form>
  )
}

// ---------------------------------------------------------------------------
// Step 2 — Code form
// ---------------------------------------------------------------------------

interface Step2Props {
  email: string
  onSuccess: (orders: MisReservaOrder[]) => void
  onChangeEmail: () => void
}

function Step2Code({ email, onSuccess, onChangeEmail }: Step2Props) {
  const uid = useId()
  const codeId = `${uid}-code`
  const errorId = `${uid}-code-error`
  const codeRef = useRef<HTMLInputElement>(null)

  const [code, setCode] = useState('')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(RESEND_COOLDOWN_MS / 1000)
  const [resendLoading, setResendLoading] = useState(false)
  const [resendMsg, setResendMsg] = useState<string | null>(null)

  // Focus code input on mount
  useEffect(() => {
    codeRef.current?.focus()
  }, [])

  // Cooldown countdown
  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = setTimeout(() => setResendCooldown((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [resendCooldown])

  const handleResend = useCallback(async () => {
    if (resendCooldown > 0 || resendLoading) return
    setResendLoading(true)
    setResendMsg(null)
    try {
      await fetch('/api/mis-reservas/request-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      setResendMsg('Código reenviado. Revisa tu correo.')
      setResendCooldown(RESEND_COOLDOWN_MS / 1000)
    } catch {
      setResendMsg('No se pudo reenviar. Intenta de nuevo.')
    } finally {
      setResendLoading(false)
    }
  }, [email, resendCooldown, resendLoading])

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setFieldError(null)

    const trimmed = code.trim()
    if (!trimmed) {
      setFieldError('Ingresa el código de 6 dígitos')
      return
    }
    if (!CODE_REGEX.test(trimmed)) {
      setFieldError('El código debe tener exactamente 6 dígitos')
      return
    }

    setLoading(true)
    try {
      const res = await fetch('/api/mis-reservas/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code: trimmed }),
      })
      const data = (await res.json()) as { success: boolean; orders?: MisReservaOrder[]; error?: string }

      if (!res.ok || !data.success) {
        setFieldError('Código inválido o vencido. Verifica o solicita uno nuevo.')
        return
      }
      onSuccess(data.orders ?? [])
    } catch {
      setFieldError('No se pudo verificar el código. Revisa tu conexión e intenta de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      {/* Sent confirmation notice */}
      <div className="rv-notice mb-6" aria-live="polite">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="w-[19px] h-[19px] flex-none mt-0.5" aria-hidden="true">
          <path d="M22 2 11 13" /><path d="M22 2 15 22l-4-9-9-4 20-7z" />
        </svg>
        <span className="text-sm leading-relaxed">
          Te enviamos un código de 6 dígitos a{' '}
          <strong className="font-semibold">{email}</strong>{' '}
          si tienes reservas. Revisa tu correo.
        </span>
      </div>

      <form onSubmit={handleSubmit} noValidate aria-label="Verificar código de acceso">
        <div className="rv-field">
          <label htmlFor={codeId}>
            Código de acceso{' '}
            <span className="text-[var(--rv-terra)]" aria-hidden="true">*</span>
          </label>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <div className="flex-1">
              <input
                ref={codeRef}
                id={codeId}
                type="text"
                inputMode="numeric"
                maxLength={6}
                pattern="\d{6}"
                value={code}
                onChange={(e) => {
                  // Allow only digits
                  const val = e.target.value.replace(/\D/g, '').slice(0, 6)
                  setCode(val)
                  if (fieldError) setFieldError(null)
                }}
                placeholder="123456"
                autoComplete="one-time-code"
                aria-required="true"
                aria-describedby={fieldError ? errorId : undefined}
                aria-invalid={fieldError ? 'true' : undefined}
                className="rv-input tracking-widest font-mono text-lg"
              />
              {fieldError && (
                <span
                  id={errorId}
                  role="alert"
                  className="mt-1.5 block text-xs text-[#963a31]"
                >
                  {fieldError}
                </span>
              )}
            </div>
            <button
              type="submit"
              disabled={loading}
              className="rv-btn shrink-0"
            >
              {loading && (
                <span
                  className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin"
                  aria-hidden="true"
                />
              )}
              {loading ? 'Verificando…' : 'Ver mis reservas'}
            </button>
          </div>
        </div>
      </form>

      {/* Resend + change email actions */}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[var(--rv-muted)]">
        <span>
          ¿No te llegó?{' '}
          {resendCooldown > 0 ? (
            <span className="text-[var(--rv-muted)]">
              Reenviar en {resendCooldown}s
            </span>
          ) : (
            <button
              type="button"
              onClick={handleResend}
              disabled={resendLoading}
              className="text-[var(--rv-terra)] underline underline-offset-2 hover:text-[var(--rv-terra-dk)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rv-terra)] focus-visible:ring-offset-1 disabled:opacity-50"
            >
              {resendLoading ? 'Reenviando…' : 'Reenviar'}
            </button>
          )}
        </span>
        <button
          type="button"
          onClick={onChangeEmail}
          className="text-[var(--rv-terra)] underline underline-offset-2 hover:text-[var(--rv-terra-dk)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rv-terra)] focus-visible:ring-offset-1"
        >
          Cambiar email
        </button>
      </div>

      {resendMsg && (
        <p
          role="status"
          aria-live="polite"
          className="mt-3 text-xs text-[var(--rv-muted)]"
        >
          {resendMsg}
        </p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Results list
// ---------------------------------------------------------------------------

interface ResultsListProps {
  orders: MisReservaOrder[]
  onReset: () => void
}

function ResultsList({ orders, onReset }: ResultsListProps) {
  if (orders.length === 0) {
    return (
      <div className="rv-empty mt-6">
        <div className="rv-empty-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="w-9 h-9" aria-hidden="true">
            <circle cx="12" cy="12" r="10" /><path d="M12 11v5m0-8h.01" />
          </svg>
        </div>
        <p className="font-display text-lg font-bold text-[var(--rv-forest)]">
          Sin reservas
        </p>
        <p className="text-sm text-[var(--rv-muted)] max-w-xs text-center leading-relaxed">
          No encontramos reservas para este correo.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center mt-2">
          <Link href="/reservar" className="rv-btn">
            Explorar programas
          </Link>
          <button
            type="button"
            onClick={onReset}
            className="rv-btn rv-btn--outline"
          >
            Intentar con otro correo
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="mt-6 flex flex-col gap-6">
      {orders.map((order) => (
        <OrderCard key={order.publicCode} order={order} />
      ))}
      <div className="mt-2 flex justify-center">
        <button
          type="button"
          onClick={onReset}
          className="rv-btn rv-btn--outline"
        >
          Buscar con otro correo
        </button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Flow step type
// ---------------------------------------------------------------------------

type FlowStep = 'email' | 'code' | 'results'

// ---------------------------------------------------------------------------
// Main exported component
// ---------------------------------------------------------------------------

export function BuscadorReserva() {
  const liveId = useId()

  const [step, setStep] = useState<FlowStep>('email')
  const [currentEmail, setCurrentEmail] = useState('')
  const [orders, setOrders] = useState<MisReservaOrder[]>([])

  // Live region message per step
  const liveMessage: Record<FlowStep, string> = {
    email: '',
    code: `Código enviado a ${currentEmail}. Ingresa el código para ver tus reservas.`,
    results: orders.length === 0 ? 'No encontramos reservas para este correo.' : `Se encontraron ${orders.length} ${orders.length === 1 ? 'reserva' : 'reservas'}.`,
  }

  function handleCodeSent(email: string) {
    setCurrentEmail(email)
    setStep('code')
  }

  function handleSuccess(receivedOrders: MisReservaOrder[]) {
    setOrders(receivedOrders)
    setStep('results')
  }

  function handleReset() {
    setCurrentEmail('')
    setOrders([])
    setStep('email')
  }

  return (
    <div className="rv-flow">
      {/* Visually hidden live region for async step announcements */}
      <div
        id={liveId}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {liveMessage[step]}
      </div>

      {step === 'email' && (
        <Step1Email onCodeSent={handleCodeSent} />
      )}

      {step === 'code' && (
        <Step2Code
          email={currentEmail}
          onSuccess={handleSuccess}
          onChangeEmail={handleReset}
        />
      )}

      {step === 'results' && (
        <ResultsList orders={orders} onReset={handleReset} />
      )}
    </div>
  )
}
