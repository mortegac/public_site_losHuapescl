/**
 * POST /api/order
 *
 * Crea la orden del carro actual delegando en la mutación server-side
 * `createGuestOrder` (Lambda). El Lambda recomputa el total desde
 * Programa.precioPersonaCLP (nunca del cliente), fuerza estado=AWAITING_PAYMENT,
 * fija publicCode/expiresAt/termsAcceptedAt y engancha las reservas del carro.
 *
 * SEGURIDAD: el modelo Order NO acepta api key — esta es la única vía pública.
 * El cliente solo envía el cartId (referencia) + datos de contacto + versión de
 * términos. MercadoPago no se invoca (pago diferido).
 *
 * F-020: After a successful createGuestOrder, a best-effort confirmation email
 * is sent to the guest via Resend. If RESEND_API_KEY is absent or the send
 * fails the order result is still returned as success — email is non-fatal.
 *
 * ponytail: Production delivery of a full voucher PDF + payment-ready link and
 * automated reminders (F-021) remain pending until SES/sender domain is finalized.
 */

import { NextRequest, NextResponse } from 'next/server'
import { gql } from '@/lib/appsync'
import { rateLimited, clientIp } from '@/lib/rate-limit'

interface OrderInput {
  cartId: string
  nombre: string
  apellidos: string
  email: string
  prefijo: string
  telefono: string
  termsVersion: string
}

interface CreateGuestOrderData {
  createGuestOrder: {
    publicCode: string
    orderId: string
    totalCLP: number
    expiresAt: string | null
  } | null
}

const CREATE_GUEST_ORDER = `
  mutation CreateGuestOrder(
    $cartId: String!
    $nombre: String!
    $apellidos: String
    $email: String!
    $telefono: String!
    $prefijo: String
    $termsVersion: String!
  ) {
    createGuestOrder(
      cartId: $cartId
      nombre: $nombre
      apellidos: $apellidos
      email: $email
      telefono: $telefono
      prefijo: $prefijo
      termsVersion: $termsVersion
    ) {
      publicCode
      orderId
      totalCLP
      expiresAt
    }
  }
`

function validateInput(body: unknown): body is OrderInput {
  if (!body || typeof body !== 'object') return false
  const b = body as Record<string, unknown>
  return (
    typeof b.cartId === 'string' && b.cartId.trim().length > 0 &&
    typeof b.nombre === 'string' && b.nombre.trim().length > 0 &&
    typeof b.email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email.trim()) &&
    typeof b.telefono === 'string' && b.telefono.trim().length > 0 &&
    typeof b.termsVersion === 'string' && b.termsVersion.trim().length > 0
  )
}

export async function POST(req: NextRequest) {
  if (rateLimited(clientIp(req), 5, 60_000, 'order')) {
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

  if (!validateInput(body)) {
    return NextResponse.json(
      { success: false, error: 'Faltan campos obligatorios o formato incorrecto.' },
      { status: 422 }
    )
  }

  // Anti-IDOR: liga la orden al carro que realmente posee este navegador
  // (cookie HttpOnly lh_cart_id). Si hay cookie y el body apunta a otro carro,
  // se rechaza. Si no hay cookie, se usa el cartId del body (UUID = capability).
  // ponytail: carrito de invitado → no hay owner por-usuario; la cookie es el enlace.
  const cookieCartId = req.cookies.get('lh_cart_id')?.value?.trim()
  const bodyCartId = body.cartId.trim()
  if (cookieCartId && cookieCartId !== bodyCartId) {
    return NextResponse.json(
      { success: false, error: 'El carro no corresponde a esta sesión.' },
      { status: 403 }
    )
  }
  const cartId = cookieCartId || bodyCartId

  try {
    const data = await gql<CreateGuestOrderData>(CREATE_GUEST_ORDER, {
      cartId,
      nombre: body.nombre.trim(),
      apellidos: (body.apellidos ?? '').trim(),
      email: body.email.trim(),
      telefono: body.telefono.trim(),
      prefijo: (body.prefijo ?? '').trim(),
      termsVersion: body.termsVersion.trim(),
    })
    const order = data.createGuestOrder
    if (!order) {
      return NextResponse.json(
        { success: false, error: 'No se pudo registrar la orden.' },
        { status: 502 }
      )
    }

    // ── F-020: Best-effort confirmation email ─────────────────────────────
    // Non-fatal: if RESEND_API_KEY is absent or send fails, still return success.
    await sendOrderConfirmationEmail({
      email: body.email.trim(),
      nombre: body.nombre.trim(),
      publicCode: order.publicCode,
    }).catch((err) => {
      console.error('[/api/order] confirmation email error (non-fatal):', err)
    })

    return NextResponse.json({
      success: true,
      orderId: order.orderId,
      publicCode: order.publicCode,
    })
  } catch (err) {
    console.error('[/api/order] createGuestOrder error:', err)
    return NextResponse.json(
      { success: false, error: 'No se pudo registrar la orden. Intenta nuevamente.' },
      { status: 502 }
    )
  }
}

// ---------------------------------------------------------------------------
// F-020 helpers
// ---------------------------------------------------------------------------

/** HTML-escape a user-provided value before templating into an email body.
 *  Mirrors the `esc` helper in /api/reservas/route.ts. */
function escHtml(s: unknown): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

interface ConfirmationEmailParams {
  email: string
  nombre: string
  publicCode: string
}

/** Send a guest order confirmation email via Resend.
 *  Resolves silently when RESEND_API_KEY is absent (dev / no-key environment).
 *  Throws on Resend API errors so the caller can catch + log non-fatally.
 */
async function sendOrderConfirmationEmail({ email, nombre, publicCode }: ConfirmationEmailParams): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    // No key configured — skip silently (dev or key-less deploy)
    return
  }

  const { Resend } = await import('resend')
  const resend = new Resend(apiKey)

  const safeNombre = escHtml(nombre)
  const safeCode = escHtml(publicCode)

  const html = `
    <div style="font-family:sans-serif;font-size:14px;color:#1A1A17;max-width:520px">
      <h2 style="font-size:20px;margin-bottom:12px">Hola ${safeNombre},</h2>
      <p style="margin-bottom:16px;line-height:1.6">
        Registramos tu reserva en el <strong>Fundo Los Huapes</strong>.
        A continuación, el resumen de tu orden.
      </p>
      <table cellpadding="10" style="border-collapse:collapse;width:100%;background:#F4EFE4;border-radius:2px">
        <tr>
          <td style="font-weight:600;white-space:nowrap">Código de reserva</td>
          <td style="font-family:monospace;font-size:16px;color:#C05C28">${safeCode}</td>
        </tr>
        <tr style="background:#EAE3D2">
          <td style="font-weight:600">Estado</td>
          <td>Pendiente de pago</td>
        </tr>
      </table>
      <p style="margin-top:20px;line-height:1.6;color:#6B6358;font-size:13px">
        El pago mediante MercadoPago aún no está habilitado. Te contactaremos para
        coordinar el pago y confirmar los detalles de tu visita.
      </p>
      <p style="margin-top:16px;line-height:1.6">
        Puedes consultar el estado de tu reserva en cualquier momento en:<br>
        <a href="https://loshuapes.cl/mis-reservas" style="color:#C05C28">
          loshuapes.cl/mis-reservas
        </a>
      </p>
      <hr style="border:none;border-top:1px solid #D6CEBB;margin:24px 0">
      <p style="font-size:12px;color:#6B6358;line-height:1.5">
        Fundo Los Huapes · Río San Pedro · Región de Los Ríos, Chile<br>
        <a href="mailto:reservas@loshuapes.cl" style="color:#C05C28">reservas@loshuapes.cl</a>
      </p>
    </div>
  `

  const { error } = await resend.emails.send({
    from: 'reservas@loshuapes.cl',
    to: email,
    subject: `Tu reserva en Fundo Los Huapes — ${safeCode}`,
    html,
  })

  if (error) {
    throw new Error(`Resend error: ${JSON.stringify(error)}`)
  }
}
