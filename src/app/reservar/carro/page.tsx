import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { gql } from '@/lib/appsync'
import { ReservaStepper } from '@/components/ReservaStepper'
import { CarroClient, type CartSummary, type CartLine } from './CarroClient'

// Disable static prerender — cart is per-request (Next.js 16 cacheComponents compatible)
export const instant = false

export const metadata: Metadata = {
  title: 'Mi Reserva | Carro | Fundo Los Huapes',
  description: 'Revisa y confirma las experiencias en tu carro de reserva.',
  robots: 'noindex, nofollow',
}

// ---------------------------------------------------------------------------
// AppSync types
// ---------------------------------------------------------------------------

interface GetShoppingCartData {
  getShoppingCart: {
    id: string
    totalPrice: number | null
    status: string
    cartDetails: {
      items: Array<{
        id: string
        quantity: number
        amount: number
        detail: string
        metaJson: string | null
        wasDeleted: boolean | null
      }>
    } | null
  } | null
}

interface LineMeta {
  fecha?: string | null
  turno?: string | null
  programaNombre?: string
  unitPriceCLP?: number
  asado?: boolean
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

const GET_CART_QUERY = `
  query GetCart($id: ID!) {
    getShoppingCart(id: $id) {
      id
      totalPrice
      status
      cartDetails {
        items {
          id
          quantity
          amount
          detail
          metaJson
          wasDeleted
        }
      }
    }
  }
`

// ---------------------------------------------------------------------------
// Server-side cart data fetch
// ---------------------------------------------------------------------------

async function fetchCartSummary(cartId: string): Promise<CartSummary | null> {
  try {
    const data = await gql<GetShoppingCartData>(GET_CART_QUERY, { id: cartId })
    const cart = data.getShoppingCart
    if (!cart) return null

    const rawItems = (cart.cartDetails?.items ?? []).filter((it) => !it.wasDeleted)

    const lines: CartLine[] = rawItems.map((item) => {
      let meta: LineMeta = {}
      try {
        meta = item.metaJson ? (JSON.parse(item.metaJson) as LineMeta) : {}
      } catch {
        meta = {}
      }
      const programaNombre = meta.programaNombre ?? item.detail ?? 'Programa'
      const personas = item.quantity ?? 1
      // Precio unitario del snapshot (server-side); fallback a amount/personas.
      const unitPriceCLP =
        meta.unitPriceCLP != null
          ? meta.unitPriceCLP
          : personas > 0
            ? Math.round(item.amount / personas)
            : item.amount

      return {
        id: item.id,
        programaNombre,
        fecha: meta.fecha ?? '',
        turno: meta.turno ?? '',
        personas,
        extras: meta.asado ? 'Asado acampado' : null,
        unitPriceCLP,
        // Subtotal real de la línea (ya incluye extras computados server-side).
        subtotalCLP: item.amount,
      }
    })

    // Server-computed aggregate totals
    const subtotalCLP = lines.reduce((sum, l) => sum + l.subtotalCLP, 0)
    const totalParticipaciones = lines.reduce((sum, l) => sum + l.personas, 0)

    return {
      cartId: cart.id,
      totalExperiencias: lines.length,
      totalParticipaciones,
      subtotalCLP,
      // Total siempre desde las líneas (cart.totalPrice puede estar desactualizado;
      // el Lambda lo recomputa autoritativamente al confirmar).
      totalCLP: subtotalCLP,
      lines,
    }
  } catch (err) {
    console.error('[/reservar/carro] fetchCartSummary error:', err)
    return null
  }
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default async function CarroPage() {
  // Read cartId from HttpOnly cookie set by /api/cart/session
  const cookieStore = await cookies()
  const cartId = cookieStore.get('lh_cart_id')?.value ?? null

  let summary: CartSummary | null = null
  let error: string | null = null

  if (cartId) {
    summary = await fetchCartSummary(cartId)
    if (!summary) {
      error = 'No pudimos cargar tu carro. Es posible que haya expirado o ya fue procesado.'
    }
  }
  // If no cartId, we'll show the empty state (summary === null, error === null)

  return (
    <div className="rv-flow min-h-screen">
      {/* Stepper */}
      <ReservaStepper currentStep={2} />

      {/* Page content */}
      <div className="rv-page-wrap">
        {/* Back link */}
        <a href="/reservar" className="inline-flex items-center gap-1.5 text-[var(--rv-leaf)] text-sm font-semibold mb-5 hover:underline">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>
          Seguir explorando
        </a>

        {/* Page head */}
        <div className="mb-6">
          <h1 className="font-display text-[clamp(2.1rem,4vw,3rem)] font-bold text-[var(--rv-forest)]">
            Mi reserva
          </h1>
          <p className="mt-2 text-sm text-[var(--rv-muted)]">
            Revisa las experiencias seleccionadas antes de continuar con tus datos.
          </p>
        </div>

        <CarroClient summary={summary} error={error} />
      </div>
    </div>
  )
}
