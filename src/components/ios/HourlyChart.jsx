import React, { useId, useMemo, useRef, useState, useEffect, useCallback } from 'react';
import { formatTemp } from '../../engine/units';

function scoreFallbackColor(score) {
  if (!Number.isFinite(score)) return '#007aff';
  if (score >= 82) return '#22c55e';
  if (score >= 65) return '#0ea5e9';
  if (score >= 48) return '#f59e0b';
  if (score >= 30) return '#f97316';
  return '#ef4444';
}

function tempColorC(tempC) {
  if (!Number.isFinite(tempC)) return '#0ea5e9';
  if (tempC <= 2) return '#38bdf8';
  if (tempC <= 12) return '#0ea5e9';
  if (tempC <= 20) return '#22c55e';
  if (tempC <= 27) return '#f59e0b';
  return '#f97316';
}

/**
 * Fritsch-Carlson monotone cubic Bezier interpolation.
 * Produces smooth Apple Weather curves that never overshoot local extrema.
 */
function buildMonotonePath(points) {
  const n = points.length;
  if (n === 0) return '';
  if (n === 1) return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  if (n === 2) {
    return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)} L ${points[1].x.toFixed(2)} ${points[1].y.toFixed(2)}`;
  }

  const dx = new Array(n - 1);
  const slopes = new Array(n - 1);
  for (let i = 0; i < n - 1; i += 1) {
    dx[i] = Math.max(0.0001, points[i + 1].x - points[i].x);
    slopes[i] = (points[i + 1].y - points[i].y) / dx[i];
  }

  const tangents = new Array(n);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];
  for (let i = 1; i < n - 1; i += 1) {
    if (slopes[i - 1] * slopes[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (slopes[i - 1] + slopes[i]) / 2;
    }
  }

  for (let i = 0; i < n - 1; i += 1) {
    if (Math.abs(slopes[i]) < 1e-6) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / slopes[i];
      const b = tangents[i + 1] / slopes[i];
      const mag = Math.hypot(a, b);
      if (mag > 3) {
        const tau = 3 / mag;
        tangents[i] = tau * a * slopes[i];
        tangents[i + 1] = tau * b * slopes[i];
      }
    }
  }

  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i += 1) {
    const step = dx[i] / 3;
    const cp1x = points[i].x + step;
    const cp1y = points[i].y + tangents[i] * step;
    const cp2x = points[i + 1].x - step;
    const cp2y = points[i + 1].y - tangents[i + 1] * step;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${points[i + 1].x.toFixed(2)} ${points[i + 1].y.toFixed(2)}`;
  }
  return d;
}

export function HourlyChart({
  slots = [],
  unitSystem = 'imperial',
  metric = 'score',
  selectedIndex = 0,
  onSelectIndex,
}) {
  const uid = useId().replace(/:/g, '');
  const containerRef = useRef(null);
  const draggingRef = useRef(false);
  const [width, setWidth] = useState(340);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;

    const update = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 0) setWidth(next);
    };
    update();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const visibleSlots = useMemo(
    () => (Array.isArray(slots) ? slots.slice(0, 24) : []),
    [slots]
  );

  const count = visibleSlots.length;
  const activeIdx = count > 0 ? Math.min(Math.max(0, selectedIndex), count - 1) : 0;

  // Layout geometry (pixel-crisp 1:1 coordinate space)
  const svgHeight = 148;
  const padLeft = 34;
  const padRight = 12;
  const padTop = 12;
  const padBottom = 26;
  const plotWidth = Math.max(80, width - padLeft - padRight);
  const plotHeight = svgHeight - padTop - padBottom;
  const plotBottom = padTop + plotHeight;

  const { points, yTicks, linePath, areaPath, gradientStops } = useMemo(() => {
    if (count === 0) {
      return { points: [], yTicks: [], linePath: '', areaPath: '', gradientStops: [] };
    }

    let minVal = 0;
    let maxVal = 100;

    if (metric === 'temp') {
      const temps = visibleSlots
        .map((s) => s?.hour?.tempC)
        .filter((v) => Number.isFinite(v));
      const rawMin = temps.length > 0 ? Math.min(...temps) : 10;
      const rawMax = temps.length > 0 ? Math.max(...temps) : 20;
      const span = Math.max(4, rawMax - rawMin);
      const margin = span * 0.16;
      minVal = rawMin - margin;
      maxVal = rawMax + margin;
    }

    const range = Math.max(0.001, maxVal - minVal);

    const computedPoints = visibleSlots.map((slot, idx) => {
      const t = count > 1 ? idx / (count - 1) : 0.5;
      const x = padLeft + t * plotWidth;
      const rawValue =
        metric === 'temp'
          ? Number.isFinite(slot?.hour?.tempC)
            ? slot.hour.tempC
            : (minVal + maxVal) / 2
          : Number.isFinite(slot?.score?.displayScore)
          ? Math.min(100, Math.max(0, slot.score.displayScore))
          : 0;
      const norm = (rawValue - minVal) / range;
      const y = plotBottom - Math.min(1, Math.max(0, norm)) * plotHeight;
      const color =
        metric === 'temp'
          ? tempColorC(slot?.hour?.tempC)
          : slot?.score?.accentColor || scoreFallbackColor(rawValue);

      return {
        idx,
        x,
        y,
        rawValue,
        color,
        precipProb: Number.isFinite(slot?.hour?.precipProb) ? slot.hour.precipProb : 0,
      };
    });

    const computedTicks =
      metric === 'score'
        ? [
            { value: 100, label: '100', y: padTop },
            { value: 50, label: '50', y: padTop + plotHeight * 0.5 },
            { value: 0, label: '0', y: plotBottom },
          ]
        : [
            { value: maxVal, label: formatTemp(maxVal, unitSystem), y: padTop },
            {
              value: (minVal + maxVal) / 2,
              label: formatTemp((minVal + maxVal) / 2, unitSystem),
              y: padTop + plotHeight * 0.5,
            },
            { value: minVal, label: formatTemp(minVal, unitSystem), y: plotBottom },
          ];

    const lPath = buildMonotonePath(computedPoints);
    const aPath =
      computedPoints.length >= 2
        ? `${lPath} L ${computedPoints[computedPoints.length - 1].x.toFixed(2)} ${plotBottom.toFixed(2)} L ${computedPoints[0].x.toFixed(2)} ${plotBottom.toFixed(2)} Z`
        : '';

    const stops = computedPoints.map((pt, i) => ({
      offset: `${(count > 1 ? (i / (count - 1)) * 100 : 50).toFixed(1)}%`,
      color: pt.color,
    }));

    return {
      points: computedPoints,
      yTicks: computedTicks,
      linePath: lPath,
      areaPath: aPath,
      gradientStops: stops,
    };
  }, [visibleSlots, count, metric, unitSystem, plotWidth, plotHeight, padLeft, padTop, plotBottom]);

  // X-axis labels: pick 5-6 evenly spaced labels without collisions
  const xLabelIndices = useMemo(() => {
    if (count === 0) return [];
    if (count <= 6) return visibleSlots.map((_, i) => i);
    const desiredTicks = width < 320 ? 4 : width < 460 ? 5 : 6;
    const step = Math.max(1, Math.round((count - 1) / (desiredTicks - 1)));
    const indices = [];
    for (let i = 0; i < count; i += step) {
      indices.push(i);
    }
    const lastIdx = count - 1;
    if (indices[indices.length - 1] !== lastIdx && lastIdx - indices[indices.length - 1] >= Math.ceil(step * 0.6)) {
      indices.push(lastIdx);
    }
    return indices;
  }, [count, visibleSlots, width]);

  const selectFromClientX = useCallback(
    (clientX) => {
      if (count <= 1 || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const relX = clientX - rect.left - padLeft;
      const ratio = Math.min(1, Math.max(0, relX / plotWidth));
      const idx = Math.round(ratio * (count - 1));
      if (idx !== activeIdx && typeof onSelectIndex === 'function') {
        onSelectIndex(idx);
      }
    },
    [count, padLeft, plotWidth, activeIdx, onSelectIndex]
  );

  const handlePointerDown = (e) => {
    if (count === 0) return;
    draggingRef.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    selectFromClientX(e.clientX);
  };

  const handlePointerMove = (e) => {
    if (!draggingRef.current) return;
    selectFromClientX(e.clientX);
  };

  const handlePointerUp = (e) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  const handleKeyDown = (e) => {
    if (count <= 1 || typeof onSelectIndex !== 'function') return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      onSelectIndex(Math.min(count - 1, activeIdx + 1));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onSelectIndex(Math.max(0, activeIdx - 1));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onSelectIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      onSelectIndex(count - 1);
    }
  };

  if (count === 0) {
    return (
      <div className="flex h-[160px] items-center justify-center text-[13px] text-[var(--rf-text-tertiary)]">
        No hourly forecast data
      </div>
    );
  }

  const activeSlot = visibleSlots[activeIdx];
  const activePoint = points[activeIdx];
  const strokeGradId = `rf-hourly-stroke-${uid}`;
  const fadeMaskGradId = `rf-hourly-fade-${uid}`;
  const fadeMaskId = `rf-hourly-mask-${uid}`;

  // Clamp floating value pill so it stays cleanly inside container bounds
  const pillHalfReserve = metric === 'temp' ? 84 : 58;
  const clampedPillX = activePoint
    ? Math.min(Math.max(activePoint.x, pillHalfReserve), Math.max(pillHalfReserve, width - pillHalfReserve))
    : width / 2;

  const tempDiffers =
    metric === 'temp' &&
    Number.isFinite(activeSlot?.hour?.apparentC) &&
    Number.isFinite(activeSlot?.hour?.tempC) &&
    Math.abs(activeSlot.hour.apparentC - activeSlot.hour.tempC) >= 1.5;

  const activePrecipProb = Number.isFinite(activeSlot?.hour?.precipProb)
    ? Math.round(activeSlot.hour.precipProb)
    : 0;

  const barWidth = Math.max(3, Math.min(10, (plotWidth / Math.max(count, 1)) * 0.44));

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      role="slider"
      aria-label={metric === 'temp' ? 'Hourly temperature forecast' : 'Hourly Run Score forecast'}
      aria-valuemin={0}
      aria-valuemax={Math.max(0, count - 1)}
      aria-valuenow={activeIdx}
      aria-valuetext={
        metric === 'temp'
          ? `${activeSlot?.timeLabel || ''}: ${formatTemp(activeSlot?.hour?.tempC, unitSystem)}${
              activePrecipProb >= 10 ? `, ${activePrecipProb}% precipitation` : ''
            }`
          : `${activeSlot?.timeLabel || ''}: Score ${Math.round(activeSlot?.score?.displayScore ?? 0)}`
      }
      onKeyDown={handleKeyDown}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className="relative w-full select-none touch-pan-y cursor-crosshair focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rf-accent-blue)] rounded-2xl"
    >
      {/* Floating scrubbed value pill */}
      <div className="relative h-8 mb-0.5 pointer-events-none">
        <div
          className="glass-pill absolute top-0 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] leading-none whitespace-nowrap transition-[left] duration-75 ease-out"
          style={{
            left: `${clampedPillX}px`,
            transform: 'translateX(-50%)',
          }}
        >
          <span
            className="h-2 w-2 rounded-full shrink-0"
            style={{ backgroundColor: activePoint?.color || 'var(--rf-accent-blue)' }}
          />
          <span className="font-medium text-[var(--rf-text-secondary)] tabular-nums">
            {activeSlot?.timeLabel || '—'}
          </span>
          <span className="font-semibold text-[var(--rf-text-primary)] tabular-nums">
            {metric === 'temp'
              ? formatTemp(activeSlot?.hour?.tempC, unitSystem)
              : Number.isFinite(activeSlot?.score?.displayScore)
              ? Math.round(activeSlot.score.displayScore)
              : '—'}
          </span>
          {tempDiffers ? (
            <span className="text-[11px] text-[var(--rf-text-tertiary)] tabular-nums">
              Feels {formatTemp(activeSlot.hour.apparentC, unitSystem)}
            </span>
          ) : null}
          {metric === 'temp' && activePrecipProb >= 10 ? (
            <span className="text-[11px] font-medium text-sky-600 dark:text-sky-400 tabular-nums">
              {activePrecipProb}%
            </span>
          ) : null}
        </div>
      </div>

      {/* Pure SVG chart */}
      <svg
        width={width}
        height={svgHeight}
        viewBox={`0 0 ${width} ${svgHeight}`}
        className="block w-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={strokeGradId} x1="0%" y1="0%" x2="100%" y2="0%">
            {gradientStops.map((stop, idx) => (
              <stop key={idx} offset={stop.offset} stopColor={stop.color} />
            ))}
          </linearGradient>

          <linearGradient id={fadeMaskGradId} x1="0" y1={padTop} x2="0" y2={plotBottom} gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="white" stopOpacity="0.28" />
            <stop offset="75%" stopColor="white" stopOpacity="0.06" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </linearGradient>

          <mask id={fadeMaskId}>
            <rect x={padLeft} y={padTop} width={plotWidth} height={plotHeight} fill={`url(#${fadeMaskGradId})`} />
          </mask>
        </defs>

        {/* Horizontal hairline reference lines & Y labels */}
        {yTicks.map((tick, idx) => (
          <g key={idx}>
            <line
              x1={padLeft}
              x2={width - padRight}
              y1={tick.y}
              y2={tick.y}
              stroke="var(--rf-separator)"
              strokeWidth="1"
              strokeDasharray={idx === yTicks.length - 1 ? undefined : '2 3'}
            />
            <text
              x={padLeft - 7}
              y={tick.y + 3.5}
              textAnchor="end"
              fill="var(--rf-text-tertiary)"
              fontSize="10"
              fontWeight="500"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {tick.label}
            </text>
          </g>
        ))}

        {/* Subtle precipitation probability bars in temp mode */}
        {metric === 'temp'
          ? points.map((pt) => {
              if (pt.precipProb < 5) return null;
              const barH = Math.max(3, (Math.min(100, pt.precipProb) / 100) * plotHeight * 0.32);
              const isSelected = pt.idx === activeIdx;
              return (
                <rect
                  key={`precip-${pt.idx}`}
                  x={pt.x - barWidth / 2}
                  y={plotBottom - barH}
                  width={barWidth}
                  height={barH}
                  rx={Math.min(3, barWidth / 2)}
                  fill="var(--rf-accent-cyan)"
                  opacity={isSelected ? 0.48 : 0.22}
                />
              );
            })
          : null}

        {/* Subtle gradient area fill */}
        {areaPath ? (
          <path d={areaPath} fill={`url(#${strokeGradId})`} mask={`url(#${fadeMaskId})`} />
        ) : null}

        {/* Smooth curve path */}
        {linePath ? (
          <path
            d={linePath}
            fill="none"
            stroke={`url(#${strokeGradId})`}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}

        {/* Crisp vertical hairline cursor */}
        {activePoint ? (
          <g>
            <line
              x1={activePoint.x}
              x2={activePoint.x}
              y1={padTop - 2}
              y2={plotBottom}
              stroke="var(--rf-text-tertiary)"
              strokeOpacity="0.55"
              strokeWidth="1"
            />
            {/* Halo ring + dot indicator */}
            <circle
              cx={activePoint.x}
              cy={activePoint.y}
              r="7.5"
              fill={activePoint.color}
              opacity="0.18"
            />
            <circle
              cx={activePoint.x}
              cy={activePoint.y}
              r="4.25"
              fill={activePoint.color}
              stroke="var(--rf-bg-canvas)"
              strokeWidth="2"
            />
          </g>
        ) : null}

        {/* X-axis hourly tick labels */}
        {xLabelIndices.map((idx) => {
          const pt = points[idx];
          const slot = visibleSlots[idx];
          if (!pt || !slot) return null;
          const isEdgeLeft = idx === 0;
          const isEdgeRight = idx === count - 1;
          return (
            <text
              key={`x-${idx}`}
              x={pt.x}
              y={svgHeight - 6}
              textAnchor={isEdgeLeft ? 'start' : isEdgeRight ? 'end' : 'middle'}
              fill={idx === activeIdx ? 'var(--rf-text-primary)' : 'var(--rf-text-tertiary)'}
              fontSize="10.5"
              fontWeight={idx === activeIdx ? '600' : '500'}
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {slot.timeLabel}
            </text>
          );
        })}
      </svg>
    </div>
  );
}
