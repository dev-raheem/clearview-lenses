"use client";

import * as React from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatINR } from "@/lib/money";
import { cn } from "@/lib/utils";

/**
 * Admin charts. One measure per chart (never dual-axis), thin marks, a recessive hairline grid,
 * hover tooltips (value first, label second) and a table view for every chart. Colours were run
 * through the palette validator against the white card surface: gold and steel blue both clear
 * 3:1 contrast and stay distinct under colour-blindness simulation. Text never uses series colours.
 */
const SERIES_COLORS = { revenue: "#B8862B", orders: "#3A6EA5" } as const;
/** Fixed categorical order for part-to-whole charts (validated pair, never cycled). */
const CATEGORICAL = ["#B8862B", "#3A6EA5"] as const;
// Theme tokens, so the charts follow light/dark mode.
const GRID = "var(--color-line)";
const AXIS_TEXT = "var(--color-muted)";
const CURSOR = "var(--color-ink)";

export type Measure = "revenue" | "orders";
export type ChartPoint = { label: string; value: number };

const compactINR = new Intl.NumberFormat("en-IN", { notation: "compact", style: "currency", currency: "INR", maximumFractionDigits: 1 });
const integer = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

function formatValue(measure: Measure, v: number) {
  return measure === "revenue" ? formatINR(v) : integer.format(v);
}
function formatTick(measure: Measure, v: number) {
  return measure === "revenue" ? compactINR.format(v / 100) : integer.format(v);
}

type TipProps = { active?: boolean; payload?: ReadonlyArray<{ value?: unknown }>; label?: unknown; measure: Measure; noun: string };

function ChartTooltip({ active, payload, label, measure, noun }: TipProps) {
  if (!active || !payload?.length) return null;
  const v = Number(payload[0]?.value ?? 0);
  return (
    <div className="pointer-events-none rounded-[var(--radius-md)] border border-line bg-white px-3 py-2 shadow-[0_8px_24px_rgb(16_16_16/0.08)]">
      <p className="text-[14px] font-semibold tabular-nums text-ink">{formatValue(measure, v)}</p>
      <p className="mt-0.5 text-[11.5px] text-muted">
        {noun} · {String(label ?? "")}
      </p>
    </div>
  );
}

function TableView({ data, measure, caption, valueHeader }: { data: ChartPoint[]; measure: Measure; caption: string; valueHeader: string }) {
  return (
    <details className="group mt-3 text-[12.5px]">
      <summary className="cursor-pointer select-none text-muted marker:text-line-strong hover:text-ink">View as table</summary>
      <div className="mt-2 max-h-64 overflow-auto rounded-[var(--radius-md)] border border-line">
        <table className="w-full text-left">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 bg-cream">
            <tr>
              <th scope="col" className="px-3 py-2 font-semibold text-muted">
                Period
              </th>
              <th scope="col" className="px-3 py-2 text-right font-semibold text-muted">
                {valueHeader}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {data.map((d) => (
              <tr key={d.label}>
                <td className="px-3 py-1.5 text-ink-3">{d.label}</td>
                <td className="px-3 py-1.5 text-right tabular-nums text-ink">{formatValue(measure, d.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

const axisProps = {
  tickLine: false,
  axisLine: false,
  tick: { fontSize: 11, fill: AXIS_TEXT },
} as const;

/** Change over time for a single measure: 2px line with a faint wash, crosshair + tooltip on hover. */
export function TrendArea({ data, measure, title, noun, height = 240 }: { data: ChartPoint[]; measure: Measure; title: string; noun: string; height?: number }) {
  const id = React.useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const color = SERIES_COLORS[measure];
  const total = data.reduce((a, d) => a + d.value, 0);
  return (
    <figure>
      <div role="img" aria-label={`${title}: ${formatValue(measure, total)} in total across ${data.length} periods. A table view follows.`} style={{ height }}>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height }}>
          <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id={`fill-${id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity={0.14} />
                <stop offset="100%" stopColor={color} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={GRID} strokeWidth={1} />
            <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={28} tickMargin={8} />
            <YAxis {...axisProps} width={56} allowDecimals={false} tickFormatter={(v: number) => formatTick(measure, v)} />
            <Tooltip cursor={{ stroke: CURSOR, strokeOpacity: 0.25, strokeWidth: 1 }} content={(p) => <ChartTooltip {...p} measure={measure} noun={noun} />} isAnimationActive={false} />
            <Area type="monotone" dataKey="value" name={noun} stroke={color} strokeWidth={2} fill={`url(#fill-${id})`} dot={false} activeDot={{ r: 4.5, fill: color, stroke: "var(--color-white)", strokeWidth: 2 }} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <TableView data={data} measure={measure} caption={title} valueHeader={noun} />
    </figure>
  );
}

/** Discrete periods for a single measure: thin columns (≤24px), rounded data end, square baseline. */
export function ColumnChart({ data, measure, title, noun, height = 240 }: { data: ChartPoint[]; measure: Measure; title: string; noun: string; height?: number }) {
  const color = SERIES_COLORS[measure];
  const total = data.reduce((a, d) => a + d.value, 0);
  return (
    <figure>
      <div role="img" aria-label={`${title}: ${formatValue(measure, total)} in total across ${data.length} periods. A table view follows.`} style={{ height }}>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height }}>
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke={GRID} strokeWidth={1} />
            <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={16} tickMargin={8} />
            <YAxis {...axisProps} width={56} allowDecimals={false} tickFormatter={(v: number) => formatTick(measure, v)} />
            <Tooltip cursor={{ fill: CURSOR, fillOpacity: 0.04 }} content={(p) => <ChartTooltip {...p} measure={measure} noun={noun} />} isAnimationActive={false} />
            <Bar dataKey="value" name={noun} fill={color} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <TableView data={data} measure={measure} caption={title} valueHeader={noun} />
    </figure>
  );
}

/**
 * Ranked list with inline bars (better than a chart axis for long product names). Every row is
 * directly labelled with its value, so no legend or hover is needed.
 */
export function RankedBars({ rows, measure = "revenue", empty = "No sales in this period yet." }: { rows: { name: string; value: number; detail?: string }[]; measure?: Measure; empty?: string }) {
  if (rows.length === 0) return <p className="py-10 text-center text-sm text-muted">{empty}</p>;
  const max = Math.max(...rows.map((r) => r.value), 1);
  const color = SERIES_COLORS[measure];
  return (
    <ol className="space-y-3.5">
      {rows.map((r, i) => (
        <li key={`${r.name}-${i}`}>
          <div className="flex items-baseline justify-between gap-3 text-[13px]">
            <span className="min-w-0 truncate font-medium text-ink" title={r.name}>
              <span className="mr-2 tabular-nums text-muted">{i + 1}</span>
              {r.name}
            </span>
            <span className="shrink-0 tabular-nums text-ink">
              {formatValue(measure, r.value)}
              {r.detail && <span className="ml-1.5 text-[11.5px] text-muted">{r.detail}</span>}
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden bg-cream" aria-hidden>
            <div className="h-full rounded-r-[4px]" style={{ width: `${Math.max(1.5, (r.value / max) * 100)}%`, background: color }} />
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Part-to-whole split for two categories: segmented bar with 2px gaps plus a labelled legend. */
export function SplitBar({ segments: input, measure = "revenue" }: { segments: { label: string; value: number; count: number }[]; measure?: Measure }) {
  const segments = input.slice(0, CATEGORICAL.length).map((s, i) => ({ ...s, color: CATEGORICAL[i] }));
  const total = segments.reduce((a, s) => a + s.value, 0);
  if (total === 0) return <p className="py-6 text-center text-sm text-muted">No paid orders in this period yet.</p>;
  return (
    <div>
      <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded-[4px]" role="img" aria-label={segments.map((s) => `${s.label} ${Math.round((s.value / total) * 100)}%`).join(", ")}>
        {segments
          .filter((s) => s.value > 0)
          .map((s) => (
            <div key={s.label} className="h-full first:rounded-l-[4px] last:rounded-r-[4px]" style={{ width: `${(s.value / total) * 100}%`, background: s.color }} title={`${s.label}: ${formatValue(measure, s.value)}`} />
          ))}
      </div>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {segments.map((s) => (
          <li key={s.label} className="flex items-start gap-2.5">
            <span className="mt-1 size-2.5 shrink-0 rounded-[3px]" style={{ background: s.color }} aria-hidden />
            <div className="text-[13px]">
              <p className="font-medium text-ink">
                {s.label} <span className="tabular-nums text-muted">· {Math.round((s.value / total) * 100)}%</span>
              </p>
              <p className="tabular-nums text-ink-3">
                {formatValue(measure, s.value)} <span className="text-muted">from {integer.format(s.count)} order{s.count === 1 ? "" : "s"}</span>
              </p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Small "vs previous period" delta. Neutral wording; arrows plus sign so colour is never the only cue. */
export function Delta({ value, className }: { value: number | null; className?: string }) {
  if (value === null || !Number.isFinite(value)) return <span className={cn("text-muted", className)}>No earlier data to compare</span>;
  const up = value >= 0;
  return (
    <span className={cn(up ? "text-success" : "text-danger", className)}>
      {up ? "▲" : "▼"} {up ? "+" : "−"}
      {Math.abs(value).toFixed(Math.abs(value) < 10 ? 1 : 0)}% <span className="text-muted">vs previous period</span>
    </span>
  );
}
