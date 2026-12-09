import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { FiArrowLeft } from 'react-icons/fi'
import { Logo } from '../components/Logo.tsx'
import { Reveal } from '../components/Reveal.tsx'

/** Placeholder until the close-out console is wired to the engine (activation, session key, queue, fallback). */
export default function AppPage() {
  useEffect(() => {
    document.title = 'Silo · App'
  }, [])
  return (
    <div className="min-h-screen">
      <header className="border-b border-line">
        <div className="mx-auto flex h-[76px] max-w-[1280px] items-center justify-between px-6 lg:px-10">
          <Link to="/" aria-label="Silo home"><Logo /></Link>
          <Link to="/" className="inline-flex items-center gap-2 text-[15px] text-mute transition-colors hover:text-paper"><FiArrowLeft /> Back to site</Link>
        </div>
      </header>
      <main className="mx-auto max-w-[900px] px-6 py-32 text-center">
        <Reveal>
          <p className="kicker">Close-out console</p>
          <h1 className="heading mt-5 text-[clamp(2.4rem,4.4vw,3.6rem)]">Being wired to the engine.</h1>
          <p className="mx-auto mt-6 max-w-[34rem] text-[17px] leading-relaxed text-mute">
            The contracts and the sponsored close-out are live on Atlantic. This console is the next build step.
          </p>
        </Reveal>
      </main>
    </div>
  )
}
