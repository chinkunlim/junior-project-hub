/**
 * @file Non-interactive 4-layer Editorial Studio background texture (ambient glow, paper grain, thought orbits) and minimal footer.
 */

/**
 * Render non-interactive ambient glow orbs, SVG paper grain, and 1px thought-orbit curves.
 * @returns Pointer-events-none background decoration layer JSX.
 */
export function LabAmbientLayer() {
  return (
    <div className="lab-ambient-layer" aria-hidden="true">
      <div className="lab-glow lab-glow-sage" />
      <div className="lab-glow lab-glow-plum" />
      <svg className="lab-grain" width="100%" height="100%">
        <filter id="lab-paper-noise">
          <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter="url(#lab-paper-noise)" />
      </svg>
      <svg className="lab-orbits" viewBox="0 0 1200 720" fill="none" preserveAspectRatio="none">
        <path d="M-40 180C260 120 480 340 820 260C1020 210 1140 110 1240 150" stroke="currentColor" strokeWidth="1" />
        <path d="M120 680C410 520 710 610 1090 420" stroke="currentColor" strokeWidth="1" strokeDasharray="4 6" />
      </svg>
    </div>
  );
}

/**
 * Render the minimal editorial workspace footer band.
 * @param props Project title, department, and advisor name.
 * @returns Minimalist editorial footer JSX.
 */
export function LabStudioFooter(props: {
  readonly title: string;
  readonly department: string;
  readonly advisorName: string;
}) {
  return (
    <footer className="lab-footer">
      <div className="lab-footer-inner">
        <div className="stack" style={{ gap: 2 }}>
          <div style={{ fontWeight: 700, fontSize: 13.5, color: "var(--ink)" }}>{props.title}</div>
          <div className="mono" style={{ fontSize: 11.5, color: "var(--muted)" }}>
            {props.department} · 指導老師：{props.advisorName}
          </div>
        </div>
        <div className="row mono" style={{ gap: 10, fontSize: 11, color: "var(--muted)", letterSpacing: "0.06em" }}>
          <span style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--accent)", display: "inline-block" }} />
          <span>EDITORIAL STUDIO WORKSPACE</span>
          <span>·</span>
          <span>2026–2027</span>
        </div>
      </div>
    </footer>
  );
}
