import { ReactNode, useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import { Menu, X, Search, ChevronDown } from 'lucide-react'
import { ExprDialogHost } from './ExprProfile'
import { LocusDialogHost } from './LocusCard'

// Every page is reachable from the bar: the ones people open daily sit in it, and the rest are
// grouped under the heading they belong to, so the row cannot overflow on a laptop screen. The
// phone menu still lists all of them flat.
type Item = { to: string; label: string; end?: boolean }
type Group = { label: string; items: Item[] }

const MAIN: Item[] = [
  { to: '/', label: 'Home', end: true },
  { to: '/search', label: 'Search' },
  { to: '/map', label: 'Map' },
  { to: '/hotspots', label: 'Hotspots' },
  { to: '/pedigree', label: 'Pedigree' },
  { to: '/pangenome', label: 'Pangenome' },
]
const GROUPS: Group[] = [
  {
    label: 'Data',
    items: [
      { to: '/data', label: 'All data tables' },
      { to: '/data/qtl', label: 'QTL and MTA' },
      { to: '/data/metaqtl', label: 'Meta-QTL' },
      { to: '/data/multi-trait', label: 'Multi-trait loci' },
      { to: '/data/epistatic', label: 'Epistatic pairs' },
      { to: '/data/candidate-genes', label: 'Candidate genes' },
      { to: '/data/linkage-maps', label: 'Linkage maps' },
      { to: '/expression', label: 'Expression' },
    ],
  },
  {
    label: 'Tools',
    items: [
      { to: '/convert', label: 'Convert coordinates' },
      { to: '/statistics', label: 'Statistics' },
      { to: '/downloads', label: 'Downloads' },
      { to: '/publications', label: 'Publications' },
    ],
  },
  {
    label: 'About',
    items: [
      { to: '/about', label: 'About the database' },
      { to: '/tutorial', label: 'Tutorial' },
      { to: '/faq', label: 'FAQ and methods' },
      { to: '/links', label: 'Useful links' },
      { to: '/news', label: 'News' },
      { to: '/team', label: 'Team' },
      { to: '/credits', label: 'Credits' },
      { to: '/contact', label: 'Contact' },
    ],
  },
]
const NAV: Item[] = [...MAIN, ...GROUPS.flatMap((g) => g.items)]

export default function Layout({ children }: { children: ReactNode }) {
  // Linkage maps sits under /data but has its own tab, so only that tab lights up.
  const { pathname } = useLocation()
  const underOwnTab = pathname.startsWith('/data/linkage-maps')
  const [open, setOpen] = useState(false)
  const [open2, setOpen2] = useState<string | null>(null)

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-wheat-200/80 bg-white/85 shadow-[0_1px_0_rgba(0,0,0,0.02)] backdrop-blur-md">
        <div className="h-1 bg-gradient-to-r from-green-800 via-amber-400 to-green-700" />
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5">
          <Link to="/" className="group flex shrink-0 items-center gap-2.5" aria-label="WheatQTLdb home">
            <img src={`${import.meta.env.BASE_URL}images/logos/wheatqtldb-mark.svg`} alt="" className="h-9 w-9 rounded-[10px] shadow-sm transition group-hover:scale-105" />
            <div className="leading-none">
              <div className="font-serif text-[1.35rem] font-bold tracking-tight text-wheat-900">Wheat<span className="text-amber-600">QTL</span><span className="text-green-700">db</span></div>
              <div className="mt-1 text-[9.5px] font-medium uppercase tracking-[0.22em] text-wheat-500">v3.0 · curated wheat QTL</div>
            </div>
          </Link>
          <nav className="hidden min-w-0 items-center gap-0.5 lg:flex xl:gap-1">
            {MAIN.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) => `nav-link ${isActive && !(n.to === '/data' && underOwnTab) ? 'nav-link-active' : ''}`}
              >
                {n.label}
              </NavLink>
            ))}
            {GROUPS.map((g) => {
              const active = g.items.some((n) => pathname === n.to || (n.to !== '/' && pathname.startsWith(n.to + '/')))
              return (
                <div key={g.label} className="relative" onMouseLeave={() => setOpen2(null)}>
                  <button
                    type="button"
                    onClick={() => setOpen2(open2 === g.label ? null : g.label)}
                    className={`nav-link inline-flex items-center gap-1 ${active ? 'nav-link-active' : ''}`}
                    aria-haspopup="menu"
                    aria-expanded={open2 === g.label}
                  >
                    {g.label} <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                  {open2 === g.label && (
                    <div className="absolute right-0 top-full z-40 w-56 rounded-xl border border-wheat-200 bg-white py-1 shadow-lg" role="menu">
                      {g.items.map((n) => (
                        <NavLink
                          key={n.to}
                          to={n.to}
                          end={n.end}
                          onClick={() => setOpen2(null)}
                          className={({ isActive }) => `block px-3 py-1.5 text-sm ${isActive ? 'font-semibold text-green-800' : 'text-wheat-700'} hover:bg-wheat-50`}
                        >
                          {n.label}
                        </NavLink>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/search" className="hidden h-9 w-9 items-center justify-center rounded-full border border-wheat-200 text-wheat-600 transition hover:border-green-300 hover:bg-green-50 hover:text-green-800 lg:inline-flex" title="Search" aria-label="Search">
              <Search className="h-4 w-4" />
            </Link>
            <button
              className="btn lg:hidden"
              onClick={() => setOpen(!open)}
              aria-label="Toggle menu"
            >
              {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
        {open && (
          <nav className="border-t border-wheat-200 bg-white px-4 py-2 lg:hidden">
            <div className="flex flex-col gap-1">
              {NAV.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  end={n.end}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
                >
                  {n.label}
                </NavLink>
              ))}
            </div>
          </nav>
        )}
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8">{children}</main>
      <ExprDialogHost />
      <LocusDialogHost />

      <footer className="footer-dark mt-16 bg-[#0d2818] pt-12 text-sm text-green-50/80">
        <div className="-mt-12 mb-10 h-1 bg-gradient-to-r from-green-800 via-amber-400 to-green-700" />
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <div className="flex items-center gap-2.5">
              <img src={`${import.meta.env.BASE_URL}images/logos/wheatqtldb-mark.svg`} alt="" className="h-9 w-9 rounded-[10px]" />
              <span className="font-serif text-xl font-bold text-white">Wheat<span className="text-amber-300">QTL</span>db</span>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-green-50/70">
              An open-access, manually curated reference of published wheat QTL, MetaQTL, epistatic-QTL and
              candidate-gene records.
            </p>
          </div>
          <FooterCol title="Documentation" links={[
            { to: '/about', label: 'About the database' },
            { to: '/faq', label: 'FAQ & methodology' },
            { to: '/tutorial', label: 'Tutorial' },
            { to: '/publications', label: 'Source publications' },
            { to: '/credits', label: 'Credits & how to cite' },
          ]} />
          <FooterCol title="Data & analysis" links={[
            { to: '/data', label: 'Browse all data' },
            { to: '/search', label: 'Advanced search' },
            { to: '/downloads', label: 'Downloads' },
            { to: '/expression', label: 'Gene expression' },
            { to: '/convert', label: 'Assembly conversion' },
            { to: '/statistics', label: 'Statistics' },
            { to: '/map', label: 'Genome map' },
            { to: '/links', label: 'Related resources' },
          ]} />
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">Companion resource</div>
            <a href="https://chibba.agtec.uga.edu/" target="_blank" rel="noreferrer" className="mt-2 block w-fit rounded-lg bg-white p-2 ring-1 ring-white/10 transition hover:ring-amber-300">
              <img src={`${import.meta.env.BASE_URL}images/logos/pgdd.png`} alt="PGDD 2.0" className="h-10 w-auto" loading="lazy" />
            </a>
            <p className="mt-2 text-xs text-green-50/70">Synteny and gene duplication for wheat and 2,300+ plant genomes. Gene cards here link to it.</p>
          </div>
          <FooterCol title="Project" links={[
            { to: '/data/linkage-maps', label: 'Linkage maps' },
  { to: '/publications', label: 'Publications' },
  { to: '/team', label: 'Team' },
            { to: '/contact', label: 'Contact' },
            { to: '/credits', label: 'Credits & citation' },
          ]} />
        </div>

        <div className="mt-10 border-t border-white/10 py-6 text-center text-green-50/70">
          <div className="mx-auto max-w-7xl px-4">
            <p>
              © {new Date().getFullYear()} WheatQTLdb · Conceived by Department of Genetics &amp; Plant Breeding,{' '}
              <a className="underline hover:text-white" href="http://www.ccsuniversity.ac.in/" target="_blank" rel="noreferrer">CCS University, Meerut</a>.
            </p>
            <p className="mt-1 text-[11px] text-green-50/50">
              Field photography is original, taken in the curation team's wheat trial plots.
              Citing this resource: see <a className="underline" href="/credits">Credits</a>.
              {' '}Website issues: reach out to the webmaster, Ankush Sharma (<a className="underline hover:text-white" href="mailto:mr.ank2999@gmail.com?subject=WheatQTLdb">mr.ank2999@gmail.com</a>).
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}

function FooterCol({
  title,
  links,
  external,
}: {
  title: string
  links?: { to: string; label: string }[]
  external?: { href: string; label: string }[]
}) {
  return (
    <div>
      <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">{title}</div>
      <ul className="mt-2 space-y-1.5">
        {links?.map((l) => (
          <li key={l.to}>
            <Link to={l.to} className="text-green-50/75 transition hover:text-white hover:underline">{l.label}</Link>
          </li>
        ))}
        {external?.map((l) => (
          <li key={l.href}>
            <a href={l.href} target="_blank" rel="noreferrer" className="text-green-50/75 transition hover:text-white hover:underline">
              {l.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}
