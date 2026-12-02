import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  compassDirection,
  formatWind,
  formatWindValue,
  windUnitLabel,
} from '../../engine/units';

const COMPASS_SPRING = { type: 'spring', stiffness: 420, damping: 34 };

const TICK_ANGLES = Array.from({ length: 36 }, (_, i) => i * 10);

export function WindCompass({
  windDirDeg,
  windMs,
  windGustsMs,
  unitSystem = 'imperial',
  size = 76,
}) {
  const hasDir = Number.isFinite(windDirDeg);
  const hasSpeed = Number.isFinite(windMs);
  const hasGusts = Number.isFinite(windGustsMs) && windGustsMs > (windMs || 0) + 0.5;

  const normalizedDeg = hasDir ? ((windDirDeg % 360) + 360) % 360 : 0;
  const speedText = hasSpeed ? String(formatWindValue(windMs, unitSystem)) : '—';
  const unitText = windUnitLabel(unitSystem);
  const cardinal = hasDir ? compassDirection(normalizedDeg) : '—';

  // Calm semantic accent: blue for normal breeze, amber for strong/gusty wind
  const accentColor =
    (hasGusts && windGustsMs >= 13.4) || (hasSpeed && windMs >= 10)
      ? 'var(--rf-accent-amber)'
      : 'var(--rf-accent-blue)';

  const ariaLabel = useMemo(() => {
    const parts = [];
    if (hasSpeed) {
      parts.push(`Wind ${formatWind(windMs, unitSystem)}`);
    } else {
      parts.push('Wind speed unavailable');
    }
    if (hasDir) {
      parts.push(`from ${cardinal} (${Math.round(normalizedDeg)} degrees)`);
    }
    if (hasGusts) {
      parts.push(`gusting to ${formatWind(windGustsMs, unitSystem)}`);
    }
    return parts.join(', ');
  }, [hasSpeed, hasDir, hasGusts, windMs, windGustsMs, unitSystem, cardinal, normalizedDeg]);

  return (
    <div
      role="img"
      aria-label={ariaLabel}
      style={{ width: size, height: size }}
      className="relative inline-flex items-center justify-center shrink-0 select-none"
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        fill="none"
        className="block overflow-visible"
      >
        <title>{ariaLabel}</title>

        {/* Finely ticked outer compass ring */}
        <g>
          {TICK_ANGLES.map((angle) => {
            const isCardinal = angle % 90 === 0;
            const isMajor = angle % 30 === 0;
            const innerR = isCardinal ? 39.5 : isMajor ? 41 : 42.2;
            const outerR = 45.2;
            const rad = ((angle - 90) * Math.PI) / 180;
            const x1 = 50 + innerR * Math.cos(rad);
            const y1 = 50 + innerR * Math.sin(rad);
            const x2 = 50 + outerR * Math.cos(rad);
            const y2 = 50 + outerR * Math.sin(rad);

            return (
              <line
                key={angle}
                x1={x1.toFixed(2)}
                y1={y1.toFixed(2)}
                x2={x2.toFixed(2)}
                y2={y2.toFixed(2)}
                stroke={isCardinal ? 'var(--rf-text-secondary)' : 'var(--rf-text-tertiary)'}
                strokeWidth={isCardinal ? 1.5 : isMajor ? 1.15 : 0.85}
                strokeOpacity={isCardinal ? 0.8 : isMajor ? 0.52 : 0.32}
                strokeLinecap="round"
              />
            );
          })}
        </g>

        {/* Wind vector arrow rotated smoothly to windDirDeg (tail at FROM, tip pointing TO) */}
        {hasDir ? (
          <motion.g
            animate={{ rotate: normalizedDeg }}
            transition={COMPASS_SPRING}
            style={{ transformOrigin: '50px 50px', transformBox: 'view-box' }}
          >
            {/* Subtle axis shaft passing cleanly behind cardinal marks */}
            <line
              x1="50"
              y1="10.5"
              x2="50"
              y2="25.5"
              stroke={accentColor}
              strokeWidth="1.6"
              strokeOpacity="0.34"
              strokeLinecap="round"
            />
            <line
              x1="50"
              y1="74.5"
              x2="50"
              y2="89"
              stroke={accentColor}
              strokeWidth="1.6"
              strokeOpacity="0.45"
              strokeLinecap="round"
            />

            {/* Tail circle at meteorological FROM bearing */}
            <circle
              cx="50"
              cy="6.8"
              r="3.2"
              fill="var(--rf-bg-canvas)"
              stroke={accentColor}
              strokeWidth="2"
            />

            {/* Arrowhead pointing across dial toward wind TO direction */}
            <path
              d="M 50 97.2 L 45.2 87.8 L 50 89.8 L 54.8 87.8 Z"
              fill={accentColor}
            />
          </motion.g>
        ) : null}

        {/* Cardinal direction marks */}
        <g
          fontSize="8.5"
          fontWeight="600"
          textAnchor="middle"
          dominantBaseline="central"
          style={{ letterSpacing: '0.02em' }}
        >
          <text x="50" y="18.2" fill="var(--rf-text-primary)" fontWeight="700">
            N
          </text>
          <text x="81.8" y="50" fill="var(--rf-text-tertiary)">
            E
          </text>
          <text x="50" y="81.8" fill="var(--rf-text-tertiary)">
            S
          </text>
          <text x="18.2" y="50" fill="var(--rf-text-tertiary)">
            W
          </text>
        </g>

        {/* Crisp center disc housing tabular wind speed readout */}
        <circle
          cx="50"
          cy="50"
          r="22.8"
          fill="var(--rf-glass-bg-elevated)"
          stroke="var(--rf-glass-border-subtle)"
          strokeWidth="1"
        />

        <text
          x="50"
          y="46.2"
          textAnchor="middle"
          dominantBaseline="central"
          fill="var(--rf-text-primary)"
          fontSize={speedText.length >= 3 ? '17.5' : '20.5'}
          fontWeight="700"
          style={{
            fontVariantNumeric: 'tabular-nums',
            letterSpacing: '-0.03em',
          }}
        >
          {speedText}
        </text>
        <text
          x="50"
          y="60.5"
          textAnchor="middle"
          dominantBaseline="central"
          fill="var(--rf-text-tertiary)"
          fontSize="8.8"
          fontWeight="600"
          style={{ letterSpacing: '0.01em' }}
        >
          {unitText}
        </text>
      </svg>
    </div>
  );
}
