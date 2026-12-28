'use client'

import { useState } from 'react'

/** Reintenta el pago de una Order: pide un nuevo initPoint y redirige a MercadoPago. */
export function RetryPaymentButton({ publicCode }: { publicCode: string }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function pay() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/mercadopago/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ publicCode }),
      })
      const data = (await res.json()) as { success: boolean; initPoint?: string; error?: string }
      if (data.success && data.initPoint) {
        window.location.href = data.initPoint
        return
      }
      setError(data.error ?? 'No se pudo iniciar el pago.')
    } catch {
      setError('No se pudo iniciar el pago. Intenta de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <button type="button" onClick={pay} disabled={loading} className="rv-btn">
        {loading ? 'Redirigiendo…' : 'Pagar con MercadoPago'}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-[#8a2f22]">{error}</p>
      )}
    </div>
  )
}
