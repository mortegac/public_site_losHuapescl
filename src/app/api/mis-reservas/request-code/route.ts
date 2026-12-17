/**
 * POST /api/mis-reservas/request-code  { email }
 *
 * Solicita un código de acceso OTP. Delega en la mutación server-side
 * requestAccessCode (Lambda), que genera, guarda (hash) y ENVÍA el código por
 * email. El código nunca vuelve al cliente. Respuesta uniforme (no revela si el
 * email existe).
 */

import { NextRequest, NextResponse } from 'next/server'
import { gql } from '@/lib/appsync'
import { rateLimited, clientIp } from '@/lib/rate-limit'

const REQUEST_CODE = `
  mutation RequestAccessCode($email: String!) {
    requestAccessCode(email: $email) { ok }
  }
`

export async function POST(req: NextRequest) {
  if (rateLimited(clientIp(req), 3, 60_000, 'req-code')) {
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

  const email =
    body && typeof body === 'object' && typeof (body as Record<string, unknown>).email === 'string'
      ? ((body as Record<string, unknown>).email as string).trim()
      : ''
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ success: false, error: 'Ingresa un correo válido.' }, { status: 422 })
  }

  try {
    await gql(REQUEST_CODE, { email })
  } catch (err) {
    console.error('[/api/mis-reservas/request-code] error:', err)
    // No revelamos detalle; respuesta uniforme.
  }
  // Siempre ok (no revela si el email tiene reservas).
  return NextResponse.json({ success: true })
}
