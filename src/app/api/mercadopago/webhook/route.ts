/**
 * POST /api/mercadopago/webhook
 *
 * Endpoint de notificaciones (IPN) de MercadoPago. Relay delgado: reenvía el id
 * del pago y las cabeceras de firma al Lambda processMpWebhook, que valida la
 * firma HMAC (x-signature) con la clave secreta y promueve la Order.
 *
 * No valida la firma aquí (el secreto vive solo en el Lambda/IAM). Responde 200
 * cuando el relay se procesó; 500 ante fallo transitorio para que MP reintente.
 */

import { NextRequest, NextResponse } from 'next/server'
import { gql } from '@/lib/appsync'

const PROCESS_WEBHOOK = `
  mutation ProcessMpWebhook($topic: String, $dataId: String!, $xSignature: String, $xRequestId: String) {
    processMpWebhook(topic: $topic, dataId: $dataId, xSignature: $xSignature, xRequestId: $xRequestId) { ok }
  }
`

export async function POST(req: NextRequest) {
  try {
    const url = req.nextUrl
    // El id/topic pueden venir por query (?type=payment&data.id=123) o en el body JSON.
    let topic = url.searchParams.get('type') || url.searchParams.get('topic') || ''
    let dataId = url.searchParams.get('data.id') || url.searchParams.get('id') || ''

    try {
      const body = (await req.json()) as { type?: string; topic?: string; data?: { id?: string | number }; id?: string | number }
      topic = topic || body.type || body.topic || ''
      const bid = body.data?.id ?? body.id
      dataId = dataId || (bid != null ? String(bid) : '')
    } catch {
      // sin body JSON — se usan los query params
    }

    if (!dataId) {
      // Nada que procesar (p. ej. notificación de merchant_order sin id de pago).
      return NextResponse.json({ ok: true })
    }

    const xSignature = req.headers.get('x-signature') ?? ''
    const xRequestId = req.headers.get('x-request-id') ?? ''

    await gql(PROCESS_WEBHOOK, { topic: topic || null, dataId, xSignature, xRequestId })
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[/api/mercadopago/webhook] relay error:', err)
    // 500 → MercadoPago reintenta la notificación.
    return NextResponse.json({ ok: false }, { status: 500 })
  }
}
