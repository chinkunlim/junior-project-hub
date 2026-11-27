/**
 * @file Non-interactive (`pointer-events: none`) seasonal & academic holiday visual effects overlay.
 */
import type { CSSProperties } from "react";
import type { HolidayMeta } from "../../domain/holidays.ts";

const PARTICLE_COUNT = 22;
const LIGHT_COUNT = 18;

const PARTICLES = Array.from({ length: PARTICLE_COUNT }, (_, idx) => ({
  id: idx,
  left: ((idx * 17 + 7) % 96) + 2,
  delay: -((idx * 0.73) % 8),
  duration: 6.5 + ((idx * 1.17) % 5.5),
  size: 5 + (idx % 5),
}));

const LIGHT_COLORS = ["#D97757", "#EAB308", "#5A7D6C", "#E05D5D", "#F59E0B"] as const;

/**
 * Render twinkling Christmas string lights along the top edge of the viewport.
 * @returns Top fairy lights strip JSX.
 */
function ChristmasLightsBar() {
  return (
    <div className="holiday-lights" aria-hidden="true">
      {Array.from({ length: LIGHT_COUNT }, (_, idx) => {
        const color = LIGHT_COLORS[idx % LIGHT_COLORS.length];
        return (
          <span
            key={idx}
            className="holiday-bulb"
            style={{
              "--bulb-color": color,
              animationDelay: `${((idx * 0.37) % 2.4).toFixed(2)}s`,
            } as CSSProperties}
          />
        );
      })}
    </div>
  );
}

/**
 * Render non-interactive seasonal particles, lights, or study-focus bar for the active holiday.
 * @param props Active holiday metadata or null.
 * @returns Overlay JSX or null when no holiday is active.
 */
export function HolidayEffectsLayer(props: { readonly holiday: HolidayMeta | null }) {
  if (!props.holiday) return null;
  const kind = props.holiday.id;
  return (
    <div className={`holiday-layer holiday-${kind}`} aria-hidden="true">
      {kind === "christmas" ? <ChristmasLightsBar /> : null}
      {kind === "finals" ? <div className="holiday-finals-bar" /> : null}
      {kind === "lunar_new_year" || kind === "lantern" ? <div className="holiday-lantern-glow" /> : null}
      {PARTICLES.map((p) => (
        <span
          key={p.id}
          className={`holiday-particle ${kind}`}
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: kind === "lunar_new_year" ? p.size * 1.35 : p.size,
            animationDelay: `${p.delay.toFixed(2)}s`,
            animationDuration: `${p.duration.toFixed(2)}s`,
          }}
        />
      ))}
    </div>
  );
}
