/**
 * /mis-reservas — Portal de consulta de reservas.
 *
 * Visual design matches the demo's "Mis reservas" portal view.
 * Uses rv-* CSS classes (reservation-flow scoped) from globals.css.
 *
 * El huésped ingresa su código de orden público (LH-YYYY-XXXXX) para ver el
 * estado de su reserva sin necesidad de autenticarse.
 *
 * Server Component: renders intro + passes BuscadorReserva (Client Component).
 */

import type { Metadata } from 'next'
import { BuscadorReserva } from './BuscadorReserva'

export const metadata: Metadata = {
  title: 'Mis Reservas | Fundo Los Huapes',
  description: 'Consulta el estado de tu reserva en el Fundo Los Huapes ingresando tu código de reserva.',
  robots: 'noindex, nofollow',
}

export default function MisReservasPage() {
  return (
    <div className="rv-flow min-h-screen">
      {/* Page header */}
      <div className="bg-[var(--rv-forest)] text-[var(--rv-ivory)] py-14 lg:py-20">
        <div className="mx-auto max-w-2xl px-4 sm:px-6">
          <span
            className="text-xs tracking-widest uppercase text-[var(--rv-terra)] mb-4 block"
            aria-hidden="true"
          >
            Portal de reservas
          </span>
          <h1
            id="mis-reservas-heading"
            className="font-display text-[clamp(2.1rem,4vw,3rem)] font-bold leading-tight"
          >
            Mis reservas
          </h1>
          <p className="mt-4 text-sm text-[var(--rv-ivory)]/70 leading-relaxed max-w-lg">
            Ingresa el código de reserva que aparece en tu correo de confirmación
            para ver el estado actual de tu reserva.
          </p>
        </div>
      </div>

      {/* Content */}
      <div className="mx-auto max-w-2xl px-4 sm:px-6 py-10 lg:py-14">
        {/* Intro */}
        <div className="mb-8">
          <p className="text-sm text-[var(--rv-muted)] leading-relaxed">
            El código tiene el formato{' '}
            <span className="font-mono font-semibold text-[var(--rv-forest)]">LH-2026-ABCDE</span>{' '}
            y fue incluido en el correo de confirmación enviado al registrar tu reserva.
          </p>
        </div>

        {/* Search form + results */}
        <BuscadorReserva />

        {/* Contact strip */}
        <div
          className="mt-10 bg-[var(--rv-forest)] text-[var(--rv-ivory)] p-6 rounded-[var(--rv-radius)] flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
          style={{ boxShadow: 'var(--rv-shadow)' }}
        >
          <div>
            <p className="text-xs tracking-widest uppercase text-[var(--rv-terra)] mb-1">
              ¿No tienes tu código?
            </p>
            <p className="text-sm text-[var(--rv-ivory)]/80">
              Escríbenos con tu nombre y fecha de reserva y te ayudamos.
            </p>
          </div>
          <a
            href="https://wa.me/56997305358"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Contactar al Fundo Los Huapes por WhatsApp (abre en nueva pestaña)"
            className="rv-btn rv-btn--outline shrink-0 border-[var(--rv-ivory)]/30 text-[var(--rv-ivory)] hover:bg-[var(--rv-ivory)]/10"
          >
            WhatsApp
          </a>
        </div>
      </div>
    </div>
  )
}
