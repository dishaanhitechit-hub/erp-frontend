"use client";

// One person's tasks in tabs: yesterday, today, tomorrow, the rest, and a month calendar with the chosen day's tasks;
// below them the week's workload. DashboardWorks is the short form on the Dashboard.
// userId = someone below me (read only view for a superior); empty = me.

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import StepTabs from "@/components/common/StepTabs";
import { Btn, GridTable, Section } from "@/components/hr/common/HrKit";
import { getCookie } from "@/lib/cookies";
import { addDays, addMonths, dateText, daysFrom, periodOf } from "@/lib/misCalendar";
import { misTaskApi, otherTasks, TASKS_CHANGED, tasksOfDay, fmtDate } from "@/lib/misTasks";
import TaskTable from "./TaskTable";

const hours = (min) => `${Math.floor(min / 60)}h${min % 60 ? ` ${Math.round(min % 60)}m` : ""}`;
const count = (n) => `${n} task${n === 1 ? "" : "s"}`;
const dayName = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-IN", { weekday: "short" });

const dayTitle = (iso) => `${dayName(iso)}, ${fmtDate(iso)}`;

/** Heading lines of one day's table: already scheduled first, then the new ones. */
const dayGroups = ({ scheduled, added }, addedLabel) => [
  { key: "scheduled", label: "Already scheduled", rows: scheduled },
  { key: "added", label: addedLabel, rows: added },
];

/** Load on mount and whenever a task changes; only the answer to the latest question counts. */
function useTasks(ask, problem) {
  const [got, setGot] = useState({});                 // { ask, data } of the last good answer
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    const load = () => ask().then((r) => { if (alive) { setGot({ ask, data: r?.data }); setError(""); } })
      .catch((e) => alive && setError(e?.message || problem));
    load();
    window.addEventListener(TASKS_CHANGED, load);
    return () => { alive = false; window.removeEventListener(TASKS_CHANGED, load); };
  }, [ask, problem]);
  return { data: got.data, fresh: got.ask === ask, error };
}
const me = () => Number(getCookie("userId")) || null;
const word = (w) => <span className="max-sm:hidden"> {w}</span>;      // on a phone the days show only figures, in the same colours
const Loading = () => <div className="py-16 flex justify-center gap-2 text-sm text-gray-500"><Loader2 size={16} className="animate-spin" /> Loading…</div>;

function Week({ days, today, onOpen }) {
  return (
    <Section title="Workload, next 7 days" bodyClass="">
      <GridTable rowKey="date" rows={days.map((d) => ({ ...d, _rowClass: d.date === today ? "bg-[#f2f8fb]" : "" }))} columns={[
        { key: "date", header: "Day", width: 130, render: (d) => <span className={d.date === today ? "font-semibold" : ""}>{dayName(d.date)} {fmtDate(d.date).slice(0, 5)}</span> },
        { key: "minutes", header: "Planned", width: 220, render: (d) => {
          const over = d.minutes > d.capacity;
          return !d.capacity && !d.minutes ? <span className="text-gray-500">Day off</span> : (
            <div className="flex items-center gap-2">
              <div className="h-2.5 w-24 border border-[#8f8f8f] bg-white" aria-hidden><div className={`h-full ${over ? "bg-[#e06666]" : "bg-[#7fc3d4]"}`} style={{ width: `${d.capacity ? Math.min(100, (d.minutes * 100) / d.capacity) : 100}%` }} /></div>
              <span className={`tabular-nums whitespace-nowrap ${over ? "text-red-700 font-semibold" : ""}`}>{hours(d.minutes)} of {hours(d.capacity)}</span>
            </div>
          );
        } },
        { key: "items", header: "Work", render: (d) => (d.items.length ? (
          <div className="flex flex-wrap gap-x-4">
            {d.items.map((i, n) => (
              <button key={n} type="button" disabled={!i.taskId} onClick={() => onOpen(i.taskId)} className="text-left enabled:hover:underline">
                {i.fixed && <b className="tabular-nums font-semibold">{i.from} to {i.to} </b>}{i.title}
              </button>
            ))}
          </div>) : <span className="text-gray-500">Free</span>) },
      ]} />
      <p className="px-2 py-1 text-[12px] text-gray-600">Counts tasks with a start time or estimated hours.</p>
    </Section>
  );
}

/** The three day tabs with their tasks, and what is in none of them. */
function byDay(rows, today) {
  const days = [["yesterday", "Yesterday", addDays(today, -1), "Added or assigned that day", "No tasks yesterday"],
    ["today", "Today", today, "Newly added or assigned today", "Nothing for today"],
    ["tomorrow", "Tomorrow", addDays(today, 1), "Newly added or assigned today", "Nothing for tomorrow yet"]]
    .map(([value, label, day, added, empty]) => {
      const tasks = tasksOfDay(rows, day, today);
      return { value, label, day, empty, groups: dayGroups(tasks, added), all: [...tasks.scheduled, ...tasks.added] };
    });
  return { days, other: otherTasks(rows, today, days.flatMap((d) => d.all)) };
}

/** A month with the number of tasks on each day; the chosen day's tasks are listed below it. */
function MonthAndDay({ userId, projectCode, today, match, table }) {
  const [date, setDate] = useState(today);
  const [from, to] = periodOf("month", date);
  const ask = useCallback(() => misTaskApi.myDays({ userId, projectCode, from, to }), [userId, projectCode, from, to]);
  const { data, fresh, error } = useTasks(ask, "Could not load the calendar");
  const rows = (fresh && data?.rows.filter(match)) || [];
  const weeks = [];
  for (let d = from; d <= to; d = addDays(d, 7)) weeks.push(daysFrom(d, 7));
  const chosen = tasksOfDay(rows, date, today);
  const arrow = "h-[30px] w-8 border border-[#8f8f8f] bg-white flex items-center justify-center hover:bg-gray-50";
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border border-[#b5b5b5] bg-[#f2f2f2] px-2 py-1.5">
        <Btn kind="plain" onClick={() => setDate(today)}>Today</Btn>
        <span className="inline-flex">
          <button type="button" aria-label="Month before" onClick={() => setDate(addMonths(date, -1))} className={arrow}><ChevronLeft size={16} /></button>
          <button type="button" aria-label="Month after" onClick={() => setDate(addMonths(date, 1))} className={`${arrow} -ml-px`}><ChevronRight size={16} /></button>
        </span>
        <b className="text-[15px]" aria-live="polite">{dateText(date, { month: "long", year: "numeric" })}</b>
        <input type="date" aria-label="Go to date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="h-[30px] border border-[#8f8f8f] rounded-sm px-2 text-sm bg-white" />
        {!fresh && !error && <Loader2 size={16} className="animate-spin text-gray-500" aria-label="Loading" />}
        <span className="ml-auto text-[12px] text-gray-700">Click a day to see its tasks</span>
      </div>
      {error && <p className="py-3 text-center text-sm text-red-700">{error}</p>}
      <div className="border border-[#b5b5b5] bg-white">
        <div className="grid grid-cols-7 bg-[#d9d9d9] text-[13px] font-semibold">
          {weeks[0].map((d) => <div key={d} className="px-2 py-1 border-r border-[#b5b5b5] last:border-r-0">{dayName(d)}</div>)}
        </div>
        {weeks.map((days) => (
          <div key={days[0]} className="grid grid-cols-7 border-t border-[#b5b5b5]">
            {days.map((d) => {
              const { scheduled, added } = tasksOfDay(rows, d, today);
              const all = [...scheduled, ...added], late = all.filter((t) => t.isOverdue).length, done = all.filter((t) => t.status === "Done").length;
              return (
                <button key={d} type="button" aria-pressed={d === date} onClick={() => setDate(d)}
                  aria-label={`${dateText(d, { day: "numeric", month: "long" })}: ${count(all.length)}${late ? `, ${late} overdue` : ""}`}
                  className={`min-h-[62px] px-1.5 py-1 text-left align-top text-[12px] leading-[15px] flex flex-col gap-0.5 border-r border-[#d0d0d0] last:border-r-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-700 ${
                    d === date ? "bg-[#cfe8ef]" : "hover:bg-[#f2f8fb]"}`}>
                  <span className={`min-w-[22px] px-1 w-fit text-center ${d === today ? "bg-[#7c3aed] text-white font-bold rounded-sm" : d.slice(0, 7) === date.slice(0, 7) ? "font-semibold" : "text-gray-500"}`}>{Number(d.slice(8))}</span>
                  {all.length > 0 && <span className="font-semibold">{all.length}{word(all.length === 1 ? "task" : "tasks")}</span>}
                  {late > 0 && <span className="text-red-700">{late}{word("overdue")}</span>}
                  {done > 0 && <span className="text-[#006100]">{done}{word("finished")}</span>}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <Section title={date === today ? "Today's Tasks" : `Tasks of ${fmtDate(date)}`} bodyClass=""
        right={<span className="text-[13px]">{dayTitle(date)} · {fresh ? count(chosen.scheduled.length + chosen.added.length) : "…"}</span>}>
        <TaskTable key={date} {...table} empty={fresh ? "No tasks on this day" : error || "Loading…"}
          groups={dayGroups(chosen, date < today ? "Added or assigned that day" : "Newly added or assigned today")} />
      </Section>
    </>
  );
}

export default function MyTaskDashboard({ userId = null, projectCode = "", openId, onOpenTask, onBack }) {
  const [view, setView] = useState("today");
  const [search, setSearch] = useState("");
  const ask = useCallback(() => misTaskApi.myDashboard({ userId, projectCode }), [userId, projectCode]);
  const { data, error } = useTasks(ask, "Could not load the tasks");

  if (error && !data) return <div className="py-10 text-center text-sm text-red-700">{error}{onBack && <div className="mt-2"><Btn kind="plain" onClick={onBack}>Back</Btn></div>}</div>;
  if (!data) return <Loading />;
  const { person, counts, lists, today } = data;
  const q = search.trim().toLowerCase();
  const match = (r) => !q || `${r.title} ${r.taskCode || ""} ${r.projectName || ""} ${r.projectCode || ""} ${r.assignedByName || ""}`.toLowerCase().includes(q);
  const table = { myId: me(), readOnly: !person.isMe, openId, onOpen: onOpenTask };
  const { days, other } = byDay(Object.values(lists).flat().filter(match), today);
  const day = days.find((d) => d.value === view);
  const tabs = [...days.map((d) => ({ value: d.value, label: d.label, count: d.all.length })),
    { value: "other", label: "Other Tasks", count: other.overdue.length + other.later.length + other.noDate.length },
    { value: "calendar", label: "Calendar View" }];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-[14px]">
        {onBack && <Btn kind="plain" size="sm" onClick={onBack}>Back to my people</Btn>}
        <b>{person.isMe ? "My tasks" : `${person.name}${person.empCode ? ` (${person.empCode})` : ""}`}</b>
        <span className="text-gray-600">{dayTitle(today)}</span>
        {counts.toAccept > 0 && <span className="px-2 border border-[#b38f2a] bg-[#fff2cc] text-[13px]">{counts.toAccept} new task{counts.toAccept > 1 ? "s" : ""} to accept</span>}
        {other.overdue.length > 0 && <button type="button" onClick={() => setView("other")} className="px-2 border border-[#d03b30] bg-[#fbdcd8] text-[13px] text-red-800 hover:underline">{other.overdue.length} overdue from earlier days</button>}
        <input data-shortcut="search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search task, site or person" aria-label="Search tasks"
          className="ml-auto h-[30px] w-64 border border-[#8f8f8f] rounded-sm px-2 text-sm bg-white outline-none focus:border-blue-700" />
      </div>
      <StepTabs label="Which tasks" value={view} onChange={setView} tabs={tabs} />
      {view === "calendar" && <MonthAndDay userId={userId} projectCode={projectCode} today={today} match={match} table={table} />}
      {day && (
        <Section title={`${day.label}'s Tasks`} bodyClass="" right={<span className="text-[13px]">{dayTitle(day.day)} · {count(day.all.length)}</span>}>
          <TaskTable key={view} {...table} empty={q ? "No task matches the search" : day.empty} groups={day.groups} />
        </Section>
      )}
      {view === "other" && (
        <Section title="Other Tasks" bodyClass="">
          <TaskTable key={view} {...table} empty={q ? "No task matches the search" : "No other tasks"} groups={[
            { key: "overdue", label: "Overdue from earlier days", rows: other.overdue, tone: "text-red-700" },
            { key: "later", label: "Coming later", rows: other.later },
            { key: "noDate", label: "No date", rows: other.noDate },
            { key: "finished", label: `Finished earlier, last ${data.completedDays} days`, rows: other.finished, folded: true },
          ]} />
        </Section>
      )}
      {view !== "calendar" && <Week days={data.workload} today={today} onOpen={onOpenTask} />}
    </div>
  );
}

/** Works (Tasks) on the Dashboard: today first (scheduled, then new), every other open task below, each once. */
export function DashboardWorks({ openId, onOpenTask }) {
  const ask = useCallback(() => misTaskApi.myDashboard(), []);
  const { data, error } = useTasks(ask, "Could not load your tasks");
  if (error && !data) return <p className="py-6 text-center text-sm text-red-700">{error}</p>;
  if (!data) return <Loading />;
  const { lists, today } = data, rows = Object.values(lists).flat();
  const now = tasksOfDay(rows, today, today), used = [...now.scheduled, ...now.added];
  const next = tasksOfDay(rows.filter((r) => !used.includes(r)), addDays(today, 1), today).scheduled;
  const other = otherTasks(rows, today, [...used, ...next]);
  return (
    <TaskTable myId={me()} openId={openId} onOpen={onOpenTask} groups={[
      { key: "scheduled", label: "Today: already scheduled", rows: now.scheduled, empty: "Nothing was scheduled for today" },
      { key: "added", label: "Today: newly added or assigned", rows: now.added },
      { key: "overdue", label: "Overdue", rows: other.overdue, limit: 5, tone: "text-red-700" },
      { key: "tomorrow", label: "Tomorrow", rows: next, limit: 5 },
      { key: "later", label: "Coming later", rows: other.later, limit: 10, folded: true },
      { key: "noDate", label: "No date", rows: other.noDate, limit: 10, folded: true },
    ]} />
  );
}
