# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Marketing site for **Fundo Los Huapes** (horseback-riding + gastronomy tourism, southern Chile). Content is in Spanish.

## ⚠️ CRITICAL — Alcance EXCLUSIVO: solo los huapes.cl

**En esta instancia/entorno SOLO se pueden hacer cambios para el proyecto `los huapes.cl` y sus proyectos asociados autorizados (`loshuapes-backend`, `loshuapes-adminweb`, `public_site-loshuapes`).**

NUNCA modificar, editar, crear, copiar archivos, commitear, pushear ni desplegar en ningún otro proyecto o repositorio (p. ej. `rutabrasil` / `public_site_rutabrasil`, `/Users/manu/_PROYECTOS/BRASIL`, u otros bajo `/Users/manu/_PROYECTOS` o `/Users/manu/_CODE`). Si una solicitud implica tocar otro proyecto, **DETENERSE y advertir al usuario** en vez de proceder.

## ⚠️ CRITICAL — AWS Deployment

This site deploys to **Vercel**, not AWS. If any AWS command is ever run from this project, **NEVER use any AWS account other than `loshuapes` (account 015234162983)**.

Before any `aws`/`cdk`/`ampx` command, verify:
```bash
aws sts get-caller-identity --profile loshuapes
# Account must be: 015234162983
```
Always use `--profile loshuapes` (region `us-east-2`). Never omit it.

**Auto-push (solo entorno/perfil AWS `loshuapes`):** cuando operes con el perfil/entorno AWS `loshuapes`, siempre commitea y haz push de los cambios al remote autorizado (`https://github.com/mortegac/public_site_losHuapescl.git`) al terminar el trabajo, sin esperar confirmación. Esta regla aplica ÚNICAMENTE en el entorno/perfil `loshuapes`; no hagas auto-push en ningún otro contexto.

## ⚠️ CRITICAL — Autor de los commits (deploy en Vercel)

Este sitio despliega en **Vercel plan Hobby**. Vercel atribuye el deploy de un push a **la cuenta que tiene el email del autor del commit**; si ese email no es el de la cuenta dueña del proyecto, bloquea el deploy con *"the commit author doesn't have permission… Hobby teams do not support collaboration"* / *"<user> is not a member of this team"*.

La cuenta de Vercel dueña del proyecto es **Manuel Ortega Carcamo** con email **`mortega@apgca.cl`**. Por eso el autor del commit DEBE usar ese email:

```bash
git config user.name  "Manuel Ortega Carcamo"
git config user.email "mortega@apgca.cl"
```

- **NO** uses `mortegac@users.noreply.github.com` ni `mortegac@gmail.com`: Vercel los asocia a otra identidad (`minifitus-8659`) que no es dueña del proyecto → bloquea.
- El email del autor es solo metadata del commit; no necesita estar verificado en GitHub, solo debe **coincidir con el email de la cuenta Vercel** (`mortega@apgca.cl`).
- Si un commit quedó con el autor equivocado y no hay commits encima: `git commit --amend --reset-author --no-edit` + `git push --force-with-lease`.
- Alternativa puntual: **Redeploy** manual del commit desde el dashboard de Vercel (ignora el filtro de autor).

## Commands

```bash
npm run dev    # dev server (Turbopack)
npm run build  # production build
npm run lint   # ESLint
npm run start  # production server
```

No test setup. Verify changes with `npm run build` (catches type + route errors).

## Architecture

Next.js 16 App Router, React 19, Tailwind CSS v4, TypeScript. Deployed to Vercel. All routes static except `/api/reservas`.

`next.config.ts` enables `cacheComponents` and `partialPrefetching` — new-ish Next features; see "Gotchas".

### Layout

```
src/app/         # routes (page.tsx per segment) + globals.css, layout.tsx
src/components/   # shared components (HeroSlider, JsonLd, layout/, ui/)
src/lib/          # jsonld.ts (structured data), utils.ts (cn() helper)
public/images/    # all images
```

Routes: `/`, `/programas` + 4 program sub-pages, `/gastronomia`, `/el-entorno`, `/para-agencias`, `/blog` + `/blog/[slug]`, `/reservar`, `/gracias`, `/preguntas-frecuentes`, `/mapa-del-sitio`, plus `/privacidad` `/terminos`. `robots.ts` + `sitemap.ts` generate SEO files.

### Server vs. Client

Server Components by default. `'use client'` only in: `components/HeroAnimated.tsx`, `components/HeroSlider.tsx`, `components/RevealOnScroll.tsx` (framer-motion), `components/layout/Navbar.tsx`, `app/para-agencias/AgencyForm.tsx`.

### Blog

Static content as typed TS objects — no CMS, no markdown. `src/app/blog/posts.ts` defines the `Post`/`PostBlock` types and aggregates per-area files (`posts-valdivia.ts`, `posts-futrono.ts`, `posts-panguipulli.ts`) into the `posts` array. `getPostBySlug`/`getAllCategories` drive the routes. Post bodies are block arrays (`h2` | `p` | `image` | `links`). Keep facts (prices, times, menus) consistent with the source pages they cite.

### Reservations API

`src/app/api/reservas/route.ts` — POST handler. Validates required fields (422 if missing), needs `RESEND_API_KEY` env var (503 if absent), sends email via dynamically-imported Resend to `reservas@loshuapes.cl`. Handles both JSON (fetch) and form-encoded (no-JS fallback → redirects with `?error=`) submissions. All user input is HTML-escaped before templating into the email body — preserve that when editing.

### Styles

Tailwind v4, tokens in `src/app/globals.css` via `@theme {}` (no `tailwind.config.js`):
```
forest #1A3428   ember #C05C28   cream #F4EFE4
dark   #0D1207   gold  #B8944A   muted #6B7260
```
Fonts via `next/font/google`: `--font-playfair` (Playfair Display, display), `--font-open-sans` (Open Sans, body + ui). `cn()` from `src/lib/utils.ts` merges classes (clsx + tailwind-merge).

Design constraints: max page width 1280px, max text width 720px, border-radius ≤2px (sharp corners). See `DESIGN.md`.

### Images & SEO

- Images: `public/images/`, always `next/image` with `fill` + `sizes`; `priority` on hero images.
- JSON-LD: helpers in `src/lib/jsonld.ts`, injected via `components/JsonLd.tsx`.

## Gotchas

- **`lucide-react` v1.x** — `Horse` does not exist. Use `Compass` for riding/cabalgata.
- **Next.js 16 breaking changes** — APIs differ from training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing new Next.js patterns (see `AGENTS.md`).
- **Tailwind v4** — no config file; extend tokens inside `@theme {}` in `globals.css`.
- `AGENTS.md`'s nextjs-agent-rules block is regenerated by `next dev`; commit it with your work to keep the tree clean.
