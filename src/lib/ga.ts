/**
 * GA4 funnel event helper.
 *
 * Usage: import { track } from '@/lib/ga'
 *
 * Calls window.gtag only when present (i.e. after Analytics is loaded and GA4
 * ID is configured). Safe to call in SSR/edge code — the check prevents any
 * window access outside the browser.
 *
 * Supported funnel events:
 *   view_item        — program detail page view
 *   add_to_cart      — experience added to cart
 *   begin_checkout   — user enters /reservar/checkout
 *   purchase         — confirmation page load; deduped per publicCode via sessionStorage
 */

type GtagCommand = 'event'

declare global {
  interface Window {
    gtag?: (command: GtagCommand, eventName: string, params?: Record<string, unknown>) => void
  }
}

/**
 * Fire a GA4 event. No-op if window.gtag is not present.
 */
export function track(event: string, params?: Record<string, unknown>): void {
  if (typeof window === 'undefined') return
  if (typeof window.gtag !== 'function') return
  window.gtag('event', event, params)
}

/**
 * Fire the GA4 `purchase` event exactly once per publicCode per browser session.
 * Uses sessionStorage to prevent double-counting on page refresh.
 *
 * @param publicCode  Order public code, e.g. "LH-2026-ABC12"
 * @param totalCLP    Total amount in CLP (number, server-computed — never client total)
 */
export function trackPurchase(publicCode: string, totalCLP: number): void {
  if (typeof window === 'undefined') return
  if (typeof window.gtag !== 'function') return

  const storageKey = `lh_ga_purchase_${publicCode}`

  try {
    if (sessionStorage.getItem(storageKey)) return // already fired this session
    sessionStorage.setItem(storageKey, '1')
  } catch {
    // sessionStorage unavailable (private mode / blocked) — fire anyway, dedup fails gracefully
  }

  window.gtag('event', 'purchase', {
    transaction_id: publicCode,
    value: totalCLP,
    currency: 'CLP',
  })
}
