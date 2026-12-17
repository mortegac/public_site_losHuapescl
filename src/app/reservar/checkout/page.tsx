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
    items: {
      items: Array<{
        id: string
        quantity: number
        amount: number
        detail: string
        reserva: {
          id: string
          fechaSolicitada: string
          turno: string | null
          personas: number | null
          addOnsJson: string | null
          programa: {
            nombre: string
            precioPersonaCLP: number | null
          } | null
        } | null
      }>
    } | null
  } | null
}

const GET_CART_QUERY = `
  query GetCart($id: ID!) {
    getShoppingCart(id: $id) {
      id
      totalPrice
      status
      items {
        items {
          id
          quantity
          amount
          detail
          reserva {
            id
            fechaSolicitada
            turno
            personas
            addOnsJson
            programa {
              nombre
              precioPersonaCLP
            }
          }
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

    const rawItems = cart.items?.items ?? []
    if (rawItems.length === 0) return null

    const lines: CartLine[] = rawItems.map((item) => {
      const reserva = item.reserva
      const programaNombre =
        reserva?.programa?.nombre ?? item.detail ?? 'Programa'
      const personas = reserva?.personas ?? item.quantity ?? 1
      const unitPriceCLP =
        reserva?.programa?.precioPersonaCLP != null
          ? reserva.programa.precioPersonaCLP
          : personas > 0
            ? Math.round(item.amount / personas)
            : item.amount

      return {
        id: item.id,
        programaNombre,
        fecha: reserva?.fechaSolicitada ?? '',
        turno: reserva?.turno ?? '',
        personas,
        extras: reserva?.addOnsJson ?? null,
        unitPriceCLP,
        subtotalCLP: unitPriceCLP * personas,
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
    <div className="min-h-screen bg-cream">
      {/* Stepper */}
      <ReservaStepper currentStep={3} />

      {/* Page header */}
      <div className="bg-forest text-cream py-10 lg:py-14">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <span className="font-ui text-xs tracking-widest uppercase text-ember mb-3 block">
            Paso 3
          </span>
          <h1 className="font-display text-3xl font-bold lg:text-4xl">
            Mis datos
          </h1>
          <p className="mt-3 font-body text-cream/70 text-sm leading-relaxed max-w-lg">
            Completa tus datos de contacto para registrar la reserva.
          </p>
        </div>
      </div>

      {/* Checkout form */}
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10 lg:py-14">
        <CheckoutClient
          summary={summary}
          cartId={cartId}
          termsVersion={CURRENT_TERMS_VERSION}
        />
      </div>
    </div>
  )
}
