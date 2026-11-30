import { Fragment, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowRightLeft, ArrowUp, CheckCircle2, ChevronDown, Circle, GripVertical, ListChecks, MessageSquare, Pause, Pencil, Play, RotateCcw, Search, Trash2, UserRound } from 'lucide-react';
import { ClientBadge, ClientSelect, EmptyState, EstimatePicker, ProgressBar, inputClass } from './ui.jsx';
import { JiraChip, JiraDomainHint, JiraKeyInput } from './Jira.jsx';
import { CommentBox } from './CommentBox.jsx';
import { isBlankComment, toPlainText } from '../utils/richText.js';
import { useSortable } from '../hooks/useSortable.js';
import { DEFAULT_SETTINGS, subtaskViewOrder } from '../utils/reducer.js';
import { subtaskTotals } from '../utils/sessions.js';
import { formatClock, formatMinutes } from '../utils/time.js';

const FILTERS = [
  { id: 'open', label: 'Open' },
  { id: 'hold', label: 'On hold' },
  { id: 'done', label: 'Done' },
  { id: 'all', label: 'All' },
];

const MATCHERS = {
  open: (r) => !r.done && !r.onHold,
  hold: (r) => !r.done && r.onHold,
  done: (r) => r.done,
  all: () => true,
};

const COLUMNS = [
  { id: 'order', label: 'My order', value: (r) => r.order },
  { id: 'subtask', label: 'Subtask', value: (r) => r.subtask.title.toLowerCase() },
  { id: 'task', label: 'Task', value: (r) => r.taskIndex * 1000 + r.subtaskIndex },
  { id: 'tracked', label: 'Tracked', value: (r) => r.spent, numeric: true },
  { id: 'estimate', label: 'Estimate', value: (r) => r.subtask.estimate, numeric: true },
  { id: 'progress', label: 'Progress', value: (r) => (r.subtask.estimate > 0 ? r.spent / (r.subtask.estimate * 60_000) : -1), numeric: true },
];

/**
 * Every subtask of every task in one table, with its task as a column. Click
 * a row's play button (or its name) to put the timer on that subtask; it
 * switches from whatever is running in one click, like the Tasks page. Rows
 * keep your own order (drag the grip); the pencil opens the subtask's details
 * (name, estimate, Jira key, comment).
 */
export function SubtasksView({ state, actions, now, onOpenTasks, onOpenTask, onOpenSettings, clientId = null }) {
  const [filter, setFilter] = useState('open');
  const [query, setQuery] = useState('');
  const [clientFilter, setClientFilter] = useState(null);
  const [sort, setSort] = useState({ id: 'order', dir: 1 });
  const client = clientId ?? clientFilter;
  const Heading = clientId ? 'h2' : 'h1';
  const [editing, setEditing] = useState(null); // subtask id with its details open
  const settings = { ...DEFAULT_SETTINGS, ...state.settings };
  const running = state.tasks.find((t) => t.status === 'active');

  const allRows = useMemo(() => {
    const position = new Map(subtaskViewOrder(state).map((id, i) => [id, i]));
    const rows = [];
    state.tasks.forEach((task, taskIndex) => {
      if (task.kind === 'interruption') return;
      if (clientId && task.clientId !== clientId) return;
      const totals = subtaskTotals(task, now);
      const client = state.clients.find((c) => c.id === task.clientId);
      task.subtasks.forEach((subtask, subtaskIndex) => {
        const isCurrent = task.currentSubtaskId === subtask.id;
        rows.push({
          key: `${task.id}:${subtask.id}`,
          task,
          subtask,
          client,
          taskIndex,
          subtaskIndex,
          order: position.get(subtask.id) ?? Infinity,
          spent: totals.get(subtask.id) ?? 0,
          tracking: isCurrent && task.status === 'active',
          last: isCurrent && task.status === 'paused',
          done: subtask.done || task.status === 'completed',
          onHold: !!task.onHold && task.status !== 'completed',
          canTrack: task.status !== 'completed',
        });
      });
    });
    return rows;
  }, [state, now, clientId]);

  const counts = Object.fromEntries(FILTERS.map((f) => [f.id, allRows.filter(MATCHERS[f.id]).length]));

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = (r) =>
      !q ||
      r.subtask.title.toLowerCase().includes(q) ||
      r.task.title.toLowerCase().includes(q) ||
      r.task.category.toLowerCase().includes(q) ||
      (r.client?.name.toLowerCase() ?? '').includes(q) ||
      r.task.stakeholder?.toLowerCase().includes(q) ||
      r.task.jira?.toLowerCase().includes(q) ||
      r.subtask.jira?.toLowerCase().includes(q) ||
      toPlainText(r.subtask.notes).toLowerCase().includes(q);
    const col = COLUMNS.find((c) => c.id === sort.id) ?? COLUMNS[0];
    return allRows
      .filter(MATCHERS[filter])
      .filter((r) => !client || r.task.clientId === client)
      .filter(matches)
      .sort((a, b) => {
        const va = col.value(a);
        const vb = col.value(b);
        return (va < vb ? -1 : va > vb ? 1 : 0) * sort.dir || a.order - b.order;
      });
  }, [allRows, filter, query, client, sort]);

  // Dragging works in your own order; sorted by a column, the grips hide.
  const manual = sort.id === 'order';
  const sortable = useSortable(
    rows.map((r) => r.subtask.id),
    actions.reorderSubtaskView,
  );
  const shown = manual ? sortable.arrange(rows.map((r) => ({ ...r, id: r.subtask.id }))) : rows;
  const canDrag = manual && rows.length > 1;
  const toggleEdit = (id) => setEditing((e) => (e === id ? null : id));

  const totals = rows.reduce((acc, r) => ({ spent: acc.spent + r.spent, estimate: acc.estimate + (Number(r.subtask.estimate) || 0) }), { spent: 0, estimate: 0 });
  const toggleSort = (id) =>
    setSort((s) => (id === 'order' ? { id, dir: 1 } : s.id === id ? { id, dir: -s.dir } : { id, dir: COLUMNS.find((c) => c.id === id)?.numeric ? -1 : 1 }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Heading className="mr-auto text-xl font-semibold">Subtasks</Heading>
        {!manual && (
          <button type="button" onClick={() => toggleSort('order')} className="text-xs font-medium text-emerald-600 hover:underline dark:text-emerald-400">
            Back to my order
          </button>
        )}
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input className={`${inputClass} w-56 pl-8`} placeholder="Search subtasks, tasks, Jira" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {!clientId && state.clients.length > 0 && (
          <div className="w-44">
            <ClientSelect clients={state.clients} value={clientFilter} onChange={setClientFilter} />
          </div>
        )}
        <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium ${filter === f.id ? 'bg-white shadow-sm dark:bg-slate-700' : 'text-slate-600 dark:text-slate-400'}`}
            >
              {f.label} <span className="text-slate-400">{counts[f.id]}</span>
            </button>
          ))}
        </div>
      </div>

      {allRows.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="No subtasks yet"
          action={
            <button type="button" onClick={onOpenTasks} className="text-sm font-medium text-emerald-600 hover:underline dark:text-emerald-400">
              Go to Tasks
            </button>
          }
        >
          Subtasks you add to your tasks show up here in one list, so you can see every step and jump the timer between them. Tasks made from a template already
          have subtasks.
        </EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState icon={Search} title="Nothing matches">
          {query || (clientFilter && !clientId)
            ? 'Try a different search or client.'
            : filter === 'done'
              ? 'No subtasks are done yet.'
              : filter === 'hold'
                ? 'No tasks are on hold.'
                : 'Every open subtask is done. Nice work.'}
        </EmptyState>
      ) : (
        <>
          {/* Phone: one card per subtask. */}
          <ul className="space-y-2 md:hidden">
            {shown.map((r) => (
              <li
                key={r.key}
                ref={sortable.register(r.subtask.id)}
                className={`rounded-xl border border-l-4 bg-white p-3 dark:bg-slate-900 ${
                  r.tracking ? 'border-emerald-200 ring-1 ring-emerald-200 dark:border-emerald-900 dark:ring-emerald-900' : 'border-slate-200 dark:border-slate-800'
                } ${sortable.draggingId === r.subtask.id ? 'relative z-10 shadow-lg ring-2 ring-emerald-400 dark:ring-emerald-600' : ''}`}
                style={{ borderLeftColor: r.client?.color ?? '#94a3b8' }}
              >
                <div className="flex items-start gap-2">
                  {canDrag && <Grip handle={sortable.handleProps(r.subtask.id)} className="mt-2" />}
                  <TrackButton row={r} running={running} actions={actions} />
                  <div className="min-w-0 flex-1">
                    <SubtaskName row={r} actions={actions} />
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <TaskLink row={r} onOpenTask={onOpenTask} className="min-w-0 break-words" />
                      <ClientBadge client={r.client} />
                      <Stakeholder name={r.task.stakeholder} />
                    </div>
                    <JiraCell row={r} domain={settings.jiraDomain} className="mt-1" />
                    <div className="mt-2 flex items-center gap-2">
                      <TimeCell row={r} />
                      <ProgressBar value={r.spent} max={r.subtask.estimate * 60_000} className="max-w-28 flex-1" />
                    </div>
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <DoneBox row={r} actions={actions} />
                    <EditButton row={r} open={editing === r.subtask.id} onClick={() => toggleEdit(r.subtask.id)} />
                    <DeleteButton row={r} actions={actions} />
                  </div>
                </div>
                {editing === r.subtask.id && (
                  <SubtaskDetails row={r} actions={actions} domain={settings.jiraDomain} onOpenSettings={onOpenSettings} className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800" />
                )}
              </li>
            ))}
          </ul>

          {/* Tablet and desktop: a table. */}
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-900/60">
                <tr>
                  {canDrag && (
                    <th className="w-6 py-2 pl-2 font-semibold">
                      <span className="sr-only">Order</span>
                    </th>
                  )}
                  <th className="w-12 px-3 py-2 font-semibold">
                    <span className="sr-only">Track</span>
                  </th>
                  <SortHeader id="subtask" sort={sort} onSort={toggleSort} />
                  <SortHeader id="task" sort={sort} onSort={toggleSort} />
                  <th className="px-3 py-2 font-semibold">Jira</th>
                  <SortHeader id="tracked" sort={sort} onSort={toggleSort} align="right" />
                  <SortHeader id="estimate" sort={sort} onSort={toggleSort} align="right" />
                  <SortHeader id="progress" sort={sort} onSort={toggleSort} />
                  <th className="w-14 px-3 py-2 text-center font-semibold">Done</th>
                  <th className="w-10 px-2 py-2">
                    <span className="sr-only">Edit</span>
                  </th>
                  <th className="w-10 py-2 pr-2">
                    <span className="sr-only">Delete</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {shown.map((r) => (
                  <Fragment key={r.key}>
                    <tr
                      ref={sortable.register(r.subtask.id)}
                      className={`${r.tracking ? 'bg-emerald-50/70 dark:bg-emerald-500/10' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'} ${
                        sortable.draggingId === r.subtask.id ? 'relative z-10 bg-white shadow-lg outline-2 outline-emerald-400 dark:bg-slate-800' : ''
                      }`}
                    >
                      {canDrag && (
                        <td className="py-2 pl-2">
                          <Grip handle={sortable.handleProps(r.subtask.id)} />
                        </td>
                      )}
                      <td className="px-3 py-2">
                        <TrackButton row={r} running={running} actions={actions} />
                      </td>
                      <td className="max-w-xs px-3 py-2">
                        <SubtaskName row={r} actions={actions} />
                      </td>
                      <td className="max-w-xs px-3 py-2">
                        <TaskLink row={r} onOpenTask={onOpenTask} className="block max-w-full truncate text-slate-700 dark:text-slate-300" />
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <ClientBadge client={r.client} />
                          <span className="truncate">{r.task.category}</span>
                          <Stakeholder name={r.task.stakeholder} />
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <JiraCell row={r} domain={settings.jiraDomain} className="flex-col items-start" />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <span className={`tabular font-mono text-xs ${r.tracking ? 'font-semibold text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'}`}>
                          {r.spent > 0 ? formatClock(r.spent) : '–'}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right text-xs text-slate-500 dark:text-slate-400">{r.subtask.estimate > 0 ? formatMinutes(r.subtask.estimate) : '–'}</td>
                      <td className="px-3 py-2">
                        <Progress row={r} />
                      </td>
                      <td className="px-3 py-2 text-center">
                        <DoneBox row={r} actions={actions} />
                      </td>
                      <td className="px-2 py-2 text-center">
                        <EditButton row={r} open={editing === r.subtask.id} onClick={() => toggleEdit(r.subtask.id)} />
                      </td>
                      <td className="py-2 pr-2 text-center">
                        <DeleteButton row={r} actions={actions} />
                      </td>
                    </tr>
                    {editing === r.subtask.id && (
                      <tr className="bg-slate-50/70 dark:bg-slate-900/60">
                        <td colSpan={canDrag ? 11 : 10} className="px-3 py-3">
                          <SubtaskDetails row={r} actions={actions} domain={settings.jiraDomain} onOpenSettings={onOpenSettings} className="md:grid-cols-2" />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
              <tfoot className="border-t border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <tr>
                  <td colSpan={canDrag ? 2 : 1} />
                  <td className="px-3 py-2 font-medium" colSpan={3}>
                    {rows.length} subtask{rows.length === 1 ? '' : 's'}
                  </td>
                  <td className="tabular px-3 py-2 text-right font-mono">{formatClock(totals.spent)}</td>
                  <td className="px-3 py-2 text-right">{formatMinutes(totals.estimate)}</td>
                  <td colSpan={4} />
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {manual ? 'Drag the grip to put subtasks in your own order. ' : ''}
            {settings.startedSubtaskOnTop ? 'Starting a subtask moves it to the top, so your recent work stays close. ' : ''}Tasks without subtasks aren’t listed here. Calls and breaks stay on the Tasks page.
          </p>
        </>
      )}
    </div>
  );
}

function SortHeader({ id, sort, onSort, align }) {
  const col = COLUMNS.find((c) => c.id === id);
  const active = sort.id === id;
  const Arrow = sort.dir > 0 ? ArrowUp : ArrowDown;
  return (
    <th className={`px-3 py-2 font-semibold ${align === 'right' ? 'text-right' : ''}`} aria-sort={active ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => onSort(id)} className={`inline-flex items-center gap-1 uppercase hover:text-slate-800 dark:hover:text-slate-200 ${active ? 'text-slate-800 dark:text-slate-200' : ''}`}>
        {col.label}
        {active && <Arrow className="h-3 w-3" aria-hidden="true" />}
      </button>
    </th>
  );
}

/** Start, switch to, or pause the timer on this subtask. */
function TrackButton({ row, running, actions }) {
  if (row.tracking) {
    return (
      <button
        type="button"
        onClick={() => actions.pause(row.task.id)}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-white hover:bg-amber-400"
        aria-label={`Pause ${row.subtask.title}`}
        title="Pause"
      >
        <Pause className="h-4 w-4" />
      </button>
    );
  }
  const Icon = running ? ArrowRightLeft : Play;
  return (
    <button
      type="button"
      disabled={!row.canTrack}
      onClick={() => actions.start(row.task.id, row.subtask.id)}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-emerald-600 ring-1 ring-inset ring-emerald-200 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:text-slate-300 disabled:ring-slate-200 dark:text-emerald-400 dark:ring-emerald-900 dark:hover:bg-emerald-500/10 dark:disabled:text-slate-600 dark:disabled:ring-slate-800"
      aria-label={`${running ? 'Switch to' : 'Start'} ${row.subtask.title}`}
      title={row.canTrack ? (running ? 'Switch the timer to this subtask' : 'Start the timer on this subtask') : 'Reopen the task to track time'}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}

function SubtaskName({ row, actions }) {
  const { subtask } = row;
  return (
    <button
      type="button"
      disabled={!row.canTrack || row.tracking}
      onClick={() => actions.start(row.task.id, subtask.id)}
      className={`flex max-w-full items-center gap-2 text-left font-medium enabled:hover:text-emerald-700 dark:enabled:hover:text-emerald-400 ${
        row.done ? 'text-slate-400 line-through' : 'text-slate-900 dark:text-slate-100'
      }`}
      title={row.tracking ? 'Timer is on this subtask' : row.canTrack ? 'Track time on this subtask' : undefined}
    >
      {row.tracking ? (
        <span className="relative flex h-2 w-2 shrink-0">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
        </span>
      ) : row.last ? (
        <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500" title="Last tracked subtask of a paused task" />
      ) : null}
      <span className="break-words">{subtask.title}</span>
      {!isBlankComment(subtask.notes) && <MessageSquare className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-label="Has a comment" />}
    </button>
  );
}

function TimeCell({ row }) {
  return (
    <span className={`tabular shrink-0 font-mono text-xs ${row.tracking ? 'font-semibold text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'}`}>
      {row.spent > 0 ? formatClock(row.spent) : '–'}
      <span className="font-sans font-normal text-slate-400"> / {row.subtask.estimate > 0 ? formatMinutes(row.subtask.estimate) : '–'}</span>
    </span>
  );
}

function Progress({ row }) {
  const est = row.subtask.estimate * 60_000;
  if (!est) return <span className="text-xs text-slate-400">No estimate</span>;
  const pct = Math.round((row.spent / est) * 100);
  return (
    <div className="flex items-center gap-2">
      <ProgressBar value={row.spent} max={est} className="w-24" />
      <span className={`tabular w-10 text-right text-xs ${pct > 100 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'}`}>{pct}%</span>
    </div>
  );
}

/** Same check-circle as "Mark complete" on the Tasks page; filled when done. */
function DoneBox({ row, actions }) {
  const done = row.subtask.done;
  const Icon = done ? CheckCircle2 : Circle;
  return (
    <button
      type="button"
      disabled={!row.canTrack}
      onClick={() => actions.toggleSubtask(row.task.id, row.subtask.id)}
      aria-pressed={done}
      className={`rounded p-1 disabled:cursor-not-allowed disabled:opacity-50 ${
        done ? 'text-emerald-600 hover:text-emerald-500 dark:text-emerald-400' : 'text-slate-400 hover:bg-slate-100 hover:text-emerald-600 dark:hover:bg-slate-800 dark:hover:text-emerald-400'
      }`}
      aria-label={`Mark “${row.subtask.title}” ${done ? 'not done' : 'done'}`}
      title={done ? 'Done. Click to reopen' : 'Mark done'}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}

/** Delete in two clicks, like tasks on the Tasks page. */
function DeleteButton({ row, actions }) {
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!confirm) return;
    const id = setTimeout(() => setConfirm(false), 3000);
    return () => clearTimeout(id);
  }, [confirm]);
  return (
    <button
      type="button"
      onClick={() => (confirm ? actions.removeSubtask(row.task.id, row.subtask.id) : setConfirm(true))}
      className={`rounded p-1 ${confirm ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400' : 'text-slate-400 hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800'}`}
      aria-label={confirm ? `Click again to delete “${row.subtask.title}”` : `Delete “${row.subtask.title}”`}
      title={confirm ? 'Click again to delete. Its tracked time stays on the task as "Not on a subtask".' : 'Delete subtask'}
    >
      <Trash2 className="h-4 w-4" />
    </button>
  );
}

/** The task's name: opens it on the Tasks page (without starting it). */
function TaskLink({ row, onOpenTask, className = '' }) {
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
      <button
        type="button"
        onClick={() => onOpenTask?.(row.task.id)}
        className={`text-left hover:text-sky-700 hover:underline dark:hover:text-sky-400 ${className}`}
        title={`Open “${row.task.title}” on the Tasks page`}
      >
        {row.task.title}
      </button>
      {row.onHold && <span className="shrink-0 rounded-full bg-sky-50 px-1.5 text-[11px] font-medium text-sky-700 dark:bg-sky-500/10 dark:text-sky-400">On hold</span>}
    </span>
  );
}

function Grip({ handle, className = '' }) {
  return (
    <button
      type="button"
      {...handle}
      className={`flex h-6 w-4 shrink-0 cursor-grab items-center justify-center rounded text-slate-300 hover:text-slate-500 active:cursor-grabbing dark:text-slate-600 dark:hover:text-slate-400 ${className}`}
      aria-label="Drag to reorder subtasks (or use the up and down arrow keys)"
      title="Drag to reorder"
    >
      <GripVertical className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}

/** The subtask's own Jira key, then its task's (labeled), when set. */
function JiraCell({ row, domain, className = '' }) {
  if (!row.subtask.jira && !row.task.jira) return null;
  return (
    <div className={`flex flex-wrap gap-1 ${className}`}>
      {row.subtask.jira && <JiraChip issueKey={row.subtask.jira} domain={domain} />}
      {row.task.jira && <JiraChip issueKey={row.task.jira} label="Task" domain={domain} />}
    </div>
  );
}

function EditButton({ row, open, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      className={`rounded p-1 ${open ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800'}`}
      aria-label={`Edit “${row.subtask.title}”`}
      title="Edit name, estimate, Jira key and comment"
    >
      {open ? <ChevronDown className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
    </button>
  );
}

/** Name, estimate, Jira key and comment of one subtask, saved as you go. */
function SubtaskDetails({ row, actions, domain, onOpenSettings, className = '' }) {
  const { task, subtask } = row;
  const [title, setTitle] = useState(subtask.title);
  const [estimate, setEstimate] = useState(String(subtask.estimate ?? 0));
  useEffect(() => setTitle(subtask.title), [subtask.title]);
  useEffect(() => setEstimate(String(subtask.estimate ?? 0)), [subtask.estimate]);

  const saveTitle = () => {
    const name = title.trim();
    if (!name) setTitle(subtask.title);
    else if (name !== subtask.title) actions.editSubtask(task.id, subtask.id, { title: name });
  };
  const saveEstimate = (value = estimate) => {
    const minutes = Math.max(0, Math.round(Number(value) || 0));
    setEstimate(String(minutes));
    if (minutes !== subtask.estimate) actions.editSubtask(task.id, subtask.id, { estimate: minutes });
  };
  const [confirmReset, setConfirmReset] = useState(false);
  useEffect(() => {
    if (!confirmReset) return;
    const id = setTimeout(() => setConfirmReset(false), 3000);
    return () => clearTimeout(id);
  }, [confirmReset]);
  const canReset = row.spent > 0 || subtask.done || subtask.timeOverride != null;
  const onEnter = (save) => (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      save();
    }
  };

  return (
    <div className={`grid gap-3 ${className}`}>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <label className="min-w-0 flex-1 basis-48">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Name</span>
            <input className={`${inputClass} py-1.5`} value={title} onChange={(e) => setTitle(e.target.value)} onBlur={saveTitle} onKeyDown={onEnter(saveTitle)} />
          </label>
          <div>
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Estimate</span>
            <div onBlur={() => saveEstimate()}>
              <EstimatePicker
                value={estimate}
                onChange={(v) => (typeof v === 'number' ? saveEstimate(v) : setEstimate(v))}
                onKeyDown={onEnter(() => saveEstimate())}
              />
            </div>
          </div>
        </div>
        {canReset && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!confirmReset) return setConfirmReset(true);
                setConfirmReset(false);
                actions.resetSubtask(task.id, subtask.id);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
                confirmReset
                  ? 'bg-rose-50 text-rose-600 ring-rose-200 dark:bg-rose-950/50 dark:text-rose-400 dark:ring-rose-900'
                  : 'text-slate-600 ring-slate-300 hover:bg-slate-50 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800'
              }`}
              title="Back to new: deletes its tracked time and unchecks it (the estimate stays)"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {confirmReset ? `Click again to delete ${formatClock(row.spent)}` : 'Reset subtask'}
            </button>
            {!confirmReset && <span className="text-xs text-slate-400">Deletes its tracked time so it's back to new.</span>}
          </div>
        )}
        <div>
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Jira</span>
          <JiraKeyInput label="Subtask Jira key" compact value={subtask.jira ?? ''} domain={domain} onSave={(jira) => actions.editSubtask(task.id, subtask.id, { jira })} />
          {!domain && (
            <div className="mt-1">
              <JiraDomainHint onOpenSettings={onOpenSettings} />
            </div>
          )}
        </div>
      </div>
      <div>
        <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Comment</span>
        <CommentBox
          value={subtask.notes ?? ''}
          onSave={(notes) => actions.setSubtaskNotes(task.id, subtask.id, notes)}
          context={{ task: task.title, subtask: subtask.title, client: row.client?.name }}
          placeholder={`Comment on “${subtask.title}”…`}
        />
      </div>
    </div>
  );
}

function Stakeholder({ name }) {
  if (!name) return null;
  return (
    <span className="inline-flex min-w-0 items-center gap-1" title={`Stakeholder: ${name}`}>
      <UserRound className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span className="sr-only">Stakeholder:</span>
      <span className="truncate">{name}</span>
    </span>
  );
}
