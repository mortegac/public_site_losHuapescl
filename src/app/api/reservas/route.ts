import { NextRequest, NextResponse } from 'next/server'
import { gql } from '@/lib/appsync'
import { runCheckout } from '@/app/api/checkout/route'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ReservaPayload {
  nombre: string
  apellidos: string
  email: string
  prefijo: string
  telefono: string
  fecha: string
  personas: string | number
  programa?: string
  programaSlug?: string
  programaFechaId?: string
  mensaje?: string
  agencia?: string
  turno?: string
  asado?: string   // 'si' | 'no' | 'true' | 'false' — always a string from form or JSON
  consent?: string
}

interface CreateClienteData {
  createCliente: { id: string }
}

interface CreateReservaData {
  createReserva: { id: string }
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function validatePayload(body: unknown): body is ReservaPayload {
  if (!body || typeof body !== 'object') return false
  const b = body as Record<string, unknown>
  return (
    typeof b.nombre === 'string' && b.nombre.trim().length > 0 &&
    typeof b.email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email) &&
    typeof b.telefono === 'string' && b.telefono.trim().length > 0 &&
    typeof b.fecha === 'string' && b.fecha.trim().length > 0 &&
    (typeof b.personas === 'string' || typeof b.personas === 'number')
  )
}

// ---------------------------------------------------------------------------
// AppSync mutations
// ---------------------------------------------------------------------------

const CREATE_CLIENTE_MUTATION = `
  mutation CreateCliente($input: CreateClienteInput!) {
    createCliente(input: $input) {
      id
    }
  }
`

const CREATE_RESERVA_MUTATION = `
  mutation CreateReserva($input: CreateReservaInput!) {
    createReserva(input: $input) {
      id
    }
  }
`

// ---------------------------------------------------------------------------
// Rate limiter (in-memory, max 5 req/IP per 60 s)
// ---------------------------------------------------------------------------

const rateLimitMap = new Map<string, { count: number; ts: number }>()
const RATE_LIMIT = 5
const WINDOW_MS = 60_000

function isRateLimited(ip: string): boolean {
  const now = Date.now()
  const entry = rateLimitMap.get(ip)
  if (!entry || now - entry.ts > WINDOW_MS) {
    rateLimitMap.set(ip, { count: 1, ts: now })
    return false
  }
  if (entry.count >= RATE_LIMIT) return true
  entry.count++
  return false
}

// ---------------------------------------------------------------------------
// POST handler
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'

  const contentType = req.headers.get('content-type') ?? ''
  const isFormPost = !contentType.includes('application/json')
  const formRedirect = (query: string) =>
    NextResponse.redirect(new URL(`/gracias${query}`, req.url), 303)

  if (isRateLimited(ip)) {
    if (isFormPost) return formRedirect('?error=limite')
    return NextResponse.json(
      { success: false, error: 'Demasiadas solicitudes. Intenta en unos minutos.' },
      { status: 429 }
    )
  }

  let body: unknown
  try {
    if (isFormPost) {
      const form = await req.formData()
      body = Object.fromEntries(
        [...form.entries()].filter(([, v]) => typeof v === 'string')
      )
    } else {
      body = await req.json()
    }
  } catch {
    if (isFormPost) return formRedirect('?error=datos')
    return NextResponse.json({ success: false, error: 'Formato inválido.' }, { status: 400 })
  }

  if (!validatePayload(body)) {
    if (isFormPost) return formRedirect('?error=datos')
    return NextResponse.json(
      { success: false, error: 'Faltan campos obligatorios.' },
      { status: 422 }
    )
  }

  // ---------------------------------------------------------------------------
  // Persist to AppSync: createCliente → createReserva
  // ---------------------------------------------------------------------------
  let clienteId: string | undefined
  let reservaId: string | undefined

  const appsyncUrl = process.env.APPSYNC_URL
  const appsyncKey = process.env.APPSYNC_API_KEY

  if (appsyncUrl && appsyncKey) {
    try {
      const clienteData = await gql<CreateClienteData>(CREATE_CLIENTE_MUTATION, {
        input: {
          nombre: String(body.nombre).trim(),
          apellidos: String(body.apellidos ?? '').trim(),
          email: String(body.email).trim(),
          telefono: String(body.telefono).trim(),
          prefijo: String(body.prefijo ?? '+56').trim(),
          rut: '',
        },
      })
      clienteId = clienteData.createCliente.id

      const fechaSolicitada = String(body.fecha).trim()
      const personas = Number(body.personas)
      const asadoAcampado = body.asado === 'si' || body.asado === 'true'

      const reservaInput: Record<string, unknown> = {
        programaId: body.programa ? undefined : undefined, // resolved by page if present
        clienteId,
        nombre: String(body.nombre).trim(),
        apellidos: String(body.apellidos ?? '').trim(),
        email: String(body.email).trim(),
        telefono: String(body.telefono).trim(),
        prefijo: String(body.prefijo ?? '+56').trim(),
        personas,
        turno: body.turno ?? null,
        asadoAcampado,
        mensaje: body.mensaje ? String(body.mensaje).trim() : null,
        fechaSolicitada,
        consent: true,
        source: 'web',
        yearMonth: fechaSolicitada.slice(0, 7),
      }

      // Include programaFechaId only if provided (from date picker)
      if (body.programaFechaId) {
        reservaInput.programaFechaId = String(body.programaFechaId)
      }

      // programaId is optional in the mutation but useful for linking
      if (body.programa) {
        // We receive the programa slug or name from the form; store it as-is
        // The admin can link it later if the backend expects the GUID
        reservaInput.programaSlug = String(body.programa)
      }

      // Remove undefined fields
      const cleanInput = Object.fromEntries(
        Object.entries(reservaInput).filter(([, v]) => v !== undefined)
      )

      const reservaData = await gql<CreateReservaData>(CREATE_RESERVA_MUTATION, {
        input: cleanInput,
      })
      reservaId = reservaData.createReserva.id
    } catch (err) {
      // Log but don't block the email — the booking will still send the email
      console.error('[/api/reservas] AppSync persistence error:', err)
    }
  }

  // ---------------------------------------------------------------------------
  // Checkout: create ShoppingCart + MercadoPago preference (best-effort)
  // ---------------------------------------------------------------------------
  let checkoutUrl: string | null = null

  if (clienteId && reservaId && body.programa) {
    const personas = Number(body.personas)
    // programaSlug may come from the form payload or be derived from programa name
    // ReservaForm sends `programa` as the program name; we also check programaSlug
    const programaSlug =
      typeof body.programaSlug === 'string' && body.programaSlug.trim().length > 0
        ? body.programaSlug.trim()
        : null

    if (programaSlug && programaSlug.length > 0 && personas >= 1) {
      try {
        const checkoutResult = await runCheckout({
          reservaId,
          clienteId,
          email: String(body.email).trim(),
          personas,
          programaSlug,
        })
        checkoutUrl = checkoutResult.checkoutUrl
      } catch (err) {
        // Checkout failure must NOT block the email confirmation
        console.error('[/api/reservas] Checkout error (non-fatal):', err)
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Send email via Resend
  // ---------------------------------------------------------------------------
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    return NextResponse.json({ success: false, error: 'Servicio no configurado.' }, { status: 503 })
  }

  const { Resend } = await import('resend')
  const resend = new Resend(apiKey)

  const esc = (s: unknown): string =>
    String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')

  const escMultiline = (s: unknown): string =>
    esc(s).replace(/\n/g, '<br>')

  const row = (label: string, value: unknown) =>
    `<tr><td><strong>${label}</strong></td><td>${esc(value)}</td></tr>`

  const html = `
    <h2>Nueva solicitud de reserva — Fundo Los Huapes</h2>
    <table cellpadding="8" style="border-collapse:collapse;font-family:sans-serif;font-size:14px">
      ${row('Nombre', body.nombre)}
      ${body.apellidos ? row('Apellidos', body.apellidos) : ''}
      ${row('Email', body.email)}
      ${row('Teléfono', `${body.prefijo ?? ''} ${body.telefono}`)}
      ${row('Fecha solicitada', body.fecha)}
      ${row('Personas', body.personas)}
      ${body.programa ? row('Programa', body.programa) : ''}
      ${body.turno ? row('Turno', body.turno) : ''}
      ${body.asado ? row('Asado acampado', body.asado) : ''}
      ${body.programaFechaId ? row('ProgramaFecha ID', body.programaFechaId) : ''}
      ${clienteId ? row('Cliente ID (AppSync)', clienteId) : ''}
      ${reservaId ? row('Reserva ID (AppSync)', reservaId) : ''}
      ${body.agencia ? row('Agencia', body.agencia) : ''}
      ${body.mensaje ? `<tr><td><strong>Mensaje</strong></td><td>${escMultiline(body.mensaje)}</td></tr>` : ''}
    </table>
  `

  const { error } = await resend.emails.send({
    from: 'reservas@loshuapes.cl',
    to: 'reservas@loshuapes.cl',
    replyTo: body.email,
    subject: `Solicitud de reserva — ${body.nombre}`,
    html,
  })

  if (error) {
    if (isFormPost) return formRedirect('?error=envio')
    return NextResponse.json({ success: false, error: 'No se pudo enviar el mensaje.' }, { status: 500 })
  }

  if (isFormPost) {
    // For no-JS fallback: redirect to gracias; payment link will be lost but that's acceptable
    return formRedirect('')
  }
  return NextResponse.json({
    success: true,
    reservaId: reservaId ?? null,
    checkoutUrl: checkoutUrl ?? null,
  })
}
