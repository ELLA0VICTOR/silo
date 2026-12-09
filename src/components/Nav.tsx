import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Logo } from './Logo.tsx'
import { REPO_URL } from '../site.ts'

const LINKS = [
  { href: '#product', label: 'Product' },
  { href: '#how', label: 'How it works' },
  { href: '#try', label: 'Try it' },
  { href: '#proof', label: 'Proof' },
  { href: '#docs', label: 'Docs' },
]

export function Nav() {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header className={`fixed inset-x-0 top-0 z-50 border-b transition-colors duration-500 ${scrolled ? 'border-white/[.07] bg-black/80 backdrop-blur-xl' : 'border-transparent'}`}>
      <nav className="mx-auto flex h-[79px] max-w-[1240px] items-center justify-between px-6">
        <Link to="/" aria-label="Silo home"><Logo /></Link>
        <div className="hidden items-center gap-10 md:flex">
          {LINKS.map((link) => (
            <a key={link.href} href={link.href} className="text-[14.5px] font-[520] text-[#a9a9b1] transition-colors duration-200 hover:text-white">{link.label}</a>
          ))}
        </div>
        <div className="flex items-center gap-6">
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="hidden text-[14.5px] font-[520] text-[#a9a9b1] transition-colors hover:text-white sm:block">GitHub</a>
          <Link to="/app" className="inline-flex min-h-10 items-center rounded-[11px] bg-white px-3.5 py-2 text-sm font-[620] text-[#09090b] shadow-[0_0_24px_rgba(255,255,255,0.10)] transition-transform duration-300 hover:-translate-y-0.5">
            Launch app
          </Link>
        </div>
      </nav>
    </header>
  )
}
