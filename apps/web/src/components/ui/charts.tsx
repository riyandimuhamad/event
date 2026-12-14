'use client';

import React, { useState } from 'react';

/**
 * Small, dependency-free SVG charts for dashboards. Colors come from design tokens; every
 * mark has a hover tooltip and the legend/labels carry the numbers so color is never alone.
 */

export interface DonutSlice {
  label: string;
  value: number;
  color: string; // CSS color, e.g. rgb(var(--success))
}

export function DonutChart({ data, centerLabel, size = 184 }: { data: DonutSlice[]; centerLabel?: string; size?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const total = data.reduce((a, d) => a + d.value, 0);
  const stroke = 16;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const gap = total > 0 && data.filter((d) => d.value > 0).length > 1 ? 6 : 0; // surface gap between arcs
  let offset = 0;
  const shown = hover !== null ? data[hover] : null;

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" role="img" aria-label={data.map((d) => `${d.label} ${d.value}`).join(', ')}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--surface-sunken))" strokeWidth={stroke} />
          {total > 0 &&
            data.map((d, i) => {
              const len = (d.value / total) * c;
              const dash = Math.max(0, len - gap);
              const el = (
                <circle
                  key={d.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={d.color}
                  strokeWidth={hover === i ? stroke + 3 : stroke}
                  strokeLinecap="round"
                  strokeDasharray={`${dash} ${c - dash}`}
                  strokeDashoffset={-offset - gap / 2}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  className="cursor-default transition-[stroke-width] duration-150"
                  style={{ opacity: d.value === 0 ? 0 : 1 }}
                />
              );
              offset += len;
              return el;
            })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="num text-[26px] font-semibold leading-none text-text">{shown ? shown.value : total}</span>
          <span className="mt-1 text-[12px] text-text-muted">{shown ? shown.label : centerLabel}</span>
        </div>
      </div>
      <ul className="flex flex-wrap justify-center gap-x-5 gap-y-1.5">
        {data.map((d, i) => (
          <li key={d.label} className="flex items-center gap-1.5 text-[12.5px] text-text-muted" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} />
            {d.label}
            <span className="num font-medium text-text">{d.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface BarDatum {
  label: string;
  value: number;
  total?: number;
}

/** Vertical bars, one series. `total` draws a recessive track behind each bar (e.g. assigned vs checked in). */
export function BarChart({ data, height = 200, unit = '', color = 'rgb(var(--accent))' }: { data: BarDatum[]; height?: number; unit?: string; color?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => Math.max(d.value, d.total ?? 0)));
  const step = niceStep(max);
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);

  return (
    <div className="flex gap-3">
      <div className="relative flex flex-col justify-between pb-6 text-right text-[11px] text-text-subtle num" style={{ height }}>
        {[...ticks].reverse().map((t) => (
          <span key={t} className="leading-none">
            {t}
          </span>
        ))}
      </div>
      <div className="relative flex-1" style={{ height }}>
        <div className="absolute inset-x-0 top-0 flex flex-col justify-between" style={{ height: height - 24 }} aria-hidden="true">
          {ticks.map((t) => (
            <div key={t} className="border-t border-dashed border-border-subtle" />
          ))}
        </div>
        <div className="absolute inset-x-0 top-0 flex items-end justify-around gap-3 px-2" style={{ height: height - 24 }}>
          {data.map((d, i) => (
            <div
              key={d.label}
              className="relative flex h-full w-full max-w-[56px] items-end justify-center"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            >
              {d.total !== undefined && (
                <div className="absolute bottom-0 w-full rounded-t-[6px] bg-surface-sunken" style={{ height: `${(d.total / top) * 100}%` }} />
              )}
              <div
                className="relative w-full rounded-t-[6px] transition-opacity"
                style={{ height: `${(d.value / top) * 100}%`, background: color, opacity: hover === null || hover === i ? 1 : 0.55, minHeight: d.value > 0 ? 3 : 0 }}
              />
              {hover === i && (
                <div className="absolute bottom-full z-10 mb-2 whitespace-nowrap rounded-lg bg-[rgb(30_32_56)] px-2.5 py-1.5 text-[12px] text-white shadow-lg">
                  <span className="font-medium">{d.label}</span>
                  <span className="ml-1.5 num">
                    {d.value}
                    {d.total !== undefined ? `/${d.total}` : ''}
                    {unit}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="absolute inset-x-0 bottom-0 flex justify-around gap-3 px-2">
          {data.map((d) => (
            <span key={d.label} className="w-full max-w-[56px] truncate text-center text-[11.5px] text-text-muted" title={d.label}>
              {d.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function niceStep(max: number) {
  const raw = max / 4;
  const pow = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1))));
  const n = raw / pow;
  return Math.max(1, (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow);
}
