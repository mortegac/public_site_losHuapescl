/**
 * ReservaStepper — persistent 4-step stepper shown across the booking journey.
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
      className="bg-white border-b border-forest/10"
    >
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <ol className="flex items-stretch">
          {STEPS.map((step, idx) => {
            const isCompleted = step.number < currentStep
            const isCurrent = step.number === currentStep
            const isClickable = step.number < currentStep

            const content = (
              <>
                {/* Step circle / check */}
                <span
                  className={cn(
                    'flex h-6 w-6 items-center justify-center rounded-full border text-xs font-semibold font-ui transition-colors duration-200 flex-shrink-0',
                    isCompleted
                      ? 'border-ember bg-ember text-cream'
                      : isCurrent
                        ? 'border-ember text-ember bg-cream'
                        : 'border-forest/20 text-muted bg-transparent'
                  )}
                  aria-hidden="true"
                >
                  {isCompleted ? (
                    // Checkmark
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
                  )}
                </span>

                {/* Label */}
                <span
                  className={cn(
                    'hidden sm:block font-ui text-xs font-medium leading-tight transition-colors duration-200',
                    isCurrent
                      ? 'text-forest'
                      : isCompleted
                        ? 'text-ember'
                        : 'text-muted'
                  )}
                >
                  {step.label}
                </span>
              </>
            )

            return (
              <li
                key={step.number}
                className={cn(
                  'relative flex flex-1 items-center gap-2 py-4 px-3 sm:px-4',
                  // Active border bottom indicator
                  isCurrent && 'border-b-2 border-ember'
                )}
                aria-current={isCurrent ? 'step' : undefined}
              >
                {isClickable ? (
                  <Link
                    href={step.href}
                    className="flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-1"
                    aria-label={`Paso ${step.number}: ${step.label} (completado)`}
                  >
                    {content}
                  </Link>
                ) : (
                  <span
                    className="flex items-center gap-2"
                    aria-label={`Paso ${step.number}: ${step.label}${isCurrent ? ' (actual)' : ''}`}
                  >
                    {content}
                  </span>
                )}

                {/* Connector line between steps */}
                {idx < STEPS.length - 1 && (
                  <span
                    className={cn(
                      'absolute right-0 top-1/2 -translate-y-1/2 h-px w-4 sm:w-6',
                      step.number < currentStep ? 'bg-ember' : 'bg-forest/15'
                    )}
                    aria-hidden="true"
                  />
                )}
              </li>
            )
          })}
        </ol>
      </div>
    </nav>
  )
}
