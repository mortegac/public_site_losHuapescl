/**
 * GET /api/order-status?code=LH-YYYY-XXXXX
 *
 * Consulta una Order por publicCode vía la query server-side getGuestOrderStatus
 * (Lambda). Devuelve SOLO campos no sensibles (sin cliente/email/teléfono) para
 * el voucher de confirmación. Las líneas vienen del snapshot linesJson.
 */

import { NextRequest, NextResponse } from 'next/server'
import { gql } from '@/lib/appsync'
import { rateLimited, clientIp } from '@/lib/rate-limit'

export interface OrderReserva {
  id: string
  programaNombre: string
  fecha: string | null
  turno: string | null
  personas: number | null
}

export interface OrderStatusResult {
  publicCode: string
  estado: string
  totalCLP: number
  currency: string
  expiresAt: string | null
  reservas: OrderReserva[]
}

interface GetGuestOrderStatusData {
  getGuestOrderStatus: {
    publicCode: string
    estado: string
    totalCLP: number
    currency: string | null
    expiresAt: string | null
    linesJson: string | null
  } | null
}

interface LineSnapshot {
  programa?: string
  fecha?: string | null
  turno?: string | null
  personas?: number | null
}

const GET_GUEST_ORDER_STATUS = `
  query GetGuestOrderStatus($publicCode: String!) {
    getGuestOrderStatus(publicCode: $publicCode) {
      publicCode
      estado
      totalCLP
      currency
      expiresAt
      linesJson
    }
  }
`

export async function GET(req: NextRequest) {
  // Anti-enumeración: límite por IP (el código es la capability de consulta).
  // La respuesta ya es sin PII, pero esto frena el brute-force de códigos.
  if (rateLimited(clientIp(req), 10, 60_000, 'order-status')) {
    return NextResponse.json(
      { success: false, error: 'Demasiadas consultas. Espera un momento.' },
      { status: 429 }
    )
  }

  const code = req.nextUrl.searchParams.get('code')

  if (!code || !/^LH-\d{4}-[A-Z0-9]{5}$/.test(code.trim())) {
    return NextResponse.json({ success: false, error: 'Código de orden inválido.' }, { status: 400 })
  }

  let data: GetGuestOrderStatusData
  try {
    data = await gql<GetGuestOrderStatusData>(GET_GUEST_ORDER_STATUS, { publicCode: code.trim() })
  } catch (err) {
    console.error('[/api/order-status] AppSync error:', err)
    return NextResponse.json({ success: false, error: 'Error al consultar la orden.' }, { status: 502 })
  }

  const order = data.getGuestOrderStatus
  if (!order) {
    return NextResponse.json({ success: false, error: 'Orden no encontrada.' }, { status: 404 })
  }

  let lines: LineSnapshot[] = []
  try {
    lines = JSON.parse(order.linesJson ?? '[]') as LineSnapshot[]
  } catch {
    lines = []
  }

  const reservas: OrderReserva[] = lines.map((l, i) => ({
    id: String(i),
    programaNombre: l.programa ?? 'Programa',
    fecha: l.fecha ?? null,
    turno: l.turno ?? null,
    personas: l.personas ?? null,
  }))

  const result: OrderStatusResult = {
    publicCode: order.publicCode,
    estado: order.estado,
    totalCLP: order.totalCLP,
    currency: order.currency ?? 'CLP',
    expiresAt: order.expiresAt,
    reservas,
  }

  return NextResponse.json({ success: true, order: result }, { headers: { 'Cache-Control': 'no-store' } })
}
