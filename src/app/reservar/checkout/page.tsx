import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { gql } from '@/lib/appsync'
import { ReservaStepper } from '@/components/ReservaStepper'
import { CheckoutClient } from './CheckoutClient'
import type { CartSummary, CartLine } from '../carro/CarroClient'

// Disable static prerender — checkout is per-request (Next.js 16 cacheComponents compatible)
export const instant = false

export const metadata: Metadata = {
  title: 'Mis Datos | Checkout | Fundo Los Huapes',
  description: 'Completa tus datos de contacto para confirmar tu reserva.',
  robots: 'noindex, nofollow',
}

// ---------------------------------------------------------------------------
// AppSync types (same query as carro page, server-side only)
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
// Server-side data fetch — identical logic to carro page
// ---------------------------------------------------------------------------

async function fetchCartSummary(cartId: string): Promise<CartSummary | null> {
  try {
    const data = await gql<GetShoppingCartData>(GET_CART_QUERY, { id: cartId })
    const cart = data.getShoppingCart
    if (!cart) return null

    // If cart is already checked out, don't allow re-checkout
    if (cart.status !== 'PENDING' && cart.status !== 'DRAFT') return null

    const rawItems = (cart.cartDetails?.items ?? []).filter((it) => !it.wasDeleted)
    if (rawItems.length === 0) return null

    const lines: CartLine[] = rawItems.map((item) => {
      let meta: LineMeta = {}
      try {
        meta = item.metaJson ? (JSON.parse(item.metaJson) as LineMeta) : {}
      } catch {
        meta = {}
      }
      const programaNombre = meta.programaNombre ?? item.detail ?? 'Programa'
      const personas = item.quantity ?? 1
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
        subtotalCLP: item.amount,
      }
    })

    const subtotalCLP = lines.reduce((sum, l) => sum + l.subtotalCLP, 0)
    const totalParticipaciones = lines.reduce((sum, l) => sum + l.personas, 0)

    return {
      cartId: cart.id,
      totalExperiencias: lines.length,
      totalParticipaciones,
      subtotalCLP,
      totalCLP: cart.totalPrice != null ? cart.totalPrice : subtotalCLP,
      lines,
    }
  } catch (err) {
    console.error('[/reservar/checkout] fetchCartSummary error:', err)
    return null
  }
}

// ---------------------------------------------------------------------------
// Terms version — bump this whenever T&C change
// ---------------------------------------------------------------------------

const CURRENT_TERMS_VERSION = '1.0'

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default async function CheckoutPage() {
  const cookieStore = await cookies()
  const cartId = cookieStore.get('lh_cart_id')?.value ?? null

  // No cart cookie → redirect to carro
  if (!cartId) {
    redirect('/reservar/carro')
  }

  const summary = await fetchCartSummary(cartId)

  // Empty or invalid cart → redirect to carro
  if (!summary || summary.lines.length === 0) {
    redirect('/reservar/carro')
  }

  return (
    <div className="rv-flow min-h-screen">
      {/* Page content */}
      <div className="rv-page-wrap">
        {/* Back link */}
        <a href="/reservar/carro" className="inline-flex items-center gap-1.5 text-[var(--rv-leaf)] text-sm font-semibold mb-5 hover:underline">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>
          Volver a mi reserva
        </a>

        {/* Page head */}
        <div className="mb-6">
          <h1 className="font-display text-[clamp(2.1rem,4vw,3rem)] font-bold text-[var(--rv-forest)]">
            Completa tus datos
          </h1>
          <p className="mt-2 text-sm text-[var(--rv-muted)]">
            Reserva como invitado. No necesitas crear una cuenta.
          </p>
        </div>

        {/* Stepper — debajo del encabezado (según preferencia del usuario) */}
        <div className="mb-8">
          <ReservaStepper currentStep={3} />
        </div>

        <CheckoutClient
          summary={summary}
          cartId={cartId}
          termsVersion={CURRENT_TERMS_VERSION}
        />
      </div>
    </div>
  )
}
