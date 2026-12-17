/**
 * Fundo Los Huapes — public site smoke tests
 *
 * These tests cover the core booking journey without requiring seeded paid data,
 * external services (AppSync, Resend, MercadoPago), or authentication.
 *
 * Run:  npm run test:e2e
 */

import { test, expect } from '@playwright/test'

// ---------------------------------------------------------------------------
// 1. /reservar — program catalog
// ---------------------------------------------------------------------------

test.describe('/reservar — program catalog', () => {
  test('renders the program catalog with an h1', async ({ page }) => {
    await page.goto('/reservar')

    // Exactly one h1
    const h1s = page.locator('h1')
    await expect(h1s).toHaveCount(1)

    // h1 has visible text
    await expect(h1s.first()).toBeVisible()
    await expect(h1s.first()).not.toBeEmpty()
  })

  test('shows program cards / links to program detail pages', async ({ page }) => {
    await page.goto('/reservar')

    // Program cards link to /programas/<slug>#reserva
    const programLinks = page.locator('a[href*="/programas/"]')
    await expect(programLinks.first()).toBeVisible()
  })
})

// ---------------------------------------------------------------------------
// 2. /reservar/carro — shopping cart
// ---------------------------------------------------------------------------

test.describe('/reservar/carro — cart', () => {
  test('renders without crashing (empty-state or items)', async ({ page }) => {
    await page.goto('/reservar/carro')

    // Page must not crash — expect exactly one h1
    const h1s = page.locator('h1')
    await expect(h1s).toHaveCount(1)
    await expect(h1s.first()).toBeVisible()
  })
})

// ---------------------------------------------------------------------------
// 3. /reservar/checkout — guest form or redirect to carro when cart empty
// ---------------------------------------------------------------------------

test.describe('/reservar/checkout — checkout form', () => {
  test('renders the guest form or redirects to /carro when cart is empty', async ({ page }) => {
    // No cart cookie set → server redirects to /reservar/carro
    const response = await page.goto('/reservar/checkout')

    const finalUrl = page.url()
    const wasRedirected = finalUrl.includes('/carro')

    if (wasRedirected) {
      // Acceptable: empty cart triggers redirect
      expect(finalUrl).toContain('/carro')
      return
    }

    // If checkout renders (pre-seeded cookie env), expect form with required fields
    await expect(page.locator('h1')).toHaveCount(1)
    await expect(page.locator('input[aria-required="true"]').first()).toBeVisible()

    // Terms checkbox should be present
    const termsCheckbox = page.locator('input[type="checkbox"]').first()
    await expect(termsCheckbox).toBeVisible()

    // HTTP status should be 200
    expect(response?.status()).toBe(200)
  })
})

// ---------------------------------------------------------------------------
// 4. /mis-reservas — lookup portal
// ---------------------------------------------------------------------------

test.describe('/mis-reservas — order lookup portal', () => {
  test('renders the page', async ({ page }) => {
    await page.goto('/mis-reservas')

    const h1s = page.locator('h1')
    await expect(h1s).toHaveCount(1)
    await expect(h1s.first()).toBeVisible()
  })

  test('submitting an empty code shows a validation message', async ({ page }) => {
    await page.goto('/mis-reservas')

    // Submit without entering a code
    await page.click('button[type="submit"]')

    // A validation error message should appear
    const alert = page.locator('[role="alert"]').first()
    await expect(alert).toBeVisible()
    await expect(alert).not.toBeEmpty()
  })

  test('submitting a malformed code shows a format validation message', async ({ page }) => {
    await page.goto('/mis-reservas')

    const input = page.locator('input[placeholder*="LH"]')
    await input.fill('INVALID-CODE')
    await page.click('button[type="submit"]')

    const alert = page.locator('[role="alert"]').first()
    await expect(alert).toBeVisible()
    // Should mention the expected format
    await expect(alert).toContainText('LH-')
  })

  test('submitting a well-formed but non-existent code shows "no encontramos" state', async ({ page }) => {
    await page.goto('/mis-reservas')

    const input = page.locator('input[placeholder*="LH"]')
    await input.fill('LH-2026-ZZZZZ')

    await page.click('button[type="submit"]')

    // Wait for the async lookup to complete — either not_found or error state
    // Both are acceptable when no backend is seeded
    const notFoundOrError = page.locator(
      '[role="alert"]:has-text("No encontramos"), [role="alert"]:has-text("no encontramos"), [role="alert"]:has-text("Error")'
    )
    await expect(notFoundOrError).toBeVisible({ timeout: 10_000 })
  })
})

// ---------------------------------------------------------------------------
// 4b. Flujo completo REAL (hits AppSync) — reproduce el bug reportado:
//     formulario del programa → carro → checkout → confirmación.
//     Crea datos de prueba en el backend. Se salta si no hay fechas publicadas.
// ---------------------------------------------------------------------------

test.describe('flujo completo de reserva (backend real)', () => {
  const SLUG = 'cabalgata-picoteo'

  test('agregar al carro desde el programa lleva a /reservar/carro con la línea', async ({ page }) => {
    await page.goto(`/programas/${SLUG}#reserva`)

    // Esperar a que carguen las fechas (botones con aria-pressed).
    const dateButtons = page.locator('button[aria-pressed]')
    try {
      await expect(dateButtons.first()).toBeVisible({ timeout: 15_000 })
    } catch {
      test.skip(true, 'No hay fechas disponibles publicadas para el programa de prueba')
    }
    await dateButtons.first().click()

    await page.getByPlaceholder('Tu nombre').fill('Test')
    await page.getByPlaceholder('Tus apellidos').fill('E2E')
    await page.getByPlaceholder('tu@email.com').fill('test-e2e@loshuapes.cl')
    await page.getByPlaceholder('9 1234 5678').fill('999398171')
    // Consent es el último checkbox del formulario.
    await page.locator('input[type="checkbox"]').last().check()

    await page.getByRole('button', { name: /Agregar a mi reserva/i }).click()

    // Debe navegar al carro (no quedarse en el programa ni ir a /reservar catálogo).
    await expect(page).toHaveURL(/\/reservar\/carro/, { timeout: 20_000 })

    // La línea del programa debe aparecer (no el estado vacío ni error).
    await expect(page.getByText(/No pudimos cargar tu carro/i)).toHaveCount(0)
    await expect(page.getByRole('link', { name: /Continuar con mis datos/i })).toBeVisible({ timeout: 15_000 })
  })

  test('carro → checkout → confirmación genera un código LH-####', async ({ page }) => {
    // Rehace el add-to-cart para tener cookie de carro en este contexto.
    await page.goto(`/programas/${SLUG}#reserva`)
    const dateButtons = page.locator('button[aria-pressed]')
    try {
      await expect(dateButtons.first()).toBeVisible({ timeout: 15_000 })
    } catch {
      test.skip(true, 'No hay fechas disponibles publicadas para el programa de prueba')
    }
    await dateButtons.first().click()
    await page.getByPlaceholder('Tu nombre').fill('Test')
    await page.getByPlaceholder('Tus apellidos').fill('E2E')
    await page.getByPlaceholder('tu@email.com').fill('test-e2e@loshuapes.cl')
    await page.getByPlaceholder('9 1234 5678').fill('999398171')
    await page.locator('input[type="checkbox"]').last().check()
    await page.getByRole('button', { name: /Agregar a mi reserva/i }).click()
    await expect(page).toHaveURL(/\/reservar\/carro/, { timeout: 20_000 })

    // Ir al checkout.
    await page.getByRole('link', { name: /Continuar con mis datos/i }).click()
    await expect(page).toHaveURL(/\/reservar\/checkout/, { timeout: 15_000 })

    // Completar datos del titular + términos (checkout usa placeholder tu@correo.cl).
    await page.getByPlaceholder('Tu nombre').fill('Test')
    await page.getByPlaceholder('Tus apellidos').fill('E2E')
    await page.getByPlaceholder('tu@correo.cl').fill('test-e2e@loshuapes.cl')
    await page.getByPlaceholder('9 1234 5678').fill('999398171')
    await page.locator('input[type="checkbox"]').last().check()

    await page.getByRole('button', { name: /Confirmar reserva/i }).click()

    // Confirmación con código LH-####.
    await expect(page).toHaveURL(/\/reservar\/confirmacion/, { timeout: 20_000 })
    await expect(page.getByText(/LH-\d{4}-[A-Z0-9]{5}/).first()).toBeVisible({ timeout: 15_000 })
  })
})

// ---------------------------------------------------------------------------
// 5. Accessibility smoke — single h1, no label-less inputs
// ---------------------------------------------------------------------------

test.describe('Accessibility smoke tests', () => {
  const journeyPages = [
    '/reservar',
    '/reservar/carro',
    '/mis-reservas',
  ]

  for (const path of journeyPages) {
    test(`${path} — exactly one h1`, async ({ page }) => {
      await page.goto(path)

      const h1s = page.locator('h1')
      await expect(h1s).toHaveCount(1)
    })

    test(`${path} — no label-less text inputs or textareas`, async ({ page }) => {
      await page.goto(path)

      // Collect all text/email/tel/number inputs and textareas
      const inputs = await page.locator(
        'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="submit"]):not([type="button"]):not([type="search"]), textarea'
      ).all()

      for (const input of inputs) {
        const inputId = await input.getAttribute('id')
        const ariaLabel = await input.getAttribute('aria-label')
        const ariaLabelledby = await input.getAttribute('aria-labelledby')

        // Each input must have either: id with matching label, aria-label, or aria-labelledby
        const hasLabel = inputId
          ? (await page.locator(`label[for="${inputId}"]`).count()) > 0
          : false
        const hasAriaLabel = !!ariaLabel
        const hasAriaLabelledby = !!ariaLabelledby

        const isLabelled = hasLabel || hasAriaLabel || hasAriaLabelledby
        expect(
          isLabelled,
          `Input with id="${inputId}" on ${path} has no accessible label`
        ).toBe(true)
      }
    })
  }
})
