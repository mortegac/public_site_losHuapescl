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
      // totalCLP: use cart.totalPrice if present, else sum subtotals
      totalCLP: cart.totalPrice != null ? cart.totalPrice : subtotalCLP,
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
    <div className="min-h-screen bg-cream">
      {/* Stepper */}
      <ReservaStepper currentStep={2} />

      {/* Page header */}
      <div className="bg-forest text-cream py-10 lg:py-14">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <span className="font-ui text-xs tracking-widest uppercase text-ember mb-3 block">
            Paso 2
          </span>
          <h1 className="font-display text-3xl font-bold lg:text-4xl">
            Mi reserva
          </h1>
          <p className="mt-3 font-body text-cream/70 text-sm leading-relaxed max-w-lg">
            Revisa las experiencias seleccionadas antes de continuar con tus datos.
          </p>
        </div>
      </div>

      {/* Cart content */}
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10 lg:py-14">
        <CarroClient summary={summary} error={error} />
      </div>
    </div>
  )
}
