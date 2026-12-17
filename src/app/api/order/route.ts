/**
 * POST /api/order
 *
 * Crea la orden del carro actual delegando en la mutación server-side
 * `createGuestOrder` (Lambda). El Lambda recomputa el total desde
 * Programa.precioPersonaCLP (nunca del cliente), fuerza estado=AWAITING_PAYMENT,
 * fija publicCode/expiresAt/termsAcceptedAt y engancha las reservas del carro.
 *
 * SEGURIDAD: el modelo Order NO acepta api key — esta es la única vía pública.
 * El cliente solo envía el cartId (referencia) + datos de contacto + versión de
 * términos. MercadoPago no se invoca (pago diferido).
 */

import { NextRequest, NextResponse } from 'next/server'
import { gql } from '@/lib/appsync'
import { rateLimited, clientIp } from '@/lib/rate-limit'

interface OrderInput {
  cartId: string
  nombre: string
  apellidos: string
  email: string
  prefijo: string
  telefono: string
  termsVersion: string
}

interface CreateGuestOrderData {
  createGuestOrder: {
    publicCode: string
    orderId: string
    totalCLP: number
    expiresAt: string | null
  } | null
}

const CREATE_GUEST_ORDER = `
  mutation CreateGuestOrder(
    $cartId: String!
    $nombre: String!
    $apellidos: String
    $email: String!
    $telefono: String!
    $prefijo: String
    $termsVersion: String!
  ) {
    createGuestOrder(
      cartId: $cartId
      nombre: $nombre
      apellidos: $apellidos
      email: $email
      telefono: $telefono
      prefijo: $prefijo
      termsVersion: $termsVersion
    ) {
      publicCode
      orderId
      totalCLP
      expiresAt
    }
  }
`

function validateInput(body: unknown): body is OrderInput {
  if (!body || typeof body !== 'object') return false
  const b = body as Record<string, unknown>
  return (
    typeof b.cartId === 'string' && b.cartId.trim().length > 0 &&
    typeof b.nombre === 'string' && b.nombre.trim().length > 0 &&
    typeof b.email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email.trim()) &&
    typeof b.telefono === 'string' && b.telefono.trim().length > 0 &&
    typeof b.termsVersion === 'string' && b.termsVersion.trim().length > 0
  )
}

export async function POST(req: NextRequest) {
  if (rateLimited(clientIp(req), 5, 60_000)) {
    return NextResponse.json(
      { success: false, error: 'Demasiadas solicitudes. Espera un momento.' },
      { status: 429 }
    )
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ success: false, error: 'Formato inválido.' }, { status: 400 })
  }

  if (!validateInput(body)) {
    return NextResponse.json(
      { success: false, error: 'Faltan campos obligatorios o formato incorrecto.' },
      { status: 422 }
    )
  }

  try {
    const data = await gql<CreateGuestOrderData>(CREATE_GUEST_ORDER, {
      cartId: body.cartId.trim(),
      nombre: body.nombre.trim(),
      apellidos: (body.apellidos ?? '').trim(),
      email: body.email.trim(),
      telefono: body.telefono.trim(),
      prefijo: (body.prefijo ?? '').trim(),
      termsVersion: body.termsVersion.trim(),
    })
    const order = data.createGuestOrder
    if (!order) {
      return NextResponse.json(
        { success: false, error: 'No se pudo registrar la orden.' },
        { status: 502 }
      )
    }
    return NextResponse.json({
      success: true,
      orderId: order.orderId,
      publicCode: order.publicCode,
    })
  } catch (err) {
    console.error('[/api/order] createGuestOrder error:', err)
    return NextResponse.json(
      { success: false, error: 'No se pudo registrar la orden. Intenta nuevamente.' },
      { status: 502 }
    )
  }
}
