/**
 * POST /api/cart/add
 *
 * Paso "Mi reserva": pre-agenda una experiencia y la agrega al carro.
 * Server-side (sin MercadoPago, sin email): resuelve el programa por slug,
 * crea/reutiliza el Cliente, crea la Reserva, crea/reutiliza el ShoppingCart
 * (cookie HttpOnly lh_cart_id) + su ShoppingCartDetail, y recomputa el total.
 * Devuelve { cartId } y setea la cookie para que /reservar/carro lo lea.
 *
 * SEGURIDAD: el precio/monto se computa desde Programa.precioPersonaCLP en DB,
 * nunca del cliente. estado/totalEstimado de la Reserva son campos ADMIN (no se
 * pueden fijar por api key). El total autoritativo final lo recomputa el Lambda
 * createGuestOrder al confirmar.
 */

import { NextRequest, NextResponse } from 'next/server'
import { gql } from '@/lib/appsync'
import { rateLimited, clientIp } from '@/lib/rate-limit'

const ASADO_PRICE_PER_PERSON_CLP = 40000

interface AddInput {
  programaSlug: string
  nombre: string
  apellidos?: string
  email: string
  prefijo?: string
  telefono: string
  personas: number
  fecha: string
  programaFechaId?: string
  turno?: string
  asado?: boolean
  mensaje?: string
  consent: boolean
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
const CREATE_CLIENTE = `
  mutation CreateCliente($input: CreateClienteInput!) { createCliente(input: $input) { id } }
`
const CREATE_RESERVA = `
  mutation CreateReserva($input: CreateReservaInput!) { createReserva(input: $input) { id } }
`
const GET_CART = `
  query GetCart($id: ID!) { getShoppingCart(id: $id) { id status totalPrice clienteId } }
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
    typeof b.nombre === 'string' && b.nombre.trim().length > 0 &&
    typeof b.email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email.trim()) &&
    typeof b.telefono === 'string' && b.telefono.trim().length > 0 &&
    typeof b.personas === 'number' && b.personas > 0 &&
    typeof b.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.fecha.trim()) &&
    b.consent === true
  )
}

async function resolvePrograma(slug: string): Promise<ProgramaRec | null> {
  const data = await gql<{ listProgramas: { items: ProgramaRec[] } }>(LIST_PROGRAMAS)
  return data.listProgramas.items.find((p) => p.slug === slug) ?? null
}

export async function POST(req: NextRequest) {
  if (rateLimited(clientIp(req), 10, 60_000, 'cart-add')) {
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

    // 2) Carro existente (cookie) reutilizable, o nuevo.
    const cookieCartId = req.cookies.get('lh_cart_id')?.value?.trim()
    let cartId: string | undefined
    let clienteId: string | undefined
    let prevTotal = 0

    if (cookieCartId) {
      const cartData = await gql<{ getShoppingCart: { id: string; status: string; totalPrice: number | null; clienteId: string | null } | null }>(
        GET_CART,
        { id: cookieCartId }
      )
      const cart = cartData.getShoppingCart
      if (cart && (cart.status === 'PENDING' || cart.status === 'DRAFT')) {
        cartId = cart.id
        clienteId = cart.clienteId ?? undefined
        prevTotal = Number(cart.totalPrice ?? 0)
      }
    }

    // 3) Cliente (reutiliza el del carro; si no, crea).
    if (!clienteId) {
      const cli = await gql<{ createCliente: { id: string } }>(CREATE_CLIENTE, {
        input: {
          nombre: body.nombre.trim(),
          apellidos: (body.apellidos ?? '').trim(),
          email: body.email.trim(),
          telefono: body.telefono.trim(),
          prefijo: (body.prefijo ?? '+56').trim(),
          rut: '',
        },
      })
      clienteId = cli.createCliente.id
    }

    // 4) Carro: crea si no había reutilizable.
    if (!cartId) {
      const created = await gql<{ createShoppingCart: { id: string } }>(CREATE_CART, {
        input: { totalPrice: amount, status: 'PENDING', clienteId },
      })
      cartId = created.createShoppingCart.id
    } else {
      await gql(UPDATE_CART, { input: { id: cartId, totalPrice: prevTotal + amount } })
    }

    // 5) Reserva (pre-agenda). estado/totalEstimado son campos ADMIN → no se fijan aquí.
    const fecha = body.fecha.trim()
    const reservaInput: Record<string, unknown> = {
      programaId: programa.id,
      clienteId,
      nombre: body.nombre.trim(),
      apellidos: (body.apellidos ?? '').trim(),
      email: body.email.trim(),
      telefono: body.telefono.trim(),
      prefijo: (body.prefijo ?? '+56').trim(),
      personas,
      asadoAcampado: Boolean(body.asado),
      mensaje: body.mensaje ? body.mensaje.trim() : null,
      fechaSolicitada: fecha,
      consent: true,
      source: 'web',
      yearMonth: fecha.slice(0, 7),
    }
    if (body.programaFechaId) reservaInput.programaFechaId = String(body.programaFechaId)
    if (body.turno) reservaInput.turno = body.turno

    const reserva = await gql<{ createReserva: { id: string } }>(CREATE_RESERVA, { input: reservaInput })
    const reservaId = reserva.createReserva.id

    // 6) Línea del carro.
    await gql(CREATE_DETAIL, {
      input: {
        cartId,
        reservaId,
        tipo: 'PROGRAMA',
        quantity: personas,
        amount,
        detail: programa.nombre,
        // Snapshot no sensible para el carro (la Reserva no es legible por api key).
        metaJson: JSON.stringify({
          fecha,
          turno: body.turno ?? null,
          programaNombre: programa.nombre,
          unitPriceCLP: unit,
          asado: Boolean(body.asado),
        }),
      },
    })

    // 7) Cookie HttpOnly en path '/' (debe llegar a /reservar/* y /api/*).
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
