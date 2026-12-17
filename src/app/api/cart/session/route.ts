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

  // Set HttpOnly cookie — 2-hour expiry to cover the reservation window
  res.cookies.set('lh_cart_id', cartId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/reservar',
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
  res.cookies.delete('lh_cart_id')
  return res
}
