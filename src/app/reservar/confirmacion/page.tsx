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
      className="w-16 h-16 rounded-full bg-gold/15 flex items-center justify-center mb-6"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="w-8 h-8 text-gold"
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

interface VoucherCardProps {
  order: OrderStatusResult
}

function VoucherCard({ order }: VoucherCardProps) {
  return (
    <div className="bg-white border border-forest/10">
      {/* Top bar */}
      <div className="bg-forest px-6 py-5 flex items-center justify-between">
        <div>
          <p className="font-ui text-xs tracking-widest uppercase text-ember mb-1">
            Fundo Los Huapes
          </p>
          <h1 className="font-display text-lg font-bold text-cream">
            Reserva registrada
          </h1>
        </div>
        <div className="text-right">
          <p className="font-ui text-xs text-cream/50 mb-1">Código</p>
          <p className="font-mono text-cream font-bold tracking-widest">
            {order.publicCode}
          </p>
        </div>
      </div>

      {/* Body */}
      <div className="p-6 lg:p-8">
        {/* GA4 purchase event — fires once per publicCode per browser session */}
        <PurchaseTracker publicCode={order.publicCode} totalCLP={order.totalCLP} />
        <PendingIcon />

        {/* State label */}
        <span className="inline-block font-ui text-xs tracking-widest uppercase text-gold mb-4">
          Pendiente de pago
        </span>

        <h2 className="font-display text-2xl font-bold text-forest mb-3 leading-tight lg:text-3xl" aria-live="polite">
          Tu reserva está registrada
        </h2>

        <p className="font-body text-dark/70 text-sm leading-relaxed mb-6 max-w-md">
          Recibimos tus datos y hemos reservado el cupo. Aún no está confirmada
          definitivamente: te contactaremos para completar el pago.
        </p>

        {/* Reservas */}
        {order.reservas.length > 0 && (
          <div className="mb-6">
            <p className="font-ui text-xs tracking-widest uppercase text-muted mb-3">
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
        <div className="border-t border-forest/10 pt-4 mb-6">
          <div className="flex justify-between items-center">
            <span className="font-ui text-sm text-muted">Total a pagar</span>
            <span className="font-display text-2xl font-bold text-forest">
              {formatCLP(order.totalCLP)}
            </span>
          </div>
        </div>

        {/* Payment pending note */}
        <div className="bg-gold/8 border-l-2 border-gold px-4 py-4 mb-6">
          <p className="font-ui text-xs font-semibold text-dark uppercase tracking-wide mb-1">
            MercadoPago no habilitado aun
          </p>
          <p className="font-body text-sm text-dark/70 leading-relaxed">
            El pago en línea estará disponible próximamente. Te contactaremos por
            correo o WhatsApp para coordinar el pago y confirmar definitivamente
            tu reserva en el Fundo Los Huapes.
          </p>
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Link
            href="/"
            className="inline-flex items-center justify-center font-ui font-semibold tracking-wide text-sm uppercase px-8 py-4 bg-ember text-cream hover:bg-ember/90 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-2"
          >
            Volver al inicio
          </Link>
          <Link
            href="/reservar"
            className="inline-flex items-center justify-center font-ui font-medium tracking-wide text-sm uppercase px-8 py-4 border border-forest/30 text-forest hover:bg-forest hover:text-cream transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2"
          >
            Ver programas
          </Link>
          <Link
            href="/mis-reservas"
            className="inline-flex items-center justify-center font-ui font-medium tracking-wide text-sm uppercase px-8 py-4 border border-forest/15 text-muted hover:text-forest hover:border-forest/40 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2"
          >
            Consultar mi reserva
          </Link>
        </div>
      </div>

      {/* Footer note */}
      <div className="bg-cream border-t border-forest/8 px-6 py-4">
        <p className="font-ui text-xs text-muted">
          Código de reserva:{' '}
          <span className="font-mono font-bold text-forest">{order.publicCode}</span>
          {' '} · Guarda este código para cualquier consulta.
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
    <div className="bg-white border border-forest/10 p-8 lg:p-12 text-center">
      <div
        className="w-16 h-16 rounded-full bg-ember/10 flex items-center justify-center mx-auto mb-6"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="w-8 h-8 text-ember"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
      </div>

      <span className="font-ui text-xs tracking-widest uppercase text-ember mb-4 block">
        Reserva registrada
      </span>
      <h1 className="font-display text-2xl font-bold text-forest mb-4">
        Reserva recibida
      </h1>
      <p className="font-body text-dark/70 text-sm leading-relaxed mb-6 max-w-md mx-auto">
        Tu solicitud fue recibida correctamente. No pudimos cargar todos los detalles
        en este momento, pero tu reserva está registrada en nuestro sistema.
      </p>

      {code && (
        <div className="bg-cream border border-forest/10 px-4 py-3 inline-block mb-6">
          <p className="font-ui text-xs text-muted mb-1">Código de reserva</p>
          <p className="font-mono font-bold text-forest">{code}</p>
        </div>
      )}

      <p className="font-body text-sm text-dark/70 mb-8">
        Te contactaremos para completar el pago y confirmar tu reserva.
      </p>

      <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
        <Link
          href="/"
          className="inline-flex items-center justify-center font-ui font-semibold tracking-wide text-sm uppercase px-8 py-4 bg-ember text-cream hover:bg-ember/90 transition-colors duration-200"
        >
          Volver al inicio
        </Link>
        <a
          href="https://wa.me/56997305358"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Escribir al Fundo Los Huapes por WhatsApp (abre en nueva pestaña)"
          className="inline-flex items-center justify-center font-ui font-medium tracking-wide text-sm uppercase px-8 py-4 border border-forest/30 text-forest hover:bg-forest hover:text-cream transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2"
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

  let order: OrderStatusResult | null = null

  if (code) {
    order = await fetchOrderStatus(code)
  }

  return (
    <div className="min-h-screen bg-cream">
      {/* Stepper — on "Pago" step (4) since order is registered */}
      <ReservaStepper currentStep={4} />

      <div className="mx-auto max-w-2xl px-4 sm:px-6 py-10 lg:py-14">
        {order ? (
          <VoucherCard order={order} />
        ) : (
          <ConfirmationFallback code={code} />
        )}

        {/* Contact strip */}
        <div className="mt-8 bg-forest text-cream p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-ui text-xs tracking-widest uppercase text-ember mb-1">
              ¿Tienes preguntas?
            </p>
            <p className="font-body text-sm text-cream/80">
              Estamos disponibles por correo y WhatsApp de lunes a sábado.
            </p>
          </div>
          <a
            href="https://wa.me/56997305358"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Contactar al Fundo Los Huapes por WhatsApp (abre en nueva pestaña)"
            className="shrink-0 inline-flex items-center justify-center font-ui font-semibold tracking-wide text-sm uppercase px-6 py-3 border border-cream/30 text-cream hover:bg-cream/10 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cream/60 focus-visible:ring-offset-2"
          >
            WhatsApp
          </a>
        </div>
      </div>
    </div>
  )
}
