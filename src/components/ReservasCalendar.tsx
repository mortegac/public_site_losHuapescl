'use client'

import { useEffect, useState, useCallback } from 'react'
import { cn } from '@/lib/utils'
import { ReservaForm } from './ReservaForm'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface FechaDisponible {
  id: string
  fecha: string
  turno: string
  cuposDisponibles: number
}

interface ProgramaConfig {
  slug: string
  nombre: string
  precio: string
  numero: string
  color: string        // Tailwind class for the dot / badge
  colorBg: string      // Background for the legend dot
  turnos: string[]
  grupoMin: number
  grupoMax: number
  hasAsado: boolean
}

type FechasByPrograma = Map<string, FechaDisponible[]>

// ---------------------------------------------------------------------------
// Program config
// ---------------------------------------------------------------------------

const PROGRAMAS: ProgramaConfig[] = [
  {
    slug: 'cabalgata-picoteo',
    nombre: 'Cabalgata y Picoteo',
    precio: '$80.000',
    numero: '01',
    color: 'bg-ember',
    colorBg: '#C05C28',
    turnos: ['MANANA', 'TARDE'],
    grupoMin: 5,
    grupoMax: 10,
    hasAsado: true,
  },
  {
    slug: 'potrero-al-rio',
    nombre: 'Del Potrero al Río',
    precio: '$180.000',
    numero: '02',
    color: 'bg-forest',
    colorBg: '#1A3428',
    turnos: ['DIA_COMPLETO'],
    grupoMin: 5,
    grupoMax: 10,
    hasAsado: false,
  },
  {
    slug: 'rio-al-potrero',
    nombre: 'Del Río al Potrero',
    precio: '$180.000',
    numero: '03',
    color: 'bg-gold',
    colorBg: '#B8944A',
    turnos: ['DIA_COMPLETO'],
    grupoMin: 5,
    grupoMax: 10,
    hasAsado: true,
  },
  {
    slug: 'travesia-san-pedro',
    nombre: 'Travesía San Pedro',
    precio: '$280.000',
    numero: '04',
    color: 'bg-muted',
    colorBg: '#6B7260',
    turnos: ['DOS_DIAS'],
    grupoMin: 5,
    grupoMax: 10,
    hasAsado: false,
  },
]

// ---------------------------------------------------------------------------
// Calendar helpers
// ---------------------------------------------------------------------------

const DAYS_OF_WEEK = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do']

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate()
}

/** Returns 0=Monday … 6=Sunday offset for the first day of the month */
function getFirstDayOffset(year: number, month: number): number {
  const jsDay = new Date(year, month, 1).getDay() // 0=Sun
  return jsDay === 0 ? 6 : jsDay - 1
}

function isoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function ReservasCalendar() {
  // Start with 0/0 — will be overwritten in useEffect (client-only)
  // to avoid Next.js 16 prerender blocking on new Date()
  const [viewYear, setViewYear] = useState<number>(2026)
  const [viewMonth, setViewMonth] = useState<number>(0)
  const [todayStr, setTodayStr] = useState<string>('')
  const [fechasByPrograma, setFechasByPrograma] = useState<FechasByPrograma>(new Map())
  const [loading, setLoading] = useState(true)

  // Selected state
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [selectedPrograma, setSelectedPrograma] = useState<ProgramaConfig | null>(null)
  const [showForm, setShowForm] = useState(false)

  // Fetch all programs on mount
  const fetchAll = useCallback(async () => {
    setLoading(true)
    const results = await Promise.allSettled(
      PROGRAMAS.map(async (p) => {
        const res = await fetch(`/api/fechas?slug=${encodeURIComponent(p.slug)}`)
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = (await res.json()) as { fechas: FechaDisponible[] }
        return { slug: p.slug, fechas: data.fechas ?? [] }
      })
    )
    const map = new Map<string, FechaDisponible[]>()
    for (const r of results) {
      if (r.status === 'fulfilled') {
        map.set(r.value.slug, r.value.fechas)
      }
    }
    setFechasByPrograma(map)
    setLoading(false)
  }, [])

  useEffect(() => {
    // Set current date client-side to avoid Next.js 16 prerender blocking
    const now = new Date()
    setViewYear(now.getFullYear())
    setViewMonth(now.getMonth())
    const y = now.getFullYear()
    const m = String(now.getMonth() + 1).padStart(2, '0')
    const d = String(now.getDate()).padStart(2, '0')
    setTodayStr(`${y}-${m}-${d}`)
    void fetchAll()
  }, [fetchAll])

  // Build a map of dateStr → array of program slugs that have availability
  const dateToSlugs = new Map<string, string[]>()
  for (const [slug, fechas] of fechasByPrograma.entries()) {
    for (const f of fechas) {
      const existing = dateToSlugs.get(f.fecha) ?? []
      if (!existing.includes(slug)) {
        existing.push(slug)
        dateToSlugs.set(f.fecha, existing)
      }
    }
  }

  // Calendar grid
  const daysInMonth = getDaysInMonth(viewYear, viewMonth)
  const firstDayOffset = getFirstDayOffset(viewYear, viewMonth)

  function prevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1)
      setViewMonth(11)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1)
      setViewMonth(0)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  function handleDayClick(dateStr: string) {
    const slugsForDate = dateToSlugs.get(dateStr) ?? []
    if (slugsForDate.length === 0) return

    setSelectedDate(dateStr)
    // If only one program is available on this date, pre-select it
    if (slugsForDate.length === 1) {
      setSelectedPrograma(PROGRAMAS.find((p) => p.slug === slugsForDate[0]) ?? null)
    } else {
      setSelectedPrograma(null)
    }
    setShowForm(false)
  }

  function handleProgramaSelect(prog: ProgramaConfig) {
    setSelectedPrograma(prog)
    setShowForm(true)
  }

  // The fechas for the selected program, filtered to the selected date
  const fechasForSelected =
    selectedPrograma && selectedDate
      ? (fechasByPrograma.get(selectedPrograma.slug) ?? []).filter(
          (f) => f.fecha === selectedDate
        )
      : []

  return (
    <div>
      {/* ── Calendar ── */}
      <div className="bg-white border border-forest/10">
        {/* Month nav */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-forest/10">
          <button
            type="button"
            onClick={prevMonth}
            aria-label="Mes anterior"
            className="p-2 hover:bg-forest/5 transition-colors"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M10 3L5 8l5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>

          <h3 className="font-display text-lg font-bold text-forest">
            {MONTH_NAMES[viewMonth]} {viewYear}
          </h3>

          <button
            type="button"
            onClick={nextMonth}
            aria-label="Mes siguiente"
            className="p-2 hover:bg-forest/5 transition-colors"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M6 3l5 5-5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        </div>

        {/* Loading */}
        {loading && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-center gap-3 py-16"
          >
            <span
              className="h-5 w-5 rounded-full border-2 border-forest/20 border-t-ember animate-spin"
              aria-hidden="true"
            />
            <span className="font-body text-sm text-muted">Cargando disponibilidad…</span>
          </div>
        )}

        {!loading && (
          <>
            {/* Day headers */}
            <div className="grid grid-cols-7 border-b border-forest/10">
              {DAYS_OF_WEEK.map((d) => (
                <div
                  key={d}
                  className="py-2 text-center font-ui text-xs font-semibold tracking-widest uppercase text-muted"
                >
                  {d}
                </div>
              ))}
            </div>

            {/* Day cells */}
            <div className="grid grid-cols-7">
              {/* Empty offset cells */}
              {Array.from({ length: firstDayOffset }, (_, i) => (
                <div key={`empty-${i}`} className="aspect-square border-b border-r border-forest/5" />
              ))}

              {/* Day cells */}
              {Array.from({ length: daysInMonth }, (_, i) => {
                const day = i + 1
                const dateStr = isoDate(viewYear, viewMonth, day)
                const slugsHere = dateToSlugs.get(dateStr) ?? []
                const hasAvail = slugsHere.length > 0
                const isPast = dateStr < todayStr
                const isToday = dateStr === todayStr
                const isSelected = dateStr === selectedDate

                return (
                  <button
                    key={day}
                    type="button"
                    disabled={isPast || !hasAvail}
                    onClick={() => handleDayClick(dateStr)}
                    className={cn(
                      'aspect-square flex flex-col items-center justify-start pt-2 px-1 border-b border-r border-forest/5',
                      'transition-colors duration-150 relative',
                      isPast && 'opacity-30 cursor-default',
                      !hasAvail && !isPast && 'cursor-default',
                      hasAvail && !isPast && 'hover:bg-cream cursor-pointer',
                      isSelected && 'bg-forest text-cream hover:bg-forest',
                      isToday && !isSelected && 'ring-1 ring-inset ring-ember'
                    )}
                    aria-label={`${day} de ${MONTH_NAMES[viewMonth]}${hasAvail ? ` — ${slugsHere.length} programa${slugsHere.length > 1 ? 's' : ''} disponible${slugsHere.length > 1 ? 's' : ''}` : ''}`}
                    aria-pressed={isSelected}
                  >
                    <span
                      className={cn(
                        'font-ui text-xs font-medium leading-none mb-1',
                        isSelected ? 'text-cream' : isToday ? 'text-ember font-bold' : 'text-dark'
                      )}
                    >
                      {day}
                    </span>

                    {/* Program color dots */}
                    {hasAvail && !isPast && (
                      <div className="flex flex-wrap justify-center gap-0.5 mt-0.5">
                        {slugsHere.slice(0, 3).map((slug) => {
                          const prog = PROGRAMAS.find((p) => p.slug === slug)
                          if (!prog) return null
                          return (
                            <span
                              key={slug}
                              className="h-1.5 w-1.5 rounded-full flex-shrink-0"
                              style={{ backgroundColor: prog.colorBg }}
                              aria-hidden="true"
                            />
                          )
                        })}
                      </div>
                    )}
                  </button>
                )
              })}
            </div>
          </>
        )}
      </div>

      {/* ── Legend ── */}
      {!loading && (
        <div className="mt-4 flex flex-wrap gap-4">
          {PROGRAMAS.map((p) => (
            <div key={p.slug} className="flex items-center gap-2">
              <span
                className="h-3 w-3 rounded-full flex-shrink-0"
                style={{ backgroundColor: p.colorBg }}
                aria-hidden="true"
              />
              <span className="font-ui text-xs text-muted">
                {p.numero}. {p.nombre}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* ── Date selection panel ── */}
      {selectedDate && !loading && (
        <div className="mt-8 border-t border-forest/10 pt-8">
          <p className="font-ui text-xs tracking-widest uppercase text-ember mb-4">
            {new Date(selectedDate + 'T12:00:00').toLocaleDateString('es-CL', {
              weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
            })}
          </p>

          {(dateToSlugs.get(selectedDate) ?? []).length === 0 ? (
            <p className="font-body text-sm text-muted">
              No hay programas disponibles para esta fecha.
            </p>
          ) : (
            <>
              <h3 className="font-display text-xl font-bold text-forest mb-5">
                Programas disponibles este día
              </h3>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(dateToSlugs.get(selectedDate) ?? []).map((slug) => {
                  const prog = PROGRAMAS.find((p) => p.slug === slug)!
                  const fechasThisDay = (fechasByPrograma.get(slug) ?? []).filter(
                    (f) => f.fecha === selectedDate
                  )
                  const cupos = fechasThisDay.reduce((sum, f) => sum + f.cuposDisponibles, 0)
                  const isSelected = selectedPrograma?.slug === slug

                  return (
                    <button
                      key={slug}
                      type="button"
                      onClick={() => handleProgramaSelect(prog)}
                      className={cn(
                        'flex items-start gap-4 p-4 border text-left transition-colors duration-150',
                        isSelected
                          ? 'border-ember bg-ember/5'
                          : 'border-forest/15 bg-white hover:border-ember/40 hover:bg-cream'
                      )}
                    >
                      <span
                        className="mt-0.5 h-4 w-4 rounded-full flex-shrink-0"
                        style={{ backgroundColor: prog.colorBg }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="font-ui text-xs tracking-widest uppercase text-muted mb-0.5">
                          Programa {prog.numero}
                        </p>
                        <p className="font-display text-base font-bold text-forest leading-snug mb-1">
                          {prog.nombre}
                        </p>
                        <p className="font-ui text-xs text-muted">
                          {prog.precio} / persona · {cupos} cupo{cupos !== 1 ? 's' : ''} disponible{cupos !== 1 ? 's' : ''}
                        </p>
                      </div>
                    </button>
                  )
                })}
              </div>
            </>
          )}

          {/* ── Inline reservation form ── */}
          {selectedPrograma && (
            <div className="mt-8">
              {!showForm ? (
                <button
                  type="button"
                  onClick={() => setShowForm(true)}
                  className="inline-flex items-center gap-2 font-ui text-sm font-medium uppercase tracking-wide bg-ember text-cream px-6 py-3 hover:bg-ember/90 transition-colors"
                >
                  Reservar — {selectedPrograma.nombre}
                </button>
              ) : (
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="font-display text-xl font-bold text-forest">
                      Reservar — {selectedPrograma.nombre}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowForm(false)}
                      className="font-ui text-xs text-muted hover:text-dark transition-colors"
                    >
                      Cambiar programa
                    </button>
                  </div>

                  {/* Pass a pre-selected fecha hint via initial state.
                      The ReservaForm fetches its own dates from /api/fechas,
                      so we simply render it with the selectedDate as initial
                      awareness via a key to force re-mount. */}
                  <ReservaFormWithPreselect
                    prog={selectedPrograma}
                    preselectedDate={selectedDate}
                    preselectedFechaDates={fechasForSelected}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Wrapper that pre-selects the date in a ReservaForm
// ---------------------------------------------------------------------------

interface ReservaFormWithPreselectProps {
  prog: ProgramaConfig
  preselectedDate: string
  preselectedFechaDates: FechaDisponible[]
}

function ReservaFormWithPreselect({
  prog,
  preselectedDate,
}: ReservaFormWithPreselectProps) {
  // We just render ReservaForm; it fetches its own dates on mount.
  // The key ensures the form re-mounts when program or date changes.
  return (
    <ReservaForm
      key={`${prog.slug}-${preselectedDate}`}
      programaSlug={prog.slug}
      programaNombre={prog.nombre}
      precio={prog.precio}
      turnos={prog.turnos}
      grupoMin={prog.grupoMin}
      grupoMax={prog.grupoMax}
      hasAsado={prog.hasAsado}
    />
  )
}
