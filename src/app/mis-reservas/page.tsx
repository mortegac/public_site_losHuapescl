/**
 * /mis-reservas — Portal de consulta de reservas.
 *
 * El huésped ingresa su código de orden público (LH-YYYY-XXXXX) para ver el
 * estado de su reserva sin necesidad de autenticarse.
 *
 * Server Component: renders intro + passes BuscadorReserva (Client Component).
 *
 * TODO: When SES email delivery is activated, replace the lookup-by-code
 * mechanic with a one-use magic link emailed to the guest at order creation
 * time. The /api/order-status route already exists and can remain unchanged.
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
    <div className="min-h-screen bg-cream">
      {/* Page header */}
      <div className="bg-forest text-cream py-14 lg:py-20">
        <div className="mx-auto max-w-2xl px-4 sm:px-6">
          <span
            className="font-ui text-xs tracking-widest uppercase text-ember mb-4 block"
            aria-hidden="true"
          >
            Portal de reservas
          </span>
          <h1 id="mis-reservas-heading" className="font-display text-3xl font-bold leading-tight lg:text-4xl">
            Mis reservas
          </h1>
          <p className="mt-4 font-body text-cream/70 text-sm leading-relaxed max-w-lg">
            Ingresa el código de reserva que aparece en tu correo de confirmación
            para ver el estado actual de tu reserva.
          </p>
        </div>
      </div>

      {/* Content */}
      <div className="mx-auto max-w-2xl px-4 sm:px-6 py-10 lg:py-14">
        {/* Intro */}
        <div className="mb-8">
          <p className="font-body text-dark/70 text-sm leading-relaxed">
            El código tiene el formato{' '}
            <span className="font-mono font-semibold text-forest">LH-2026-ABCDE</span>{' '}
            y fue incluido en el correo de confirmación enviado al registrar tu reserva.
          </p>
        </div>

        {/* Search form + results */}
        <BuscadorReserva />

        {/* Contact strip */}
        <div className="mt-10 bg-forest text-cream p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-ui text-xs tracking-widest uppercase text-ember mb-1">
              ¿No tienes tu código?
            </p>
            <p className="font-body text-sm text-cream/80">
              Escríbenos con tu nombre y fecha de reserva y te ayudamos.
            </p>
          </div>
          <a
            href="https://wa.me/56997305358"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Contactar al Fundo Los Huapes por WhatsApp (abre en nueva pestaña)"
            className="shrink-0 inline-flex items-center justify-center font-ui font-semibold tracking-wide text-sm uppercase px-6 py-3 border border-cream/30 text-cream hover:bg-cream/10 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cream/60 focus-visible:ring-offset-2"
          >
            WhatsApp
          </a>
        </div>
      </div>
    </div>
  )
}
