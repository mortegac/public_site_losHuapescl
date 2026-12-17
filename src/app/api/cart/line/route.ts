/**
 * DELETE /api/cart/line
 *
 * Elimina una línea (ShoppingCartDetail) del carro y devuelve el resumen
 * actualizado. La propiedad se verifica con la cookie HttpOnly lh_cart_id.
 * Los totales se recomputan server-side desde el snapshot metaJson de cada
 * línea (la Reserva tiene PII y no es legible por api key).
 */

import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { gql } from '@/lib/appsync'
import { rateLimited, clientIp } from '@/lib/rate-limit'
import type { CartSummary, CartLine } from '@/app/reservar/carro/CarroClient'

interface LineMeta {
  fecha?: string | null
  turno?: string | null
  programaNombre?: string
  unitPriceCLP?: number
  asado?: boolean
}

interface GetCartLineData {
  getShoppingCartDetail: { id: string; cartId: string } | null
}

interface GetCartData {
  getShoppingCart: {
    id: string
    totalPrice: number | null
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

const GET_CART_LINE_QUERY = `
  query GetCartLine($id: ID!) {
    getShoppingCartDetail(id: $id) { id cartId }
  }
`
const DELETE_CART_LINE_MUTATION = `
  mutation DeleteCartLine($id: ID!) {
    deleteShoppingCartDetail(input: { id: $id }) { id }
  }
`
const GET_CART_QUERY = `
  query GetCart($id: ID!) {
    getShoppingCart(id: $id) {
      id
      totalPrice
      cartDetails {
        items { id quantity amount detail metaJson wasDeleted }
      }
    }
  }
`
const UPDATE_CART_MUTATION = `
  mutation UpdateCart($input: UpdateShoppingCartInput!) {
    updateShoppingCart(input: $input) { id }
  }
`

export async function DELETE(req: NextRequest) {
  if (rateLimited(clientIp(req), 20, 60_000, 'cart-line')) {
    return NextResponse.json({ success: false, error: 'Demasiadas solicitudes.' }, { status: 429 })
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
    return NextResponse.json({ success: false, error: 'lineId requerido.' }, { status: 422 })
  }

  const cookieStore = await cookies()
  const cartId = cookieStore.get('lh_cart_id')?.value ?? null
  if (!cartId) {
    return NextResponse.json({ success: false, error: 'No hay carro activo.' }, { status: 403 })
  }

  // Verifica que la línea pertenezca a este carro (anti-IDOR).
  let lineData: GetCartLineData
  try {
    lineData = await gql<GetCartLineData>(GET_CART_LINE_QUERY, { id: lineId })
  } catch (err) {
    console.error('[/api/cart/line] get line error:', err)
    return NextResponse.json({ success: false, error: 'No se pudo verificar la línea.' }, { status: 502 })
  }
  const line = lineData.getShoppingCartDetail
  if (!line || line.cartId !== cartId) {
    return NextResponse.json(
      { success: false, error: 'Línea no encontrada o no pertenece a este carro.' },
      { status: 404 }
    )
  }

  try {
    await gql(DELETE_CART_LINE_MUTATION, { id: lineId })
  } catch (err) {
    console.error('[/api/cart/line] delete error:', err)
    return NextResponse.json({ success: false, error: 'No se pudo eliminar la línea.' }, { status: 502 })
  }

  // Recomputa el carro desde las líneas restantes.
  let updated: GetCartData
  try {
    updated = await gql<GetCartData>(GET_CART_QUERY, { id: cartId })
  } catch (err) {
    console.error('[/api/cart/line] get updated cart error:', err)
    return NextResponse.json({ success: true })
  }

  const cart = updated.getShoppingCart
  if (!cart) return NextResponse.json({ success: true })

  const rawItems = (cart.cartDetails?.items ?? []).filter((it) => !it.wasDeleted)

  const lines: CartLine[] = rawItems.map((item) => {
    let meta: LineMeta = {}
    try {
      meta = item.metaJson ? (JSON.parse(item.metaJson) as LineMeta) : {}
    } catch {
      meta = {}
    }
    const personas = item.quantity ?? 1
    const unitPriceCLP =
      meta.unitPriceCLP != null ? meta.unitPriceCLP : personas > 0 ? Math.round(item.amount / personas) : item.amount
    return {
      id: item.id,
      programaNombre: meta.programaNombre ?? item.detail ?? 'Programa',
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

  // Mantén cart.totalPrice coherente con las líneas restantes.
  if (Math.round(cart.totalPrice ?? 0) !== Math.round(subtotalCLP)) {
    try {
      await gql(UPDATE_CART_MUTATION, { input: { id: cartId, totalPrice: subtotalCLP } })
    } catch (err) {
      console.error('[/api/cart/line] update total error (non-fatal):', err)
    }
  }

  const summary: CartSummary = {
    cartId: cart.id,
    totalExperiencias: lines.length,
    totalParticipaciones,
    subtotalCLP,
    totalCLP: subtotalCLP,
    lines,
  }

  return NextResponse.json({ success: true, summary })
}
