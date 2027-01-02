"use client";

import { useLayoutEffect, useRef, useState } from "react";

// Chart of an Ask AI table, drawn from the same columns and rows (plain SVG, as common/dashboard).
//   months            → columns, one or two series side by side
//   one amount        → horizontal bars, largest first
//   profit / change   → bars to the right (+) and left (−) of zero
// chartOf() says which one fits, or null: a list of documents stays a table.

const FIRST = "#257de0", SECOND = "#f47230", MINUS = "#ec4647";
const MAX_BARS = 12;
// pairs that are read side by side
const PAIRS = [["income", "expense"], ["inflow", "outflow"], ["output", "input"], ["gst", "ledger"]];
const SIGNED = ["change", "difference"];

export function chartOf(columns = [], rows = []) {
  const keys = columns.map((c) => c[0]);
  const label = (key) => columns.find((c) => c[0] === key)?.[1];
  const nameType = columns.find((c) => c[0] === "name")?.[2];
  if (!nameType || rows.length < 2 || keys.includes("credit")) return null;
  const pair = PAIRS.find((p) => p.every((k) => keys.includes(k)));
  const inOrder = nameType === "month" || keys.includes("inflow"); // months and weeks keep their order
  let series;
  if (inOrder || keys.includes("output")) series = pair || ["amount"];
  else if (pair?.[0] === "income") series = ["amount"]; // profit of each project; the pair is in the tooltip
  else series = [SIGNED.find((k) => keys.includes(k)) || "amount"];
  if (!series.every((k) => keys.includes(k))) return null;
  const data = rows.filter((r) => series.some((k) => r[k]));
  if (data.length < 2) return null;
  return { kind: inOrder ? "columns" : "bars", month: nameType === "month", series: series.map((k) => ({ key: k, label: label(k) })),
    extra: columns.filter(([k, , t]) => t === "amount" && !series.includes(k)).map(([key, text]) => ({ key, label: text })), rows: data };
}

// ₹12.5 L, ₹1.2 Cr
export function shortMoney(v) {
  const a = Math.abs(v);
  const [n, unit] = a >= 1e7 ? [a / 1e7, " Cr"] : a >= 1e5 ? [a / 1e5, " L"] : a >= 1e4 ? [a / 1e3, "K"] : [a, ""];
  return `${v < 0 ? "-" : ""}₹${n.toLocaleString("en-IN", { maximumFractionDigits: unit ? (n < 100 ? 1 : 0) : 0 })}${unit}`;
}
const fullMoney = (v) => `${v < 0 ? "-" : ""}₹${Math.abs(v || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const monthLabel = (ym, long) => {
  const [y, m] = String(ym).split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-IN", long ? { month: "long", year: "numeric" } : { month: "short", year: "2-digit" });
};

function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const box = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    box.observe(ref.current);
    return () => box.disconnect();
  }, []);
  return [ref, width];
}

// a bar with its free end rounded; the end on the zero line stays square
function barPath(x, y, w, h, side) {
  const r = Math.min(4, w / 2, h / 2, side === "up" || side === "down" ? h : w);
  const X = x + w, Y = y + h;
  if (side === "up") return `M${x} ${Y}V${y + r}Q${x} ${y} ${x + r} ${y}H${X - r}Q${X} ${y} ${X} ${y + r}V${Y}Z`;
  if (side === "down") return `M${x} ${y}V${Y - r}Q${x} ${Y} ${x + r} ${Y}H${X - r}Q${X} ${Y} ${X} ${Y - r}V${y}Z`;
  if (side === "left") return `M${X} ${y}H${x + r}Q${x} ${y} ${x} ${y + r}V${Y - r}Q${x} ${Y} ${x + r} ${Y}H${X}Z`;
  return `M${x} ${y}H${X - r}Q${X} ${y} ${X} ${y + r}V${Y - r}Q${X} ${Y} ${X - r} ${Y}H${x}Z`;
}

function niceStep(span, parts) {
  const raw = span / parts, base = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((k) => k * base).find((s) => s >= raw);
}

function Legend({ items }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1">
      {items.map(([label, color]) => (
        <li key={label} className="inline-flex items-center gap-1.5 text-[11.5px] text-gray-600">
          <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} />{label}
        </li>
      ))}
    </ul>
  );
}

function Tooltip({ tip, width }) {
  if (!tip) return null;
  return (
    <div className="pointer-events-none absolute z-10 w-[210px] rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-[11.5px] text-gray-700 shadow-lg"
      style={{ left: Math.max(0, Math.min(tip.x - 105, width - 210)), top: tip.y }}>
      <p className="break-words font-semibold text-gray-900">{tip.title}</p>
      {tip.lines.map(([label, value, color]) => (
        <p key={label} className="flex items-center gap-1.5">
          {color && <span aria-hidden className="h-2 w-2 rounded-sm" style={{ background: color }} />}
          <span>{label}</span><span className="ml-auto tabular-nums text-gray-900">{fullMoney(value)}</span>
        </p>
      ))}
    </div>
  );
}

export default function AiChart({ chart }) {
  const [ref, width] = useWidth();
  const [tip, setTip] = useState(null);
  const Body = chart.kind === "columns" ? Columns : Bars;
  return (
    <div className="rounded-md border border-gray-200 bg-white p-3" onMouseLeave={() => setTip(null)}>
      <div ref={ref} className="relative">
        {width > 0 && <Body chart={chart} width={width} setTip={setTip} />}
        <Tooltip tip={tip} width={width} />
      </div>
    </div>
  );
}

const linesOf = (chart, row, colors) => [
  ...chart.series.map((s, i) => [s.label, row[s.key], colors[i]]), ...chart.extra.map((s) => [s.label, row[s.key]])];

// shared by both: the whole band of a row answers to mouse and keyboard, not only the bar
function Band({ show, hide, label, ...box }) {
  return <rect {...box} fill="transparent" tabIndex={0} role="img" aria-label={label} className="outline-none focus-visible:stroke-[#6d9dc5]"
    onMouseEnter={show} onFocus={show} onBlur={hide} />;
}

function Columns({ chart, width, setTip }) {
  const { rows, series } = chart;
  const colors = [FIRST, SECOND];
  const left = 52, top = 20, plot = 170, bottom = 22, height = top + plot + bottom;
  const values = rows.flatMap((r) => series.map((s) => r[s.key] || 0));
  const low = Math.min(0, ...values), high = Math.max(0, ...values);
  const step = niceStep(high - low || 1, 4);
  const from = Math.floor(low / step) * step, to = Math.ceil(high / step) * step;
  const y = (v) => top + ((to - v) / (to - from)) * plot;
  const slot = (width - left) / rows.length;
  const bar = Math.max(3, Math.min(24, (slot * 0.72 - 2 * (series.length - 1)) / series.length));
  const group = bar * series.length + 2 * (series.length - 1);
  const ticks = Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
  const every = Math.ceil(44 / slot); // leave out month names that would touch
  const caps = series.length === 1 && slot >= 46;
  const name = (r, long) => (chart.month ? monthLabel(r.name, long) : r.name);
  return (
    <>
      {series.length > 1 && <Legend items={series.map((s, i) => [s.label, colors[i]])} />}
      <svg width={width} height={height} className="block text-[10.5px]">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={left} x2={width} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#c2c2c2" : "#e7e7e7"} />
            <text x={left - 6} y={y(t) + 3.5} textAnchor="end" className="fill-gray-500">{shortMoney(t)}</text>
          </g>
        ))}
        {rows.map((r, i) => {
          const x0 = left + i * slot + (slot - group) / 2;
          return (
            <g key={r.name}>
              {series.map((s, k) => {
                const v = r[s.key] || 0, h = Math.abs(y(v) - y(0));
                if (!v) return null;
                return <path key={s.key} fill={colors[k]} d={barPath(x0 + k * (bar + 2), v > 0 ? y(v) : y(0), bar, Math.max(h, 1), v > 0 ? "up" : "down")} />;
              })}
              {caps && <text x={left + (i + 0.5) * slot} y={r[series[0].key] >= 0 ? y(r[series[0].key]) - 5 : y(r[series[0].key]) + 12}
                textAnchor="middle" className="fill-gray-700">{shortMoney(r[series[0].key] || 0)}</text>}
              {i % every === 0 && <text x={Math.min(left + (i + 0.5) * slot, width - 20)} y={height - 6} textAnchor="middle" className="fill-gray-600">{name(r)}</text>}
              <Band x={left + i * slot} y={top} width={slot} height={plot} hide={() => setTip(null)}
                label={`${name(r, true)}: ${series.map((s) => `${s.label} ${fullMoney(r[s.key])}`).join(", ")}`}
                show={() => setTip({ title: name(r, true), lines: linesOf(chart, r, colors), x: left + (i + 0.5) * slot, y: height + (series.length > 1 ? 22 : 4) })} />
            </g>
          );
        })}
      </svg>
    </>
  );
}

function Bars({ chart, width, setTip }) {
  const { series } = chart;
  const size = (r) => Math.max(...series.map((s) => Math.abs(r[s.key] || 0)));
  const shown = new Set([...chart.rows].sort((a, b) => size(b) - size(a)).slice(0, MAX_BARS));
  const rows = chart.rows.filter((r) => shown.has(r));
  const values = rows.flatMap((r) => series.map((s) => r[s.key] || 0));
  const low = Math.min(0, ...values), high = Math.max(0, ...values);
  const signed = low < 0;
  const colors = (v, k) => (series.length > 1 ? [FIRST, SECOND][k] : v < 0 ? MINUS : FIRST);
  const names = Math.min(170, width * 0.34), room = 62; // room: the amount written after a bar
  const x0 = names + 8 + (signed ? room : 0);
  const scale = Math.max(1, width - x0 - room) / (high - low || 1);
  const zero = x0 - low * scale;
  const bar = series.length > 1 ? 11 : 16, band = series.length * (bar + 2) + 10;
  const height = rows.length * band;
  const twoSides = signed && high > 0 && series.length === 1;
  const good = series[0].label;
  return (
    <>
      {series.length > 1 && <Legend items={series.map((s, i) => [s.label, [FIRST, SECOND][i]])} />}
      {twoSides && <Legend items={good === "Profit" ? [["Profit", FIRST], ["Loss", MINUS]] : [[`${good}: more`, FIRST], [`${good}: less`, MINUS]]} />}
      <svg width={width} height={height} className="mt-1 block text-[11px]">
        {rows.map((r, i) => {
          const top = i * band;
          const title = String(r.name ?? "—");
          const fits = Math.floor(names / 6.1);
          return (
            <g key={`${title}-${i}`}>
              <text x={names} y={top + band / 2 + 3.5} textAnchor="end" className="fill-gray-700">
                {title.length > fits ? `${title.slice(0, fits - 1)}…` : title}
              </text>
              {series.map((s, k) => {
                const v = r[s.key] || 0, w = Math.max(Math.abs(v) * scale, v ? 1 : 0), yy = top + 5 + k * (bar + 2);
                return (
                  <g key={s.key}>
                    {v !== 0 && <path fill={colors(v, k)} d={barPath(v < 0 ? zero - w : zero, yy, w, bar, v < 0 ? "left" : "right")} />}
                    <text x={v < 0 ? zero - w - 5 : zero + w + 5} y={yy + bar / 2 + 3.5} textAnchor={v < 0 ? "end" : "start"} className="fill-gray-700 tabular-nums">
                      {shortMoney(v)}
                    </text>
                  </g>
                );
              })}
              <Band x={0} y={top} width={width} height={band} hide={() => setTip(null)}
                label={`${title}: ${series.map((s) => `${s.label} ${fullMoney(r[s.key])}`).join(", ")}`}
                show={() => setTip({ title, lines: linesOf(chart, r, series.map((s, k) => colors(r[s.key], k))), x: zero, y: top + band + 2 })} />
            </g>
          );
        })}
        <line x1={zero} x2={zero} y1={0} y2={height} stroke="#c2c2c2" />
      </svg>
      {rows.length < chart.rows.length && <p className="mt-1 text-[11.5px] text-gray-500">The {rows.length} largest are drawn. The table has the others.</p>}
    </>
  );
}
