"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { API_ENDPOINTS } from "@/config/api.config";
import { apiRequest } from "@/lib/apiClient";
import { formatCreatedOn, parseCreatedAt } from "@/lib/createdOn";

const result = (a) => {
  if (a.blocked) return "Blocked";
  if (a.statusCode == null) return "Not finished";
  return a.statusCode < 400 ? "Done" : "Refused";
};

/** What was changed during one visit into someone's account. */
export default function VisitChanges({ visit, onClose }) {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    apiRequest({ url: `${API_ENDPOINTS.MASTER_ID.VISITS}/${visit.id}/actions` })
      .then((r) => setRows(r?.data || []))
      .catch((err) => { toast.error(err?.message || "Could not load the changes"); setRows([]); });
  }, [visit.id]);

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[80vh] overflow-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{visit.masterName} inside {visit.userName}&apos;s account</DialogTitle>
        </DialogHeader>
        {rows === null ? <p className="text-sm">Loading…</p> : !rows.length ? (
          <p className="text-sm">Nothing was changed during this visit.</p>
        ) : (
          <table className="w-full text-left text-[13px]">
            <thead><tr className="border-b"><th className="p-1.5">Time</th><th className="p-1.5">What</th><th className="p-1.5">Record</th><th className="p-1.5">Result</th></tr></thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id} className="border-b align-top">
                  <td className="whitespace-nowrap p-1.5">{formatCreatedOn(parseCreatedAt(a.at))}</td>
                  <td className="break-all p-1.5">{a.method} {a.path}</td>
                  <td className="p-1.5">{a.recordId || "-"}</td>
                  <td className="p-1.5">{result(a)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </DialogContent>
    </Dialog>
  );
}
