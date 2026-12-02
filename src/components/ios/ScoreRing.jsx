import React from 'react';
import { motion } from 'framer-motion';

const RING_SPRING = { type: 'spring', stiffness: 420, damping: 34 };

function defaultAccentForScore(score) {
  if (!Number.isFinite(score)) return 'var(--rf-accent-blue)';
  if (score >= 82) return 'var(--rf-accent-green)';
  if (score >= 65) return 'var(--rf-accent-cyan)';
  if (score >= 48) return 'var(--rf-accent-amber)';
  if (score >= 30) return 'var(--rf-accent-orange)';
  return 'var(--rf-accent-red)';
}

function describeArc(cx, cy, radius, startDeg, endDeg) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const x1 = cx + radius * Math.cos(toRad(startDeg));
  const y1 = cy + radius * Math.sin(toRad(startDeg));
  const x2 = cx + radius * Math.cos(toRad(endDeg));
  const y2 = cy + radius * Math.sin(toRad(endDeg));
  const sweepDeg = ((endDeg - startDeg) % 360 + 360) % 360;
  const largeArcFlag = sweepDeg > 180 ? 1 : 0;
  return `M ${x1.toFixed(3)} ${y1.toFixed(3)} A ${radius.toFixed(3)} ${radius.toFixed(3)} 0 ${largeArcFlag} 1 ${x2.toFixed(3)} ${y2.toFixed(3)}`;
}

export function ScoreRing({
  score,
  label,
  subtitle,
  accentColor,
  size = 152,
  strokeWidth = 11,
  onClick,
}) {
  const hasValidScore = Number.isFinite(score);
  const clampedScore = hasValidScore ? Math.min(100, Math.max(0, Math.round(score))) : null;
  const progress = clampedScore !== null ? clampedScore / 100 : 0;

  const cx = size / 2;
  const cy = size / 2;
  const radius = Math.max(8, (size - strokeWidth) / 2 - 1);

  // 270° open-bottom arc: starts at bottom-left (135°) and sweeps clockwise to bottom-right (45°)
  const arcPath = describeArc(cx, cy, radius, 135, 45);
  const arcLength = 2 * Math.PI * radius * 0.75;
  const targetOffset = arcLength * (1 - progress);

  const resolvedAccent = accentColor || defaultAccentForScore(clampedScore);

  const scoreFontSize = Math.round(size * 0.31);
  const labelFontSize = Math.max(11, Math.round(size * 0.086));
  const subtitleFontSize = Math.max(10, Math.round(size * 0.072));

  const ariaLabel = hasValidScore
    ? `Run score ${clampedScore} out of 100${label ? `, ${label}` : ''}${subtitle ? `, ${subtitle}` : ''}${
        onClick ? '. Activate to view score breakdown.' : ''
      }`
    : `Run score unavailable${onClick ? '. Activate to view details.' : ''}`;

  const content = (
    <>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        fill="none"
        aria-hidden="true"
        className="block overflow-visible"
      >
        {/* Subtle translucent track */}
        <path
          d={arcPath}
          stroke="var(--rf-separator)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />

        {/* Animated score progress arc */}
        <motion.path
          d={arcPath}
          stroke={resolvedAccent}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={`${arcLength} ${arcLength + 24}`}
          initial={{ strokeDashoffset: arcLength, opacity: progress > 0 ? 1 : 0 }}
          animate={{
            strokeDashoffset: Math.max(0, targetOffset),
            opacity: progress > 0 ? 1 : 0,
          }}
          transition={RING_SPRING}
        />
      </svg>

      {/* Centered score & label */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-1">
        <span
          className="tabular-nums font-bold tracking-[-0.04em] leading-none text-[var(--rf-text-primary)]"
          style={{ fontSize: `${scoreFontSize}px` }}
        >
          {clampedScore !== null ? clampedScore : '—'}
        </span>
        {label ? (
          <span
            className="mt-1.5 font-semibold tracking-[-0.01em] leading-tight"
            style={{
              fontSize: `${labelFontSize}px`,
              color: resolvedAccent,
            }}
          >
            {label}
          </span>
        ) : null}
      </div>

      {/* Optional compact subtitle nestled inside the open bottom mouth */}
      {subtitle ? (
        <span
          className="pointer-events-none absolute bottom-[5px] left-1/2 -translate-x-1/2 max-w-[74%] truncate font-medium text-[var(--rf-text-tertiary)] tabular-nums"
          style={{ fontSize: `${subtitleFontSize}px` }}
        >
          {subtitle}
        </span>
      ) : null}
    </>
  );

  if (typeof onClick === 'function') {
    return (
      <motion.button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        whileHover={{ scale: 1.015 }}
        whileTap={{ scale: 0.97 }}
        transition={RING_SPRING}
        style={{ width: size, height: size }}
        className="relative inline-flex items-center justify-center rounded-full select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-transparent"
      >
        {content}
      </motion.button>
    );
  }

  return (
    <div
      role="img"
      aria-label={ariaLabel}
      style={{ width: size, height: size }}
      className="relative inline-flex items-center justify-center rounded-full select-none"
    >
      {content}
    </div>
  );
}
