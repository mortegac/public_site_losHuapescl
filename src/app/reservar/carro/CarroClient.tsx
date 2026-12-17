'use client'

/**
 * CarroClient — interactive cart UI.
 *
 * Cart identity: the cartId is stored in localStorage under key "lh_cart_id"
 * (non-sensitive — just a UUID reference to the ShoppingCart record). The cart
 * contents are always fetched server-side from AppSync; the client only holds
 * the reference key.
 *
 * The server computes all totals. This component only renders data received
 * from the parent Server Component via props.
 */

import { useState, useTransition } from 'react'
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
      // Execute deletion
      if (undoTimer) clearTimeout(undoTimer)
      onDelete(line.id)
      setConfirmDelete(false)
    } else {
      setConfirmDelete(true)
      // Auto-cancel after 5 s
      const t = setTimeout(() => setConfirmDelete(false), 5000)
      setUndoTimer(t)
    }
  }

  function handleUndo() {
    if (undoTimer) clearTimeout(undoTimer)
    setConfirmDelete(false)
  }

  const turnoLabel = TURNO_LABEL[line.turno] ?? line.turno

  // Parse extras from JSON string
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
        'bg-white border border-forest/10 p-5 sm:p-6 transition-opacity duration-200',
        isDeleting && 'opacity-40 pointer-events-none'
      )}
      aria-label={`Línea: ${line.programaNombre}`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        {/* Program info */}
        <div className="flex-1 min-w-0">
          <p className="font-ui text-xs tracking-widest uppercase text-ember mb-1">
            Programa
          </p>
          <h3 className="font-display text-lg font-bold text-forest mb-2 leading-snug">
            {line.programaNombre}
          </h3>

          {/* Meta grid */}
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1 font-ui text-xs text-muted max-w-sm">
            <div>
              <dt className="font-semibold text-forest/70 uppercase tracking-wide text-[10px]">
                Fecha
              </dt>
              <dd className="mt-0.5">{formatFechaES(line.fecha)}</dd>
            </div>
            <div>
              <dt className="font-semibold text-forest/70 uppercase tracking-wide text-[10px]">
                Turno
              </dt>
              <dd className="mt-0.5">{turnoLabel}</dd>
            </div>
            <div>
              <dt className="font-semibold text-forest/70 uppercase tracking-wide text-[10px]">
                Personas
              </dt>
              <dd className="mt-0.5">{line.personas}</dd>
            </div>
            {extrasText && (
              <div className="col-span-2">
                <dt className="font-semibold text-forest/70 uppercase tracking-wide text-[10px]">
                  Extras
                </dt>
                <dd className="mt-0.5">{extrasText}</dd>
              </div>
            )}
          </dl>
        </div>

        {/* Pricing */}
        <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-3 shrink-0">
          <div className="text-right">
            <p className="font-ui text-xs text-muted mb-0.5">
              {formatCLP(line.unitPriceCLP)} × {line.personas} pers.
            </p>
            <p className="font-display text-xl font-bold text-forest">
              {formatCLP(line.subtotalCLP)}
            </p>
          </div>

          {/* Delete action */}
          <div className="flex items-center gap-2">
            {confirmDelete ? (
              <>
                <button
                  type="button"
                  onClick={handleUndo}
                  aria-label={`Cancelar eliminación de ${line.programaNombre}`}
                  className="font-ui text-xs text-muted underline underline-offset-2 hover:text-dark transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-1"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleDeleteClick}
                  className="font-ui text-xs font-semibold text-ember underline underline-offset-2 hover:text-ember/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-1"
                  aria-label={`Confirmar eliminación de ${line.programaNombre}`}
                >
                  Confirmar
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleDeleteClick}
                className="font-ui text-xs text-muted hover:text-ember transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-1"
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
// Summary panel
// ---------------------------------------------------------------------------

interface SummaryPanelProps {
  summary: CartSummary
  isAnyPending: boolean
}

function SummaryPanel({ summary, isAnyPending }: SummaryPanelProps) {
  return (
    <div className="bg-forest text-cream p-6 sticky top-24">
      <p className="font-ui text-xs tracking-widest uppercase text-ember mb-5">
        Resumen
      </p>

      <dl className="space-y-3 font-ui text-sm mb-6">
        <div className="flex justify-between">
          <dt className="text-cream/70">Experiencias</dt>
          <dd className="text-cream font-medium">{summary.totalExperiencias}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-cream/70">Participaciones</dt>
          <dd className="text-cream font-medium">{summary.totalParticipaciones}</dd>
        </div>
        <div className="flex justify-between pt-3 border-t border-cream/15">
          <dt className="text-cream/70">Subtotal</dt>
          <dd className="text-cream font-medium">{formatCLP(summary.subtotalCLP)}</dd>
        </div>
        {summary.totalCLP !== summary.subtotalCLP && (
          <div className="flex justify-between">
            <dt className="text-cream/70">Descuentos</dt>
            <dd className="text-cream font-medium text-emerald-300">
              -{formatCLP(summary.subtotalCLP - summary.totalCLP)}
            </dd>
          </div>
        )}
        <div className="flex justify-between pt-3 border-t border-cream/15">
          <dt className="font-bold text-cream text-base">Total</dt>
          <dd className="font-display text-2xl font-bold text-cream">
            {formatCLP(summary.totalCLP)}
          </dd>
        </div>
      </dl>

      <p className="font-ui text-xs text-cream/50 mb-6">
        Totales calculados en el servidor. Los precios no incluyen el add-on de asado
        acampado si no fue seleccionado.
      </p>

      <Link
        href="/reservar/checkout"
        className={cn(
          'block w-full text-center font-ui font-semibold tracking-wide text-sm uppercase px-6 py-4',
          'bg-ember text-cream hover:bg-ember/90 transition-colors duration-200',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cream/60 focus-visible:ring-offset-2',
          isAnyPending && 'opacity-50 pointer-events-none'
        )}
        aria-disabled={isAnyPending}
        tabIndex={isAnyPending ? -1 : undefined}
        onClick={isAnyPending ? (e) => e.preventDefault() : undefined}
      >
        Continuar con mis datos
      </Link>

      <Link
        href="/reservar"
        className="mt-4 block w-full text-center font-ui text-xs text-cream/60 hover:text-cream transition-colors underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cream/60 focus-visible:ring-offset-2"
      >
        Agregar otra experiencia
      </Link>
    </div>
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
        // Refresh if summary not returned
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

  // ── Empty state ────────────────────────────────────────────────────────────
  if (error) {
    return (
      <div className="py-16 text-center" role="alert" aria-live="assertive">
        <div className="mx-auto max-w-sm">
          <p className="font-ui text-xs tracking-widest uppercase text-ember mb-4">
            Error
          </p>
          <h2 className="font-display text-2xl font-bold text-forest mb-4">
            No pudimos cargar tu carro
          </h2>
          <p className="font-body text-dark/70 mb-8">{error}</p>
          <Link
            href="/reservar"
            className="inline-flex items-center justify-center font-ui font-semibold tracking-wide text-sm uppercase px-8 py-4 bg-ember text-cream hover:bg-ember/90 transition-colors duration-200"
          >
            Explorar programas
          </Link>
        </div>
      </div>
    )
  }

  if (!summary || summary.lines.length === 0) {
    return (
      <div className="py-16 text-center">
        <div className="mx-auto max-w-sm">
          <div
            className="w-16 h-16 rounded-full bg-forest/5 flex items-center justify-center mx-auto mb-6"
            aria-hidden="true"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-8 h-8 text-muted"
              aria-hidden="true"
            >
              <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
              <line x1="3" y1="6" x2="21" y2="6" />
              <path d="M16 10a4 4 0 0 1-8 0" />
            </svg>
          </div>
          <p className="font-ui text-xs tracking-widest uppercase text-ember mb-4">
            Carro vacío
          </p>
          <h2 className="font-display text-2xl font-bold text-forest mb-4">
            Tu carro no tiene experiencias
          </h2>
          <p className="font-body text-dark/70 mb-8 leading-relaxed">
            Elige un programa y una fecha disponible para comenzar tu reserva.
          </p>
          <Link
            href="/reservar"
            className="inline-flex items-center justify-center font-ui font-semibold tracking-wide text-sm uppercase px-8 py-4 bg-ember text-cream hover:bg-ember/90 transition-colors duration-200"
          >
            Explorar programas
          </Link>
        </div>
      </div>
    )
  }

  const isAnyDeleting = deletingIds.size > 0 || isPending

  return (
    <>
      {/* Live region for cart mutations — outside the grid so it doesn't create an extra cell */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {isAnyDeleting ? 'Actualizando carro…' : ''}
      </div>
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_320px]">
      {/* ── Cart lines ── */}
      <div className="space-y-4">
        <div className="flex items-center justify-between mb-6">
          <h2 className="font-display text-2xl font-bold text-forest">
            {summary.lines.length} {summary.lines.length === 1 ? 'experiencia' : 'experiencias'}
          </h2>
          <Link
            href="/reservar"
            className="font-ui text-xs text-ember hover:text-ember/80 underline underline-offset-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-1"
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
      <aside aria-label="Resumen del carro">
        <SummaryPanel summary={summary} isAnyPending={isAnyDeleting} />
      </aside>
    </div>
    </>
  )
}
