import type { Metadata } from 'next'
import Link from 'next/link'

// This page reads searchParams and makes a runtime fetch — disable static prerender
export const instant = false

// ---------------------------------------------------------------------------
// Metadata
// ---------------------------------------------------------------------------

export const metadata: Metadata = {
  title: 'Estado del pago | Fundo Los Huapes',
  description: 'Resultado de tu pago en Fundo Los Huapes.',
  robots: 'noindex, nofollow',
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface PaymentInfo {
  paymentId: string
  status: string
  statusDetail: string | null
  amount: number | null
  glosa: string | null
  dateApproved: string | null
}

type PaymentOutcome = 'approved' | 'pending' | 'failure'

interface PaymentStatusResponse {
  success: boolean
  payment?: PaymentInfo
  error?: string
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function resolveOutcome(status: string): PaymentOutcome {
  if (status === 'approved') return 'approved'
  if (status === 'pending' || status === 'in_process' || status === 'authorized') return 'pending'
  return 'failure'
}

async function fetchPaymentStatus(paymentId: string): Promise<PaymentStatusResponse> {
  // Server-side fetch: use absolute URL via VERCEL_URL or fallback
  const baseUrl =
    process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'

  try {
    const res = await fetch(
      `${baseUrl}/api/payment-status?paymentId=${encodeURIComponent(paymentId)}`,
      { cache: 'no-store' }
    )
    return (await res.json()) as PaymentStatusResponse
  } catch {
    return { success: false, error: 'No se pudo conectar con el servicio de pagos.' }
  }
}

function formatAmount(amount: number | null): string {
  if (!amount) return ''
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    maximumFractionDigits: 0,
  }).format(amount)
}

// ---------------------------------------------------------------------------
// UI sub-components (server-rendered)
// ---------------------------------------------------------------------------

function StatusIcon({ outcome }: { outcome: PaymentOutcome }) {
  if (outcome === 'approved') {
    return (
      <div
        className="w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center mb-6"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="w-8 h-8 text-emerald-700"
          aria-hidden="true"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </div>
    )
  }

  if (outcome === 'pending') {
    return (
      <div
        className="w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center mb-6"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="w-8 h-8 text-amber-700"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
      </div>
    )
  }

  return (
    <div
      className="w-16 h-16 rounded-full bg-ember/15 flex items-center justify-center mb-6"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="w-8 h-8 text-ember"
        aria-hidden="true"
      >
        <line x1="18" y1="6" x2="6" y2="18" />
        <line x1="6" y1="6" x2="18" y2="18" />
      </svg>
    </div>
  )
}

interface StatusContentProps {
  outcome: PaymentOutcome
  payment: PaymentInfo | null
}

function StatusContent({ outcome, payment }: StatusContentProps) {
  if (outcome === 'approved') {
    return (
      <>
        <span className="font-ui text-xs tracking-widest uppercase text-emerald-700 mb-4 block">
          Pago confirmado
        </span>
        <h1 className="font-display text-3xl font-bold text-forest mb-4 lg:text-4xl">
          ¡Tu reserva está confirmada!
        </h1>
        <p className="font-body text-dark/70 text-base leading-relaxed mb-6">
          Recibimos tu pago exitosamente. Te enviaremos la confirmación de tu reserva
          por correo electrónico con todos los detalles del programa.
        </p>
        {payment?.amount && (
          <p className="font-ui text-sm text-muted mb-2">
            Monto pagado:{' '}
            <strong className="text-forest">{formatAmount(payment.amount)}</strong>
          </p>
        )}
        {payment?.glosa && (
          <p className="font-ui text-sm text-muted mb-6">
            Detalle: <strong className="text-forest">{payment.glosa}</strong>
          </p>
        )}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center mt-8">
          <Link
            href="/reservar"
            className="inline-flex items-center justify-center font-ui font-semibold tracking-wide text-sm uppercase px-8 py-4 bg-ember text-cream hover:bg-ember/90 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-2"
          >
            Volver a reservas
          </Link>
          <Link
            href="/"
            className="inline-flex items-center justify-center font-ui font-medium tracking-wide text-sm uppercase px-8 py-4 border border-forest/30 text-forest hover:bg-forest hover:text-cream transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2"
          >
            Inicio
          </Link>
        </div>
      </>
    )
  }

  if (outcome === 'pending') {
    return (
      <>
        <span className="font-ui text-xs tracking-widest uppercase text-amber-700 mb-4 block">
          Pago pendiente
        </span>
        <h1 className="font-display text-3xl font-bold text-forest mb-4 lg:text-4xl">
          Pago en proceso
        </h1>
        <p className="font-body text-dark/70 text-base leading-relaxed mb-6">
          Tu pago está siendo procesado. Puede tomar algunos minutos en confirmarse.
          Te avisaremos por correo cuando el pago sea acreditado y tu reserva quede confirmada.
        </p>
        <p className="font-body text-sm text-muted leading-relaxed mb-8">
          Si tienes dudas, escríbenos a{' '}
          <a href="mailto:reservas@loshuapes.cl" className="text-ember underline hover:text-ember/80">
            reservas@loshuapes.cl
          </a>{' '}
          o por{' '}
          <a
            href="https://wa.me/56997305358"
            target="_blank"
            rel="noopener noreferrer"
            className="text-ember underline hover:text-ember/80"
          >
            WhatsApp
          </a>
          .
        </p>
        <Link
          href="/"
          className="inline-flex items-center justify-center font-ui font-semibold tracking-wide text-sm uppercase px-8 py-4 bg-ember text-cream hover:bg-ember/90 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-2"
        >
          Volver al inicio
        </Link>
      </>
    )
  }

  // failure / rejected
  return (
    <>
      <span className="font-ui text-xs tracking-widest uppercase text-ember mb-4 block">
        Pago no completado
      </span>
      <h1 className="font-display text-3xl font-bold text-forest mb-4 lg:text-4xl">
        El pago no se completó
      </h1>
      <p className="font-body text-dark/70 text-base leading-relaxed mb-6">
        No pudimos procesar tu pago en esta oportunidad. Tu solicitud de reserva fue recibida
        y puedes intentar el pago nuevamente, o contactarnos directamente para coordinar otra forma de pago.
      </p>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center mt-8">
        <Link
          href="/reservar"
          className="inline-flex items-center justify-center font-ui font-semibold tracking-wide text-sm uppercase px-8 py-4 bg-ember text-cream hover:bg-ember/90 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-2"
        >
          Intentar de nuevo
        </Link>
        <a
          href="https://wa.me/56997305358"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center font-ui font-medium tracking-wide text-sm uppercase px-8 py-4 border border-forest/30 text-forest hover:bg-forest hover:text-cream transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2"
        >
          Escribir por WhatsApp
        </a>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default async function PaymentReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const params = await searchParams
  const paymentId =
    typeof params.payment_id === 'string' ? params.payment_id : null
  // MP also sends `status` directly in the URL as a convenience
  const urlStatus =
    typeof params.status === 'string' ? params.status : null

  let payment: PaymentInfo | null = null
  let outcome: PaymentOutcome

  if (paymentId) {
    // Query AppSync via our server-side route
    const result = await fetchPaymentStatus(paymentId)
    if (result.success && result.payment) {
      payment = result.payment
      outcome = resolveOutcome(payment.status)
    } else {
      // Fall back to URL status param if AppSync is unavailable (MP placeholder)
      outcome = urlStatus ? resolveOutcome(urlStatus) : 'failure'
    }
  } else if (urlStatus) {
    // No paymentId (can happen in some MP flows) — use URL status
    outcome = resolveOutcome(urlStatus)
  } else {
    // No useful params: treat as failure
    outcome = 'failure'
  }

  return (
    <main className="min-h-screen bg-cream">
      {/* ── Slim forest bar at top ── */}
      <div className="h-2 bg-forest" aria-hidden="true" />

      <div className="mx-auto max-w-2xl px-4 sm:px-6 py-20 lg:py-28">
        <div className="bg-white border border-forest/10 p-8 lg:p-12">
          <StatusIcon outcome={outcome} />
          <StatusContent outcome={outcome} payment={payment} />

          {/* Debug info — only shown when paymentId present */}
          {paymentId && (
            <p className="mt-10 font-ui text-xs text-muted border-t border-forest/10 pt-4">
              ID de pago: <span className="font-mono">{paymentId}</span>
            </p>
          )}
        </div>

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
            className="shrink-0 inline-flex items-center justify-center font-ui font-semibold tracking-wide text-sm uppercase px-6 py-3 border border-cream/30 text-cream hover:bg-cream/10 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cream/60 focus-visible:ring-offset-2"
          >
            WhatsApp
          </a>
        </div>
      </div>
    </main>
  )
}
