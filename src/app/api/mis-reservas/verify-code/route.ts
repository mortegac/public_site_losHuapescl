/**
 * POST /api/mis-reservas/verify-code  { email, code }
 *
 * Valida el código OTP vía la query server-side verifyAccessCode (Lambda) y
 * devuelve las órdenes del email (resumen no sensible) si el código es correcto.
 */

import { NextRequest, NextResponse } from 'next/server'
import { gql } from '@/lib/appsync'
import { rateLimited, clientIp } from '@/lib/rate-limit'

export interface MisReservaOrder {
  publicCode: string
  estado: string
  totalCLP: number
  currency: string | null
  expiresAt: string | null
  linesJson: string | null
}

interface VerifyData {
  verifyAccessCode: {
    ok: boolean
    orders: MisReservaOrder[] | null
  } | null
}

const VERIFY_CODE = `
  query VerifyAccessCode($email: String!, $code: String!) {
    verifyAccessCode(email: $email, code: $code) {
      ok
      orders { publicCode estado totalCLP currency expiresAt linesJson }
    }
  }
`

export async function POST(req: NextRequest) {
  if (rateLimited(clientIp(req), 8, 60_000, 'verify-code')) {
    return NextResponse.json(
      { success: false, error: 'Demasiados intentos. Espera un momento.' },
      { status: 429 }
    )
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ success: false, error: 'Formato inválido.' }, { status: 400 })
  }
  const b = (body ?? {}) as Record<string, unknown>
  const email = typeof b.email === 'string' ? b.email.trim() : ''
  const code = typeof b.code === 'string' ? b.code.trim() : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code)) {
    return NextResponse.json({ success: false, error: 'Datos inválidos.' }, { status: 422 })
  }

  try {
    const data = await gql<VerifyData>(VERIFY_CODE, { email, code })
    const res = data.verifyAccessCode
    if (!res || !res.ok) {
      return NextResponse.json(
        { success: false, error: 'Código inválido o vencido.' },
        { status: 401 }
      )
    }
    return NextResponse.json({ success: true, orders: res.orders ?? [] })
  } catch (err) {
    console.error('[/api/mis-reservas/verify-code] error:', err)
    return NextResponse.json({ success: false, error: 'No se pudo validar el código.' }, { status: 502 })
  }
}
