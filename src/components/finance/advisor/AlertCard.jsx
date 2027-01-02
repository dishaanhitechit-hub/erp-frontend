"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertOctagon, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { toast } from "sonner";
import { docRoute, fmtAmt, fmtDate } from "@/components/master/traceability/wbUtils";
import { advisorApi, alertsChanged, sureness } from "@/lib/finAdvisor";

export const SEVERITY = {
  critical: { label: "Critical", Icon: AlertOctagon, chip: "bg-red-100 text-red-800", edge: "border-l-red-600" },
  high: { label: "High", Icon: AlertTriangle, chip: "bg-orange-100 text-orange-900", edge: "border-l-orange-500" },
  medium: { label: "Medium", Icon: Info, chip: "bg-yellow-100 text-yellow-900", edge: "border-l-yellow-500" },
};

const when = (iso) => new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export function docHref(row) {
  return row.docType === "JOURNAL" ? `/finance-management/account/journal/${row.docId}` : docRoute(row.docType, row.docId, row);
}

export function DocLink({ row }) {
  const href = docHref(row);
  return href ? <Link href={href} className="text-blue-700 hover:underline">{row.no}</Link> : <span>{row.no}</span>;
}

const BTN = "rounded-md px-3 py-1.5 text-[12px] font-medium disabled:opacity-50";

/** One alert: why, what to do, the documents behind it, and closing it. */
export default function AlertCard({ alert: a, onChanged }) {
  const [closing, setClosing] = useState(null); // "acknowledge" | "resolve"
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState(false);
  const s = SEVERITY[a.severity] || SEVERITY.medium;
  const done = a.status === "resolved";

  const save = async () => {
    setBusy(true);
    try {
      await advisorApi[closing](a.id, text.trim());
      toast.success(closing === "resolve" ? "Alert resolved" : "Alert acknowledged");
      setClosing(null);
      setText("");
      alertsChanged();
      onChanged?.();
    } catch (err) {
      toast.error(err?.message || "Could not save");
    } finally {
      setBusy(false);
    }
  };

  return (
    <article id={`alert-${a.id}`} className={`rounded-md border border-l-4 border-gray-200 bg-white px-3 py-2.5 ${done ? "border-l-gray-300" : s.edge}`}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold ${done ? "bg-gray-100 text-gray-600" : s.chip}`}>
          <s.Icon size={12} /> {s.label}
        </span>
        {a.status !== "open" && (
          <span className="inline-flex items-center gap-1 rounded bg-green-50 px-1.5 py-0.5 text-[11px] font-medium text-green-800">
            <CheckCircle2 size={12} /> {a.status === "resolved" ? "Resolved" : "Acknowledged"}{a.closedBy && ` by ${a.closedBy}`}
          </span>
        )}
        <span className="text-[11.5px] text-gray-600">{a.project}</span>
        <span className="ml-auto text-[11.5px] text-gray-500">Since {when(a.firstSeen)}</span>
      </div>
      <h3 className="mt-1.5 text-[13.5px] font-semibold text-gray-900">{a.title}</h3>
      <p className="mt-0.5 text-[12.5px] text-gray-700">{a.reason}</p>
      {a.action && !done && <p className="mt-1 text-[12.5px] text-gray-900"><b className="font-medium">What to do:</b> {a.action}</p>}

      {a.refs.length > 0 && (
        <ul className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Documents">
          {a.refs.map((r, i) => (
            <li key={i} className="rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[11.5px] text-gray-700">
              <DocLink row={r} />{r.date && ` · ${fmtDate(r.date)}`}{r.amount != null && ` · ₹${fmtAmt(r.amount)}`}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-2">
        {a.canEdit && !done && !closing && (
          <>
            {a.status === "open" && <button type="button" onClick={() => setClosing("acknowledge")} className={`${BTN} bg-[#144664] text-white hover:bg-[#0f3850]`}>Acknowledge</button>}
            <button type="button" onClick={() => setClosing("resolve")} className={`${BTN} border border-gray-300 bg-white text-gray-800 hover:bg-gray-50`}>Mark as resolved</button>
          </>
        )}
        <span className="text-[11.5px] text-gray-500">Confidence: {sureness(a.confidence)}</span>
        {a.history.length > 1 && (
          <button type="button" onClick={() => setHistory(!history)} aria-expanded={history} className="text-[11.5px] text-blue-700 hover:underline">
            {history ? "Hide history" : "History"}
          </button>
        )}
      </div>

      {closing && (
        <div className="mt-2 flex flex-wrap items-center gap-2" data-enter="native">
          <input autoFocus value={text} maxLength={500} onChange={(e) => setText(e.target.value)} aria-label="Note"
            onKeyDown={(e) => { if (e.key === "Enter" && !(closing === "resolve" && !text.trim())) { e.preventDefault(); save(); } }}
            placeholder={closing === "resolve" ? "What was done? (needed)" : "Note (optional)"}
            className="h-8 min-w-[200px] flex-1 rounded-md border border-gray-300 px-2.5 text-[12.5px] outline-none focus:border-[#6d9dc5] focus:ring-2 focus:ring-[#6d9dc5]/30" />
          <button type="button" disabled={busy || (closing === "resolve" && !text.trim())} onClick={save} className={`${BTN} bg-[#144664] text-white hover:bg-[#0f3850]`}>
            {closing === "resolve" ? "Resolve" : "Acknowledge"}
          </button>
          <button type="button" onClick={() => setClosing(null)} className={`${BTN} text-gray-700 hover:bg-gray-100`}>Cancel</button>
        </div>
      )}

      {history && (
        <ol className="mt-2 space-y-0.5 border-t border-gray-100 pt-1.5 text-[11.5px] text-gray-600">
          {a.history.map((h, i) => <li key={i}>{when(`${h.at}Z`)}: {h.action} by {h.by}{h.note && ` — ${h.note}`}</li>)}
        </ol>
      )}
    </article>
  );
}
