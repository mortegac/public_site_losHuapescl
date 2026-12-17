/**
 * ReservaStepper — persistent 4-step stepper shown across the booking journey.
 *
 * Visual design matches the demo's `.progress` / `.step` classes.
 * Uses rv-* CSS classes (reservation-flow scoped) from globals.css.
 *
 * Steps:
 *   1. Experiencia  — /reservar  (program & date selection)
 *   2. Mi reserva   — /reservar/carro
 *   3. Mis datos    — /reservar/checkout
 *   4. Pago         — /reservar/confirmacion
 *
 * Server Component (no 'use client' needed — purely presentational).
 */

import Link from 'next/link'
import { cn } from '@/lib/utils'

export type StepperStep = 1 | 2 | 3 | 4

interface Step {
  number: StepperStep
  label: string
  href: string
}

const STEPS: Step[] = [
  { number: 1, label: 'Experiencia', href: '/reservar' },
  { number: 2, label: 'Mi reserva', href: '/reservar/carro' },
  { number: 3, label: 'Mis datos', href: '/reservar/checkout' },
  { number: 4, label: 'Pago', href: '/reservar/confirmacion' },
]

interface ReservaStepperProps {
  currentStep: StepperStep
}

export function ReservaStepper({ currentStep }: ReservaStepperProps) {
  return (
    <nav
      aria-label="Pasos del proceso de reserva"
      className="rv-flow bg-[var(--rv-paper)] border-b border-[var(--rv-line)]"
    >
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-4">
        <ol className="rv-progress" role="list">
          {STEPS.map((step) => {
            const isDone = step.number < currentStep
            const isCurrent = step.number === currentStep

            const stepClass = cn(
              'rv-step',
              isCurrent && 'rv-step--current',
              isDone && 'rv-step--done'
            )

            const numContent = isDone ? (
              /* Checkmark for completed steps */
              <svg
                viewBox="0 0 12 12"
                fill="none"
                className="w-3 h-3"
                aria-hidden="true"
              >
                <polyline
                  points="2 6 5 9 10 3"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            ) : (
              step.number
            )

            const inner = (
              <>
                <span
                  className="rv-step-num"
                  aria-hidden="true"
                >
                  {numContent}
                </span>
                <span className="hidden sm:inline">{step.label}</span>
              </>
            )

            return (
              <li
                key={step.number}
                className={stepClass}
                aria-current={isCurrent ? 'step' : undefined}
              >
                {isDone ? (
                  <Link
                    href={step.href}
                    className="flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a96120] focus-visible:ring-offset-1"
                    aria-label={`Paso ${step.number}: ${step.label} (completado)`}
                  >
                    {inner}
                  </Link>
                ) : (
                  <span
                    className="flex items-center gap-2"
                    aria-label={`Paso ${step.number}: ${step.label}${isCurrent ? ' (actual)' : ''}`}
                  >
                    {inner}
                  </span>
                )}
              </li>
            )
          })}
        </ol>
      </div>
    </nav>
  )
}
