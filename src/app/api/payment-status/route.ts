import { NextRequest, NextResponse } from 'next/server'
import { gql } from '@/lib/appsync'
import { rateLimited, clientIp } from '@/lib/rate-limit'

interface MercadopagoStatusData {
  mercadopagoStatus: {
    status: string
    amount: number | null
    glosa: string | null
  } | null
}

// Pedimos solo lo necesario para la página de retorno; sin externalReference ni
// paymentMethodId (info interna). El backend ya no devuelve PII (payerEmail/tarjeta).
const MERCADOPAGO_STATUS_QUERY = `
  query GetPaymentStatus($p: String!) {
    mercadopagoStatus(paymentId: $p) { status amount glosa }
  }
`

export async function GET(req: NextRequest) {
  if (rateLimited(clientIp(req))) {
    return NextResponse.json({ success: false, error: 'Demasiadas solicitudes.' }, { status: 429 })
  }

  const paymentId = req.nextUrl.searchParams.get('paymentId')
  if (!paymentId || paymentId.trim().length === 0) {
    return NextResponse.json({ success: false, error: 'paymentId requerido.' }, { status: 400 })
  }

  try {
    const data = await gql<MercadopagoStatusData>(MERCADOPAGO_STATUS_QUERY, { p: paymentId.trim() })
    const p = data.mercadopagoStatus
    if (!p) {
      return NextResponse.json({ success: false, error: 'Pago no encontrado.' }, { status: 404 })
    }
    // Respuesta mínima: estado + monto + glosa (para mostrar la confirmación).
    return NextResponse.json(
      { success: true, payment: { status: p.status, amount: p.amount, glosa: p.glosa } },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (err) {
    console.error('[/api/payment-status] error:', err)
    return NextResponse.json(
      { success: false, error: 'No se pudo consultar el estado del pago.' },
      { status: 502 }
    )
  }
}
