/**
 * POST /api/cart/add
 *
 * Paso "Mi reserva": agrega una experiencia (programa + fecha + personas + asado)
 * al carro. NO pide datos personales — esos se solicitan una sola vez en el paso
 * "Mis datos" (checkout). Server-side: resuelve el programa por slug, crea/reutiliza
 * el ShoppingCart (cookie HttpOnly lh_cart_id) + una ShoppingCartDetail con un
 * snapshot metaJson de la línea. El Cliente y las Reservas se crean al confirmar
 * (Lambda createGuestOrder), con los datos del titular.
 *
 * SEGURIDAD: el precio/monto se computa desde Programa.precioPersonaCLP en DB.
 */

import { NextRequest, NextResponse } from 'next/server'
import { gql } from '@/lib/appsync'
import { rateLimited, clientIp } from '@/lib/rate-limit'

const ASADO_PRICE_PER_PERSON_CLP = 40000

interface AddInput {
  programaSlug: string
  personas: number
  fecha: string
  programaFechaId?: string
  turno?: string
  asado?: boolean
  mensaje?: string
}

interface ProgramaRec {
  id: string
  slug: string
  nombre: string
  precioPersonaCLP: number | null
}

const LIST_PROGRAMAS = `
  query ListProgramas {
    listProgramas { items { id slug nombre precioPersonaCLP } }
  }
`
const GET_CART = `
  query GetCart($id: ID!) { getShoppingCart(id: $id) { id status totalPrice } }
`
const CREATE_CART = `
  mutation CreateCart($input: CreateShoppingCartInput!) { createShoppingCart(input: $input) { id } }
`
const UPDATE_CART = `
  mutation UpdateCart($input: UpdateShoppingCartInput!) { updateShoppingCart(input: $input) { id } }
`
const CREATE_DETAIL = `
  mutation CreateDetail($input: CreateShoppingCartDetailInput!) { createShoppingCartDetail(input: $input) { id } }
`

function validate(body: unknown): body is AddInput {
  if (!body || typeof body !== 'object') return false
  const b = body as Record<string, unknown>
  return (
    typeof b.programaSlug === 'string' && b.programaSlug.trim().length > 0 &&
    typeof b.personas === 'number' && b.personas > 0 &&
    typeof b.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.fecha.trim())
  )
}

async function resolvePrograma(slug: string): Promise<ProgramaRec | null> {
  const data = await gql<{ listProgramas: { items: ProgramaRec[] } }>(LIST_PROGRAMAS)
  return data.listProgramas.items.find((p) => p.slug === slug) ?? null
}

export async function POST(req: NextRequest) {
  if (rateLimited(clientIp(req), 15, 60_000, 'cart-add')) {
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
  if (!validate(body)) {
    return NextResponse.json(
      { success: false, error: 'Faltan campos obligatorios o formato incorrecto.' },
      { status: 422 }
    )
  }

  try {
    // 1) Programa + precio autoritativo (server-side).
    const programa = await resolvePrograma(body.programaSlug.trim())
    if (!programa) {
      return NextResponse.json({ success: false, error: 'Programa no encontrado.' }, { status: 404 })
    }
    const personas = Math.max(1, Math.floor(body.personas))
    const unit = Number(programa.precioPersonaCLP ?? 0)
    const amount = unit * personas + (body.asado ? ASADO_PRICE_PER_PERSON_CLP * personas : 0)
    const fecha = body.fecha.trim()

    // 2) Carro existente (cookie) reutilizable, o nuevo.
    const cookieCartId = req.cookies.get('lh_cart_id')?.value?.trim()
    let cartId: string | undefined
    let prevTotal = 0

    if (cookieCartId) {
      const cartData = await gql<{ getShoppingCart: { id: string; status: string; totalPrice: number | null } | null }>(
        GET_CART, { id: cookieCartId }
      )
      const cart = cartData.getShoppingCart
      if (cart && (cart.status === 'PENDING' || cart.status === 'DRAFT')) {
        cartId = cart.id
        prevTotal = Number(cart.totalPrice ?? 0)
      }
    }

    if (!cartId) {
      const created = await gql<{ createShoppingCart: { id: string } }>(CREATE_CART, {
        input: { totalPrice: amount, status: 'PENDING' },
      })
      cartId = created.createShoppingCart.id
    } else {
      await gql(UPDATE_CART, { input: { id: cartId, totalPrice: prevTotal + amount } })
    }

    // 3) Línea del carro con snapshot (sin Reserva aún; se crea en el checkout).
    await gql(CREATE_DETAIL, {
      input: {
        cartId,
        tipo: 'PROGRAMA',
        quantity: personas,
        amount,
        detail: programa.nombre,
        metaJson: JSON.stringify({
          programaId: programa.id,
          programaFechaId: body.programaFechaId ?? null,
          fecha,
          turno: body.turno ?? null,
          programaNombre: programa.nombre,
          unitPriceCLP: unit,
          asado: Boolean(body.asado),
          mensaje: body.mensaje ? String(body.mensaje).trim() : null,
        }),
      },
    })

    // 4) Cookie HttpOnly en path '/' (llega a /reservar/* y /api/*).
    const res = NextResponse.json({ success: true, cartId })
    res.cookies.set('lh_cart_id', cartId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 2,
    })
    return res
  } catch (err) {
    console.error('[/api/cart/add] error:', err)
    return NextResponse.json(
      { success: false, error: 'No se pudo agregar la experiencia al carro.' },
      { status: 502 }
    )
  }
}
