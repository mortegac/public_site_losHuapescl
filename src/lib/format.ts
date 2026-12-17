/**
 * Shared formatting utilities — safe to import in both server and client code.
 */

/**
 * Format a CLP amount using Chilean locale formatting.
 * Example: 180000 → "$180.000"
 */
export function formatCLP(amount: number): string {
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    maximumFractionDigits: 0,
  }).format(amount)
}

/**
 * Format an ISO date string (YYYY-MM-DD) to a human-readable Spanish date.
 * Example: "2026-03-15" → "15 de marzo de 2026"
 */
export function formatFechaES(iso: string): string {
  const [year, month, day] = iso.split('-')
  const months = [
    'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
  ]
  return `${parseInt(day, 10)} de ${months[parseInt(month, 10) - 1]} de ${year}`
}

/**
 * Map turno codes to Spanish labels.
 */
export const TURNO_LABEL: Record<string, string> = {
  MANANA: 'Mañana',
  TARDE: 'Tarde',
  DIA_COMPLETO: 'Día completo',
  DOS_DIAS: '2 días',
}
