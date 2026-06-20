import { useEffect, useRef } from "react";
import { ParticleMorph } from "../ascii/particleMorph.js";

export default function ParticleHero() {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const engineRef = useRef(null);

  useEffect(() => {
    const engine = new ParticleMorph(canvasRef.current, {
      lines: ["Christian", "Bianchi"],
      // Drop face.jpg (+ optional face-depth.png) in /public to enable the
      // face state. Without them the hero stays globe <-> name.
      faceImage: "/face.jpg",
      faceDepth: "/face-depth.png",
    });
    engineRef.current = engine;
    engine.start();

    let resizeTimer = 0;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => engine.build(), 150);
    };
    window.addEventListener("resize", onResize);

    // Pause when scrolled out of view.
    const io = new IntersectionObserver(
      ([e]) => (e.isIntersecting ? engine.start() : engine.stop()),
      { threshold: 0 },
    );
    io.observe(wrapRef.current);

    return () => {
      engine.stop();
      io.disconnect();
      window.removeEventListener("resize", onResize);
      clearTimeout(resizeTimer);
    };
  }, []);

  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    engineRef.current?.setMouse(e.clientX - r.left, e.clientY - r.top, true);
  };
  const onLeave = () => engineRef.current?.setMouse(-9999, -9999, false);
  const onDown = () => engineRef.current?.advance(); // click cycles to the next effect

  return (
    <div className="ph-wrap" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        className="ph-canvas"
        onPointerMove={onMove}
        onPointerLeave={onLeave}
        onPointerDown={onDown}
      />
      <div className="ph-meta">
        <span className="hero-role"> DEVELOPER </span>
      </div>
      <span className="hero-hint">MOVE TO DISTURB &middot; CLICK TO CYCLE</span>
    </div>
  );
}
