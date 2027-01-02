"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/apiClient";
import { API_ENDPOINTS } from "@/config/api.config";
import { writeStyledFile } from "@/lib/excel/styledWorkbook";
import { Modal, MatchScore, call, inputCls, labelCls } from "./shared";
import { eduText, vacancyOption, VacancyToggle } from "./CandidateFormModal";

const BULK_URL = `${API_ENDPOINTS.HR.RECRUITMENT.CANDIDATES_CREATE}/bulk`; // POST { rows, job_opening_id, dry_run }
const MAX_ROWS = 1000;
const MAX_CVS = 50;
const READ_TOGETHER = 2; // CVs read at the same time

// header in the file → field; aliases are compared without spaces and signs
const COLUMNS = [
  { key: "name", header: "Name", example: "EXAMPLE Ravi Kumar", alias: ["candidatename", "fullname", "candidate"] },
  { key: "mobile", header: "Mobile", example: "9876543210", alias: ["mobileno", "phone", "phoneno", "contact", "contactno", "mobilenumber", "phonenumber", "contactnumber"] },
  { key: "email", header: "Email", example: "ravi@example.com", alias: ["emailid", "mail", "mailid", "emailaddress"] },
  { key: "designation", header: "Designation", example: "Site Engineer", alias: ["post", "position", "role", "appliedfor", "postappliedfor"] },
  { key: "total_experience", header: "Experience", example: "5 yrs", alias: ["totalexperience", "exp", "yearsofexperience"] },
  { key: "current_company", header: "Current Company", example: "ABC Infra", alias: ["company", "presentcompany", "organisation", "organization"] },
  { key: "current_designation", header: "Current Designation", example: "Junior Engineer", alias: ["presentdesignation"] },
  { key: "current_location", header: "Location", example: "Kolkata", alias: ["currentlocation", "place", "city", "address"] },
  { key: "skills", header: "Skills", example: "AutoCAD, Surveying", alias: ["skill", "keyskills"] },
  { key: "education", header: "Education", example: "B.Tech Civil, 2018", alias: ["qualification"] },
  { key: "current_ctc", header: "Current CTC", example: "4.5 LPA", alias: ["currentsalary", "ctc", "presentsalary"] },
  { key: "expected_ctc", header: "Expected CTC", example: "6 LPA", alias: ["expectedsalary"] },
  { key: "notice_period", header: "Notice Period", example: "30 days", alias: ["notice"] },
  { key: "source", header: "Source", example: "Naukri", alias: ["cvsource"] },
  { key: "applied_date", header: "Received On", example: "15-03-2024", alias: ["appliedon", "date", "applieddate", "receiveddate", "cvdate"] },
  { key: "notes", header: "Notes", example: "", alias: ["remarks", "remark", "note", "comments"] },
];
const norm = (s) => String(s ?? "").toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z]/g, "");
const fieldOf = (h) => COLUMNS.find((c) => norm(c.header) === norm(h) || c.alias.includes(norm(h)))?.key;

async function downloadTemplate(sources) {
  const XLSX = await import("xlsx");
  const ws = XLSX.utils.aoa_to_sheet([COLUMNS.map((c) => c.header), COLUMNS.map((c) => c.example)]);
  ws["!cols"] = COLUMNS.map((c) => ({ wch: Math.max(13, c.header.length + 4, c.example.length + 2) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Candidates");
  const help = XLSX.utils.aoa_to_sheet([
    ["Column", "What to enter"],
    ["Name", "Required. Everything else may stay blank."],
    ["Mobile / Email", "Give at least one: repeats are found by them, and a CV uploaded later goes to the right person."],
    ["Designation", "The post the person is suited for."],
    ["Source", `One of: ${sources.join(", ")}`],
    ["Received On", "DD-MM-YYYY. Blank = today."],
    ["Example row", "A name that starts with EXAMPLE is ignored."],
    ["CV", "Not needed here. Add it later from the candidate, or many together with Bulk Upload, CV files."],
    ["Limit", `${MAX_ROWS} rows in one file.`],
  ]);
  help["!cols"] = [{ wch: 18 }, { wch: 100 }];
  XLSX.utils.book_append_sheet(wb, help, "Instructions");
  await writeStyledFile(XLSX, wb, "Candidate_Upload_Template.xlsx");
}

async function parseSheet(file) {
  if (!/\.(xlsx|xls|csv)$/i.test(file.name)) throw new Error("Choose an Excel (.xlsx, .xls) or CSV file");
  if (file.size > 10 * 1024 * 1024) throw new Error("The file is larger than 10 MB");
  const XLSX = await import("xlsx");
  let wb;
  try {
    wb = /\.csv$/i.test(file.name)
      ? XLSX.read((await file.text()).replace(/^\uFEFF/, ""), { type: "string", raw: true })
      : XLSX.read(await file.arrayBuffer(), { type: "array" });
  } catch {
    throw new Error("This file could not be opened as Excel. Save it again from Excel and retry.");
  }
  const sheet = wb.SheetNames.find((n) => norm(n) === "candidates") || wb.SheetNames[0];
  const aoa = XLSX.utils.sheet_to_json(wb.Sheets[sheet], { header: 1, raw: true, defval: "", blankrows: true });
  const at = aoa.slice(0, 10).findIndex((r) => r.some((h) => fieldOf(h) === "name"));
  if (at < 0) throw new Error('No "Name" column found. Use the template.');
  const col = {};
  aoa[at].forEach((h, i) => { const k = fieldOf(h); if (k && col[k] === undefined) col[k] = i; });
  const pad = (n) => String(n).padStart(2, "0");
  const cell = (k, v) => {
    if (k === "applied_date" && typeof v === "number") {
      const d = XLSX.SSF.parse_date_code(v);
      return d?.y ? `${pad(d.d)}-${pad(d.m)}-${d.y}` : String(v);
    }
    return String(v ?? "").trim();
  };
  const rows = aoa.slice(at + 1)
    .map((r, i) => ({ rowNo: at + i + 2, ...Object.fromEntries(COLUMNS.map((c) => [c.key, col[c.key] === undefined ? "" : cell(c.key, r[col[c.key]])])) }))
    .filter((r) => COLUMNS.some((c) => r[c.key]) && !/^example\b/i.test(r.name));
  if (!rows.length) throw new Error("No candidates found under the header row");
  if (rows.length > MAX_ROWS) throw new Error(`The file has ${rows.length} rows. Upload at most ${MAX_ROWS} at a time.`);
  return rows;
}

const RESULT = {
  ok: ["Will be added", "text-[#2f6b1f]"],
  attach: ["", "font-semibold text-[#144664]"],
  duplicate: ["Skipped", "text-[#7a5b00]"],
  error: ["To correct", "text-[#9c2b27]"],
};
const EDITABLE = [["name", "Name", 170], ["mobile", "Mobile", 125], ["email", "Email", 185], ["designation", "Designation", 150]];

/**
 * Many candidates at once, into the candidate database or one vacancy: an Excel list without
 * CVs, or many CV files. Every row is checked by the API before anything is saved.
 */
export default function CandidateBulkModal({ jobs, meta, defaultJobId, onClose, onDone }) {
  const [mode, setMode] = useState("excel");
  const [inVacancy, setInVacancy] = useState(!!defaultJobId);
  const [jobChoice, setJobChoice] = useState(defaultJobId ? String(defaultJobId) : "");
  const [rows, setRows] = useState([]);
  const [results, setResults] = useState({});   // rowNo → { result, message }
  const [fileName, setFileName] = useState("");
  const [reading, setReading] = useState(null); // { done, total }
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef(null);
  const checkNo = useRef(0);
  const closed = useRef(false);
  const edited = useRef(false);

  const jobId = inVacancy ? jobChoice : "";
  const waiting = inVacancy && !jobChoice;
  const busy = !!reading || checking || saving;
  const isCv = mode === "cv";

  const payload = (list, job) => list.map(({ cv, cvJob, file_name, ...r }) => ({
    ...r,
    // the fit belongs to the vacancy chosen while the CV was read
    ...(cv ? { cv: { method: cv.method, fields: cvJob === job ? cv.fields : { ...cv.fields, match_score: null, match_notes: "" } } } : {}),
  }));

  const check = async (list, job = jobId, wait = waiting) => {
    const no = ++checkNo.current; // only the latest answer counts
    edited.current = false;
    if (!list.length || wait) { setResults({}); setChecking(false); return; }
    setChecking(true);
    const r = await call({ url: BULK_URL, method: "POST", data: { rows: payload(list, job), job_opening_id: job ? Number(job) : null, dry_run: true } });
    if (no !== checkNo.current || closed.current) return;
    setResults(Object.fromEntries((r?.data?.rows || []).map((x) => [x.rowNo, x])));
    setChecking(false);
  };

  const reset = () => { checkNo.current++; setRows([]); setResults({}); setFileName(""); setChecking(false); };

  const pickSheet = async (file) => {
    if (!file) return;
    reset();
    try {
      const list = await parseSheet(file);
      setFileName(file.name);
      setRows(list);
      await check(list);
    } catch (e) {
      toast.error(e?.message || "The file could not be read");
    }
  };

  const pickCvs = async (files) => {
    const list = [...(files || [])];
    if (!list.length) return;
    if (rows.length + list.length > MAX_CVS) return toast.error(`Upload at most ${MAX_CVS} CVs at a time`);
    const big = list.filter((f) => f.size > 10 * 1024 * 1024);
    if (big.length) toast.error(`Larger than 10 MB, left out: ${big.map((f) => f.name).join(", ")}`);
    const queue = list.filter((f) => f.size <= 10 * 1024 * 1024);
    if (!queue.length) return;
    const first = Math.max(0, ...rows.map((r) => r.rowNo)) + 1;
    const read = [];
    const failed = [];
    let next = 0;
    let done = 0;
    setReading({ done: 0, total: queue.length });
    const worker = async () => {
      while (next < queue.length && !closed.current) {
        const n = next++;
        const file = queue[n];
        const fd = new FormData();
        fd.append("file", file);
        if (jobId) fd.append("job_opening_id", jobId);
        let d = null;
        let why = "the file could not be stored"; // without a stored file there is no CV to keep
        try {
          d = (await apiRequest({ url: API_ENDPOINTS.HR.RECRUITMENT.PARSE_CV, method: "POST", data: fd }))?.data;
        } catch (e) {
          why = e?.message || "not read";
        }
        if (!d?.resume_url) failed.push(`${file.name}: ${why}`);
        else {
          const f = d.fields || {};
          read.push({
            rowNo: first + n, file_name: file.name, resume_url: d.resume_url, cv: { method: d.method, fields: f }, cvJob: jobId,
            name: f.name || "", mobile: f.mobile || "", email: f.email || "", designation: f.current_designation || "",
            total_experience: f.total_experience || "", current_company: f.current_company || "", current_designation: f.current_designation || "",
            current_location: f.current_location || "", skills: (f.skills || []).join(", "), education: eduText(f.education),
            current_ctc: f.current_ctc || "", expected_ctc: f.expected_ctc || "", notice_period: f.notice_period || "",
          });
        }
        done += 1;
        if (!closed.current) setReading({ done, total: queue.length });
      }
    };
    await Promise.all(Array.from({ length: READ_TOGETHER }, worker));
    if (closed.current) return;
    setReading(null);
    if (failed.length) toast.error(`${failed.length} CV${failed.length === 1 ? "" : "s"} left out. ${failed.slice(0, 5).join(" ")}${failed.length > 5 ? " …" : ""}`, { duration: 12000 });
    const all = [...rows, ...read.sort((a, b) => a.rowNo - b.rowNo)];
    setRows(all);
    await check(all);
  };

  const edit = (rowNo, k, v) => { edited.current = true; setRows((l) => l.map((r) => (r.rowNo === rowNo ? { ...r, [k]: v } : r))); };
  const change = (list) => { setRows(list); check(list); };

  const count = (k) => rows.filter((r) => results[r.rowNo]?.result === k).length;
  const good = count("ok") + count("attach");

  const save = async () => {
    if (waiting) return toast.error("Select the vacancy, or switch to Candidate database");
    if (edited.current) return check(rows);
    setSaving(true);
    const r = await call({ url: BULK_URL, method: "POST", data: { rows: payload(rows, jobId), job_opening_id: jobId ? Number(jobId) : null } });
    setSaving(false);
    if (!r?.data) return;
    toast.success(r.message);
    const saved = new Set(r.data.rows.filter((x) => ["ok", "attach"].includes(x.result)).map((x) => x.rowNo));
    const left = rows.filter((x) => !saved.has(x.rowNo));
    onDone?.({ jobId, close: !left.length });
    if (left.length) change(left); // what was skipped or wrong stays on screen
  };

  const close = () => { closed.current = true; onClose(); };
  const switchMode = (m) => { if (m !== mode) { reset(); setMode(m); } };
  const pick = (files) => (isCv ? pickCvs(files) : pickSheet(files?.[0]));
  const problems = rows.filter((r) => ["error", "duplicate"].includes(results[r.rowNo]?.result));
  const shown = isCv ? rows : [...problems, ...rows.filter((r) => !problems.includes(r))].slice(0, Math.max(200, problems.length));
  const th = "border border-[#b5b5b5] px-1.5 py-1 text-left text-[12px] font-semibold";
  const td = "border border-[#b5b5b5] px-1 py-0.5 align-middle";

  return (
    <Modal
      title="Bulk Upload Candidates"
      subtitle="Upload a list now and add the CVs later, or drop many CVs together. Nothing is saved until you press Add."
      onClose={close}
      width="max-w-6xl"
      keepOpen
      footer={
        <>
          {rows.length > 0 && (
            <span className="mr-auto self-center text-[12px]">
              <b className="text-[#2f6b1f]">{count("ok")}</b> to add
              {isCv && <>, <b className="text-[#144664]">{count("attach")}</b> CVs for people already listed</>}
              , <b className="text-[#7a5b00]">{count("duplicate")}</b> skipped, <b className="text-[#9c2b27]">{count("error")}</b> to correct
            </span>
          )}
          <button onClick={close} className="px-4 py-2 text-sm rounded-sm border border-[#8f8f8f] bg-white text-black hover:bg-gray-50">Close</button>
          <button data-shortcut="submit" disabled={busy || !good} onClick={save} className="px-4 py-2 text-sm rounded-sm bg-[#7fc3d4] border border-[#4d8ea3] text-black hover:bg-[#6bb3c6] disabled:opacity-60">
            {saving ? "Saving…" : checking ? "Checking…" : `Add ${good}`}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <span className={labelCls}>What to upload</span>
            <div className="flex" role="radiogroup" aria-label="What to upload">
              {[["excel", "Excel list (no CV)"], ["cv", "CV files"]].map(([m, label]) => (
                <button key={m} type="button" role="radio" aria-checked={mode === m} disabled={busy} onClick={() => switchMode(m)}
                  className={`h-[30px] px-3 border text-[13px] text-black disabled:opacity-60 ${mode === m ? "bg-[#7fc3d4] border-[#4d8ea3] font-semibold" : "bg-[#f2f2f2] border-[#b5b5b5] hover:bg-white"}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <fieldset disabled={busy} className="flex flex-wrap items-end gap-3">
            <div>
              <span className={labelCls}>Add them to</span>
              <VacancyToggle inVacancy={inVacancy} onChange={(v) => { setInVacancy(v); check(rows, v ? jobChoice : "", v && !jobChoice); }} />
            </div>
            {inVacancy && (
              <div className="w-64">
                <label className={labelCls}>Vacancy *</label>
                <select value={jobChoice} onChange={(e) => { setJobChoice(e.target.value); check(rows, e.target.value, !e.target.value); }} className={inputCls}>
                  <option value="">Select vacancy…</option>
                  {jobs.filter((j) => !["Closed", "Draft"].includes(j.status)).map((j) => <option key={j.id} value={j.id}>{vacancyOption(j)}</option>)}
                </select>
              </div>
            )}
          </fieldset>
          {!isCv && <button type="button" onClick={() => downloadTemplate(meta?.sources || [])} className="h-[30px] px-3 text-[13px] rounded-sm border border-[#8f8f8f] bg-white text-black hover:bg-gray-50">Download Template</button>}
        </div>

        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); if (!busy) pick(e.dataTransfer.files); }}
          onClick={() => !busy && fileRef.current?.click()}
          className={`rounded-sm border-2 border-dashed p-3 text-center text-sm cursor-pointer ${dragOver ? "border-[#4d8ea3] bg-[#eef5fb]" : "border-[#8f8f8f] hover:bg-[#f7f7f7]"}`}
        >
          <input key={mode} ref={fileRef} type="file" multiple={isCv} accept={isCv ? ".pdf,.docx,.txt,.jpg,.jpeg,.png,.webp" : ".xlsx,.xls,.csv"} className="hidden"
            onChange={(e) => { pick([...e.target.files]); e.target.value = ""; }} />
          {reading ? (
            <span className="text-[#144664]">Reading CVs: {reading.done} of {reading.total}. Keep this window open.</span>
          ) : (
            <>
              <p className="font-medium text-gray-700">{isCv ? (rows.length ? "Drop more CVs here or click to choose" : "Drop the CVs here or click to choose many") : fileName ? `${fileName}: click to choose another file` : "Drop the Excel file here or click to choose"}</p>
              <p className="text-xs text-gray-500 mt-0.5">{isCv ? `PDF, DOCX, TXT or photos, up to ${MAX_CVS} at a time, 10 MB each. A CV of somebody listed without one is added to them.` : `Excel or CSV, up to ${MAX_ROWS} rows. Only Name is required.`}</p>
            </>
          )}
        </div>

        {waiting && rows.length > 0 && <p className="text-xs border-l-4 border-[#d9a441] bg-[#fdf6e3] px-2 py-1">Select the vacancy to check the rows.</p>}

        {rows.length > 0 && (
          <div className="overflow-auto max-h-[46vh]">
            <table className="w-full border-collapse text-[12px]">
              <thead className="bg-[#d9d9d9] sticky top-0 z-[1]">
                <tr>
                  <th className={`${th} w-[40px]`}>{isCv ? "No" : "Row"}</th>
                  {EDITABLE.map(([k, label, w]) => <th key={k} className={th} style={{ minWidth: w }}>{label}</th>)}
                  <th className={th}>Experience</th>
                  {isCv && <th className={th}>CV</th>}
                  <th className={th} style={{ minWidth: 200 }}>Result</th>
                  <th className={`${th} w-[30px]`} aria-label="Remove" />
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const x = results[r.rowNo];
                  const [label, cls] = RESULT[x?.result] || ["", ""];
                  return (
                    <tr key={r.rowNo}>
                      <td className={`${td} text-right`}>{r.rowNo}</td>
                      {EDITABLE.map(([k, name]) => (
                        <td key={k} className={td}>
                          <input aria-label={`${name}, row ${r.rowNo}`} value={r[k]} disabled={saving} onChange={(e) => edit(r.rowNo, k, e.target.value)}
                            onBlur={() => edited.current && check(rows)} className="w-full px-1 py-0.5 border border-transparent hover:border-[#b5b5b5] focus:border-[#3b6ea5] bg-transparent outline-none" />
                        </td>
                      ))}
                      <td className={td}>{r.total_experience || "-"}</td>
                      {isCv && (
                        <td className={td}>
                          <a href={r.resume_url} target="_blank" rel="noopener noreferrer" title={r.file_name} className="text-[#1f5f8b] underline block max-w-[130px] truncate">{r.file_name}</a>
                          <MatchScore score={r.cvJob === jobId ? r.cv.fields.match_score : null} />
                        </td>
                      )}
                      <td className={`${td} ${cls}`}>
                        <span className="font-semibold">{label}</span>{x?.message ? <span>{label ? ": " : ""}{x.message}</span> : null}
                        {(x?.result === "duplicate" || r.allow_duplicate) && (
                          <label className="flex items-center gap-1 text-black">
                            <input type="checkbox" className="!w-4 shrink-0" disabled={busy} checked={!!r.allow_duplicate} onChange={(e) => change(rows.map((q) => (q.rowNo === r.rowNo ? { ...q, allow_duplicate: e.target.checked } : q)))} />
                            Add anyway
                          </label>
                        )}
                      </td>
                      <td className={`${td} text-center`}>
                        <button type="button" disabled={busy} title="Remove this row" aria-label={`Remove row ${r.rowNo}`} onClick={() => change(rows.filter((q) => q.rowNo !== r.rowNo))} className="text-gray-600 hover:text-[#9c2b27]">✕</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {shown.length < rows.length && <p className="text-[12px] text-gray-600 mt-1">Showing {shown.length} of {rows.length} rows, the ones to look at first. All good rows are added.</p>}
          </div>
        )}
      </div>
    </Modal>
  );
}
