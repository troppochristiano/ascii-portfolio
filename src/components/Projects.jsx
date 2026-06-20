import { useEffect, useRef } from 'react'
import { canvasToAsciiHTML, drawGenerative } from '../ascii/imageAscii.js'

const PROJECTS = [
  { id: 'ink', no: '01', title: 'Ink Studies', tag: 'WebGL · Generative', year: '2025' },
  { id: 'grid', no: '02', title: 'Modular Grid', tag: 'Design System', year: '2025' },
  { id: 'wave', no: '03', title: 'Signal', tag: 'Audio · React', year: '2024' },
]

export default function Projects() {
  return (
    <section id="work" className="section">
      <header className="section-head">
        <span className="eyebrow">SELECTED WORK</span>
        <h2>Things I&apos;ve built</h2>
      </header>
      <div className="project-grid">
        {PROJECTS.map((p) => (
          <ProjectCard key={p.id} project={p} />
        ))}
      </div>
    </section>
  )
}

function ProjectCard({ project }) {
  const thumbRef = useRef(null)
  const cardRef = useRef(null)

  useEffect(() => {
    // Render the thumbnail to colored ASCII ONCE (static innerHTML).
    const src = drawGenerative(project.id)
    thumbRef.current.innerHTML = canvasToAsciiHTML(src, { cols: 60, rows: 26 })
  }, [project.id])

  useEffect(() => {
    // Reveal on scroll into view.
    const el = cardRef.current
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.classList.add('is-visible')
          io.disconnect()
        }
      },
      { threshold: 0.2 }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  return (
    <article className="project" ref={cardRef}>
      <div className="project-frame">
        <pre className="project-thumb" ref={thumbRef} aria-hidden="true" />
      </div>
      <div className="project-info">
        <span className="project-no">{project.no}</span>
        <h3>{project.title}</h3>
        <span className="project-tag">{project.tag}</span>
        <span className="project-year">{project.year}</span>
      </div>
    </article>
  )
}
