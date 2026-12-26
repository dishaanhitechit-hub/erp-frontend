"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { ArrowLeft, Eye } from "lucide-react";
import { useIsInsidePane } from "@/components/split-view/splitStore";
import { backToUserList, VISIT_KEY } from "@/lib/masterId";

const noSubscribe = () => () => {};
const readVisit = () => localStorage.getItem(VISIT_KEY);

const minutesLeft = (visit) => Math.max(0, Math.ceil((new Date(visit.expiresAt) - Date.now()) / 60000));

/**
 * Master ID: the bar on top of every page while inside someone's account (mounted once, root layout).
 * Also keeps other open tabs honest: when one tab enters or leaves an account, the others reload.
 */
export default function MasterBar() {
  const raw = useSyncExternalStore(noSubscribe, readVisit, () => null);
  const inPane = useIsInsidePane();
  const printing = (usePathname() || "").startsWith("/print");
  const visit = raw ? JSON.parse(raw) : null;
  const [left, setLeft] = useState(null);
  const [busy, setBusy] = useState(false);
  const show = !!visit && !inPane && !printing;

  useEffect(() => {
    const onStorage = (e) => {
      const loggedOut = e.key === null && raw;      // another tab logged out while inside
      if (!loggedOut && (e.key !== VISIT_KEY || e.newValue === e.oldValue)) return;
      sessionStorage.clear();
      if (!inPane) window.location.replace("/");
    };
    // a page the browser kept from before (Back button) may show the other person's data
    const onShow = (e) => { if (e.persisted && readVisit() !== raw) window.location.reload(); };
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", onShow);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", onShow);
    };
  }, [raw, inPane]);

  useEffect(() => {
    if (!show) return;
    document.documentElement.dataset.masterVisit = "1"; // makes room for the bar (globals.css)
    const tick = () => {
      const m = minutesLeft(JSON.parse(raw));
      setLeft(m);
      if (m <= 0) backToUserList("Your time inside that account is over. Enter it again to continue.");
    };
    tick();
    const t = setInterval(tick, 10000);
    return () => { clearInterval(t); delete document.documentElement.dataset.masterVisit; };
  }, [show, raw]);

  if (!show) return null;
  return (
    <div role="status" data-keep-colors="art"
      className="master-bar fixed inset-x-0 top-0 z-[10002] flex h-[34px] items-center justify-center gap-3 border-b border-[#8a5a00] bg-[#ffc83d] px-3 text-[13px] text-black print:hidden">
      <Eye size={16} className="shrink-0" />
      <span className="min-w-0 truncate">
        You are viewing as <b>{visit.name}</b> <span className="hidden sm:inline">({visit.login})</span>
      </span>
      {left !== null && <span className="hidden whitespace-nowrap sm:inline">{left} min left</span>}
      <button type="button" disabled={busy}
        onClick={() => { setBusy(true); backToUserList(); }}
        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border border-black bg-black px-2.5 py-0.5 font-medium text-white hover:bg-[#333] disabled:opacity-60">
        <ArrowLeft size={14} /> Back to user list
      </button>
    </div>
  );
}
