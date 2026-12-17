'use client'

/**
 * BuscadorReserva — client form + result panel for the /mis-reservas portal.
 *
 * Visual design matches the demo's portal / "mis reservas" view.
 * Uses rv-* CSS classes (reservation-flow scoped) from globals.css.
 *
 * The guest enters their public code (LH-YYYY-XXXXX), which is validated
 * client-side before calling GET /api/order-status. The result is rendered
 * using the same voucher patterns as /reservar/confirmacion.
 *
 * TODO: When SES email delivery is implemented, replace this lookup-by-code
 * flow with a one-use magic link sent to the guest's email at order creation.
 */

import { useState, useId } from 'react'
import { formatCLP, formatFechaES, TURNO_LABEL } from '@/lib/format'
import type { OrderStatusResult } from '@/app/api/order-status/route'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const CODE_REGEX = /^LH-\d{4}-[A-Z0-9]{5}$/

const ESTADO_LABELS: Record<string, string> = {
  AWAITING_PAYMENT: 'Pendiente de pago',
  CONFIRMED: 'Confirmada',
  CANCELLED: 'Cancelada',
  EXPIRED: 'Expirada',
}

function estadoLabel(estado: string): string {
  return ESTADO_LABELS[estado] ?? estado
}

function estadoBadgeStyle(estado: string): React.CSSProperties {
  switch (estado) {
    case 'CONFIRMED':
      return { background: '#e2ecde', color: '#1a3428' }
    case 'CANCELLED':
    case 'EXPIRED':
      return { background: '#fce6e2', color: '#963a31' }
    default:
      // AWAITING_PAYMENT
      return { background: '#f5e5bd', color: '#76531d' }
  }
}

type FetchState = 'idle' | 'loading' | 'success' | 'not_found' | 'error'

// ---------------------------------------------------------------------------
// Result card
// ---------------------------------------------------------------------------

interface ReservaLineRowProps {
  programaNombre: string
  fecha: string
  turno: string | null
  personas: number | null
}

function ReservaLineRow({ programaNombre, fecha, turno, personas }: ReservaLineRowProps) {
  const turnoLabel = turno ? (TURNO_LABEL[turno] ?? turno) : null

  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 py-3 border-b border-[var(--rv-line)] last:border-b-0">
      <div>
        <p className="text-sm font-semibold text-[var(--rv-forest)]">{programaNombre}</p>
        <p className="text-xs text-[var(--rv-muted)]">
          {fecha ? formatFechaES(fecha) : '—'}
          {turnoLabel ? ` · ${turnoLabel}` : ''}
        </p>
      </div>
      {personas != null && (
        <p className="text-xs text-[var(--rv-muted)] shrink-0">
          {personas} {personas === 1 ? 'persona' : 'personas'}
        </p>
      )}
    </div>
  )
}

interface ResultCardProps {
  order: OrderStatusResult
}

function ResultCard({ order }: ResultCardProps) {
  return (
    <section
      aria-label={`Detalles de la reserva ${order.publicCode}`}
      className="rv-panel overflow-hidden p-0 mt-6"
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

        {/* Reserva lines */}
        {order.reservas.length > 0 && (
          <div className="mb-6">
            <p className="text-xs tracking-widest uppercase text-[var(--rv-muted)] mb-3">
              Experiencias
            </p>
            <div>
              {order.reservas.map((r) => (
                <ReservaLineRow
                  key={r.id}
                  programaNombre={r.programaNombre}
                  fecha={r.fecha ?? ''}
                  turno={r.turno}
                  personas={r.personas}
                />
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

      {/* Footer note */}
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
// Main component
// ---------------------------------------------------------------------------

export function BuscadorReserva() {
  const uid = useId()
  const inputId = `${uid}-codigo`
  const errorId = `${uid}-codigo-error`
  const liveId = `${uid}-live`

  const [code, setCode] = useState('')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [fetchState, setFetchState] = useState<FetchState>('idle')
  const [order, setOrder] = useState<OrderStatusResult | null>(null)

  function validateCode(value: string): string | null {
    if (!value.trim()) return 'Ingresa tu código de reserva'
    if (!CODE_REGEX.test(value.trim().toUpperCase())) {
      return 'El código debe tener el formato LH-2026-ABCDE (letras y números en mayúscula)'
    }
    return null
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()

    const normalised = code.trim().toUpperCase()
    const error = validateCode(normalised)
    if (error) {
      setFieldError(error)
      return
    }
    setFieldError(null)
    setFetchState('loading')
    setOrder(null)

    try {
      const res = await fetch(`/api/order-status?code=${encodeURIComponent(normalised)}`)
      if (res.status === 404) {
        setFetchState('not_found')
        return
      }
      if (!res.ok) {
        setFetchState('error')
        return
      }
      const data = (await res.json()) as { success: boolean; order?: OrderStatusResult }
      if (data.success && data.order) {
        setOrder(data.order)
        setFetchState('success')
      } else {
        setFetchState('not_found')
      }
    } catch {
      setFetchState('error')
    }
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    setCode(e.target.value)
    if (fieldError) setFieldError(null)
  }

  return (
    <div className="rv-flow">
      {/* Search form */}
      <form onSubmit={handleSubmit} noValidate aria-label="Buscar reserva por código">
        <div className="rv-field">
          <label htmlFor={inputId}>
            Código de reserva{' '}
            <span className="text-[var(--rv-terra)]" aria-hidden="true">*</span>
          </label>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <div className="flex-1">
              <input
                id={inputId}
                type="text"
                value={code}
                onChange={handleChange}
                placeholder="LH-2026-ABCDE"
                autoComplete="off"
                spellCheck={false}
                aria-required="true"
                aria-describedby={fieldError ? errorId : undefined}
                aria-invalid={fieldError ? 'true' : undefined}
                className="rv-input uppercase tracking-widest"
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
              disabled={fetchState === 'loading'}
              className="rv-btn shrink-0"
            >
              {fetchState === 'loading' && (
                <span
                  className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin"
                  aria-hidden="true"
                />
              )}
              {fetchState === 'loading' ? 'Buscando…' : 'Consultar'}
            </button>
          </div>
        </div>
      </form>

      {/* Live region for async status announcements */}
      <div
        id={liveId}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {fetchState === 'loading' && 'Buscando tu reserva…'}
        {fetchState === 'not_found' && 'No encontramos esa reserva.'}
        {fetchState === 'error' && 'Ocurrió un error al consultar tu reserva.'}
        {fetchState === 'success' && order && `Reserva ${order.publicCode} encontrada.`}
      </div>

      {/* Not found state */}
      {fetchState === 'not_found' && (
        <div
          role="alert"
          className="rv-notice rv-notice--error mt-6"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="w-[19px] h-[19px] flex-none mt-0.5" aria-hidden="true">
            <circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>
          </svg>
          <span>
            <strong className="block font-semibold mb-1">No encontramos esa reserva</strong>
            <span className="text-sm leading-relaxed">
              Verifica que el código esté escrito exactamente como aparece en tu
              correo o voucher, por ejemplo:{' '}
              <span className="font-mono font-semibold">LH-2026-ABCDE</span>.
              Si el problema persiste,{' '}
              <a
                href="https://wa.me/56997305358"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2 hover:opacity-80 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current focus-visible:ring-offset-1"
              >
                escríbenos por WhatsApp
              </a>
              .
            </span>
          </span>
        </div>
      )}

      {/* General error state */}
      {fetchState === 'error' && (
        <div
          role="alert"
          className="rv-notice rv-notice--warn mt-6"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="w-[19px] h-[19px] flex-none mt-0.5" aria-hidden="true">
            <circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>
          </svg>
          <span>
            <strong className="block font-semibold mb-1">Error al consultar</strong>
            <span className="text-sm leading-relaxed">
              No pudimos consultar tu reserva en este momento. Revisa tu conexión
              e intenta de nuevo.
            </span>
          </span>
        </div>
      )}

      {/* Success: render result card */}
      {fetchState === 'success' && order && <ResultCard order={order} />}
    </div>
  )
}
