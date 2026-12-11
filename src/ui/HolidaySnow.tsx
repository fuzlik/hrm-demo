import { useEffect, useRef, type CSSProperties } from 'react';

const snowflakeCount = 32;
const snowflakes = Array.from({ length: snowflakeCount }, (_, index) => {
  const crystal = index % 4 !== 1;
  const duration = (crystal ? 16 : 23) + (index * 7) % 13;
  const direction = index % 2 === 0 ? 1 : -1;
  const phase = ((index * 13) % snowflakeCount) / snowflakeCount;
  const size = crystal ? 8 + (index * 3) % 10 : 3 + index % 3;

  return {
    crystal,
    style: {
      '--snow-x': `${((index + 0.2 + (index % 7) / 10) * 100) / snowflakeCount}%`,
      '--snow-drift': `${direction * (14 + (index * 5) % 30)}px`,
      '--snow-sway': `${direction * (8 + (index * 3) % 17)}px`,
      '--snow-angle': `${(index * 43) % 360}deg`,
      '--snow-turn': `${direction * (40 + (index * 11) % 130)}deg`,
      '--snow-size': `${size}px`,
      '--snow-duration': `${duration}s`,
      opacity: 0.62 + (index % 6) * 0.065,
      animationDelay: `${-duration * phase}s`,
    } as CSSProperties,
  };
});

const bankWidth = 128;
const bankHeight = 28;
const snowDepthLimits = Float32Array.from({ length: bankWidth + 1 }, (_, point) =>
  16 + 4.7 * Math.sin(point / 10.8 + 0.9) + 2.8 * Math.sin(point / 5.2) + 0.9 * Math.sin(point / 2.4),
);
const depositRadius = 76;
const brushRadius = 56;
const brushCenterRadius = 22;

export function HolidaySnow() {
  const layerRef = useRef<HTMLDivElement>(null);
  const bankRef = useRef<SVGSVGElement>(null);
  const contourRef = useRef<SVGPathElement>(null);

  useEffect(() => {
    const layer = layerRef.current;
    const bank = bankRef.current;
    const contour = contourRef.current;
    if (!layer || !bank || !contour) return;

    const depths = Float32Array.from(snowDepthLimits, (limit, point) =>
      limit * Math.max(0, 0.37 + 0.42 * Math.cos(point / 12) + 0.12 * Math.sin(point / 4.1)),
    );
    let frame: number | undefined;
    let previousPointerX: number | undefined;

    const drawSnow = () => {
      frame = undefined;
      let path = `M0 ${bankHeight} V${bankHeight - depths[0]}`;
      for (let point = 1; point < bankWidth; point++) {
        const midpoint = (depths[point] + depths[point + 1]) / 2;
        // End each curve halfway to the next sample so adjacent curves join smoothly.
        path += ` Q${point} ${bankHeight - depths[point]} ${point + 0.5} ${bankHeight - midpoint}`;
      }
      path += ` L${bankWidth} ${bankHeight - depths[bankWidth]} V${bankHeight}Z`;
      contour.setAttribute('d', path);
    };

    function requestDraw() {
      frame ??= window.requestAnimationFrame(drawSnow);
    }

    const depositSnow = (event: AnimationEvent) => {
      const flake = event.target;
      if (event.animationName !== 'holiday-snowfall' || !(flake instanceof HTMLElement)) return;
      const width = bank.clientWidth;
      if (!width || !flake.offsetWidth) return;

      const drift = Number.parseFloat(flake.style.getPropertyValue('--snow-drift'));
      const landingX = flake.offsetLeft + flake.offsetWidth / 2 + drift;
      for (let point = 0; point <= bankWidth; point++) {
        const distance = Math.abs((point * width) / bankWidth - landingX);
        const weight = Math.max(0, 1 - distance / depositRadius);
        depths[point] = Math.min(snowDepthLimits[point], depths[point] + 3.4 * weight);
      }
      requestDraw();
    };

    const sweepSnow = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || event.clientY < window.innerHeight - bankHeight - 8) {
        previousPointerX = undefined;
        return;
      }
      const bounds = bank.getBoundingClientRect();
      if (!bounds.width || event.clientY < bounds.top - 8) return;

      const start = Math.min(previousPointerX ?? event.clientX, event.clientX) - bounds.left;
      const end = Math.max(previousPointerX ?? event.clientX, event.clientX) - bounds.left;
      previousPointerX = event.clientX;
      let changed = false;
      for (let point = 0; point <= bankWidth; point++) {
        const x = (point * bounds.width) / bankWidth;
        const distance = Math.max(start - x, x - end, 0);
        if (depths[point] === 0 || distance >= brushRadius) continue;

        const remaining = Math.max(0, (distance - brushCenterRadius) / (brushRadius - brushCenterRadius));
        depths[point] *= remaining;
        changed = true;
      }
      if (changed) requestDraw();
    };

    function resetSweep(event: PointerEvent) {
      if (event.relatedTarget === null) previousPointerX = undefined;
    }

    layer.addEventListener('animationiteration', depositSnow);
    window.addEventListener('pointermove', sweepSnow, { passive: true, capture: true });
    window.addEventListener('pointerout', resetSweep);
    drawSnow();
    return () => {
      layer.removeEventListener('animationiteration', depositSnow);
      window.removeEventListener('pointermove', sweepSnow, true);
      window.removeEventListener('pointerout', resetSweep);
      if (frame !== undefined) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="holiday-snow" ref={layerRef}>
      <svg className="holiday-snow-symbols" width="0" height="0" focusable="false">
        <defs>
          <path id="holiday-snowflake-arm" d="M12 12V2.8m-3 2.6L12 8l3-2.6" />
          <g id="holiday-snowflake-shape" fill="none" strokeLinecap="round" strokeLinejoin="round">
            {[0, 60, 120, 180, 240, 300].map((angle) => (
              <use key={angle} href="#holiday-snowflake-arm" transform={`rotate(${angle} 12 12)`} />
            ))}
          </g>
        </defs>
      </svg>
      {snowflakes.map(({ crystal, style }, index) => (
        <span className="holiday-snowflake" key={index} style={style}>
          {crystal ? (
            <svg className="holiday-snow-crystal" viewBox="0 0 24 24" focusable="false">
              <use className="holiday-snow-crystal-outline" href="#holiday-snowflake-shape" />
              <use href="#holiday-snowflake-shape" />
            </svg>
          ) : <span className="holiday-snow-powder" />}
        </span>
      ))}
      <svg
        ref={bankRef}
        className="holiday-snow-bank"
        width="100%"
        height={bankHeight}
        viewBox={`0 0 ${bankWidth} ${bankHeight}`}
        preserveAspectRatio="none"
        focusable="false"
      >
        <defs>
          <linearGradient id="holiday-snow-bank-fill" x2="0" y2="100%" gradientUnits="userSpaceOnUse">
            <stop stopColor="#fff" />
            <stop offset="100%" stopColor="#dbeaf8" />
          </linearGradient>
          <path ref={contourRef} id="holiday-snow-bank-contour" />
        </defs>
        <use href="#holiday-snow-bank-contour" fill="#fcfeff" />
        <use href="#holiday-snow-bank-contour" fill="url(#holiday-snow-bank-fill)" transform="translate(0 3)" />
      </svg>
    </div>
  );
}
