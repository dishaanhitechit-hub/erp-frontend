"use client";

/**
 * Financial Advisor: risks found by the ERP's rules, what to pay and collect first, projects, loans, and AI advice.
 * Shows saved results. The checks run by themselves when finance data changes (backend app/modules/finance/advisor).
 * Who sees what is decided by the backend, so admins can open it too.
 */
import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import HeaderWrapper from "@/components/layout/HeaderWrapper";
import PageHeader from "@/components/layout/PageHeader";
import PageNotAvailable from "@/components/common/PageNotAvailable";
import { TabbedSection } from "@/components/common/dashboard";
import { fmtAmt, fmtDate } from "@/components/master/traceability/wbUtils";
import AlertCard, { DocLink } from "@/components/finance/advisor/AlertCard";
import AdvisorSettings from "@/components/finance/advisor/AdvisorSettings";
import { advisorApi, alertsChanged, sureness } from "@/lib/finAdvisor";

const when = (iso) => new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const rupees = (v) => `${v < 0 ? "-" : ""}₹${fmtAmt(Math.abs(v || 0))}`;
const percent = (v) => (v == null ? "—" : `${v}%`);

function Figure({ label, value, bad }) {
  return (
    <div className="min-w-[150px] flex-1 rounded-md border border-gray-200 bg-white px-3 py-2">
      <dt className="text-[11.5px] text-gray-600">{label}</dt>
      <dd className={`text-[16px] font-semibold tabular-nums ${bad ? "text-red-700" : "text-gray-900"}`}>{value}</dd>
    </div>
  );
}

function Empty({ children }) {
  return <p className="py-8 text-center text-[12.5px] text-gray-500">{children}</p>;
}

// columns: [[label, render, "right"?]]
function List({ columns, rows, empty }) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <div className="overflow-x-auto rounded-md border border-gray-200">
      <table className="w-full whitespace-nowrap text-[12.5px]">
        <thead className="bg-gray-100 text-gray-700">
          <tr>{columns.map(([label, , side]) => <th key={label} className={`px-2.5 py-1.5 font-medium ${side ? "text-right" : "text-left"}`}>{label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-gray-100">
              {columns.map(([label, render, side]) => <td key={label} className={`max-w-[260px] truncate px-2.5 py-1.5 ${side ? "text-right tabular-nums" : ""}`}>{render(r, i)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const ADVICE_TONE = { "Pay now": "bg-green-100 text-green-900", "Wait for money": "bg-orange-100 text-orange-900", "Not due yet": "bg-gray-100 text-gray-700" };

function Advice({ advice, aiOn }) {
  if (!advice) return <Empty>{aiOn ? "No AI advice yet. It is written once a day, and after a new critical alert." : "AI advice is switched off. Alerts and lists work without it."}</Empty>;
  return (
    <div className="space-y-3 text-[13px] text-gray-800">
      {advice.summary && <p className="text-[13.5px]">{advice.summary}</p>}
      <ol className="space-y-2.5">
        {advice.recommendations.map((r, i) => (
          <li key={i} className="rounded-md border border-gray-200 bg-white px-3 py-2.5">
            <p className="font-semibold text-gray-900">{i + 1}. {r.title}</p>
            {r.why && <p className="mt-0.5">{r.why}</p>}
            {r.steps.length > 0 && <ul className="mt-1 list-disc space-y-0.5 pl-5">{r.steps.map((s) => <li key={s}>{s}</li>)}</ul>}
            <p className="mt-1.5 text-[11.5px] text-gray-600">Based on: {r.alerts.map((a) => a.title).join("; ")} · Confidence: {sureness(r.confidence)}</p>
          </li>
        ))}
      </ol>
      {advice.risks.length > 0 && (
        <div>
          <p className="font-semibold text-gray-900">What may go wrong</p>
          <ul className="list-disc space-y-0.5 pl-5">{advice.risks.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      )}
      <p className="text-[11.5px] text-gray-500">
        Written by AI ({advice.model}) on {when(advice.at)}. Still right for the data of {when(advice.checkedAt)}. It only recommends; nothing is paid or changed by it.
      </p>
    </div>
  );
}

export default function FinancialAdvisorPage() {
  const [data, setData] = useState(null);
  const [state, setState] = useState("loading"); // loading | ready | denied | failed
  const [tab, setTab] = useState("alerts");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try {
      setData((await advisorApi.overview()).data);
      setState("ready");
    } catch (err) {
      setState(err?.status === 403 || /permission/i.test(err?.message || "") ? "denied" : "failed");
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const work = async (name, call) => {
    setBusy(name);
    try {
      const r = await call();
      if (r?.data) setData(r.data);
      toast.success(name === "run" ? "The checks are done" : r?.message);
      alertsChanged();
    } catch (err) {
      toast.error(err?.message || "Could not do it");
    } finally {
      setBusy("");
    }
  };

  if (state === "denied") return <PageNotAvailable />;
  const wrap = (body) => <HeaderWrapper header={<PageHeader actions={[]} />}><div className="h-full space-y-3 overflow-y-auto p-3">{body}</div></HeaderWrapper>;
  if (state === "loading") return wrap(<div className="flex justify-center py-16 text-gray-500"><Loader2 className="animate-spin" /></div>);
  if (state === "failed") return wrap(<Empty>The page could not be loaded. <button type="button" onClick={load} className="text-blue-700 hover:underline">Try again</button></Empty>);

  const { alerts, resolved, scan, advice, company, admin, canRun, aiOn } = data;
  const t = scan?.totals;
  const button = "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12.5px] font-medium disabled:opacity-50";

  const tabs = [
    { key: "alerts", label: "Alerts", count: alerts.length,
      content: alerts.length ? <div className="space-y-2.5">{alerts.map((a) => <AlertCard key={a.id} alert={a} onChanged={load} />)}</div>
        : <Empty>{scan ? "No financial risk was found." : "The checks have not run yet."}</Empty> },
    { key: "advice", label: "AI advice", content: <Advice advice={advice} aiOn={aiOn} />,
      actions: admin && aiOn && (
        <button type="button" disabled={!!busy} onClick={() => work("ai", advisorApi.analyse)} className={`${button} bg-[#144664] text-white hover:bg-[#0f3850]`}>
          {busy === "ai" ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} Analyse now
        </button>) },
    { key: "pay", label: "Pay first", count: scan?.payments.length,
      hint: company ? "The most urgent bill is first. The advice follows the money in the bank, in this order. You decide and pay; nothing is paid from here."
        : "The most urgent bill is first.",
      content: <List rows={scan?.payments || []} empty="No vendor bill is open." columns={[
        ["", (r, i) => i + 1], ["Bill", (r) => <DocLink row={r} />], ["Vendor", (r) => r.party], ["To pay", (r) => rupees(r.amount), true],
        ...(company ? [["Advice", (r) => <span className={`rounded px-1.5 py-0.5 text-[11.5px] font-medium ${ADVICE_TONE[r.advice]}`}>{r.advice}</span>]] : []),
        ["Why", (r) => r.why], ["Due", (r) => fmtDate(r.due)], ["Project", (r) => r.project]]} /> },
    { key: "collect", label: "Collect first", count: scan?.collections.length, hint: "The oldest and largest customer invoices are first.",
      content: <List rows={scan?.collections || []} empty="No customer invoice is open." columns={[
        ["", (r, i) => i + 1], ["Invoice", (r) => <DocLink row={r} />], ["Customer", (r) => r.party], ["To receive", (r) => rupees(r.amount), true],
        ["Why", (r) => r.why], ["Due", (r) => fmtDate(r.due)], ["Project", (r) => r.project]]} /> },
    { key: "margin", label: "Profit by project", count: scan?.margins.length, hint: "This financial year. The last two columns compare the last 3 full months with the 3 before.",
      content: <List rows={scan?.margins || []} empty="No project has income or expense this year." columns={[
        ["Project", (r) => r.project], ["Income", (r) => rupees(r.income), true], ["Expense", (r) => rupees(r.expense), true],
        ["Profit", (r) => <span className={r.profit < 0 ? "text-red-700" : ""}>{rupees(r.profit)}</span>, true], ["Margin", (r) => percent(r.margin), true],
        ["3 months before", (r) => percent(r.before), true], ["Last 3 months", (r) => <span className={r.recent != null && r.before != null && r.recent < r.before ? "text-red-700" : ""}>{percent(r.recent)}</span>, true]]} /> },
    { key: "loans", label: "Loans", count: scan?.loans.length,
      hint: "Loans between projects, the oldest first: repay in this order. Bank loans are not here, because the ERP has no interest rate or instalment dates for them.",
      content: <List rows={scan?.loans || []} empty="No project owes another project." columns={[
        ["", (r, i) => i + 1], ["Project that owes", (r) => r.borrower], ["Owes to", (r) => r.lender], ["Amount", (r) => rupees(r.amount), true],
        ["Since", (r) => fmtDate(r.since)], ["Days", (r) => r.days ?? "—", true]]} /> },
    { key: "closed", label: "Resolved", count: resolved.length,
      content: resolved.length ? <div className="space-y-2.5">{resolved.map((a) => <AlertCard key={a.id} alert={a} />)}</div> : <Empty>Nothing is resolved yet.</Empty> },
    ...(admin ? [{ key: "settings", label: "Limits and budget", content: <AdvisorSettings fields={data.settings} budget={data.budget}
      onSaved={(d) => setData((old) => ({ ...old, ...d }))} /> }] : []),
  ];

  return wrap(
    <>
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-[12px] text-gray-600">
          {scan ? `Checked ${when(scan.checkedAt)}. The checks run by themselves when finance data changes.` : "The checks start by themselves within a few minutes."}
        </p>
        {canRun && (
          <button type="button" disabled={!!busy} onClick={() => work("run", advisorApi.run)} className={`${button} border border-gray-300 bg-white text-gray-800 hover:bg-gray-50`}>
            <RefreshCw size={14} className={busy === "run" ? "animate-spin" : ""} /> Check now
          </button>
        )}
      </div>
      {scan?.failed.length > 0 && (
        <p role="alert" className="rounded-md border border-orange-300 bg-orange-50 px-3 py-2 text-[12.5px] text-orange-900">
          Some checks did not work and are not up to date: {scan.failed.join(", ").replaceAll("_", " ")}. Please tell the IT team.
        </p>
      )}
      {scan && Object.keys(scan.leftOut).length > 0 && (
        <p className="rounded-md border border-gray-300 bg-white px-3 py-2 text-[12.5px] text-gray-700">
          Only the 100 most important alerts of each kind are listed. Not listed: {Object.entries(scan.leftOut).map(([rule, n]) => `${n} ${rule.replaceAll("_", " ")}`).join(", ")}.
          {admin && " Raise the limits under Limits and budget to get fewer."}
        </p>
      )}
      {t && (
        <dl className="flex flex-wrap gap-2">
          {company && <Figure label="Bank and cash" value={rupees(scan.bank)} bad={scan.bank < t.dueSoon} />}
          <Figure label={`To pay within ${scan.cashDays} days`} value={rupees(t.dueSoon)} />
          <Figure label="Vendor bills already late" value={rupees(t.late)} bad={t.late > 0} />
          <Figure label="To receive" value={rupees(t.toReceive)} />
          <Figure label="Customer invoices already late" value={rupees(t.lateReceive)} bad={t.lateReceive > 0} />
        </dl>
      )}
      <TabbedSection tabs={tabs} value={tab} onChange={setTab} />
    </>,
  );
}
