/**
 * POST /api/mercadopago/start  { publicCode, email? }
 *
 * Inicia el pago de una Order por MercadoPago Checkout Pro. Delega en la mutación
 * server-side startOrderPayment (Lambda), que calcula el monto desde la Order y
 * crea la preferencia. Devuelve { initPoint } para redirigir a la pasarela.
 *
 * Gated por NEXT_PUBLIC_MP_ENABLED: si MP no está habilitado, responde 503 y el
 * checkout continúa con el flujo "pendiente de pago" actual.
 */

import { NextRequest, NextResponse } from 'next/server'
import { gql } from '@/lib/appsync'
import { rateLimited, clientIp } from '@/lib/rate-limit'

const START_PAYMENT = `
  mutation StartOrderPayment($publicCode: String!, $payerEmail: String) {
    startOrderPayment(publicCode: $publicCode, payerEmail: $payerEmail) {
      preferenceId
      initPoint
    }
  }
`

interface StartData {
  startOrderPayment: { preferenceId: string | null; initPoint: string | null } | null
}

export async function POST(req: NextRequest) {
  if (process.env.NEXT_PUBLIC_MP_ENABLED !== 'true') {
    return NextResponse.json({ success: false, error: 'Pago en línea no habilitado.' }, { status: 503 })
  }
  if (rateLimited(clientIp(req), 8, 60_000, 'mp-start')) {
    return NextResponse.json({ success: false, error: 'Demasiadas solicitudes.' }, { status: 429 })
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ success: false, error: 'Formato inválido.' }, { status: 400 })
  }
  const b = (body ?? {}) as Record<string, unknown>
  const publicCode = typeof b.publicCode === 'string' ? b.publicCode.trim() : ''
  const email = typeof b.email === 'string' ? b.email.trim() : ''
  if (!/^LH-\d{4}-[A-Z0-9]{5}$/.test(publicCode)) {
    return NextResponse.json({ success: false, error: 'Código de orden inválido.' }, { status: 422 })
  }

  try {
    const data = await gql<StartData>(START_PAYMENT, { publicCode, payerEmail: email || null })
    const initPoint = data.startOrderPayment?.initPoint
    if (!initPoint) {
      return NextResponse.json({ success: false, error: 'No se pudo iniciar el pago.' }, { status: 502 })
    }
    return NextResponse.json({ success: true, initPoint })
  } catch (err) {
    console.error('[/api/mercadopago/start] error:', err)
    return NextResponse.json({ success: false, error: 'No se pudo iniciar el pago.' }, { status: 502 })
  }
}
