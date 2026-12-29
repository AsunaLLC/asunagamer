import { change, type Kpi } from "@/lib/admin-data";

export type Load<T> = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; data: T };

/** Marks a number as sandbox money. */
export function TestTag() {
  return <span className="admin-flag">Test</span>;
}

export function Tile({ label, value, detail, kpi, sub, test }: { label: string; value: string; detail?: string; kpi?: Kpi; sub?: string; test?: boolean }) {
  const delta = kpi ? change(kpi) : null;
  return (
    <div className="admin-tile">
      <span className="admin-tile-label">
        {label}
        {test && <TestTag />}
      </span>
      <span className="admin-tile-value">{value}</span>
      {detail && <span className="admin-tile-sub">{detail}</span>}
      {kpi && (
        <span className="admin-tile-sub">
          {delta === null
            ? kpi.previous === 0
              ? "None the period before"
              : ""
            : `${delta > 0 ? "Up" : delta < 0 ? "Down" : "Same as"} ${delta === 0 ? "" : `${Math.abs(delta)}% vs `}the period before`}
        </span>
      )}
      {sub && <span className="admin-tile-sub">{sub}</span>}
    </div>
  );
}

export function Section({ id, title, children, note }: { id: string; title: string; children: React.ReactNode; note?: React.ReactNode }) {
  return (
    <section className="admin-section" aria-labelledby={id}>
      <div className="admin-section-head">
        <h2 id={id}>{title}</h2>
        {note && <p className="admin-section-note">{note}</p>}
      </div>
      {children}
    </section>
  );
}

export function Unavailable({ message }: { message: string }) {
  return (
    <p className="admin-unavailable" role="status">
      {message}
    </p>
  );
}
