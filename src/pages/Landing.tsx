import { useEffect } from 'react'
import { Nav } from '../components/Nav.tsx'
import { Hero } from '../landing/Hero.tsx'
import { ProductTabs } from '../landing/ProductTabs.tsx'
import { HowItWorks } from '../landing/HowItWorks.tsx'
import { TryIt } from '../landing/TryIt.tsx'
import { Proof } from '../landing/Proof.tsx'
import { FinalCta, Footer, OpenSource } from '../landing/Closing.tsx'

export default function Landing() {
  useEffect(() => {
    document.title = 'Silo · Gasless close-out for agents that pay'
    // Deep links such as /#proof: the browser tries to jump before React has rendered the target.
    const id = window.location.hash.slice(1)
    if (id) requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: 'instant' as ScrollBehavior }))
  }, [])
  return (
    <>
      <Nav />
      <main>
        <Hero />
        <ProductTabs />
        <HowItWorks />
        <TryIt />
        <Proof />
        <OpenSource />
        <FinalCta />
      </main>
      <Footer />
    </>
  )
}
