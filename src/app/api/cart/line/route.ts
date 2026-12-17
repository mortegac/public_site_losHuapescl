/**
 * DELETE /api/cart/line
 *
 * Removes a ShoppingCartDetail (line) from the cart.
 * Returns updated cart summary so the client can re-render without a full
 * page refresh.
 *
 * Body: { lineId: string }
 *
 * The cart cookie (lh_cart_id) is read server-side to verify ownership.
 * Server re-computes all totals from AppSync — never trusts client amounts.
 */

import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { gql } from '@/lib/appsync'
import { rateLimited, clientIp } from '@/lib/rate-limit'
import type { CartSummary, CartLine } from '@/app/reservar/carro/CarroClient'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface GetCartLineData {
  getShoppingCartDetail: {
    id: string
    cartId: string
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
  } | null
}

interface DeleteCartLineData {
  deleteShoppingCartDetail: { id: string }
}

interface GetCartAfterDeleteData {
  getShoppingCart: {
    id: string
    totalPrice: number | null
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

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

const GET_CART_LINE_QUERY = `
  query GetCartLine($id: ID!) {
    getShoppingCartDetail(id: $id) {
      id
      cartId
      quantity
      amount
      detail
      reserva {
        id
        fechaSolicitada
        turno
        personas
        addOnsJson
        programa { nombre precioPersonaCLP }
      }
    }
  }
`

const DELETE_CART_LINE_MUTATION = `
  mutation DeleteCartLine($id: ID!) {
    deleteShoppingCartDetail(input: { id: $id }) { id }
  }
`

const GET_CART_AFTER_DELETE_QUERY = `
  query GetCartAfterDelete($id: ID!) {
    getShoppingCart(id: $id) {
      id
      totalPrice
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
            programa { nombre precioPersonaCLP }
          }
        }
      }
    }
  }
`

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

export async function DELETE(req: NextRequest) {
  if (rateLimited(clientIp(req), 20, 60_000)) {
    return NextResponse.json(
      { success: false, error: 'Demasiadas solicitudes.' },
      { status: 429 }
    )
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ success: false, error: 'Formato inválido.' }, { status: 400 })
  }

  const lineId =
    body && typeof body === 'object' && typeof (body as Record<string, unknown>).lineId === 'string'
      ? ((body as Record<string, unknown>).lineId as string).trim()
      : ''

  if (!lineId) {
    return NextResponse.json(
      { success: false, error: 'lineId requerido.' },
      { status: 422 }
    )
  }

  // Verify ownership via cart cookie
  const cookieStore = await cookies()
  const cartId = cookieStore.get('lh_cart_id')?.value ?? null

  if (!cartId) {
    return NextResponse.json(
      { success: false, error: 'No hay carro activo.' },
      { status: 403 }
    )
  }

  // Verify this line belongs to the user's cart
  let lineData: GetCartLineData
  try {
    lineData = await gql<GetCartLineData>(GET_CART_LINE_QUERY, { id: lineId })
  } catch (err) {
    console.error('[/api/cart/line] get line error:', err)
    return NextResponse.json(
      { success: false, error: 'No se pudo verificar la línea.' },
      { status: 502 }
    )
  }

  const line = lineData.getShoppingCartDetail
  if (!line || line.cartId !== cartId) {
    return NextResponse.json(
      { success: false, error: 'Línea no encontrada o no pertenece a este carro.' },
      { status: 404 }
    )
  }

  // Delete the line
  try {
    await gql<DeleteCartLineData>(DELETE_CART_LINE_MUTATION, { id: lineId })
  } catch (err) {
    console.error('[/api/cart/line] delete error:', err)
    return NextResponse.json(
      { success: false, error: 'No se pudo eliminar la línea.' },
      { status: 502 }
    )
  }

  // Fetch updated cart to compute fresh totals server-side
  let updatedCart: GetCartAfterDeleteData
  try {
    updatedCart = await gql<GetCartAfterDeleteData>(GET_CART_AFTER_DELETE_QUERY, {
      id: cartId,
    })
  } catch (err) {
    console.error('[/api/cart/line] get updated cart error:', err)
    // Return success without summary — client will refresh
    return NextResponse.json({ success: true })
  }

  const cart = updatedCart.getShoppingCart
  if (!cart) {
    return NextResponse.json({ success: true })
  }

  const rawItems = cart.items?.items ?? []

  // Server-compute all totals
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

  const summary: CartSummary = {
    cartId: cart.id,
    totalExperiencias: lines.length,
    totalParticipaciones,
    subtotalCLP,
    totalCLP: cart.totalPrice != null ? cart.totalPrice : subtotalCLP,
    lines,
  }

  return NextResponse.json({ success: true, summary })
}
