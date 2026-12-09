import { NextRequest, NextResponse } from 'next/server'
import { gql } from '@/lib/appsync'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface CheckoutInput {
  reservaId: string
  clienteId: string
  email: string
  personas: number
  programaSlug: string
}

interface ListProgramasData {
  listProgramas: {
    items: Array<{
      id: string
      slug: string
      nombre: string
      precioPersonaCLP: number
    }>
  }
}

interface CreateShoppingCartData {
  createShoppingCart: { id: string }
}

interface CreateShoppingCartDetailData {
  createShoppingCartDetail: { id: string }
}

interface MercadopagoStartData {
  mercadopagoStart: {
    preferenceId: string
    initPoint: string
    sandboxInitPoint: string | null
  }
}

// ---------------------------------------------------------------------------
// GraphQL
// ---------------------------------------------------------------------------

const LIST_PROGRAMAS_QUERY = `
  query ListProgramas {
    listProgramas {
      items {
        id
        slug
        nombre
        precioPersonaCLP
      }
    }
  }
`

const CREATE_CART_MUTATION = `
  mutation CreateCart($t: Float!, $c: ID) {
    createShoppingCart(input: { totalPrice: $t, status: "PENDING", clienteId: $c }) {
      id
    }
  }
`

const CREATE_DETAIL_MUTATION = `
  mutation CreateDetail($cart: ID!, $res: ID, $q: Int!, $a: Float!, $d: String!) {
    createShoppingCartDetail(input: { cartId: $cart, reservaId: $res, quantity: $q, amount: $a, detail: $d }) {
      id
    }
  }
`

const MERCADOPAGO_START_MUTATION = `
  mutation StartPayment($amount: Float!, $email: String!, $clienteId: String, $glosa: String!, $cartId: String!) {
    mercadopagoStart(amount: $amount, email: $email, clienteId: $clienteId, glosa: $glosa, cartId: $cartId) {
      preferenceId
      initPoint
      sandboxInitPoint
    }
  }
`

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function validateInput(body: unknown): body is CheckoutInput {
  if (!body || typeof body !== 'object') return false
  const b = body as Record<string, unknown>
  return (
    typeof b.reservaId === 'string' && b.reservaId.trim().length > 0 &&
    typeof b.clienteId === 'string' && b.clienteId.trim().length > 0 &&
    typeof b.email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email) &&
    typeof b.programaSlug === 'string' && b.programaSlug.trim().length > 0 &&
    typeof b.personas === 'number' && Number.isInteger(b.personas) && b.personas >= 1
  )
}

// ---------------------------------------------------------------------------
// Core checkout logic — exported for reuse in /api/reservas
// ---------------------------------------------------------------------------

export interface CheckoutResult {
  checkoutUrl: string
}

export async function runCheckout(input: CheckoutInput): Promise<CheckoutResult> {
  // 1. Resolve programa price by slug
  const programasData = await gql<ListProgramasData>(LIST_PROGRAMAS_QUERY)
  const programa = programasData.listProgramas.items.find(
    (p) => p.slug === input.programaSlug
  )

  if (!programa) {
    throw new Error(`Programa con slug "${input.programaSlug}" no encontrado`)
  }

  if (!programa.precioPersonaCLP || programa.precioPersonaCLP <= 0) {
    throw new Error(`Precio no configurado para el programa "${input.programaSlug}"`)
  }

  const totalPrice = programa.precioPersonaCLP * input.personas
  const glosa = `Reserva ${programa.nombre} x${input.personas}`

  // 2. Create ShoppingCart
  const cartData = await gql<CreateShoppingCartData>(CREATE_CART_MUTATION, {
    t: totalPrice,
    c: input.clienteId,
  })
  const cartId = cartData.createShoppingCart.id

  // 3. Create ShoppingCartDetail
  await gql<CreateShoppingCartDetailData>(CREATE_DETAIL_MUTATION, {
    cart: cartId,
    res: input.reservaId,
    q: input.personas,
    a: totalPrice,
    d: glosa,
  })

  // 4. Start MercadoPago
  const mpData = await gql<MercadopagoStartData>(MERCADOPAGO_START_MUTATION, {
    amount: totalPrice,
    email: input.email,
    clienteId: input.clienteId,
    glosa,
    cartId,
  })

  // Use sandboxInitPoint when available (MP test mode), fall back to initPoint
  const checkoutUrl =
    mpData.mercadopagoStart.sandboxInitPoint ||
    mpData.mercadopagoStart.initPoint

  if (!checkoutUrl) {
    throw new Error('MercadoPago no devolvió una URL de pago')
  }

  return { checkoutUrl }
}

// ---------------------------------------------------------------------------
// POST handler
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json(
      { success: false, error: 'Formato de solicitud inválido.' },
      { status: 400 }
    )
  }

  if (!validateInput(body)) {
    return NextResponse.json(
      {
        success: false,
        error: 'Faltan campos obligatorios: reservaId, clienteId, email, personas, programaSlug.',
      },
      { status: 422 }
    )
  }

  try {
    const result = await runCheckout(body)
    return NextResponse.json({ success: true, checkoutUrl: result.checkoutUrl })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error desconocido'
    console.error('[/api/checkout] Error:', err)
    return NextResponse.json(
      { success: false, error: `No se pudo iniciar el pago: ${message}` },
      { status: 502 }
    )
  }
}
