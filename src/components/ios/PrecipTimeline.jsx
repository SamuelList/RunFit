import React, { useId, useMemo, useRef, useState, useEffect } from 'react';
import { formatPrecip } from '../../engine/units';
import { formatLocationClock } from '../../engine/timezone';

const LIGHT_THRESHOLD_MM = 0.35; // ~1.4 mm/hr
const MOD_THRESHOLD_MM = 1.0; // ~4.0 mm/hr
const HEAVY_THRESHOLD_MM = 2.0; // ~8.0 mm/hr

export function PrecipTimeline({
  minutely15 = [],
  unitSystem = 'imperial',
  timeZone,
  utcOffsetSeconds,
}) {
  const uid = useId().replace(/:/g, '');
  const containerRef = useRef(null);
  const [width, setWidth] = useState(320);
  const [activeIdx, setActiveIdx] = useState(null);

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

  const buckets = useMemo(() => {
    const source = Array.isArray(minutely15) ? minutely15.slice(0, 12) : [];
    const totalSlots = 12;
    const result = [];
    for (let i = 0; i < totalSlots; i += 1) {
      const pt = source[i] || null;
      const precipMm = Math.max(0, Number(pt?.precipMm) || 0);
      const snowfallCm = Math.max(0, Number(pt?.snowfallCm) || 0);
      const effectiveMm = Math.max(precipMm, snowfallCm);
      const isSnow = snowfallCm > 0 && snowfallCm >= precipMm * 0.45;
      result.push({
        idx: i,
        epochMs: pt?.epochMs,
        precipMm,
        snowfallCm,
        effectiveMm,
        isSnow,
      });
    }
    return result;
  }, [minutely15]);

  const { totalMm, anySnow, maxEffective, scaleMax } = useMemo(() => {
    let sum = 0;
    let snowFound = false;
    let peak = 0;
    for (const b of buckets) {
      sum += b.precipMm;
      if (b.isSnow) snowFound = true;
      if (b.effectiveMm > peak) peak = b.effectiveMm;
    }
    return {
      totalMm: sum,
      anySnow: snowFound,
      maxEffective: peak,
      scaleMax: Math.max(2.35, peak * 1.12),
    };
  }, [buckets]);

  const svgHeight = 108;
  const padLeft = 40;
  const padRight = 8;
  const padTop = 10;
  const padBottom = 22;
  const plotWidth = Math.max(80, width - padLeft - padRight);
  const plotHeight = svgHeight - padTop - padBottom;
  const plotBottom = padTop + plotHeight;

  const yForValue = (val) => {
    const ratio = Math.min(1, Math.max(0, val / scaleMax));
    return plotBottom - ratio * plotHeight;
  };

  const refLines = [
    { label: 'Heavy', value: HEAVY_THRESHOLD_MM, y: yForValue(HEAVY_THRESHOLD_MM) },
    { label: 'Mod', value: MOD_THRESHOLD_MM, y: yForValue(MOD_THRESHOLD_MM) },
    { label: 'Light', value: LIGHT_THRESHOLD_MM, y: yForValue(LIGHT_THRESHOLD_MM) },
  ];

  const slotStep = plotWidth / buckets.length;
  const barWidth = Math.max(6, Math.min(20, slotStep * 0.62));
  const barRadius = Math.min(4.5, barWidth / 2);

  const startLabel = Number.isFinite(buckets[0]?.epochMs)
    ? formatLocationClock(buckets[0].epochMs, timeZone, utcOffsetSeconds)
    : 'Now';

  const activeBucket = activeIdx !== null ? buckets[activeIdx] : null;
  const rainGradId = `rf-precip-rain-${uid}`;
  const snowGradId = `rf-precip-snow-${uid}`;

  const summaryText = useMemo(() => {
    if (activeBucket) {
      const clock = Number.isFinite(activeBucket.epochMs)
        ? formatLocationClock(activeBucket.epochMs, timeZone, utcOffsetSeconds)
        : `+${activeBucket.idx * 15}m`;
      const amount = activeBucket.effectiveMm > 0
        ? formatPrecip(activeBucket.effectiveMm, unitSystem)
        : 'Dry';
      return {
        left: `${clock} (15m)`,
        right: activeBucket.isSnow ? `${amount} snow` : amount,
      };
    }

    if (maxEffective <= 0.01) {
      return {
        left: 'No precipitation expected',
        right: 'Next 3h',
      };
    }

    const intensity =
      maxEffective >= HEAVY_THRESHOLD_MM
        ? 'Heavy'
        : maxEffective >= MOD_THRESHOLD_MM
        ? 'Moderate'
        : 'Light';

    return {
      left: `${intensity} ${anySnow ? 'snow' : 'rain'} expected`,
      right: `${formatPrecip(totalMm, unitSystem)} / 3h`,
    };
  }, [activeBucket, maxEffective, anySnow, totalMm, unitSystem, timeZone, utcOffsetSeconds]);

  const xTicks = [
    { label: startLabel, x: padLeft, anchor: 'start' },
    { label: '+1h', x: padLeft + slotStep * 4, anchor: 'middle' },
    { label: '+2h', x: padLeft + slotStep * 8, anchor: 'middle' },
    { label: '+3h', x: padLeft + plotWidth, anchor: 'end' },
  ];

  return (
    <div
      ref={containerRef}
      className="w-full select-none"
      onMouseLeave={() => setActiveIdx(null)}
    >
      {/* Compact Apple Weather-style header line */}
      <div className="mb-2 flex items-baseline justify-between gap-2 text-[12px]">
        <span className="font-medium text-[var(--rf-text-secondary)] truncate">
          {summaryText.left}
        </span>
        <span className="font-semibold text-[var(--rf-text-primary)] tabular-nums shrink-0">
          {summaryText.right}
        </span>
      </div>

      {/* Pure SVG 15-minute bar timeline */}
      <svg
        width={width}
        height={svgHeight}
        viewBox={`0 0 ${width} ${svgHeight}`}
        role="img"
        aria-label={`Next 3 hours precipitation timeline. ${summaryText.left}, ${summaryText.right}.`}
        className="block w-full overflow-visible"
      >
        <defs>
          <linearGradient id={rainGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#007aff" />
          </linearGradient>
          <linearGradient id={snowGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#cffafe" />
            <stop offset="100%" stopColor="#38bdf8" />
          </linearGradient>
        </defs>

        {/* Dashed intensity reference lines: Light / Mod / Heavy */}
        {refLines.map((line) => (
          <g key={line.label}>
            <line
              x1={padLeft}
              x2={width - padRight}
              y1={line.y}
              y2={line.y}
              stroke="var(--rf-separator)"
              strokeWidth="1"
              strokeDasharray="2.5 3.5"
            />
            <text
              x={padLeft - 7}
              y={line.y + 3.2}
              textAnchor="end"
              fill="var(--rf-text-tertiary)"
              fontSize="9.5"
              fontWeight="500"
            >
              {line.label}
            </text>
          </g>
        ))}

        {/* Clean solid baseline */}
        <line
          x1={padLeft}
          x2={width - padRight}
          y1={plotBottom}
          y2={plotBottom}
          stroke="var(--rf-separator)"
          strokeWidth="1"
        />

        {/* 12 rounded 15-minute bars */}
        {buckets.map((bucket) => {
          const cx = padLeft + (bucket.idx + 0.5) * slotStep;
          const x = cx - barWidth / 2;
          const hasPrecip = bucket.effectiveMm > 0.01;
          const barH = hasPrecip
            ? Math.max(4, Math.min(plotHeight, (bucket.effectiveMm / scaleMax) * plotHeight))
            : 2.5;
          const y = plotBottom - barH;
          const isHighlighted = activeIdx === bucket.idx;

          return (
            <g
              key={bucket.idx}
              className="cursor-pointer"
              onMouseEnter={() => setActiveIdx(bucket.idx)}
              onClick={() => setActiveIdx((prev) => (prev === bucket.idx ? null : bucket.idx))}
            >
              {/* Generous invisible hit area per 15m column */}
              <rect
                x={padLeft + bucket.idx * slotStep}
                y={padTop}
                width={slotStep}
                height={plotHeight}
                fill="transparent"
              />

              {/* Subtle column highlight when hovered/selected */}
              {isHighlighted ? (
                <rect
                  x={x - 2}
                  y={padTop}
                  width={barWidth + 4}
                  height={plotHeight}
                  rx={5}
                  fill="var(--rf-control-bg)"
                />
              ) : null}

              {/* Bar fill */}
              <rect
                x={x}
                y={y}
                width={barWidth}
                height={barH}
                rx={hasPrecip ? barRadius : 1.25}
                fill={
                  hasPrecip
                    ? bucket.isSnow
                      ? `url(#${snowGradId})`
                      : `url(#${rainGradId})`
                    : 'var(--rf-separator)'
                }
                opacity={hasPrecip ? (isHighlighted ? 1 : 0.88) : 0.65}
              />
            </g>
          );
        })}

        {/* Start / +1h / +2h / +3h X-axis labels */}
        {xTicks.map((tick) => (
          <text
            key={tick.label}
            x={tick.x}
            y={svgHeight - 4}
            textAnchor={tick.anchor}
            fill="var(--rf-text-tertiary)"
            fontSize="10"
            fontWeight="500"
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {tick.label}
          </text>
        ))}
      </svg>
    </div>
  );
}
