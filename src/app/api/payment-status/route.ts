import { NextRequest, NextResponse } from 'next/server'
import { gql } from '@/lib/appsync'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface MercadopagoStatusData {
  mercadopagoStatus: {
    paymentId: string
    status: string
    statusDetail: string | null
    amount: number | null
    glosa: string | null
    externalReference: string | null
    paymentMethodId: string | null
    dateApproved: string | null
  } | null
}

// ---------------------------------------------------------------------------
// Query
// ---------------------------------------------------------------------------

const MERCADOPAGO_STATUS_QUERY = `
  query GetPaymentStatus($p: String!) {
    mercadopagoStatus(paymentId: $p) {
      paymentId
      status
      statusDetail
      amount
      glosa
      externalReference
      paymentMethodId
      dateApproved
    }
  }
`

// ---------------------------------------------------------------------------
// GET handler
// ---------------------------------------------------------------------------

export async function GET(req: NextRequest) {
  const paymentId = req.nextUrl.searchParams.get('paymentId')

  if (!paymentId || paymentId.trim().length === 0) {
    return NextResponse.json(
      { success: false, error: 'Parámetro paymentId requerido.' },
      { status: 400 }
    )
  }

  try {
    const data = await gql<MercadopagoStatusData>(MERCADOPAGO_STATUS_QUERY, {
      p: paymentId.trim(),
    })

    if (!data.mercadopagoStatus) {
      return NextResponse.json(
        { success: false, error: 'Pago no encontrado.' },
        { status: 404 }
      )
    }

    return NextResponse.json(
      { success: true, payment: data.mercadopagoStatus },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (err) {
    console.error('[/api/payment-status] Error:', err)
    return NextResponse.json(
      { success: false, error: 'No se pudo consultar el estado del pago.' },
      { status: 502 }
    )
  }
}
