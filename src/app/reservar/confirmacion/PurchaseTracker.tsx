'use client'

/**
 * PurchaseTracker — fires GA4 `purchase` event once per publicCode per session.
 *
 * This is a render-nothing client component placed inside the Server Component
 * confirmation page so it can call window.gtag safely in the browser.
 *
 * totalCLP comes from the server-side order fetch, never from client input,
 * so it is safe to pass as the GA4 `value` parameter.
 */

import { useEffect } from 'react'
import { trackPurchase } from '@/lib/ga'

interface PurchaseTrackerProps {
  publicCode: string
  totalCLP: number
}

export function PurchaseTracker({ publicCode, totalCLP }: PurchaseTrackerProps) {
  useEffect(() => {
    trackPurchase(publicCode, totalCLP)
    // Fire once on mount only — deps are immutable from parent server data
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return null
}
