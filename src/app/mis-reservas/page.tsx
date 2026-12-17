/**
 * /mis-reservas — Portal de consulta de reservas.
 *
 * Visual design matches the demo's "Mis reservas" portal view.
 * Uses rv-* CSS classes (reservation-flow scoped) from globals.css.
 *
 * Passwordless flow: guest enters their email → receives a 6-digit OTP →
 * enters the code to view their reservations.
 *
 * Server Component: renders intro + passes BuscadorReserva (Client Component).
 */

import type { Metadata } from 'next'
import { BuscadorReserva } from './BuscadorReserva'

export const metadata: Metadata = {
  title: 'Mis Reservas | Fundo Los Huapes',
  description: 'Consulta el estado de tus reservas en el Fundo Los Huapes ingresando tu correo electrónico.',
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
            Ingresa tu correo electrónico y te enviaremos un código de acceso
            para ver el estado de todas tus reservas.
          </p>
        </div>
      </div>

      {/* Content */}
      <div className="mx-auto max-w-2xl px-4 sm:px-6 py-10 lg:py-14">
        {/* Search form + results */}
        <BuscadorReserva />
      </div>
    </div>
  )
}
