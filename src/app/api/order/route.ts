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
 *
 * F-020: el email de confirmación lo envía el Lambda createGuestOrder vía AWS SES
 * (best-effort, no-fatal). Ya no se usa Resend aquí.
 *
 * ponytail: voucher PDF + recordatorios (F-021) quedan pendientes.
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
  if (rateLimited(clientIp(req), 5, 60_000, 'order')) {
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

  // Anti-IDOR: liga la orden al carro que realmente posee este navegador
  // (cookie HttpOnly lh_cart_id). Si hay cookie y el body apunta a otro carro,
  // se rechaza. Si no hay cookie, se usa el cartId del body (UUID = capability).
  // ponytail: carrito de invitado → no hay owner por-usuario; la cookie es el enlace.
  const cookieCartId = req.cookies.get('lh_cart_id')?.value?.trim()
  const bodyCartId = body.cartId.trim()
  if (cookieCartId && cookieCartId !== bodyCartId) {
    return NextResponse.json(
      { success: false, error: 'El carro no corresponde a esta sesión.' },
      { status: 403 }
    )
  }
  const cartId = cookieCartId || bodyCartId

  try {
    const data = await gql<CreateGuestOrderData>(CREATE_GUEST_ORDER, {
      cartId,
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

    // El email de confirmación lo envía el Lambda createGuestOrder vía SES
    // (AWS, IAM) — ya no se usa Resend aquí.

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
