"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { LogOut, Search } from "lucide-react";
import { toast } from "sonner";
import DataTable from "@/components/common/DataTable";
import { EdoxMark } from "@/components/common/EdoxLoader";
import StepTabs from "@/components/common/StepTabs";
import { API_ENDPOINTS } from "@/config/api.config";
import { roleMap } from "@/config/role.config";
import { apiRequest } from "@/lib/apiClient";
import { clearAuthCookies } from "@/lib/cookies";
import { formatCreatedOn, parseCreatedAt } from "@/lib/createdOn";
import { clearLocalStorage, getLocalStorage } from "@/lib/localStorage";
import { enterUser, takeNote } from "@/lib/masterId";
import VisitChanges from "./VisitChanges";

const USER_COLUMNS = [
  { header: "Sl. no", accessor: "sl", width: "60px" },
  { header: "Name", accessor: "name" },
  { header: "Login ID", accessor: "loginUserName" },
  { header: "Emp Code", accessor: "empCode" },
  { header: "Designation", accessor: "designation" },
  { header: "Role", accessor: "roleName" },
  { header: "Status", accessor: "status", width: "90px" },
];
const VISIT_COLUMNS = [
  { header: "Sl. no", accessor: "sl", width: "60px" },
  { header: "Account entered", accessor: "userName" },
  { header: "Entered by", accessor: "masterName" },
  { header: "Entered at", accessor: "started", width: "190px" },
  { header: "Left at", accessor: "ended", width: "190px" },
  { header: "How it ended", accessor: "how" },
  { header: "From (IP)", accessor: "ip" },
  { header: "Changes", accessor: "changes" },
];
const ENDED = { returned: "Came back", switched: "Entered another", logout: "Logged out", time_over: "Time over" };
const time = (iso) => formatCreatedOn(parseCreatedAt(iso)) || "-";

export default function MasterHome() {
  const router = useRouter();
  const [tab, setTab] = useState("users");
  const [users, setUsers] = useState(null);
  const [visits, setVisits] = useState(null);
  const [search, setSearch] = useState("");
  const [entering, setEntering] = useState(null);
  const [openVisit, setOpenVisit] = useState(null);
  const [name] = useState(() => getLocalStorage("userName") || "");

  const load = useCallback(async (which) => {
    try {
      if (which === "users") {
        const rows = (await apiRequest({ url: API_ENDPOINTS.MASTER_ID.USERS }))?.data || [];
        setUsers(rows.map((u) => ({
          ...u, designation: u.designation || "-", roleName: roleMap[u.role] || u.role || "-",
          status: u.active ? "Active" : "Inactive",
        })));
      } else {
        const rows = (await apiRequest({ url: API_ENDPOINTS.MASTER_ID.VISITS }))?.data || [];
        setVisits(rows.map((v, i) => ({
          ...v, sl: i + 1, started: time(v.startedAt), ended: v.endedAt ? time(v.endedAt) : "Still inside",
          how: ENDED[v.endReason] || "-",
        })));
      }
    } catch (err) {
      toast.error(err?.message || "Could not load the list");
    }
  }, []);

  useEffect(() => { const t = setTimeout(() => load(tab)); return () => clearTimeout(t); }, [load, tab]);
  useEffect(() => { const note = takeNote(); if (note) toast.info(note, { duration: 8000 }); }, []);

  const found = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    return (users || [])
      .filter((u) => {
        const text = [u.name, u.loginUserName, u.empCode, u.designation, u.roleName, u.status].join(" ").toLowerCase();
        return words.every((w) => text.includes(w));
      })
      .map((u, i) => ({ ...u, sl: i + 1 }));
  }, [users, search]);

  const enter = async (u) => {
    if (entering) return;
    if (!u.active) { toast.error(`${u.name} is inactive, so this account cannot be entered`); return; }
    setEntering(u);
    try {
      await enterUser(u.id);
    } catch (err) {
      setEntering(null);
      toast.error(err?.message || "Could not enter this account");
    }
  };

  const logout = async () => {
    try { await apiRequest({ url: API_ENDPOINTS.LOGOUT, method: "POST" }); } catch { /* local logout anyway */ }
    clearAuthCookies();
    clearLocalStorage();
    router.push("/login");
  };

  const rows = tab === "users" ? users : visits;
  return (
    <div className="min-h-screen bg-[#f5f5f5]">
      <header className="flex items-center justify-between gap-3 border-b border-[#c4d1df] bg-[#efefef] px-4 py-2">
        <div className="flex min-w-0 items-center gap-3">
          <Image src="/assets/brand/edox-wordmark.png" alt="Edox" width={1136} height={344} priority className="h-[30px] w-auto" />
          <h1 className="truncate text-[16px] font-bold">Master ID{name ? `: ${name}` : ""}</h1>
        </div>
        <button type="button" onClick={logout}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-red-300 bg-red-50 px-3 py-1.5 text-[13px] font-medium text-red-600 hover:bg-red-100">
          <LogOut size={14} /> Logout
        </button>
      </header>

      <main className="mx-auto max-w-[1400px] space-y-3 p-4">
        <StepTabs value={tab} onChange={setTab}
          tabs={[{ value: "users", label: "Users", count: users?.length }, { value: "visits", label: "History" }]} />
        {tab === "users" && (
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex w-full max-w-[420px] items-center gap-2 rounded border border-[#b8c7da] bg-white px-2.5 py-1.5">
              <Search size={16} className="shrink-0 text-[#144664]" />
              <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} autoCapitalize="none"
                placeholder="Search name, login, emp code, designation…" aria-label="Search users"
                className="w-full bg-transparent text-[14px] outline-none" />
            </label>
            <p className="text-[13px] text-gray-600">Click a user to enter their account.</p>
          </div>
        )}
        {rows === null ? (
          <div className="flex h-75 items-center justify-center"><EdoxMark size={32} /></div>
        ) : (
          <div className="overflow-x-auto bg-white">
            {tab === "users"
              ? <DataTable key="users" storageKey="master-users" columns={USER_COLUMNS} data={found} onRowClick={enter} clickAnyCell />
              : <DataTable key="visits" storageKey="master-visits" columns={VISIT_COLUMNS} data={visits} onRowClick={setOpenVisit} clickAnyCell />}
          </div>
        )}
      </main>

      {entering && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-white/80" role="status">
          <EdoxMark size={40} /> Opening {entering.name}&apos;s account…
        </div>
      )}
      {openVisit && <VisitChanges visit={openVisit} onClose={() => setOpenVisit(null)} />}
    </div>
  );
}
