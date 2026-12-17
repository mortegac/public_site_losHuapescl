/**
 * POST /api/cart/session
 *
 * Sets the lh_cart_id HttpOnly cookie when a ShoppingCart is created.
 * Called by the existing /api/checkout and /api/reservas flows after
 * a ShoppingCart record is created in AppSync.
 *
 * Body: { cartId: string }
 *
 * The cartId is NOT sensitive — it's a public UUID reference to a
 * ShoppingCart record. HttpOnly prevents XSS-based theft of the reference.
 *
 * SEGURIDAD (modelo de capability): es un carrito de INVITADO, no hay identidad
 * de usuario que autorizar. La propiedad del carro = poseer su UUID (no adivinable,
 * generado por AppSync). Esta cookie es el "bearer" de esa capability, acotada a
 * /reservar + HttpOnly. El abuso exigiría conocer el UUID de otro; además el Lambda
 * createGuestOrder tiene guard de estado (un carro ya procesado no se re-procesa).
 * ponytail: owner real por-usuario requeriría login o token firmado en el enlace.
 */

import { NextRequest, NextResponse } from 'next/server'

export async function POST(req: NextRequest) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ success: false, error: 'Formato inválido.' }, { status: 400 })
  }

  const cartId =
    body && typeof body === 'object' && typeof (body as Record<string, unknown>).cartId === 'string'
      ? ((body as Record<string, unknown>).cartId as string).trim()
      : ''

  if (!cartId) {
    return NextResponse.json({ success: false, error: 'cartId requerido.' }, { status: 422 })
  }

  const res = NextResponse.json({ success: true })

  // Set HttpOnly cookie — 2-hour expiry to cover the reservation window.
  // path '/' para que llegue a /reservar/* y /api/* (checkout, order, carro).
  res.cookies.set('lh_cart_id', cartId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 2, // 2 hours
  })

  return res
}

/**
 * DELETE /api/cart/session
 *
 * Clears the lh_cart_id cookie (after order is confirmed or user abandons).
 */
export async function DELETE() {
  const res = NextResponse.json({ success: true })
  res.cookies.set('lh_cart_id', '', { httpOnly: true, path: '/', maxAge: 0 })
  return res
}
