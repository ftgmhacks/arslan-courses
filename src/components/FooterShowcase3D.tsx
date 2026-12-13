import React, { useEffect, useRef } from 'react';

interface CourseChip {
  ic: string;
  bg: string;
  fg?: string;
}

const COURSE_CHIPS: CourseChip[] = [
  { ic: 'fa-solid fa-circle-play', bg: 'linear-gradient(145deg,#ff5252,#dc2626)' },
  { ic: 'fa-solid fa-book-open', bg: 'linear-gradient(145deg,#34d399,#059669)' },
  { ic: 'fa-solid fa-laptop-code', bg: 'linear-gradient(145deg,#38bdf8,#0284c7)' },
  { ic: 'fa-solid fa-video', bg: 'linear-gradient(145deg,#a78bfa,#7c3aed)' },
  { ic: 'fa-solid fa-graduation-cap', bg: 'linear-gradient(145deg,#fbbf24,#d97706)', fg: '#111' },
  { ic: 'fa-solid fa-briefcase', bg: 'linear-gradient(145deg,#2dd4bf,#0d9488)' },
  { ic: 'fa-solid fa-file-pdf', bg: 'linear-gradient(145deg,#fb923c,#ea580c)' },
  { ic: 'fa-solid fa-chalkboard-user', bg: 'linear-gradient(145deg,#4ce38a,#099e4b)' },
];

export const FooterShowcase3D: React.FC = () => {
  const showcaseRef = useRef<HTMLElement | null>(null);
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const fine =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (!fine) return;

    const showcase = showcaseRef.current;
    const scene = sceneRef.current;
    const inner = innerRef.current;
    if (!showcase || !scene || !inner) return;

    const onPointerMove = (e: PointerEvent) => {
      const r = scene.getBoundingClientRect();
      const x = (e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2);
      const y = (e.clientY - (r.top + r.height / 2)) / (window.innerHeight / 2);
      inner.style.transform = `rotateY(${(x * 16).toFixed(2)}deg) rotateX(${(-y * 10).toFixed(2)}deg)`;
    };

    const onPointerLeave = () => {
      inner.style.transform = '';
    };

    showcase.addEventListener('pointermove', onPointerMove);
    showcase.addEventListener('pointerleave', onPointerLeave);
    return () => {
      showcase.removeEventListener('pointermove', onPointerMove);
      showcase.removeEventListener('pointerleave', onPointerLeave);
    };
  }, []);

  return (
    <section
      ref={showcaseRef}
      className="showcase mb-8"
      id="showcase"
      aria-label="All Course Categories"
    >
      <span className="sc-badge">
        <i className="fa-solid fa-graduation-cap" /> Free Premium Courses
      </span>
      <h2 className="sc-title">
        Arslan <span className="grad-text">Courses</span>
      </h2>
      <p className="sc-sub">
        Video lectures, books, coding bootcamps, PDF guides &amp; freelancing masterclasses —
        everything organized in one trusted place.
      </p>

      <div ref={sceneRef} className="scene" id="scene" aria-hidden="true">
        <div className="float-bubble b1">
          <i className="fa-solid fa-play" />
        </div>
        <div className="float-bubble b2">
          <i className="fa-solid fa-book" />
        </div>
        <div className="float-bubble b3">
          <i className="fa-solid fa-award" />
        </div>
        <div className="float-bubble b4">
          <i className="fa-solid fa-lightbulb" />
        </div>

        <div ref={innerRef} className="scene-inner" id="scene-inner">
          <div className="core">
            <img src="/icons/icon-192x192.png" alt="Arslan Courses Icon" />
          </div>
          <div className="ring-tilt">
            <div className="orbit o1" />
            <div className="orbit o2" />
            <div className="ring">
              {COURSE_CHIPS.map((chip, i) => (
                <div
                  key={chip.ic}
                  className="chip3d"
                  style={{ '--i': i } as React.CSSProperties}
                >
                  <div className="c1">
                    <div
                      className="c2"
                      style={{ background: chip.bg, color: chip.fg || '#fff' }}
                    >
                      <i className={chip.ic} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
