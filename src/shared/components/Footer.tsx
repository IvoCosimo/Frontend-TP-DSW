import type { ReactNode } from 'react'

function DeadLink({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <a
      href="#"
      onClick={(event) => event.preventDefault()}
      className={`transition-colors hover:text-white ${className}`}
    >
      {children}
    </a>
  )
}

const clubLinks = [
  'Historia y Palmarés',
  'Comisión Directiva',
  'Estadio "El Mirador del Sur"',
  'Polideportivo y Predio Juvenil',
  'Estatuto y Transparencia',
]

const memberLinks = [
  'Asociate Online',
  'Portal del Socio',
  'Venta de Entradas y Abonos',
  'Tienda Oficial ("La Tienda Austral")',
  'Beneficios y Comercios Adheridos',
]

const socialLinks = [
  'Instagram: @cacruzdelsur',
  'X / Twitter: @CruzDelSurOficial',
  'YouTube: Cruz del Sur TV',
  'TikTok: @cacruzdelsur',
]

const legalLinks = [
  'Términos y Condiciones',
  'Política de Privacidad',
  'Reglamento del Estadio',
  'Defensa del Consumidor',
]

export default function Footer() {
  return (
    <footer className="bg-slate-900 text-gray-300">
      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-12 md:grid-cols-2 lg:grid-cols-4">
        {/* Identidad y redes */}
        <div>
          <div className="mb-4 flex items-center gap-3">
            <img
              src="/Logo.png"
              alt="Escudo Club Atlético Cruz del Sur"
              className="h-12 w-auto"
            />
            <div>
              <p className="font-semibold leading-tight text-white">Club Atlético Cruz del Sur</p>
              <p className="text-xs tracking-widest text-gray-500">C.A.C.S.</p>
            </div>
          </div>
          <p className="mb-5 text-sm italic text-gray-400">
            “Pasión austral desde 1928. Formando deportistas y valores dentro y fuera de la cancha.”
          </p>
          <ul className="space-y-2 text-sm text-gray-400">
            {socialLinks.map((social) => (
              <li key={social}>
                <DeadLink>{social}</DeadLink>
              </li>
            ))}
          </ul>
        </div>

        {/* El Club */}
        <div>
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-widest text-white">El Club</h2>
          <ul className="space-y-2 text-sm text-gray-400">
            {clubLinks.map((link) => (
              <li key={link}>
                <DeadLink>{link}</DeadLink>
              </li>
            ))}
          </ul>
        </div>

        {/* Socios y Entradas */}
        <div>
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-widest text-white">
            Socios y Entradas
          </h2>
          <ul className="space-y-2 text-sm text-gray-400">
            {memberLinks.map((link) => (
              <li key={link}>
                <DeadLink>{link}</DeadLink>
              </li>
            ))}
          </ul>
        </div>

        {/* Contacto y Sede */}
        <div>
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-widest text-white">
            Contacto y Sede
          </h2>
          <ul className="space-y-2 text-sm text-gray-400">
            <li>
              <span className="font-medium text-gray-300">Sede Social:</span> Av. Austral 1928,
              Barrio Puerto Nuevo
            </li>
            <li>
              <span className="font-medium text-gray-300">Estadio:</span> Calle Los Navegantes s/n
            </li>
            <li>
              <span className="font-medium text-gray-300">Teléfono:</span> +54 (011) 4829-1928
            </li>
            <li>
              <span className="font-medium text-gray-300">Horarios de atención:</span> Lunes a
              viernes de 10:00 a 20:00 hs | Sábados de 9:00 a 13:00 hs
            </li>
            <li>
              <span className="font-medium text-gray-300">Correo:</span>{' '}
              <DeadLink>contacto@cacruzdelsur.com.ar</DeadLink>
              {' / '}
              <DeadLink>prensa@cacruzdelsur.com.ar</DeadLink>
            </li>
          </ul>
        </div>
      </div>

      {/* Patrocinadores */}
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-center gap-2 px-6 py-5 text-xs text-gray-400 sm:flex-row sm:gap-4">
          <span>
            <span className="text-gray-500">Main Sponsor:</span>{' '}
            <span className="font-medium text-gray-300">Aerolíneas del Sur</span>
          </span>
          <span className="hidden text-gray-600 sm:inline">•</span>
          <span>
            <span className="text-gray-500">Indumentaria Oficial:</span>{' '}
            <span className="font-medium text-gray-300">Viento Sur Sport</span>
          </span>
          <span className="hidden text-gray-600 sm:inline">•</span>
          <span>
            <span className="text-gray-500">Sponsors Oficiales:</span> Banco Austral • Naviera del
            Plata • Energía Patagónica
          </span>
        </div>
      </div>

      {/* Legal y copyright */}
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-6 py-5 text-xs text-gray-500 sm:flex-row">
          <p>© 2026 Club Atlético Cruz del Sur. Todos los derechos reservados.</p>
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            {legalLinks.map((link, index) => (
              <span key={link} className="flex items-center gap-3">
                {index > 0 && <span className="text-gray-700">|</span>}
                <DeadLink className="text-xs">{link}</DeadLink>
              </span>
            ))}
          </div>
        </div>
      </div>
    </footer>
  )
}
