import { NextRequest, NextResponse } from 'next/server'
import { gql } from '@/lib/appsync'
import { rateLimited, clientIp } from '@/lib/rate-limit'

// ---------------------------------------------------------------------------
// SEGURIDAD: el checkout NO confía montos/cantidades del cliente. Todo (personas,
// email, clienteId, programa, precio) se deriva de la Reserva en la base de datos.
// El body solo aporta el reservaId.
// ---------------------------------------------------------------------------

interface GetReservaData {
  getReserva: {
    id: string
    personas: number | null
    email: string | null
    clienteId: string | null
    programaId: string | null
  } | null
}

interface GetProgramaData {
  getPrograma: { id: string; nombre: string; precioPersonaCLP: number | null } | null
}

interface CreateShoppingCartData { createShoppingCart: { id: string } }
interface CreateShoppingCartDetailData { createShoppingCartDetail: { id: string } }
interface MercadopagoStartData {
  mercadopagoStart: { preferenceId: string; initPoint: string; sandboxInitPoint: string | null }
}

const GET_RESERVA_QUERY = `
  query GetReserva($id: ID!) {
    getReserva(id: $id) { id personas email clienteId programaId }
  }
`
const GET_PROGRAMA_QUERY = `
  query GetPrograma($id: ID!) {
    getPrograma(id: $id) { id nombre precioPersonaCLP }
  }
`
const CREATE_CART_MUTATION = `
  mutation CreateCart($t: Float!, $c: ID) {
    createShoppingCart(input: { totalPrice: $t, status: "PENDING", clienteId: $c }) { id }
  }
`
const CREATE_DETAIL_MUTATION = `
  mutation CreateDetail($cart: ID!, $res: ID, $q: Int!, $a: Float!, $d: String!) {
    createShoppingCartDetail(input: { cartId: $cart, reservaId: $res, quantity: $q, amount: $a, detail: $d }) { id }
  }
`
const MERCADOPAGO_START_MUTATION = `
  mutation StartPayment($amount: Float!, $email: String!, $clienteId: String, $glosa: String!, $cartId: String!) {
    mercadopagoStart(amount: $amount, email: $email, clienteId: $clienteId, glosa: $glosa, cartId: $cartId) {
      preferenceId initPoint sandboxInitPoint
    }
  }
`

export interface CheckoutResult { checkoutUrl: string }

// Deriva todo desde la Reserva (server-side). El único input confiable es reservaId.
export async function runCheckout(input: { reservaId: string }): Promise<CheckoutResult> {
  const reservaData = await gql<GetReservaData>(GET_RESERVA_QUERY, { id: input.reservaId })
  const reserva = reservaData.getReserva
  if (!reserva) throw new Error(`reserva not found: ${input.reservaId}`)

  const personas = Number(reserva.personas)
  if (!Number.isInteger(personas) || personas < 1) throw new Error('reserva.personas invalid')
  if (!reserva.email) throw new Error('reserva.email missing')
  if (!reserva.programaId) throw new Error('reserva.programaId missing')

  const programaData = await gql<GetProgramaData>(GET_PROGRAMA_QUERY, { id: reserva.programaId })
  const programa = programaData.getPrograma
  if (!programa) throw new Error('programa not found')
  const precio = Number(programa.precioPersonaCLP)
  if (!Number.isFinite(precio) || precio <= 0) throw new Error('programa price not configured')

  const totalPrice = precio * personas
  const glosa = `Reserva ${programa.nombre} x${personas}`

  const cartData = await gql<CreateShoppingCartData>(CREATE_CART_MUTATION, {
    t: totalPrice,
    c: reserva.clienteId,
  })
  const cartId = cartData.createShoppingCart.id

  await gql<CreateShoppingCartDetailData>(CREATE_DETAIL_MUTATION, {
    cart: cartId,
    res: reserva.id,
    q: personas,
    a: totalPrice,
    d: glosa,
  })

  const mpData = await gql<MercadopagoStartData>(MERCADOPAGO_START_MUTATION, {
    amount: totalPrice, // el Lambda igual recalcula desde el carro (anti-tampering)
    email: reserva.email,
    clienteId: reserva.clienteId,
    glosa,
    cartId,
  })

  const checkoutUrl =
    mpData.mercadopagoStart.sandboxInitPoint || mpData.mercadopagoStart.initPoint
  if (!checkoutUrl) throw new Error('MercadoPago no devolvió URL de pago')
  return { checkoutUrl }
}

export async function POST(req: NextRequest) {
  if (rateLimited(clientIp(req))) {
    return NextResponse.json({ success: false, error: 'Demasiadas solicitudes.' }, { status: 429 })
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ success: false, error: 'Formato inválido.' }, { status: 400 })
  }

  const reservaId =
    body && typeof body === 'object' && typeof (body as Record<string, unknown>).reservaId === 'string'
      ? ((body as Record<string, unknown>).reservaId as string).trim()
      : ''
  if (!reservaId) {
    return NextResponse.json({ success: false, error: 'reservaId requerido.' }, { status: 422 })
  }

  try {
    const result = await runCheckout({ reservaId })
    return NextResponse.json({ success: true, checkoutUrl: result.checkoutUrl })
  } catch (err) {
    // No filtrar detalles internos al cliente.
    console.error('[/api/checkout] error:', err)
    return NextResponse.json(
      { success: false, error: 'No se pudo iniciar el pago. Intenta nuevamente o contáctanos.' },
      { status: 502 }
    )
  }
}
