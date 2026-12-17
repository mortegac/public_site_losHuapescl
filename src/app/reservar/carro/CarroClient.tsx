'use client'

/**
 * CarroClient — interactive cart UI.
 *
 * Visual design matches the demo's cart view (.cart-item, .summary panel).
 * Uses rv-* CSS classes (reservation-flow scoped) from globals.css.
 *
 * Cart identity: the cartId is stored in the lh_cart_id HttpOnly cookie.
 * The server computes all totals. This component only renders data received
 * from the parent Server Component via props.
 *
 * Hold timer: cosmetic 15-min countdown from mount (comment: cosmetic only;
 * the real hold is enforced server-side via holdExpiresAt).
 */

import { useState, useEffect, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'
import { formatCLP, formatFechaES, TURNO_LABEL } from '@/lib/format'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface CartLine {
  id: string              // ShoppingCartDetail.id
  programaNombre: string
  fecha: string           // ISO YYYY-MM-DD
  turno: string
  personas: number
  extras: string | null   // JSON string of add-ons or null
  unitPriceCLP: number    // server-computed
  subtotalCLP: number     // server-computed (unitPrice × personas)
}

export interface CartSummary {
  cartId: string
  totalExperiencias: number
  totalParticipaciones: number
  subtotalCLP: number
  totalCLP: number        // may differ from subtotal if discounts exist
  lines: CartLine[]
}

interface CarroClientProps {
  summary: CartSummary | null
  error: string | null
}

// ---------------------------------------------------------------------------
// Cosmetic hold timer (15 min from mount — cosmetic only)
// ---------------------------------------------------------------------------

function HoldTimer() {
  const HOLD_SECONDS = 15 * 60
  const [remaining, setRemaining] = useState(HOLD_SECONDS)

  useEffect(() => {
    const start = Date.now()
    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - start) / 1000)
      setRemaining(Math.max(0, HOLD_SECONDS - elapsed))
    }, 1000)
    return () => clearInterval(interval)
  }, [])

  const mins = String(Math.floor(remaining / 60)).padStart(2, '0')
  const secs = String(remaining % 60).padStart(2, '0')

  return (
    <div className="rv-hold" role="status" aria-live="off">
      <div>
        <strong className="text-sm">Estamos guardando tus cupos</strong>
        <p className="text-xs mt-0.5" style={{ color: '#76531d' }}>
          Reservado por 15 minutos
        </p>
      </div>
      {/* cosmetic countdown — real enforcement is server-side */}
      <strong className="rv-hold-timer" aria-hidden="true">{mins}:{secs}</strong>
    </div>
  )
}

// ---------------------------------------------------------------------------
// LineCard
// ---------------------------------------------------------------------------

interface LineCardProps {
  line: CartLine
  onDelete: (id: string) => void
  isDeleting: boolean
}

function LineCard({ line, onDelete, isDeleting }: LineCardProps) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [undoTimer, setUndoTimer] = useState<ReturnType<typeof setTimeout> | null>(null)

  function handleDeleteClick() {
    if (confirmDelete) {
      if (undoTimer) clearTimeout(undoTimer)
      onDelete(line.id)
      setConfirmDelete(false)
    } else {
      setConfirmDelete(true)
      const t = setTimeout(() => setConfirmDelete(false), 5000)
      setUndoTimer(t)
    }
  }

  function handleUndo() {
    if (undoTimer) clearTimeout(undoTimer)
    setConfirmDelete(false)
  }

  const turnoLabel = TURNO_LABEL[line.turno] ?? line.turno

  let extrasText: string | null = null
  if (line.extras) {
    try {
      const parsed = JSON.parse(line.extras) as Array<{ titulo: string; cantidad?: number }>
      if (Array.isArray(parsed) && parsed.length > 0) {
        extrasText = parsed.map((e) => e.titulo).join(', ')
      }
    } catch {
      extrasText = line.extras
    }
  }

  return (
    <article
      className={cn(
        'rv-cart-item transition-opacity duration-200',
        isDeleting && 'opacity-40 pointer-events-none'
      )}
      aria-label={`Línea: ${line.programaNombre}`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        {/* Program info */}
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--rv-terra)] mb-1">
            Programa
          </p>
          <h3 className="font-display text-lg font-bold text-[var(--rv-forest)] mb-2 leading-snug">
            {line.programaNombre}
          </h3>

          <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs text-[var(--rv-muted)] max-w-sm">
            <div>
              <dt className="font-semibold text-[var(--rv-forest)]/70 uppercase tracking-wide text-[10px]">
                Fecha
              </dt>
              <dd className="mt-0.5">{formatFechaES(line.fecha)}</dd>
            </div>
            <div>
              <dt className="font-semibold text-[var(--rv-forest)]/70 uppercase tracking-wide text-[10px]">
                Turno
              </dt>
              <dd className="mt-0.5">{turnoLabel}</dd>
            </div>
            <div>
              <dt className="font-semibold text-[var(--rv-forest)]/70 uppercase tracking-wide text-[10px]">
                Personas
              </dt>
              <dd className="mt-0.5">{line.personas}</dd>
            </div>
            {extrasText && (
              <div className="col-span-2">
                <dt className="font-semibold text-[var(--rv-forest)]/70 uppercase tracking-wide text-[10px]">
                  Extras
                </dt>
                <dd className="mt-0.5">{extrasText}</dd>
              </div>
            )}
          </dl>
        </div>

        {/* Pricing + delete */}
        <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-3 shrink-0">
          <div className="text-right">
            <p className="text-xs text-[var(--rv-muted)] mb-0.5">
              {formatCLP(line.unitPriceCLP)} × {line.personas} pers.
            </p>
            <p className="font-display text-xl font-bold text-[var(--rv-forest)]">
              {formatCLP(line.subtotalCLP)}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {confirmDelete ? (
              <>
                <button
                  type="button"
                  onClick={handleUndo}
                  aria-label={`Cancelar eliminación de ${line.programaNombre}`}
                  className="text-xs text-[var(--rv-muted)] underline underline-offset-2 hover:text-[var(--rv-text)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rv-forest)] focus-visible:ring-offset-1"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleDeleteClick}
                  className="text-xs font-semibold text-red-700 underline underline-offset-2 hover:text-red-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-1"
                  aria-label={`Confirmar eliminación de ${line.programaNombre}`}
                >
                  Confirmar
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleDeleteClick}
                className="text-xs text-[var(--rv-muted)] hover:text-red-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-1"
                aria-label={`Eliminar ${line.programaNombre} del carro`}
              >
                Eliminar
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  )
}

// ---------------------------------------------------------------------------
// Summary panel (sticky on desktop)
// ---------------------------------------------------------------------------

interface SummaryPanelProps {
  summary: CartSummary
  isAnyPending: boolean
}

function SummaryPanel({ summary, isAnyPending }: SummaryPanelProps) {
  return (
    <aside className="rv-panel rv-summary" aria-label="Resumen del carro">
      <h2 className="font-display text-[1.55rem] font-bold text-[var(--rv-forest)] mb-4">
        Resumen de tu reserva
      </h2>

      <div className="rv-divider" />

      <div className="rv-line">
        <span>Experiencias ({summary.totalExperiencias})</span>
        <strong>{formatCLP(summary.subtotalCLP)}</strong>
      </div>
      {summary.totalCLP !== summary.subtotalCLP && (
        <div className="rv-line">
          <span>Descuentos</span>
          <strong className="text-green-700">
            -{formatCLP(summary.subtotalCLP - summary.totalCLP)}
          </strong>
        </div>
      )}
      <div className="rv-line">
        <span>Participaciones</span>
        <strong>{summary.totalParticipaciones}</strong>
      </div>

      <div className="rv-divider" />

      <div className="rv-total">
        <span>Total</span>
        <strong>{formatCLP(summary.totalCLP)}</strong>
      </div>
      <p className="text-xs text-[var(--rv-muted)] mb-4">Precio en pesos chilenos (CLP)</p>

      <Link
        href="/reservar/checkout"
        className={cn(
          'rv-btn rv-btn--full',
          isAnyPending && 'opacity-45 pointer-events-none'
        )}
        aria-disabled={isAnyPending}
        tabIndex={isAnyPending ? -1 : undefined}
        onClick={isAnyPending ? (e) => e.preventDefault() : undefined}
      >
        Continuar con mis datos
      </Link>

      <Link
        href="/reservar"
        className="mt-3 block w-full text-center text-xs text-[var(--rv-muted)] hover:text-[var(--rv-forest)] transition-colors underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rv-forest)] focus-visible:ring-offset-1"
      >
        Agregar otra experiencia
      </Link>

      <div className="rv-secure mt-3">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" style={{ width: 15, height: 15 }} aria-hidden="true">
          <path d="M12 2l8 4v6c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6z"/>
          <path d="m9 12 2 2 4-4"/>
        </svg>
        Pago seguro
      </div>
    </aside>
  )
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function CarroClient({ summary: initialSummary, error: initialError }: CarroClientProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [summary, setSummary] = useState<CartSummary | null>(initialSummary)
  const [error] = useState<string | null>(initialError)
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set())

  async function handleDeleteLine(lineId: string) {
    setDeletingIds((prev) => new Set(prev).add(lineId))

    try {
      const res = await fetch('/api/cart/line', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lineId }),
      })

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`)
      }

      const data = (await res.json()) as { success: boolean; summary?: CartSummary; error?: string }

      if (data.success && data.summary) {
        setSummary(data.summary)
      } else {
        startTransition(() => router.refresh())
      }
    } catch (err) {
      console.error('[CarroClient] delete line error:', err)
      startTransition(() => router.refresh())
    } finally {
      setDeletingIds((prev) => {
        const next = new Set(prev)
        next.delete(lineId)
        return next
      })
    }
  }

  // ── Error state ────────────────────────────────────────────────────────────
  if (error) {
    return (
      <div className="rv-panel rv-empty" role="alert" aria-live="assertive">
        <div className="rv-empty-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="w-9 h-9" aria-hidden="true">
            <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
        </div>
        <h2 className="font-display text-2xl font-bold text-[var(--rv-forest)]">
          No pudimos cargar tu carro
        </h2>
        <p className="text-sm text-[var(--rv-muted)] max-w-sm text-center">{error}</p>
        <Link href="/reservar" className="rv-btn mt-2">
          Explorar programas
        </Link>
      </div>
    )
  }

  // ── Empty state ────────────────────────────────────────────────────────────
  if (!summary || summary.lines.length === 0) {
    return (
      <div className="rv-panel rv-empty">
        <div className="rv-empty-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="w-9 h-9" aria-hidden="true">
            <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/>
            <line x1="3" y1="6" x2="21" y2="6"/>
            <path d="M16 10a4 4 0 0 1-8 0"/>
          </svg>
        </div>
        <h2 className="font-display text-2xl font-bold text-[var(--rv-forest)]">
          Tu reserva aún está vacía
        </h2>
        <p className="text-sm text-[var(--rv-muted)] max-w-sm text-center leading-relaxed">
          Elige un programa y una fecha disponible para comenzar tu reserva.
        </p>
        <Link href="/reservar" className="rv-btn mt-2">
          Explorar programas
        </Link>
      </div>
    )
  }

  const isAnyDeleting = deletingIds.size > 0 || isPending

  return (
    <>
      {/* Live region for cart mutations */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {isAnyDeleting ? 'Actualizando carro…' : ''}
      </div>

      {/* Hold timer (cosmetic) */}
      <HoldTimer />

      <div className="rv-two-col">
        {/* ── Cart lines ── */}
        <div className="space-y-4">
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-display text-xl font-bold text-[var(--rv-forest)]">
              {summary.lines.length} {summary.lines.length === 1 ? 'experiencia' : 'experiencias'}
            </h2>
            <Link
              href="/reservar"
              className="text-xs text-[var(--rv-terra)] hover:text-[var(--rv-terra-dk)] underline underline-offset-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rv-terra)] focus-visible:ring-offset-1"
            >
              + Agregar otra
            </Link>
          </div>

          {summary.lines.map((line) => (
            <LineCard
              key={line.id}
              line={line}
              onDelete={handleDeleteLine}
              isDeleting={deletingIds.has(line.id)}
            />
          ))}
        </div>

        {/* ── Summary sidebar ── */}
        <SummaryPanel summary={summary} isAnyPending={isAnyDeleting} />
      </div>
    </>
  )
}
