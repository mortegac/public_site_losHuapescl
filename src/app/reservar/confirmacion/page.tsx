/**
 * /reservar/confirmacion?order=LH-YYYY-XXXXX
 *
 * Server Component — reads the order server-side, renders a voucher-style
 * confirmation card showing the "pendiente de pago" state.
 *
 * Next.js 16: searchParams is a Promise — must be awaited.
 */

import type { Metadata } from 'next'
import Link from 'next/link'
import { ReservaStepper } from '@/components/ReservaStepper'
import { formatCLP, formatFechaES, TURNO_LABEL } from '@/lib/format'
import type { OrderStatusResult } from '@/app/api/order-status/route'
import { PurchaseTracker } from './PurchaseTracker'
import { RetryPaymentButton } from './RetryPaymentButton'

// Disable static prerender — reads dynamic search params (Next.js 16 cacheComponents compatible)
export const instant = false

export const metadata: Metadata = {
  title: 'Reserva Registrada | Fundo Los Huapes',
  description: 'Tu reserva ha sido registrada. Te contactaremos para completar el pago.',
  robots: 'noindex, nofollow',
}

// ---------------------------------------------------------------------------
// Data fetching
// ---------------------------------------------------------------------------

async function fetchOrderStatus(
  publicCode: string
): Promise<OrderStatusResult | null> {
  const baseUrl =
    process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'

  try {
    const res = await fetch(
      `${baseUrl}/api/order-status?code=${encodeURIComponent(publicCode)}`,
      { cache: 'no-store' }
    )
    if (!res.ok) return null
    const data = (await res.json()) as { success: boolean; order?: OrderStatusResult }
    return data.success && data.order ? data.order : null
  } catch (err) {
    console.error('[/reservar/confirmacion] fetchOrderStatus error:', err)
    return null
  }
}

// ---------------------------------------------------------------------------
// Sub-components (server-rendered)
// ---------------------------------------------------------------------------

function PendingIcon() {
  return (
    <div
      className="w-16 h-16 rounded-full flex items-center justify-center mb-6"
      style={{ background: 'var(--rv-gold, #f5e5bd)' }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="w-8 h-8"
        style={{ color: '#79551d' }}
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="10" />
        <path d="M12 6v6l4 2" />
      </svg>
    </div>
  )
}

function ReservaLineRow({
  programaNombre,
  fecha,
  turno,
  personas,
}: {
  programaNombre: string
  fecha: string
  turno: string | null
  personas: number | null
}) {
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

interface VoucherCardProps {
  order: OrderStatusResult
  mpStatus?: string | null
}

function VoucherCard({ order, mpStatus }: VoucherCardProps) {
  const isPaid = String(order.estado).toUpperCase() === 'PAID'
  const isRejected = !isPaid && mpStatus === 'failure'
  const mpEnabled = process.env.NEXT_PUBLIC_MP_ENABLED === 'true'
  return (
    <div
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
          <h1 className="font-display text-lg font-bold text-[var(--rv-ivory)]">
            Reserva registrada
          </h1>
        </div>
        <div className="text-right">
          <p className="text-xs text-[var(--rv-ivory)]/50 mb-1">Código</p>
          <p className="font-mono text-[var(--rv-ivory)] font-bold tracking-widest">
            {order.publicCode}
          </p>
        </div>
      </div>

      {/* Body */}
      <div className="p-6 lg:p-8 bg-[var(--rv-paper)]">
        {/* GA4 purchase event — solo cuando el pago está confirmado */}
        {isPaid && <PurchaseTracker publicCode={order.publicCode} totalCLP={order.totalCLP} />}
        <PendingIcon />

        {/* State label */}
        {isPaid ? (
          <span className="inline-flex items-center gap-1.5 bg-[#d6ebd8] text-[#1f5a2c] text-xs font-semibold px-3 py-1.5 rounded-full mb-4">
            Pago confirmado
          </span>
        ) : isRejected ? (
          <span className="inline-flex items-center gap-1.5 bg-[#f3d6d2] text-[#8a2f22] text-xs font-semibold px-3 py-1.5 rounded-full mb-4">
            Pago no completado
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 bg-[var(--rv-gold)] text-[#76531d] text-xs font-semibold px-3 py-1.5 rounded-full mb-4">
            Pendiente de pago
          </span>
        )}

        <h2
          className="font-display text-2xl font-bold text-[var(--rv-forest)] mb-3 leading-tight lg:text-3xl"
          aria-live="polite"
        >
          {isPaid
            ? '¡Tu reserva está confirmada!'
            : isRejected
              ? 'Tu pago no se completó'
              : 'Tu reserva está registrada'}
        </h2>

        <p className="text-sm text-[var(--rv-muted)] leading-relaxed mb-6 max-w-md">
          {isPaid
            ? 'Recibimos tu pago y confirmamos tu reserva. Te enviamos los detalles por correo.'
            : isRejected
              ? 'No pudimos procesar tu pago. Tu cupo sigue reservado por un momento; puedes reintentar el pago o escribirnos.'
              : 'Recibimos tus datos y hemos reservado el cupo. Aún no está confirmada definitivamente: te contactaremos para completar el pago.'}
        </p>

        {/* Reservas */}
        {order.reservas.length > 0 && (
          <div className="mb-6">
            <p className="text-xs tracking-widest uppercase text-[var(--rv-muted)] mb-3">
              Experiencias reservadas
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
        <div className="rv-total mb-6">
          <span>{isPaid ? 'Total pagado' : 'Total a pagar'}</span>
          <strong>{formatCLP(order.totalCLP)}</strong>
        </div>

        {/* Nota de estado de pago */}
        {isPaid ? (
          <div className="rv-notice mb-6">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="w-[19px] h-[19px] flex-none mt-0.5" aria-hidden="true">
              <path d="M20 6 9 17l-5-5"/>
            </svg>
            <span className="text-sm leading-relaxed">
              <strong className="block text-xs uppercase tracking-wide mb-1">Pago confirmado</strong>
              Tu reserva quedó confirmada. Enviamos el comprobante a tu correo.
            </span>
          </div>
        ) : mpEnabled ? (
          <div className="rv-notice rv-notice--warn mb-6">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="w-[19px] h-[19px] flex-none mt-0.5" aria-hidden="true">
              <circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>
            </svg>
            <span className="text-sm leading-relaxed">
              <strong className="block text-xs uppercase tracking-wide mb-1">
                {isRejected ? 'El pago no se completó' : 'Pago pendiente'}
              </strong>
              {isRejected
                ? 'Puedes reintentar el pago desde el botón de abajo o escribirnos para ayudarte.'
                : 'Estamos confirmando tu pago. Si ya pagaste, en breve verás tu reserva confirmada.'}
            </span>
          </div>
        ) : (
          <div className="rv-notice rv-notice--warn mb-6">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="w-[19px] h-[19px] flex-none mt-0.5" aria-hidden="true">
              <circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>
            </svg>
            <span className="text-sm leading-relaxed">
              <strong className="block text-xs uppercase tracking-wide mb-1">Pago por coordinar</strong>
              El pago en línea estará disponible próximamente. Te contactaremos por
              correo o WhatsApp para coordinar el pago y confirmar definitivamente
              tu reserva en el Fundo Los Huapes.
            </span>
          </div>
        )}

        {/* Reintentar pago (MP habilitado y no pagado) */}
        {mpEnabled && !isPaid && (
          <div className="mb-6">
            <RetryPaymentButton publicCode={order.publicCode} />
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <Link href="/" className="rv-btn">
            Volver al inicio
          </Link>
          <Link href="/reservar" className="rv-btn rv-btn--outline">
            Ver programas
          </Link>
          <Link href="/mis-reservas" className="rv-btn rv-btn--outline">
            Consultar mi reserva
          </Link>
        </div>
      </div>

      {/* Footer note */}
      <div className="bg-[var(--rv-ivory)] border-t border-[var(--rv-line)] px-6 py-4" style={{ borderRadius: '0 0 var(--rv-radius) var(--rv-radius)' }}>
        <p className="text-xs text-[var(--rv-muted)]">
          Código de reserva:{' '}
          <span className="font-mono font-bold text-[var(--rv-forest)]">{order.publicCode}</span>
          {' '}· Guarda este código para cualquier consulta.
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Error / fallback card
// ---------------------------------------------------------------------------

function ConfirmationFallback({ code }: { code: string | null }) {
  return (
    <div className="rv-panel text-center">
      <div className="rv-empty-icon mx-auto mb-6" aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="w-9 h-9"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
      </div>

      <span className="text-xs tracking-widest uppercase text-[var(--rv-terra)] mb-4 block">
        Reserva registrada
      </span>
      <h1 className="font-display text-2xl font-bold text-[var(--rv-forest)] mb-4">
        Reserva recibida
      </h1>
      <p className="text-sm text-[var(--rv-muted)] leading-relaxed mb-6 max-w-md mx-auto">
        Tu solicitud fue recibida correctamente. No pudimos cargar todos los detalles
        en este momento, pero tu reserva está registrada en nuestro sistema.
      </p>

      {code && (
        <div className="bg-[var(--rv-ivory)] border border-[var(--rv-line)] px-4 py-3 inline-block mb-6 rounded-lg">
          <p className="text-xs text-[var(--rv-muted)] mb-1">Código de reserva</p>
          <p className="font-mono font-bold text-[var(--rv-forest)]">{code}</p>
        </div>
      )}

      <p className="text-sm text-[var(--rv-muted)] mb-8">
        Te contactaremos para completar el pago y confirmar tu reserva.
      </p>

      <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
        <Link href="/" className="rv-btn">
          Volver al inicio
        </Link>
        <a
          href="https://wa.me/56997305358"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Escribir al Fundo Los Huapes por WhatsApp (abre en nueva pestaña)"
          className="rv-btn rv-btn--outline"
        >
          Escribir por WhatsApp
        </a>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default async function ConfirmacionPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const params = await searchParams
  const code = typeof params.order === 'string' ? params.order.trim() : null
  const mpStatus = typeof params.status === 'string' ? params.status.trim() : null

  let order: OrderStatusResult | null = null

  if (code) {
    order = await fetchOrderStatus(code)
  }

  return (
    <div className="rv-flow min-h-screen">
      {/* Stepper — on "Pago" step (4) since order is registered */}
      <ReservaStepper currentStep={4} />

      <div className="mx-auto max-w-2xl px-4 sm:px-6 py-10 lg:py-14">
        {order ? (
          <VoucherCard order={order} mpStatus={mpStatus} />
        ) : (
          <ConfirmationFallback code={code} />
        )}

        {/* Contact strip */}
        <div
          className="mt-8 bg-[var(--rv-forest)] text-[var(--rv-ivory)] p-6 rounded-[var(--rv-radius)] flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
          style={{ boxShadow: 'var(--rv-shadow)' }}
        >
          <div>
            <p className="text-xs uppercase tracking-widest text-[var(--rv-terra)] mb-1">
              ¿Tienes preguntas?
            </p>
            <p className="text-sm text-[var(--rv-ivory)]/80">
              Estamos disponibles por correo y WhatsApp de lunes a sábado.
            </p>
          </div>
          <a
            href="https://wa.me/56997305358"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Contactar al Fundo Los Huapes por WhatsApp (abre en nueva pestaña)"
            className="rv-btn rv-btn--outline shrink-0 border-[var(--rv-ivory)]/30 text-[var(--rv-ivory)] hover:bg-[var(--rv-ivory)]/10"
          >
            WhatsApp
          </a>
        </div>
      </div>
    </div>
  )
}
