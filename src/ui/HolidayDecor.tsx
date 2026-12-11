import { useEffect, useRef } from 'react';
import { HolidaySnow } from './HolidaySnow';
import './holiday-decor.css';

const lights = [
  { x: 19, y: 4, color: '#f5ae53' },
  { x: 57, y: 6, color: '#61c8a9' },
  { x: 95, y: 6, color: '#f17b8a' },
  { x: 133, y: 4, color: '#8bbafd' },
];

function GarlandBauble() {
  const baubleRef = useRef<SVGSVGElement>(null);
  const swingRef = useRef<SVGGElement>(null);

  useEffect(() => {
    const bauble = baubleRef.current;
    const pendulum = swingRef.current;
    if (!bauble || !pendulum) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const proximity = 44;
    let swing: Animation | undefined;

    const nudge = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || reducedMotion.matches || swing?.playState === 'running') return;
      if (event.clientY > 90) return;

      const bounds = bauble.getBoundingClientRect();
      const dx = event.clientX - (bounds.left + bounds.width / 2);
      const dy = event.clientY - (bounds.top + bounds.height * 0.65);
      if (!bounds.width || Math.hypot(dx, dy) > proximity) return;

      const direction = dx <= 0 ? -1 : 1;
      swing = pendulum.animate(
        [
          { transform: 'rotate(0deg)', offset: 0 },
          { transform: `rotate(${11 * direction}deg)`, offset: 0.17 },
          { transform: `rotate(${-7 * direction}deg)`, offset: 0.39 },
          { transform: `rotate(${4 * direction}deg)`, offset: 0.59 },
          { transform: `rotate(${-2 * direction}deg)`, offset: 0.78 },
          { transform: 'rotate(0deg)', offset: 1 },
        ].map((keyframe) => ({ ...keyframe, easing: 'ease-in-out' })),
        1450,
      );
    };

    function syncMotionPreference() {
      if (reducedMotion.matches) swing?.cancel();
    }

    window.addEventListener('pointermove', nudge, { passive: true, capture: true });
    reducedMotion.addEventListener('change', syncMotionPreference);
    return () => {
      window.removeEventListener('pointermove', nudge, true);
      reducedMotion.removeEventListener('change', syncMotionPreference);
      swing?.cancel();
    };
  }, []);

  return (
    <svg ref={baubleRef} className="holiday-bauble" viewBox="0 0 32 42" width="32" height="42" focusable="false">
      <defs>
        <radialGradient id="holiday-bauble-glaze" cx="32%" cy="25%" r="73%">
          <stop stopColor="#ff8d7e" />
          <stop offset="60%" stopColor="#dc4351" />
          <stop offset="100%" stopColor="#9b263c" />
        </radialGradient>
        <linearGradient id="holiday-bauble-cap">
          <stop stopColor="#b3803f" />
          <stop offset="52%" stopColor="#f5d485" />
          <stop offset="100%" stopColor="#b3803f" />
        </linearGradient>
      </defs>
      <g ref={swingRef} className="holiday-bauble-swing">
        <path d="M16 12V6c-3.1-.6-2.6-4.8 0-4.8 2.6 0 3.1 4.2 0 4.8" fill="none" stroke="#a57a4c" strokeWidth="1.2" />
        <path d="M12.5 12h7l.9 5.7h-8.8Z" fill="url(#holiday-bauble-cap)" />
        <circle cx="16" cy="27.3" r="10.8" fill="url(#holiday-bauble-glaze)" stroke="#a83346" strokeWidth=".6" />
        <path d="M6.1 27.1c5.8-2.7 13-2.4 19.7 1.5" fill="none" stroke="#ffe2a3" strokeWidth="1.35" opacity=".92" />
        <path d="M9.1 23.8a7.6 7.6 0 0 1 4.7-3.7" fill="none" stroke="#fff4e8" strokeWidth="1.5" strokeLinecap="round" opacity=".72" />
      </g>
    </svg>
  );
}

export function HolidayHat({ title }: { title: string }) {
  return (
    <span className="holiday-hat-title">
      {title}
      <svg className="holiday-hat" viewBox="0 0 34 26" aria-hidden="true" focusable="false">
        <path d="M4 19C6 10 11 4 17 4c6 0 10 3 15 9l-4 3c-3-3-5-4-9-4l3 7Z" fill="#e23848" />
        <path d="M5 18c5-3 10-4 14-6l3 7H5Z" fill="#bd263a" />
        <rect x="2.5" y="17" width="22" height="7" rx="3.5" fill="#fcfdff" stroke="#d4e0ed" />
        <circle cx="29.5" cy="14" r="4" fill="#fcfdff" stroke="#d4e0ed" />
      </svg>
    </span>
  );
}

export function HolidayDecor() {
  return (
    <div className="holiday-decor" aria-hidden="true">
      <HolidaySnow />
      <svg className="holiday-garland" width="100%" height="16" focusable="false">
        <defs>
          <pattern id="holiday-garland-lights" width="152" height="16" patternUnits="userSpaceOnUse">
            <path className="holiday-garland-wire" d="M0 1.5 C 46 8, 106 8, 152 1.5" />
            {lights.map(({ x, y, color }, index) => (
              <g key={color} fill={color} transform={`translate(${x} ${y})`}>
                <path className="holiday-garland-wire" d="M0 0 V2.5" />
                <g className="holiday-garland-light" style={{ animationDelay: `${index * -1.35}s` }}>
                  <circle cy="5.5" r="4.5" opacity=".22" />
                  <ellipse cy="5.5" rx="2.35" ry="3.1" />
                </g>
              </g>
            ))}
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#holiday-garland-lights)" />
      </svg>
      <GarlandBauble />
    </div>
  );
}
