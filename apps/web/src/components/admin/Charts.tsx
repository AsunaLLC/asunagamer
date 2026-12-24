import { type KeyboardEvent, type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { compact, niceTicks, shortDay } from "@/lib/admin-data";

/**
 * Small hand-drawn charts for the admin dashboard: lines over days, columns
 * over days, and labelled bar lists. One y-axis each, 2px lines, columns at
 * most 24px with a 4px rounded top, hairline grid, a hover/keyboard readout,
 * and a table view for every plot. Colours are the --viz-* slots in admin.css.
 */

export interface Series {
  name: string;
  /** 1, 2 or 3: the --viz-N slot. */
  slot: 1 | 2 | 3;
  values: (number | null)[];
}

const PAD = { top: 12, right: 14, bottom: 26, left: 44 };

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry!.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

function Legend({ series }: { series: Series[] }) {
  if (series.length < 2) return null;
  return (
    <ul className="viz-legend">
      {series.map((s) => (
        <li key={s.name}>
          <span className={`viz-key viz-key-${s.slot}`} aria-hidden="true" />
          {s.name}
        </li>
      ))}
    </ul>
  );
}

function DataTable({ days, series, format }: { days: string[]; series: Series[]; format: (v: number) => string }) {
  return (
    <details className="viz-table">
      <summary>Show table</summary>
      <div className="viz-table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Day</th>
              {series.map((s) => (
                <th scope="col" key={s.name}>
                  {s.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map((d, i) => (
              <tr key={d}>
                <th scope="row">{shortDay(d)}</th>
                {series.map((s) => {
                  const v = s.values[i];
                  return <td key={s.name}>{v === null || v === undefined ? "–" : format(v)}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

interface ChartProps {
  title: string;
  /** What the numbers are, under the title. */
  note?: ReactNode;
  days: string[];
  series: Series[];
  format?: (v: number) => string;
  /** The y-axis labels; defaults to compact numbers. */
  axisFormat?: (v: number) => string;
  height?: number;
  kind: "line" | "column";
}

/** Shared by LineChart and ColumnChart: axes, grid, hover and the table. */
function DayChart({ title, note, days, series, format = (v) => v.toLocaleString("en-US"), axisFormat = compact, height = 180, kind }: ChartProps) {
  const [box, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(0, ...series.flatMap((s) => s.values.filter((v): v is number => v !== null)));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1]!;
  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = height - PAD.top - PAD.bottom;
  const count = days.length;
  const band = count > 0 ? plotW / count : 0;
  const x = (i: number) => (kind === "column" ? PAD.left + band * (i + 0.5) : PAD.left + (count > 1 ? (plotW * i) / (count - 1) : plotW / 2));
  const y = (v: number) => PAD.top + plotH - (top > 0 ? (v / top) * plotH : 0);
  const labelEvery = Math.max(1, Math.ceil(count / Math.max(1, Math.floor(plotW / 64))));

  const pick = (clientX: number) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect || count === 0) return;
    const px = clientX - rect.left;
    let best = 0;
    for (let i = 1; i < count; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    setHover(best);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") setHover((h) => Math.min(count - 1, (h ?? -1) + 1));
    else if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? count) - 1));
    else if (e.key === "Escape") setHover(null);
    else return;
    e.preventDefault();
  };

  const columnW = Math.min(24, Math.max(2, (band - 2 * Math.max(1, series.length)) / Math.max(1, series.length)));
  const tooltipLeft = hover === null ? 0 : Math.min(Math.max(x(hover), 80), Math.max(80, width - 80));

  return (
    <figure className="viz">
      <figcaption>
        <span className="viz-title">{title}</span>
        {note && <span className="viz-note">{note}</span>}
      </figcaption>
      <Legend series={series} />
      <div
        className="viz-plot"
        ref={box}
        style={{ height }}
        tabIndex={0}
        role="img"
        aria-label={`${title}. Use the left and right arrow keys to read each day.`}
        onPointerMove={(e: PointerEvent) => pick(e.clientX)}
        onPointerLeave={() => setHover(null)}
        onKeyDown={onKey}
        onBlur={() => setHover(null)}
      >
        {width > 0 && (
          <svg width={width} height={height} aria-hidden="true">
            {ticks.map((t) => (
              <g key={t}>
                <line className="viz-grid" x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} />
                <text className="viz-axis" x={PAD.left - 6} y={y(t)} dy="0.32em" textAnchor="end">
                  {axisFormat(t)}
                </text>
              </g>
            ))}
            {days.map((d, i) =>
              // The last day always gets a label; a regular one too close to it is dropped.
              i === count - 1 || (i % labelEvery === 0 && count - 1 - i >= Math.ceil(labelEvery * 0.6)) ? (
                <text key={d} className="viz-axis" x={x(i)} y={height - 8} textAnchor={i === 0 && kind === "line" ? "start" : i === count - 1 && kind === "line" ? "end" : "middle"}>
                  {shortDay(d)}
                </text>
              ) : null,
            )}
            {hover !== null && <line className="viz-crosshair" x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH} />}
            {kind === "line"
              ? series.map((s) => {
                  let d = "";
                  s.values.forEach((v, i) => {
                    if (v === null) return;
                    const prev = i > 0 ? s.values[i - 1] : null;
                    d += `${prev === null || prev === undefined ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
                  });
                  const lastIndex = s.values.reduce<number>((acc, v, i) => (v === null ? acc : i), -1);
                  const last = lastIndex >= 0 ? s.values[lastIndex] : null;
                  return (
                    <g key={s.name} className={`viz-series-${s.slot}`}>
                      <path className="viz-line" d={d} />
                      {last !== null && last !== undefined && <circle className="viz-dot" cx={x(lastIndex)} cy={y(last)} r={4} />}
                      {hover !== null && s.values[hover] !== null && s.values[hover] !== undefined && (
                        <circle className="viz-dot" cx={x(hover)} cy={y(s.values[hover]!)} r={4} />
                      )}
                    </g>
                  );
                })
              : series.map((s, si) => (
                  <g key={s.name} className={`viz-series-${s.slot}`}>
                    {s.values.map((v, i) => {
                      if (v === null || v <= 0) return null;
                      const left = x(i) - (columnW * series.length + 2 * (series.length - 1)) / 2 + si * (columnW + 2);
                      const h = Math.max(1, PAD.top + plotH - y(v));
                      const r = Math.min(4, columnW / 2, h);
                      const base = PAD.top + plotH;
                      const d = `M${left},${base}V${base - h + r}Q${left},${base - h} ${left + r},${base - h}H${left + columnW - r}Q${left + columnW},${base - h} ${left + columnW},${base - h + r}V${base}Z`;
                      return <path key={days[i]} className="viz-column" d={d} opacity={hover === null || hover === i ? 1 : 0.45} />;
                    })}
                  </g>
                ))}
          </svg>
        )}
        {hover !== null && days[hover] && (
          <div className="viz-tooltip" style={{ left: tooltipLeft }}>
            <strong>{shortDay(days[hover]!)}</strong>
            {series.map((s) => {
              const v = s.values[hover];
              return (
                <span key={s.name}>
                  {series.length > 1 && <span className={`viz-key viz-key-${s.slot}`} aria-hidden="true" />}
                  {s.name}: {v === null || v === undefined ? "–" : format(v)}
                </span>
              );
            })}
          </div>
        )}
      </div>
      <DataTable days={days} series={series} format={format} />
    </figure>
  );
}

export function LineChart(props: Omit<ChartProps, "kind">) {
  return <DayChart {...props} kind="line" />;
}

export function ColumnChart(props: Omit<ChartProps, "kind">) {
  return <DayChart {...props} kind="column" />;
}

export interface BarRow {
  label: string;
  value: number;
  /** Extra detail, in the row's title text. */
  detail?: string;
}

/** Labelled horizontal bars, the value at each tip. Readable as a list, so it needs no separate table. */
export function BarList({ title, note, rows, format = (v) => v.toLocaleString("en-US"), empty = "Nothing yet" }: {
  title: string;
  note?: ReactNode;
  rows: BarRow[];
  format?: (v: number) => string;
  empty?: string;
}) {
  const max = Math.max(0, ...rows.map((r) => r.value));
  return (
    <figure className="viz">
      <figcaption>
        <span className="viz-title">{title}</span>
        {note && <span className="viz-note">{note}</span>}
      </figcaption>
      {rows.length === 0 ? (
        <p className="viz-empty">{empty}</p>
      ) : (
        <ul className="viz-bars">
          {rows.map((r) => (
            <li key={r.label} title={r.detail}>
              <span className="viz-bar-label">{r.label}</span>
              <span className="viz-bar-track">
                <span className="viz-bar" style={{ width: max > 0 ? `${Math.max(1, (r.value / max) * 100)}%` : "0" }} />
              </span>
              <span className="viz-bar-value">{format(r.value)}</span>
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}
