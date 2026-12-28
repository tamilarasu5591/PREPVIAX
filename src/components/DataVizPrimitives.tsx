import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { toISTDateKey } from '../domain/core';

/**
 * Shared lightweight SVG data visualization primitives for PrepViax.
 * Dual-theme safe (light/dark), tabular-nums aligned, zero heavy chart deps.
 */

export interface CircularProgressRingProps {
  value: number;
  max?: number;
  size?: number;
  strokeWidth?: number;
  colorClass?: string;
  trackClass?: string;
  label?: string;
  sublabel?: string;
  showPercent?: boolean;
}

export function CircularProgressRing({
  value,
  max = 100,
  size = 84,
  strokeWidth = 8,
  colorClass = 'stroke-blue-600 dark:stroke-blue-500',
  trackClass = 'stroke-slate-100 dark:stroke-slate-800',
  label,
  sublabel,
  showPercent = true,
}: CircularProgressRingProps) {
  const safeMax = Math.max(1, max);
  const clamped = Math.max(0, Math.min(safeMax, value));
  const pct = Math.round((clamped / safeMax) * 100);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / safeMax) * circumference;

  return (
    <div className="inline-flex flex-col items-center">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            className={trackClass}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className={`${colorClass} transition-[stroke-dashoffset] duration-300`}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
            {showPercent ? `${pct}%` : clamped}
          </span>
          {sublabel && (
            <span className="text-[10px] leading-tight text-slate-500 dark:text-slate-400">
              {sublabel}
            </span>
          )}
        </div>
      </div>
      {label && (
        <span className="mt-2 text-center text-xs font-medium text-slate-700 dark:text-slate-300">
          {label}
        </span>
      )}
    </div>
  );
}

export interface CountdownRingProps {
  value: number;
  max: number;
  unit: string;
  colorClass?: string;
  size?: number;
}

export function CountdownRing({
  value,
  max,
  unit,
  colorClass = 'stroke-blue-600 dark:stroke-blue-400',
  size = 76,
}: CountdownRingProps) {
  const strokeWidth = 6;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = Math.max(0, Math.min(1, max > 0 ? value / max : 0));
  const offset = circumference - ratio * circumference;

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            className="stroke-slate-100 dark:stroke-slate-800"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className={`${colorClass} transition-[stroke-dashoffset] duration-300`}
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
          {String(Math.max(0, Math.floor(value))).padStart(2, '0')}
        </span>
      </div>
      <span className="mt-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">{unit}</span>
    </div>
  );
}

export function MiniSparkline({
  data,
  strokeClass = 'stroke-blue-600 dark:stroke-blue-400',
  height = 34,
  width = 112,
}: {
  data: number[];
  strokeClass?: string;
  height?: number;
  width?: number;
}) {
  const safeData = data.length >= 2 ? data : [0, ...data, 0];
  const min = Math.min(...safeData);
  const max = Math.max(...safeData);
  const range = Math.max(1, max - min);
  const padY = 4;

  const points = safeData.map((val, idx) => {
    const x = (idx / Math.max(1, safeData.length - 1)) * width;
    const y = height - padY - ((val - min) / range) * (height - padY * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="overflow-visible"
      aria-hidden="true"
    >
      <polyline
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points.join(' ')}
        className={strokeClass}
      />
    </svg>
  );
}

export interface AreaPoint {
  label: string;
  value: number;
  detail?: string;
}

export function AreaTrendChart({
  data,
  unit = '',
  height = 200,
  emptyLabel = 'Complete assessments or log study sessions to populate this trend.',
}: {
  data: AreaPoint[];
  unit?: string;
  height?: number;
  emptyLabel?: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400"
        style={{ height }}
      >
        {emptyLabel}
      </div>
    );
  }

  const normalized = data.length === 1 ? [data[0], { ...data[0], label: `${data[0].label} (latest)` }] : data;
  const vbWidth = 600;
  const padLeft = 36;
  const padRight = 18;
  const padTop = 16;
  const padBottom = 28;
  const plotW = vbWidth - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(10, ...normalized.map((d) => d.value));
  const yTicks = [0, Math.round(maxVal / 2), Math.round(maxVal)];

  const coords = normalized.map((d, i) => ({
    x: padLeft + (i / Math.max(1, normalized.length - 1)) * plotW,
    y: padTop + plotH - (d.value / maxVal) * plotH,
    ...d,
  }));

  const linePath = coords.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;
  const active = hoverIdx !== null ? coords[hoverIdx] : null;

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${vbWidth} ${height}`}
        className="w-full overflow-visible"
        role="img"
        aria-label="Trend area chart"
      >
        <defs>
          <linearGradient id="prepviax-area-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563EB" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#2563EB" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {yTicks.map((t) => {
          const y = padTop + plotH - (t / maxVal) * plotH;
          return (
            <g key={t}>
              <line
                x1={padLeft}
                y1={y}
                x2={vbWidth - padRight}
                y2={y}
                className="stroke-slate-100 dark:stroke-slate-800"
                strokeDasharray={t === 0 ? undefined : '4 4'}
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400 font-mono text-[10px] dark:fill-slate-500"
              >
                {t}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill="url(#prepviax-area-fill)" />
        <path
          d={linePath}
          fill="none"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-blue-600 dark:stroke-blue-400"
        />

        {coords.map((p, idx) => (
          <g key={`${p.label}-${idx}`}>
            <circle
              cx={p.x}
              cy={p.y}
              r={hoverIdx === idx ? 5.5 : 3.5}
              className="fill-white stroke-blue-600 transition-transform dark:fill-slate-900 dark:stroke-blue-400"
              strokeWidth="2"
            />
            <rect
              x={p.x - plotW / Math.max(2, coords.length * 2)}
              y={padTop}
              width={plotW / Math.max(1, coords.length)}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
            />
            {(coords.length <= 8 || idx === 0 || idx === coords.length - 1 || idx % 2 === 0) && (
              <text
                x={p.x}
                y={height - 8}
                textAnchor="middle"
                className="fill-slate-500 font-mono text-[10px] dark:fill-slate-400"
              >
                {p.label}
              </text>
            )}
          </g>
        ))}
      </svg>

      {active && (
        <div
          className="pointer-events-none absolute top-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs shadow-sm dark:border-slate-700 dark:bg-slate-900"
          style={{
            left: `${Math.min(78, Math.max(8, (active.x / vbWidth) * 100))}%`,
          }}
        >
          <div className="font-medium text-slate-900 dark:text-white">{active.label}</div>
          <div className="font-mono tabular-nums text-blue-700 dark:text-blue-400">
            {active.value}{unit}
          </div>
          {active.detail && <div className="text-[11px] text-slate-500">{active.detail}</div>}
        </div>
      )}
    </div>
  );
}

export interface DonutSegment {
  label: string;
  value: number;
  stroke: string;
  dotClass: string;
}

export function DonutBreakdownChart({
  segments,
  centerValue,
  centerLabel,
  size = 148,
}: {
  segments: DonutSegment[];
  centerValue: string;
  centerLabel: string;
  size?: number;
}) {
  const total = segments.reduce((s, x) => s + Math.max(0, x.value), 0);
  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulative = 0;

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            className="stroke-slate-100 dark:stroke-slate-800"
          />
          {total > 0 &&
            segments.map((seg) => {
              if (seg.value <= 0) return null;
              const frac = seg.value / total;
              const dashLen = frac * circumference;
              const dashOffset = -cumulative * circumference;
              cumulative += frac;
              return (
                <circle
                  key={seg.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={seg.stroke}
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${dashLen} ${circumference}`}
                  strokeDashoffset={dashOffset}
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
            {centerValue}
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">{centerLabel}</span>
        </div>
      </div>

      <ul className="w-full space-y-2 text-xs">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
          return (
            <li key={seg.label} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${seg.dotClass}`} aria-hidden="true" />
                {seg.label}
              </span>
              <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                {seg.value} <span className="text-slate-400">({pct}%)</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function InteractiveISTCalendar({
  activeDates,
  taskDates,
  onSelectDate,
  selectedDate,
}: {
  activeDates: Set<string>;
  taskDates: Set<string>;
  selectedDate?: string;
  onSelectDate?: (isoDate: string) => void;
}) {
  const todayIST = toISTDateKey(new Date());
  const [todayY, todayM] = todayIST.split('-').map(Number);

  const [cursor, setCursor] = useState<{ year: number; month: number }>({
    year: todayY || 2026,
    month: (todayM || 1) - 1,
  });

  const cells = useMemo(() => {
    const firstDay = new Date(Date.UTC(cursor.year, cursor.month, 1));
    const startWeekday = firstDay.getUTCDay();
    const daysInMonth = new Date(Date.UTC(cursor.year, cursor.month + 1, 0)).getUTCDate();
    const result: Array<{ key: string; day: number | null; iso?: string }> = [];

    for (let i = 0; i < startWeekday; i++) {
      result.push({ key: `pad-${i}`, day: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      result.push({ key: iso, day: d, iso });
    }
    return result;
  }, [cursor]);

  const shiftMonth = (delta: number) => {
    setCursor((prev) => {
      const next = new Date(Date.UTC(prev.year, prev.month + delta, 1));
      return { year: next.getUTCFullYear(), month: next.getUTCMonth() };
    });
  };

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          {MONTHS[cursor.month]} {cursor.year}
        </h3>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-400 dark:text-slate-500">
        {WEEKDAYS.map((wd) => (
          <div key={wd} className="py-1">
            {wd}
          </div>
        ))}
      </div>

      <div className="mt-1 grid grid-cols-7 gap-1 text-center">
        {cells.map((cell) => {
          if (!cell.day || !cell.iso) {
            return <div key={cell.key} className="h-8" />;
          }
          const isToday = cell.iso === todayIST;
          const isSelected = selectedDate === cell.iso;
          const hasStudy = activeDates.has(cell.iso);
          const hasTask = taskDates.has(cell.iso);

          return (
            <button
              key={cell.key}
              type="button"
              onClick={() => onSelectDate?.(cell.iso!)}
              aria-label={`${cell.iso}${hasStudy ? ', study logged' : ''}${hasTask ? ', task due' : ''}`}
              className={`relative flex h-8 flex-col items-center justify-center rounded-lg font-mono text-xs tabular-nums transition-colors ${
                isSelected || isToday
                  ? 'bg-blue-700 font-semibold text-white dark:bg-blue-600'
                  : hasStudy
                  ? 'bg-emerald-50 font-semibold text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <span>{cell.day}</span>
              {(hasTask || (hasStudy && isToday)) && (
                <span
                  aria-hidden="true"
                  className={`absolute bottom-1 h-1 w-1 rounded-full ${
                    isSelected || isToday
                      ? 'bg-white'
                      : hasTask
                      ? 'bg-amber-500'
                      : 'bg-emerald-600'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm bg-blue-700 dark:bg-blue-600" aria-hidden="true" />
          Today (IST)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm bg-emerald-500" aria-hidden="true" />
          Logged
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
          Task due
        </span>
      </div>
    </div>
  );
}
