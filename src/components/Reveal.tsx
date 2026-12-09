import { useEffect, useRef, useState, type ElementType, type ReactNode } from 'react'

/**
 * Reveals its children once they scroll into view: fade, rise and un-blur, with an optional stagger delay (ms).
 * Plays once. Reduced-motion users get the final state immediately (see .reveal in index.css).
 */
export function Reveal({ children, delay = 0, as: Tag = 'div', className = '' }: {
  children: ReactNode
  delay?: number
  as?: ElementType
  className?: string
}) {
  const ref = useRef<HTMLElement>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true)
        observer.disconnect()
      }
    }, { threshold: 0.18, rootMargin: '0px 0px -8% 0px' })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <Tag ref={ref} className={`reveal ${visible ? 'is-visible' : ''} ${className}`} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </Tag>
  )
}
