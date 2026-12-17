'use client'

/**
 * Analytics — minimal GA4 loader.
 *
 * Reads NEXT_PUBLIC_GA4_ID at build time. If the variable is absent (or the
 * measurement ID is empty), the component renders nothing and no script tags
 * are injected. This keeps dev/staging environments clean without any
 * console errors.
 *
 * Place this component once in the root layout, inside <body>.
 * GTM is already loaded separately; this component handles direct GA4
 * script injection for environments that prefer the gtag.js route.
 */

import Script from 'next/script'

const GA4_ID = process.env.NEXT_PUBLIC_GA4_ID

export function Analytics() {
  if (!GA4_ID) return null

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${GA4_ID}`}
        strategy="afterInteractive"
      />
      <Script id="ga4-init" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', '${GA4_ID}', { send_page_view: true });
        `}
      </Script>
    </>
  )
}
