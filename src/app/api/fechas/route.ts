import { NextRequest, NextResponse } from 'next/server'
import { gql } from '@/lib/appsync'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Programa {
  id: string
  slug: string
}

interface ListProgramasData {
  listProgramas: { items: Programa[] }
}

interface ProgramaFecha {
  id: string
  fecha: string
  turno: string
  cuposTotal: number
  cuposReservados: number
  estado: string
}

interface ListProgramaFechasData {
  listProgramaFechaByProgramaIdAndFecha: { items: ProgramaFecha[] }
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

const LIST_PROGRAMAS_QUERY = `
  query ListProgramas {
    listProgramas {
      items {
        id
        slug
      }
    }
  }
`

const LIST_FECHAS_QUERY = `
  query ListFechasByPrograma($programaId: ID!) {
    listProgramaFechaByProgramaIdAndFecha(programaId: $programaId) {
      items {
        id
        fecha
        turno
        cuposTotal
        cuposReservados
        estado
      }
    }
  }
`

// ---------------------------------------------------------------------------
// Cache: resolve slug→id once per revalidation window
// ---------------------------------------------------------------------------

let slugCacheTs = 0
let slugCacheData: Programa[] = []
const SLUG_CACHE_TTL_MS = 60_000

async function resolveProgramaId(slug: string): Promise<string | null> {
  const now = Date.now()
  if (now - slugCacheTs > SLUG_CACHE_TTL_MS) {
    const data = await gql<ListProgramasData>(LIST_PROGRAMAS_QUERY)
    slugCacheData = data.listProgramas.items
    slugCacheTs = now
  }
  return slugCacheData.find((p) => p.slug === slug)?.id ?? null
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('slug')

  if (!slug) {
    return NextResponse.json(
      { error: 'Missing slug query param' },
      { status: 400 }
    )
  }

  let programaId: string | null
  try {
    programaId = await resolveProgramaId(slug)
  } catch (err) {
    console.error('[/api/fechas] slug resolution failed:', err)
    return NextResponse.json(
      { error: 'Error al obtener programas' },
      { status: 502 }
    )
  }

  if (!programaId) {
    return NextResponse.json({ fechas: [] })
  }

  let items: ProgramaFecha[]
  try {
    const data = await gql<ListProgramaFechasData>(LIST_FECHAS_QUERY, {
      programaId,
    })
    items = data.listProgramaFechaByProgramaIdAndFecha.items
  } catch (err) {
    console.error('[/api/fechas] fechas fetch failed:', err)
    return NextResponse.json(
      { error: 'Error al obtener fechas' },
      { status: 502 }
    )
  }

  const todayStr = new Date().toISOString().slice(0, 10)

  const fechas = items
    .filter(
      (f) =>
        f.estado === 'DISPONIBLE' &&
        f.fecha >= todayStr &&
        f.cuposReservados < f.cuposTotal
    )
    .map((f) => ({
      id: f.id,
      fecha: f.fecha,
      turno: f.turno,
      cuposDisponibles: f.cuposTotal - f.cuposReservados,
    }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha))

  return NextResponse.json({ fechas }, { headers: { 'Cache-Control': 'no-store' } })
}
