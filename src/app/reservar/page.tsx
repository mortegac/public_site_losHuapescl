import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import JsonLd from '@/components/JsonLd'
import { getBreadcrumbJsonLd } from '@/lib/jsonld'

// ---------------------------------------------------------------------------
// Metadata
// ---------------------------------------------------------------------------

export const metadata: Metadata = {
  title: 'Reservar | Programas en el Río San Pedro',
  description:
    'Reserva tu programa en el Fundo Los Huapes: cabalgatas, balsa por el Río San Pedro y asado acampado. Grupos de 5 a 10 personas, temporada octubre a mayo. Región de Los Ríos, Chile.',
  keywords: [
    'reservar cabalgata Los Ríos',
    'reserva balsa Río San Pedro',
    'turismo rural sur de Chile reservas',
  ],
  alternates: { canonical: 'https://www.loshuapes.cl/reservar' },
  openGraph: {
    url: 'https://www.loshuapes.cl/reservar',
    title: 'Reservar | Fundo Los Huapes',
    description:
      'Elige uno de los cuatro programas del Fundo Los Huapes y envía tu consulta de reserva. Grupos de 5 a 10 personas, temporada octubre a mayo.',
    images: [{ url: '/og-image.jpg', width: 1200, height: 630, alt: 'Reservar en Fundo Los Huapes' }],
  },
}

// ---------------------------------------------------------------------------
// Programas data
// ---------------------------------------------------------------------------

interface ProgramaReserva {
  numero: string
  nombre: string
  descripcion: string
  precio: string
  duracion: string
  edadMinima: string
  href: string
  image: string
  imageAlt: string
}

const programas: ProgramaReserva[] = [
  {
    numero: '01',
    nombre: 'Cabalgata y Picoteo',
    descripcion:
      'Cabalgata guiada por bosque nativo y potreros con picoteo de campo en el estero Huillinco.',
    precio: '$80.000',
    duracion: 'Media jornada',
    edadMinima: 'Desde 8 años',
    href: '/programas/cabalgata-picoteo#reserva',
    image: '/images/programa-cabalgata.jpg',
    imageAlt: 'Jinetes a caballo entre el bosque nativo del Fundo Los Huapes',
  },
  {
    numero: '02',
    nombre: 'Del Potrero al Río',
    descripcion:
      'Mañana a caballo por el campo y tarde navegando el Río San Pedro 15 km en balsa. Almuerzo incluido.',
    precio: '$180.000',
    duracion: 'Día completo',
    edadMinima: 'Desde 8 años',
    href: '/programas/potrero-al-rio#reserva',
    image: '/images/programa-potrero-rio.jpg',
    imageAlt: 'Ovejas junto al portón del potrero con bosque nativo al fondo',
  },
  {
    numero: '03',
    nombre: 'Del Río al Potrero',
    descripcion:
      'Balsa 20 km por el tramo largo del San Pedro en la mañana y cabalgata en el campo en la tarde.',
    precio: '$180.000',
    duracion: 'Día completo',
    edadMinima: 'Desde 8 años',
    href: '/programas/rio-al-potrero#reserva',
    image: '/images/programa-rio-potrero.jpg',
    imageAlt: 'Navegando el Río San Pedro en balsa bajo el cielo azul',
  },
  {
    numero: '04',
    nombre: 'Travesía San Pedro',
    descripcion:
      '2 días con balsa, pesca con mosca, asado acampado, noche en el campo y cabalgata al día siguiente.',
    precio: '$280.000',
    duracion: '2 días · 1 noche',
    edadMinima: 'Desde 8 años',
    href: '/programas/travesia-san-pedro#reserva',
    image: '/images/programa-travesia.jpg',
    imageAlt: 'Balsa catamarán a orillas del Río San Pedro',
  },
]

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function ReservarPage() {
  return (
    <>
      <JsonLd
        data={getBreadcrumbJsonLd([
          { name: 'Inicio', item: 'https://www.loshuapes.cl' },
          { name: 'Reservar', item: 'https://www.loshuapes.cl/reservar' },
        ])}
      />

      <div className="rv-flow">
        {/* ── Hero ── */}
        <section
          className="grid lg:grid-cols-[1fr_1.06fr] min-h-[365px] bg-[var(--rv-forest)] overflow-hidden"
          aria-labelledby="hero-reservar-heading"
        >
          {/* Copy */}
          <div className="flex flex-col items-start justify-center px-8 py-16 sm:px-12 lg:px-16 xl:px-20 text-[var(--rv-ivory)]">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#e7b89b] mb-3">
              Fundo Los Huapes · Región de Los Ríos
            </p>
            <h1
              id="hero-reservar-heading"
              className="font-display font-bold leading-[1.04] mb-4 text-[clamp(2.6rem,4.7vw,4.75rem)]"
            >
              Tu aventura comienza aquí.
            </h1>
            <p className="text-[var(--rv-ivory)]/85 text-base max-w-[540px] leading-relaxed mb-6">
              Entre el bosque nativo, el campo y las aguas del Río San Pedro. Elige tu
              programa y prepara una experiencia para compartir.
            </p>
            <Link
              href="#programas"
              className="rv-btn"
            >
              Explorar programas
            </Link>
            <div className="flex gap-4 flex-wrap mt-5 text-xs text-[var(--rv-ivory)]/80">
              <span className="flex items-center gap-1.5">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/></svg>
                Octubre a mayo
              </span>
              <span className="flex items-center gap-1.5">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-4"/><circle cx="9" cy="7" r="4"/><path d="M17 3a4 4 0 0 1 0 8"/></svg>
                Grupos de 5 a 10 personas
              </span>
            </div>
          </div>

          {/* Hero image */}
          <div className="relative min-h-[260px] lg:min-h-0" aria-hidden="true">
            <Image
              src="/images/hero-rio.jpg"
              alt=""
              fill
              priority
              className="object-cover object-center"
              sizes="(max-width: 1024px) 100vw, 54vw"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[var(--rv-forest)]/20 to-transparent" />
            <span className="absolute bottom-4 right-5 text-white text-xs bg-[var(--rv-forest)]/70 px-3 py-1.5 rounded">
              Río San Pedro · Imagen referencial
            </span>
          </div>
        </section>

        {/* ── Catalog ── */}
        <section
          id="programas"
          className="rv-page-wrap"
          aria-labelledby="programas-reservar-heading"
          style={{ scrollMarginTop: 100 }}
        >
          {/* Section heading */}
          <div className="flex items-end justify-between gap-6 mb-6">
            <div>
              <h2
                id="programas-reservar-heading"
                className="font-display text-[clamp(1.65rem,2.5vw,2.45rem)] font-bold text-[var(--rv-forest)]"
              >
                Elige tu experiencia
              </h2>
              <p className="mt-2 text-sm text-[var(--rv-muted)] max-w-[650px]">
                Cuatro maneras de descubrir Los Huapes. Encuentra el programa ideal para tu grupo.
              </p>
            </div>
          </div>

          {/* Program grid */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {programas.map((programa) => (
              <article
                key={programa.numero}
                className="flex flex-col border border-[var(--rv-line)] bg-[var(--rv-paper)] rounded-[var(--rv-radius)] overflow-hidden shadow-[0_6px_16px_rgba(26,52,40,0.03)] hover:shadow-[var(--rv-shadow)] transition-shadow duration-300"
              >
                {/* Photo */}
                <div className="relative aspect-[1.55/1] overflow-hidden">
                  <Image
                    src={programa.image}
                    alt={programa.imageAlt}
                    fill
                    className="object-cover transition-transform duration-500 hover:scale-[1.035]"
                    sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 25vw"
                  />
                  <span className="absolute left-3 top-3 bg-[var(--rv-ivory)] text-[var(--rv-forest)] text-xs font-semibold px-2.5 py-1.5 rounded">
                    {programa.duracion}
                  </span>
                </div>

                {/* Body */}
                <div className="flex flex-col flex-1 p-4 gap-2.5">
                  <h3 className="font-display text-[1.42rem] font-bold text-[var(--rv-text)] leading-tight">
                    {programa.nombre}
                  </h3>
                  <p className="text-sm text-[var(--rv-muted)] leading-relaxed flex-1">
                    {programa.descripcion}
                  </p>

                  <div className="flex flex-wrap gap-2.5 text-xs text-[var(--rv-muted)]">
                    <span className="flex items-center gap-1.5">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-4"/><circle cx="9" cy="7" r="4"/><path d="M17 3a4 4 0 0 1 0 8"/></svg>
                      {programa.edadMinima}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/></svg>
                      5–10 personas
                    </span>
                  </div>

                  <div className="flex items-baseline gap-1.5 border-t border-[var(--rv-line)] pt-3 mt-auto">
                    <strong className="text-[1.36rem] font-bold text-[var(--rv-forest)]">
                      {programa.precio}
                    </strong>
                    <small className="text-xs text-[var(--rv-muted)]">/ persona</small>
                  </div>

                  <Link
                    href={programa.href}
                    className="rv-btn rv-btn--full text-sm"
                  >
                    Ver fechas
                  </Link>
                </div>
              </article>
            ))}
          </div>

          {/* Asado add-on promo */}
          <div className="flex gap-4 items-center mt-6 bg-[#e7e9dd] border border-[#d8dfd0] rounded-xl px-5 py-4">
            <div className="flex-1">
              <strong className="block text-[var(--rv-forest)] text-sm font-semibold">
                Complementa tu experiencia con un asado acampado
              </strong>
              <p className="text-xs text-[var(--rv-muted)] mt-1">
                Servicio adicional disponible por $40.000 por persona. Agrégalo al configurar tu programa.
              </p>
            </div>
          </div>

          {/* Benefits */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-8">
            {[
              { icon: 'calendar', title: 'Elige tus fechas', desc: 'Consulta cupos en tiempo real.' },
              { icon: 'bag', title: 'Una compra, varias aventuras', desc: 'Combina programas para tu grupo.' },
              { icon: 'shield', title: 'Compra sin complicaciones', desc: 'Pago seguro y confirmación rápida.' },
            ].map((b) => (
              <div key={b.title} className="bg-[#e9e7dc] rounded-[10px] p-5 flex items-center gap-4">
                <BenefitIcon name={b.icon} />
                <div>
                  <strong className="block text-sm text-[var(--rv-text)]">{b.title}</strong>
                  <p className="text-xs text-[var(--rv-muted)] mt-0.5">{b.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── Contacto directo ── */}
        <section
          id="contacto"
          className="bg-[var(--rv-forest)] text-[var(--rv-ivory)] py-16"
          aria-labelledby="contacto-heading"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 text-center">
            <h2 id="contacto-heading" className="font-display text-3xl font-bold lg:text-4xl">
              ¿Prefieres hablar directamente?
            </h2>
            <p className="mt-5 text-sm text-[var(--rv-ivory)]/80 max-w-lg mx-auto leading-relaxed">
              Escríbenos por WhatsApp o correo y te ayudamos a elegir el programa, coordinar
              fechas y resolver cualquier duda.
            </p>
            <div className="mt-10 flex flex-wrap justify-center gap-4">
              <a
                href="https://wa.me/56997305358"
                target="_blank"
                rel="noopener noreferrer"
                className="rv-btn text-base px-8 py-4"
              >
                Escribir por WhatsApp
              </a>
              <a
                href="mailto:reservas@loshuapes.cl"
                className="rv-btn rv-btn--outline text-base px-8 py-4 border-[var(--rv-ivory)]/40 text-[var(--rv-ivory)] hover:bg-[var(--rv-ivory)]/10"
              >
                reservas@loshuapes.cl
              </a>
            </div>
            <p className="mt-8 text-xs text-[var(--rv-ivory)]/50">
              Respondemos en menos de 24 horas hábiles.
            </p>
          </div>
        </section>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Benefit icon helper (calendar / bag / shield SVG inline)
// ---------------------------------------------------------------------------

function BenefitIcon({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2"/>
        <path d="M7 3v4m10-4v4M3 10h18m-12 5h2m4 0h2"/>
      </>
    ),
    bag: (
      <>
        <path d="M6 7h12l2 14H4L6 7Z"/>
        <path d="M9 8V5a3 3 0 0 1 6 0v3"/>
      </>
    ),
    shield: (
      <>
        <path d="M12 2l8 4v6c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6z"/>
        <path d="m9 12 2 2 4-4"/>
      </>
    ),
  }
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-7 h-7 text-[#365b45] flex-none"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  )
}
