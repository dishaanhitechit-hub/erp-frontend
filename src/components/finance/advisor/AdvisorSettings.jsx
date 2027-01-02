"use client";

import { useState } from "react";
import { toast } from "sonner";
import { advisorApi } from "@/lib/finAdvisor";

const count = (v) => Number(v).toLocaleString("en-IN");

function Use({ label, used, limit }) {
  const part = limit ? Math.min(100, (used / limit) * 100) : 100;
  return (
    <div className="min-w-[200px] flex-1">
      <p className="text-[12px] text-gray-700">{label}: <b className="font-semibold tabular-nums">{count(used)}</b> of {count(limit)} tokens</p>
      <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(part)} className="mt-1 h-2 overflow-hidden rounded-full bg-gray-200">
        <div className={`h-full ${part > 90 ? "bg-red-600" : "bg-[#144664]"}`} style={{ width: `${part}%` }} />
      </div>
    </div>
  );
}

/** Limits of the rules and the token budget (admins). */
export default function AdvisorSettings({ fields, budget, onSaved }) {
  const [changes, setChanges] = useState({});
  const [busy, setBusy] = useState(false);
  const groups = [...new Set(fields.map((f) => f.group))];
  const changed = Object.entries(changes).filter(([name, v]) => v !== String(fields.find((f) => f.name === name).value));

  const save = async () => {
    if (changed.some(([, v]) => v.trim() === "" || Number.isNaN(Number(v)))) return toast.error("Please enter numbers only");
    setBusy(true);
    try {
      const r = await advisorApi.saveSettings(Object.fromEntries(changed.map(([name, v]) => [name, Number(v)])));
      onSaved(r.data);
      setChanges({});
      toast.success(r.message);
    } catch (err) {
      toast.error(err?.message || "Could not save");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-4 rounded-md border border-gray-200 bg-gray-50 px-3 py-2.5">
        <Use label="AI advice today" used={budget.dayUsed} limit={budget.dayLimit} />
        <Use label="AI advice this month" used={budget.monthUsed} limit={budget.monthLimit} />
        <Use label="All AI this month" used={budget.allMonthUsed} limit={budget.allMonthLimit} />
      </div>
      <div className="grid gap-x-8 gap-y-4 lg:grid-cols-2">
        {groups.map((g) => (
          <fieldset key={g}>
            <legend className="mb-1.5 text-[13px] font-semibold text-[#144664]">{g}</legend>
            <div className="space-y-1.5">
              {fields.filter((f) => f.group === g).map((f) => (
                <label key={f.name} className="flex items-center justify-between gap-3 text-[12.5px] text-gray-700">
                  <span>{f.label}</span>
                  <input type="text" inputMode="decimal" value={changes[f.name] ?? String(f.value)} title={`Normal value: ${count(f.default)}`}
                    onChange={(e) => setChanges({ ...changes, [f.name]: e.target.value })}
                    className={`h-8 w-[120px] shrink-0 rounded-md border px-2 text-right tabular-nums outline-none focus:ring-2 focus:ring-[#6d9dc5]/30 ${changed.some(([n]) => n === f.name) ? "border-[#144664] bg-[#f0f6ff]" : "border-gray-300 bg-white"}`} />
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <button type="button" disabled={busy || !changed.length} onClick={save} className="rounded-md bg-[#144664] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#0f3850] disabled:opacity-50">
        Save limits
      </button>
    </div>
  );
}
