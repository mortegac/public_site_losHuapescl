'use client'

/**
 * BuscadorReserva — client form + result panel for the /mis-reservas portal.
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

function estadoBadgeClass(estado: string): string {
  switch (estado) {
    case 'CONFIRMED':
      return 'bg-forest/10 text-forest'
    case 'CANCELLED':
    case 'EXPIRED':
      return 'bg-ember/10 text-ember'
    default:
      // AWAITING_PAYMENT and unknown
      return 'bg-gold/15 text-dark'
  }
}

type FetchState = 'idle' | 'loading' | 'success' | 'not_found' | 'error'

// ---------------------------------------------------------------------------
// Result card — reuses VoucherCard styling from confirmacion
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
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 py-3 border-b border-forest/8 last:border-b-0">
      <div>
        <p className="font-ui text-sm font-semibold text-forest">{programaNombre}</p>
        <p className="font-ui text-xs text-muted">
          {fecha ? formatFechaES(fecha) : '—'}
          {turnoLabel ? ` · ${turnoLabel}` : ''}
        </p>
      </div>
      {personas != null && (
        <p className="font-ui text-xs text-muted shrink-0">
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
      className="bg-white border border-forest/10 mt-8"
    >
      {/* Top bar */}
      <div className="bg-forest px-6 py-5 flex items-center justify-between">
        <div>
          <p className="font-ui text-xs tracking-widest uppercase text-ember mb-1">
            Fundo Los Huapes
          </p>
          <p className="font-display text-lg font-bold text-cream">
            Detalle de reserva
          </p>
        </div>
        <div className="text-right">
          <p className="font-ui text-xs text-cream/50 mb-1">Código</p>
          <p className="font-mono text-cream font-bold tracking-widest text-sm">
            {order.publicCode}
          </p>
        </div>
      </div>

      {/* Body */}
      <div className="p-6 lg:p-8">
        {/* Estado badge */}
        <span
          className={`inline-block font-ui text-xs tracking-widest uppercase px-3 py-1 mb-6 ${estadoBadgeClass(order.estado)}`}
        >
          {estadoLabel(order.estado)}
        </span>

        {/* Reserva lines */}
        {order.reservas.length > 0 && (
          <div className="mb-6">
            <p className="font-ui text-xs tracking-widest uppercase text-muted mb-3">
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
        <div className="border-t border-forest/10 pt-4">
          <div className="flex justify-between items-center">
            <span className="font-ui text-sm text-muted">Total</span>
            <span className="font-display text-2xl font-bold text-forest">
              {formatCLP(order.totalCLP)}
            </span>
          </div>
        </div>
      </div>

      {/* Footer note */}
      <div className="bg-cream border-t border-forest/8 px-6 py-4">
        <p className="font-ui text-xs text-muted">
          ¿Tienes dudas?{' '}
          <a
            href="https://wa.me/56997305358"
            target="_blank"
            rel="noopener noreferrer"
            className="text-ember underline underline-offset-2 hover:text-ember/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-1"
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
    // Clear field error when user starts typing again
    if (fieldError) setFieldError(null)
  }

  return (
    <div>
      {/* Search form */}
      <form onSubmit={handleSubmit} noValidate aria-label="Buscar reserva por código">
        <div>
          <label
            htmlFor={inputId}
            className="block font-ui text-sm font-semibold text-forest mb-2"
          >
            Código de reserva{' '}
            <span className="text-ember" aria-hidden="true">
              *
            </span>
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
                className="w-full border border-forest/20 bg-white px-4 py-3 font-ui text-dark placeholder-muted/50 focus:border-ember focus:outline-none focus:ring-1 focus:ring-ember transition-colors duration-200 text-sm uppercase tracking-widest"
              />
              {fieldError && (
                <span
                  id={errorId}
                  role="alert"
                  className="mt-1.5 block font-ui text-xs text-ember"
                >
                  {fieldError}
                </span>
              )}
            </div>
            <button
              type="submit"
              disabled={fetchState === 'loading'}
              className="shrink-0 inline-flex items-center justify-center gap-2 font-ui font-semibold tracking-wide text-sm uppercase px-8 py-3 bg-ember text-cream hover:bg-ember/90 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-2 disabled:opacity-60 disabled:pointer-events-none"
            >
              {fetchState === 'loading' && (
                <span
                  className="h-4 w-4 rounded-full border-2 border-cream/30 border-t-cream animate-spin"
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
          className="mt-8 border-l-2 border-ember bg-ember/5 px-5 py-5"
        >
          <p className="font-ui text-sm font-semibold text-dark mb-1">
            No encontramos esa reserva
          </p>
          <p className="font-body text-sm text-dark/70 leading-relaxed">
            Verifica que el código esté escrito exactamente como aparece en tu
            correo o voucher, por ejemplo:{' '}
            <span className="font-mono font-semibold">LH-2026-ABCDE</span>.
            Si el problema persiste,{' '}
            <a
              href="https://wa.me/56997305358"
              target="_blank"
              rel="noopener noreferrer"
              className="text-ember underline underline-offset-2 hover:text-ember/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-1"
            >
              escríbenos por WhatsApp
            </a>
            .
          </p>
        </div>
      )}

      {/* General error state */}
      {fetchState === 'error' && (
        <div
          role="alert"
          className="mt-8 border-l-2 border-gold bg-gold/8 px-5 py-5"
        >
          <p className="font-ui text-sm font-semibold text-dark mb-1">
            Error al consultar
          </p>
          <p className="font-body text-sm text-dark/70 leading-relaxed">
            No pudimos consultar tu reserva en este momento. Revisa tu conexión
            e intenta de nuevo.
          </p>
        </div>
      )}

      {/* Success: render result card */}
      {fetchState === 'success' && order && <ResultCard order={order} />}
    </div>
  )
}
