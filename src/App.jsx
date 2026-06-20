import Nav from './components/Nav.jsx'
import ParticleHero from './components/ParticleHero.jsx'
import Projects from './components/Projects.jsx'
import Footer from './components/Footer.jsx'

export default function App() {
  return (
    <div id="top">
      <Nav />
      <ParticleHero />
      <main>
        <Projects />
        <section id="about" className="section about">
          <span className="eyebrow">ABOUT</span>
          <p className="about-text">
            I build interfaces that treat type as material. The hero is a single
            cloud of monospace glyphs: the same characters form a rotating globe,
            flow out to spell my name in ASCII, then collapse back. Spring
            dynamics carry every glyph; the cursor pushes them around.
          </p>
        </section>
        <Footer />
      </main>
    </div>
  )
}
