"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertOctagon, X } from "lucide-react";
import { advisorApi, onAlertsChanged } from "@/lib/finAdvisor";
import AlertCard from "./AlertCard";

const EVERY_MS = 3 * 60 * 1000;
const PAGE = "/finance-management/report/financial-advisor";

/**
 * Open critical financial alerts, on every page of the ERP. It has no close button: an alert leaves when
 * somebody acknowledges or resolves it. It reads saved alerts only; no check and no AI runs for it.
 */
export default function CriticalAlertBar() {
  const router = useRouter();
  const [alerts, setAlerts] = useState([]);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = (await advisorApi.critical())?.data;
      setAlerts(d?.alerts || []);
      return d?.allowed !== false;
    } catch {
      return true; // keep what is shown, ask again next time
    }
  }, []);

  useEffect(() => {
    let timer;
    let gone = false;
    const look = async () => {
      const again = document.visibilityState !== "visible" || (await load());
      if (again && !gone) timer = setTimeout(look, EVERY_MS); // a user without the right is asked once only
    };
    look();
    const off = onAlertsChanged(load);
    return () => { gone = true; clearTimeout(timer); off(); };
  }, [load]);

  if (!alerts.length) return null;
  return (
    <>
      <div role="alert" className="flex items-center gap-2.5 bg-red-700 px-4 py-2 text-white print:hidden">
        <AlertOctagon size={18} className="shrink-0" />
        <p className="min-w-0 flex-1 truncate text-[13px]">
          <b className="font-semibold">{alerts.length === 1 ? "Critical financial alert:" : `${alerts.length} critical financial alerts.`}</b>{" "}
          {alerts[0].title}
        </p>
        <button type="button" onClick={() => setOpen(true)}
          className="shrink-0 rounded-md bg-white px-3 py-1 text-[12.5px] font-semibold text-red-800 hover:bg-red-50">
          See details
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-[10001] flex justify-end bg-black/30 print:hidden" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
          onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}>
          <aside role="dialog" aria-modal="true" aria-label="Critical financial alerts" className="flex h-full w-full flex-col bg-[#f5f7f9] shadow-2xl sm:w-[620px]">
            <div className="flex items-center justify-between border-b border-gray-200 bg-white px-4 py-3">
              <h2 className="flex items-center gap-2 text-[14.5px] font-semibold text-red-800"><AlertOctagon size={16} /> Critical financial alerts ({alerts.length})</h2>
              <button type="button" autoFocus aria-label="Close" onClick={() => setOpen(false)} className="text-gray-500 hover:text-gray-800"><X size={18} /></button>
            </div>
            <div className="flex-1 space-y-2.5 overflow-y-auto p-3">{alerts.map((a) => <AlertCard key={a.id} alert={a} />)}</div>
            <div className="border-t border-gray-200 bg-white px-4 py-2.5">
              <button type="button" onClick={() => { setOpen(false); router.push(PAGE); }} className="text-[12.5px] font-medium text-blue-700 hover:underline">
                Open the Financial Advisor for all alerts and advice
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
