import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CornerDownRight,
  FolderInput,
  GripVertical,
  MessageSquare,
  Pencil,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { Button, ClientBadge, ClientSelect, EstimatePicker, InlineEdit, ProgressBar, StatusBadge, inputClass, taskColor } from './ui.jsx';
import { CommentBox } from './CommentBox.jsx';
import { isBlankComment, toPlainText } from '../utils/richText.js';
import { JiraChip, JiraDomainHint, JiraKeyInput } from './Jira.jsx';
import { parseIssueKey } from '../utils/jira.js';
import { useSortable } from '../hooks/useSortable.js';
import { INTERRUPTIONS } from '../types/index.js';
import { formatClock, formatMinutes, formatTimeOfDay, parseDuration } from '../utils/time.js';
import { subtaskTitle, subtaskTotals, taskElapsed, taskEstimate, trackedSubtaskTotals } from '../utils/sessions.js';

/** On the narrowest phones the main button shows only its icon, so every control fits. */
const NARROW_LABEL = 'max-[379px]:sr-only';

/** A task row. Collapsed by default; expand for subtasks, comments and sessions. */
export function TaskCard({ task, now, actions, hasActive, clients, settings, onManageClients, onOpenSettings, dragHandle, dragging, focused }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(null); // 'reset' | 'delete' | null
  const [renaming, setRenaming] = useState(false);
  const elapsed = taskElapsed(task, now);
  const estimate = taskEstimate(task);
  const doneCount = task.subtasks.filter((s) => s.done).length;
  const isActive = task.status === 'active';
  const isCompleted = task.status === 'completed';
  const isInterruption = task.kind === 'interruption';
  const client = clients.find((c) => c.id === task.clientId);
  const color = taskColor(task, clients);
  const current = task.subtasks.find((s) => s.id === task.currentSubtaskId);
  const hasComments = !isBlankComment(task.notes) || task.subtasks.some((s) => !isBlankComment(s.notes));
  const sessionCount = task.logs.length + (isActive ? 1 : 0);

  useEffect(() => {
    if (focused) setOpen(true);
  }, [focused]);

  useEffect(() => {
    if (!confirm) return;
    const id = setTimeout(() => setConfirm(null), 3000);
    return () => clearTimeout(id);
  }, [confirm]);

  return (
    <div
      className={`rounded-xl border border-l-4 bg-white shadow-sm transition-shadow dark:bg-slate-900 ${
        dragging ? 'relative z-10 opacity-90 shadow-lg ring-2 ring-emerald-400 dark:ring-emerald-600' : ''
      } ${focused ? 'ring-2 ring-sky-400 dark:ring-sky-600' : ''} ${
        isActive ? 'border-emerald-200 shadow-emerald-100 ring-1 ring-emerald-200 dark:border-emerald-900 dark:shadow-none dark:ring-emerald-900' : 'border-slate-200 dark:border-slate-800'
      }`}
      style={{ borderLeftColor: color }}
    >
      {/* Phone: title on its own row, then timer + controls. sm+: one row. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3 sm:px-4">
        <div className="group/title flex min-w-0 basis-full items-start gap-1 sm:flex-1 sm:basis-0 sm:items-center">
          <DragHandle handle={dragHandle} label="Drag to reorder tasks" />
          {renaming ? (
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Pencil className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <InlineEdit
                value={task.title}
                onSave={(title) => {
                  actions.renameTask(task.id, title);
                  setRenaming(false);
                }}
                onCancel={() => setRenaming(false)}
                aria-label="Task name"
                className="font-semibold"
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setOpen(!open)}
              className="flex min-w-0 items-start gap-2 text-left sm:items-center"
              aria-expanded={open}
            >
              {open ? (
                <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 sm:mt-0" />
              ) : (
                <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 sm:mt-0" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span
                    className={`line-clamp-2 min-w-0 break-words font-semibold sm:line-clamp-1 ${isCompleted ? 'text-slate-500 line-through decoration-slate-300' : ''}`}
                  >
                    {task.title}
                  </span>
                  <StatusBadge status={task.onHold && !isCompleted ? 'onhold' : task.status} />
                  <ClientBadge client={client} />
                  {isInterruption && (
                    <span className="rounded-full px-2 py-0.5 text-xs font-medium text-white" style={{ backgroundColor: color }}>
                      {INTERRUPTIONS[task.interruptType]?.label}
                    </span>
                  )}
                  {hasComments && <MessageSquare className="h-3.5 w-3.5 text-amber-500" aria-label="Has comments" />}
                </div>
                <div className="mt-0.5 text-xs text-slate-500 sm:truncate dark:text-slate-400">
                  {task.category}
                  {task.subtasks.length > 0 && ` · ${doneCount}/${task.subtasks.length} subtasks`}
                  {estimate > 0 && ` · est ${formatMinutes(estimate)}`}
                  {` · ${sessionCount} session${sessionCount === 1 ? '' : 's'}`}
                </div>
                {task.stakeholder && (
                  <div className="mt-0.5 flex min-w-0 items-center gap-1 text-xs text-slate-500 dark:text-slate-400" title={`Stakeholder: ${task.stakeholder}`}>
                    <UserRound className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="sr-only">Stakeholder:</span>
                    <span className="truncate">{task.stakeholder}</span>
                  </div>
                )}
                {current && !isCompleted && (
                  <div className={`mt-0.5 flex min-w-0 items-center gap-1 text-xs ${isActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`}>
                    <CornerDownRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="shrink-0">{isActive ? 'Tracking' : 'Last on'}:</span>
                    <span className="truncate font-medium">{current.title}</span>
                  </div>
                )}
              </div>
            </button>
          )}
          {!renaming && (
            <button
              type="button"
              onClick={() => setRenaming(true)}
              className={`shrink-0 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus-visible:opacity-100 pointer-coarse:opacity-100 dark:hover:bg-slate-800 dark:hover:text-slate-200 ${
                open ? 'opacity-100' : 'opacity-0 group-hover/title:opacity-100'
              }`}
              aria-label="Rename task"
              title="Rename task"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex w-full items-center justify-between gap-2 sm:contents">
        <div className="sm:text-right">
          <div className={`tabular font-mono text-base font-semibold sm:text-lg ${isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-300'}`}>
            {formatClock(elapsed)}
          </div>
          {estimate > 0 && <ProgressBar value={elapsed} max={estimate * 60_000} className="mt-1 w-20 sm:w-28" />}
        </div>

        <div className="flex items-center gap-0.5 sm:gap-1.5">
          {isCompleted ? (
            !isInterruption && (
              <Button size="sm" icon={RotateCw} onClick={() => actions.reopen(task.id)} title="Reopen">
                <span className={NARROW_LABEL}>Reopen</span>
              </Button>
            )
          ) : isActive ? (
            <Button size="sm" variant="amber" icon={Pause} onClick={() => actions.pause(task.id)} title={isInterruption ? 'End' : 'Pause'}>
              <span className={NARROW_LABEL}>{isInterruption ? 'End' : 'Pause'}</span>
            </Button>
          ) : (
            <Button size="sm" variant="primary" icon={hasActive ? ArrowRightLeft : Play} onClick={() => actions.start(task.id)} title={hasActive ? 'Switch' : task.status === 'paused' ? 'Resume' : 'Start'}>
              <span className={NARROW_LABEL}>{hasActive ? 'Switch' : task.status === 'paused' ? 'Resume' : 'Start'}</span>
            </Button>
          )}
          {!isCompleted && !isInterruption && (
            <Button
              size="icon"
              variant="ghost"
              icon={task.onHold ? ArchiveRestore : Archive}
              onClick={() => (task.onHold ? actions.unhold(task.id) : actions.hold(task.id))}
              aria-label={task.onHold ? 'Take off hold' : 'Put on hold'}
              title={task.onHold ? 'Take off hold: back to Open' : 'Put on hold: park it in the backlog (stops its timer)'}
            />
          )}
          {!isCompleted && (
            <Button size="icon" variant="ghost" icon={CheckCircle2} onClick={() => actions.complete(task.id)} aria-label="Mark complete" title="Mark complete" />
          )}
          <Button
            size="icon"
            variant={confirm === 'reset' ? 'amber' : 'ghost'}
            icon={RotateCcw}
            onClick={() => (confirm === 'reset' ? (actions.reset(task.id), setConfirm(null)) : setConfirm('reset'))}
            aria-label="Reset timer"
            title={confirm === 'reset' ? 'Click again to clear all tracked time' : 'Reset timer'}
            disabled={elapsed === 0 && task.status === 'idle'}
          />
          <Button
            size="icon"
            variant={confirm === 'delete' ? 'danger' : 'ghost'}
            icon={Trash2}
            className={confirm === 'delete' ? 'bg-rose-50 dark:bg-rose-950/50' : ''}
            onClick={() => (confirm === 'delete' ? actions.deleteTask(task.id) : setConfirm('delete'))}
            aria-label="Delete task"
            title={confirm === 'delete' ? 'Click again to delete' : 'Delete task'}
          />
        </div>
        </div>
        {!isInterruption && task.jira && (
          <div className="basis-full pl-5">
            <JiraChip issueKey={task.jira} label="Jira" domain={settings?.jiraDomain} />
          </div>
        )}
        {confirm && (
          <div className="basis-full text-right text-xs text-slate-500">
            {confirm === 'reset' ? 'Click reset again to clear all tracked time for this task.' : 'Click delete again to remove this task and its logs.'}
          </div>
        )}
      </div>

      {open && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 border-t border-slate-100 p-3 sm:p-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] dark:border-slate-800">
          <SubtaskList task={task} now={now} actions={actions} client={client} allowTimeEdits={settings?.allowTimeEdits ?? true} jiraDomain={settings?.jiraDomain} />
          <div className="min-w-0 space-y-4">
            {!isInterruption && (
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Client</h4>
                <ClientSelect clients={clients} value={task.clientId} onChange={(clientId) => actions.updateTask(task.id, { clientId })} onManage={onManageClients} />
              </div>
            )}
            {!isInterruption && (
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Stakeholder</h4>
                <StakeholderInput value={task.stakeholder ?? ''} onSave={(stakeholder) => actions.updateTask(task.id, { stakeholder })} />
              </div>
            )}
            {!isInterruption && (
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Jira</h4>
                <div className="space-y-2">
                  <JiraKeyInput label="Task" value={task.jira ?? ''} domain={settings?.jiraDomain} onSave={(jira) => actions.updateTask(task.id, { jira })} />
                  {!settings?.jiraDomain && <JiraDomainHint onOpenSettings={onOpenSettings} />}
                  {task.subtasks.length > 0 && <p className="text-xs text-slate-400">Each subtask can have its own key too: use its pencil.</p>}
                </div>
              </div>
            )}
            {(task.subtasks.length === 0 || !isBlankComment(task.notes)) && (
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{task.subtasks.length ? 'General comment' : 'Comment'}</h4>
                <CommentBox
                  value={task.notes}
                  onSave={(notes) => actions.setNotes(task.id, notes)}
                  context={{ task: task.title, client: client?.name }}
                  placeholder="Blockers, decisions, links… e.g. Waiting on data warehouse access"
                />
              </div>
            )}
            <SessionList task={task} now={now} onRemove={(startTime) => actions.removeLog(task.id, startTime)} />
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Checklist where each subtask carries its own tracked time and one comment.
 * Clicking a subtask's name puts the timer on it (starting or switching the task).
 */
function SubtaskList({ task, now, actions, client, allowTimeEdits, jiraDomain }) {
  const [title, setTitle] = useState('');
  const [estimate, setEstimate] = useState(30);
  const [commentOpen, setCommentOpen] = useState(null);
  const [renamingId, setRenamingId] = useState(null);
  const totals = subtaskTotals(task, now);
  const tracked = trackedSubtaskTotals(task, now);
  const known = new Set(task.subtasks.map((s) => s.id));
  let unassigned = 0;
  for (const [id, ms] of totals) if (!known.has(id)) unassigned += ms;
  const isActive = task.status === 'active';
  const canTrack = task.status !== 'completed';
  const sortable = useSortable(
    task.subtasks.map((s) => s.id),
    (ids) => actions.reorderSubtasks(task.id, ids),
  );
  const canDrag = task.subtasks.length > 1;

  /** Add the typed subtask; with `start` the timer goes onto it right away. */
  const add = (start = false) => {
    if (!title.trim()) return;
    actions.addSubtask(task.id, title.trim(), Math.max(0, Math.round(Number(estimate) || 0)), start && canTrack);
    setTitle('');
  };
  const addKeys = (e) => {
    if (e.key === 'Enter' && e.shiftKey) {
      e.preventDefault();
      add(canTrack);
    }
  };

  return (
    <div>
      <h4 className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
        Subtasks
        {task.subtasks.length > 0 && canTrack && <span className="font-normal normal-case tracking-normal text-slate-400">Click a subtask to track time on it</span>}
      </h4>
      {task.subtasks.length === 0 && <p className="mb-2 text-sm text-slate-400">No subtasks. Add one below to break this task down and track time per step.</p>}
      <ul className="space-y-1">
        {sortable.arrange(task.subtasks).map((s) => {
          const isCurrent = task.currentSubtaskId === s.id;
          const tracking = isCurrent && isActive;
          const spent = totals.get(s.id) ?? 0;
          const over = s.estimate > 0 && spent > s.estimate * 60_000;
          const showComment = commentOpen === s.id;
          return (
            <li
              key={s.id}
              ref={sortable.register(s.id)}
              className={`rounded-md ${tracking ? 'bg-emerald-50 ring-1 ring-emerald-200 dark:bg-emerald-500/10 dark:ring-emerald-900' : ''} ${
                sortable.draggingId === s.id ? 'relative z-10 bg-white shadow-md ring-2 ring-emerald-400 dark:bg-slate-800 dark:ring-emerald-600' : ''
              }`}
            >
              <div className="group flex items-center gap-1.5 px-0.5 py-1 sm:gap-2">
                {canDrag && <DragHandle handle={sortable.handleProps(s.id)} label="Drag to reorder subtasks" />}
                <input
                  type="checkbox"
                  checked={s.done}
                  onChange={() => actions.toggleSubtask(task.id, s.id)}
                  className="h-4 w-4 shrink-0 rounded border-slate-300 accent-emerald-600"
                  aria-label={`Mark “${s.title}” ${s.done ? 'not done' : 'done'}`}
                />
                {renamingId === s.id ? (
                  <SubtaskEditForm
                    subtask={s}
                    spent={spent}
                    onReset={() => {
                      actions.resetSubtask(task.id, s.id);
                      setRenamingId(null);
                    }}
                    onSave={(patch) => {
                      actions.editSubtask(task.id, s.id, patch);
                      setRenamingId(null);
                    }}
                    onCancel={() => setRenamingId(null)}
                  />
                ) : (
                  <button
                    type="button"
                    disabled={!canTrack}
                    onClick={() => actions.start(task.id, s.id)}
                    className={`flex min-w-0 flex-1 items-center gap-2 rounded text-left text-sm ${canTrack ? 'hover:text-emerald-700 dark:hover:text-emerald-400' : 'cursor-default'} ${
                      s.done ? 'text-slate-400 line-through' : ''
                    }`}
                    title={tracking ? 'Timer is on this subtask' : canTrack ? 'Track time on this subtask' : undefined}
                  >
                    {tracking ? (
                      <span className="relative flex h-2 w-2 shrink-0">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                      </span>
                    ) : isCurrent && canTrack ? (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500" title="Last tracked subtask" />
                    ) : (
                      <Play className="h-3 w-3 shrink-0 text-slate-300 opacity-0 group-hover:opacity-100 dark:text-slate-600" aria-hidden="true" />
                    )}
                    <span className="line-clamp-2 break-words sm:line-clamp-1">{s.title}</span>
                  </button>
                )}
                {renamingId !== s.id && (
                  <>
                    <SubtaskTime
                      subtask={s}
                      spent={spent}
                      tracked={tracked.get(s.id) ?? 0}
                      tracking={tracking}
                      over={over}
                      editable={allowTimeEdits && s.done}
                      onSave={(ms) => actions.setSubtaskTime(task.id, s.id, ms)}
                    />
                    <button
                      type="button"
                      onClick={() => setRenamingId(s.id)}
                      className="rounded p-0.5 text-slate-400 opacity-0 group-hover:opacity-100 hover:text-slate-600 focus-visible:opacity-100 pointer-coarse:opacity-100 dark:hover:text-slate-200"
                      aria-label="Edit subtask"
                      title="Edit name, estimate and Jira key, or reset its time"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCommentOpen(showComment ? null : s.id)}
                      className={`rounded p-0.5 ${!isBlankComment(s.notes) ? 'text-amber-500' : 'text-slate-300 hover:text-slate-500 dark:text-slate-600'}`}
                      aria-label={!isBlankComment(s.notes) ? 'Edit comment' : 'Add comment'}
                      title={!isBlankComment(s.notes) ? 'Edit comment' : 'Add comment'}
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => actions.removeSubtask(task.id, s.id)}
                      className="invisible rounded p-0.5 text-slate-400 hover:text-rose-500 group-hover:visible pointer-coarse:visible"
                      aria-label="Remove subtask"
                      title="Remove subtask. Its tracked time stays as “Not on a subtask”."
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>
              {s.jira && renamingId !== s.id && (
                <div className="px-1.5 pb-1 pl-11">
                  <JiraChip issueKey={s.jira} domain={jiraDomain} />
                </div>
              )}
              {showComment ? (
                <div className="px-1.5 pb-2 pl-7">
                  <CommentBox
                    value={s.notes ?? ''}
                    onSave={(notes) => actions.setSubtaskNotes(task.id, s.id, notes)}
                    context={{ task: task.title, subtask: s.title, client: client?.name }}
                    placeholder={`Comment on “${s.title}”…`}
                    autoFocus
                  />
                </div>
              ) : (
                !isBlankComment(s.notes) && (
                  <button
                    type="button"
                    onClick={() => setCommentOpen(s.id)}
                    className="block w-full truncate px-1.5 pb-1 pl-7 text-left text-xs text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                  >
                    {toPlainText(s.notes).trim().split('\n').slice(-1)[0]}
                  </button>
                )
              )}
            </li>
          );
        })}
        {unassigned > 0 && task.kind !== 'interruption' && (
          <UnassignedRow
            ms={unassigned}
            onRemove={() => actions.removeUnassigned(task.id)}
            onMakeSubtask={(title) => actions.unassignedToSubtask(task.id, title)}
          />
        )}
      </ul>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          add(false);
        }}
        className="mt-2 flex flex-wrap items-center gap-2"
      >
        <input
          className={`${inputClass} min-w-0 flex-1 basis-48 py-1.5`}
          placeholder={canTrack ? 'Add subtask… (Shift+Enter to add and start)' : 'Add subtask…'}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={addKeys}
          aria-label="New subtask name"
        />
        <div className="flex flex-1 items-center justify-end gap-2 sm:flex-none">
          <EstimatePicker value={estimate} onChange={setEstimate} onKeyDown={addKeys} className="mr-auto sm:mr-0" />
          <Button type="submit" size="icon" variant="secondary" icon={Plus} aria-label="Add subtask" title="Add subtask (Enter)" disabled={!title.trim()} />
          {canTrack && (
            <Button
              size="icon"
              variant="primary"
              icon={Play}
              onClick={() => add(true)}
              disabled={!title.trim()}
              aria-label="Add subtask and start its timer"
              title="Add and start the timer on it (Shift+Enter)"
            />
          )}
        </div>
      </form>
    </div>
  );
}

/**
 * Time tracked on the task but not on any subtask (or on a removed one). It
 * can become a new subtask, or be deleted (two clicks, like deleting a task).
 */
function UnassignedRow({ ms, onRemove, onMakeSubtask }) {
  const [naming, setNaming] = useState(false);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (!confirm) return;
    const id = setTimeout(() => setConfirm(false), 3000);
    return () => clearTimeout(id);
  }, [confirm]);

  return (
    <li className="px-1.5 py-1 pl-7 text-xs text-slate-500 dark:text-slate-400">
      <div className="flex items-center gap-2">
        {naming ? (
          <InlineEdit
            value=""
            placeholder="Name the new subtask, then press Enter"
            onSave={(title) => {
              onMakeSubtask(title);
              setNaming(false);
            }}
            onCancel={() => setNaming(false)}
            aria-label="New subtask name"
            className="min-w-0 flex-1 px-2 text-sm"
          />
        ) : (
          <span className="min-w-0 flex-1 truncate">Not on a subtask</span>
        )}
        <span className="tabular shrink-0 font-mono">{formatClock(ms)}</span>
        {!naming && (
          <>
            <button
              type="button"
              onClick={() => setNaming(true)}
              className="inline-flex shrink-0 items-center gap-1 rounded px-1 py-0.5 font-medium text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/10"
              title="Move this time into a new subtask"
            >
              <FolderInput className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Make subtask</span>
              <span className="sm:hidden">Subtask</span>
            </button>
            <button
              type="button"
              onClick={() => (confirm ? (onRemove(), setConfirm(false)) : setConfirm(true))}
              className={`shrink-0 rounded p-0.5 ${confirm ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400' : 'text-slate-400 hover:text-rose-500'}`}
              aria-label="Remove time not on a subtask"
              title={confirm ? 'Click again to delete this time' : 'Remove this time'}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </>
        )}
      </div>
      {confirm && <div className="mt-0.5 text-right text-rose-600 dark:text-rose-400">Click again to delete {formatClock(ms)} from this task.</div>}
    </li>
  );
}

/**
 * Grip used to drag a task or subtask (mouse, touch or arrow keys). Shows a
 * pin instead of a grip when the running task is held at the top.
 */
function DragHandle({ handle, label, className = '' }) {
  if (!handle) return <span className={`w-4 shrink-0 ${className}`} aria-hidden="true" />;
  return (
    <button
      type="button"
      {...handle}
      className={`flex h-6 w-4 shrink-0 cursor-grab items-center justify-center rounded text-slate-300 hover:text-slate-500 active:cursor-grabbing dark:text-slate-600 dark:hover:text-slate-400 ${className}`}
      aria-label={`${label} (or use the up and down arrow keys)`}
      title={label}
    >
      <GripVertical className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}

/**
 * The task's latest sessions, newest first (all of them on request). Each row
 * has a delete button (two clicks); deleting the running one restarts it now.
 */
function SessionList({ task, now, onRemove }) {
  const [showAll, setShowAll] = useState(false);
  const [confirm, setConfirm] = useState(null); // startTime waiting for the second click

  useEffect(() => {
    if (confirm == null) return;
    const id = setTimeout(() => setConfirm(null), 3000);
    return () => clearTimeout(id);
  }, [confirm]);

  const all = [...task.logs].reverse();
  const sessions = showAll ? all : all.slice(0, 5);
  if (!task.activeStart && all.length === 0) return null;
  const current = subtaskTitle(task, task.currentSubtaskId);

  const remove = (startTime) => {
    if (confirm !== startTime) return setConfirm(startTime);
    setConfirm(null);
    onRemove(startTime);
  };

  return (
    <div>
      <h4 className="mb-2 flex items-baseline justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
        Recent sessions
        {all.length > 5 && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="font-medium normal-case tracking-normal text-emerald-600 hover:underline dark:text-emerald-400"
          >
            {showAll ? 'Show latest 5' : `Show all ${all.length}`}
          </button>
        )}
      </h4>
      <ul className="space-y-0.5 text-xs text-slate-600 dark:text-slate-400">
        {task.activeStart && (
          <SessionRow
            className="font-medium text-emerald-600 dark:text-emerald-400"
            label={
              <>
                {formatTimeOfDay(task.activeStart)} – now{current && ` · ${current}`}
              </>
            }
            ms={now - task.activeStart}
            confirming={confirm === task.activeStart}
            onRemove={() => remove(task.activeStart)}
            removeLabel="Discard the running session's time so far (the timer keeps going from now)"
          />
        )}
        {sessions.map((l) => {
          const st = subtaskTitle(task, l.subtaskId);
          return (
            <SessionRow
              key={l.startTime}
              label={
                <>
                  {new Date(l.startTime).toLocaleDateString([], { month: 'short', day: 'numeric' })} · {formatTimeOfDay(l.startTime)} – {formatTimeOfDay(l.endTime)}
                  {st && ` · ${st}`}
                </>
              }
              ms={l.duration}
              confirming={confirm === l.startTime}
              onRemove={() => remove(l.startTime)}
              removeLabel="Delete this session"
            />
          );
        })}
      </ul>
    </div>
  );
}

function SessionRow({ label, ms, confirming, onRemove, removeLabel, className = '' }) {
  return (
    <li className={`group/session flex items-center justify-between gap-2 rounded px-1 -mx-1 ${confirming ? 'bg-rose-50 dark:bg-rose-950/40' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'} ${className}`}>
      <span className="min-w-0 sm:truncate">{label}</span>
      <span className="flex shrink-0 items-center gap-1">
        {confirming && <span className="font-medium text-rose-600 dark:text-rose-400">Delete?</span>}
        <span className="tabular font-mono">{formatClock(ms)}</span>
        <button
          type="button"
          onClick={onRemove}
          className={`rounded p-0.5 ${
            confirming
              ? 'text-rose-600 dark:text-rose-400'
              : 'text-slate-400 opacity-0 group-hover/session:opacity-100 hover:text-rose-500 focus-visible:opacity-100 pointer-coarse:opacity-100'
          }`}
          aria-label={confirming ? 'Click again to delete' : removeLabel}
          title={confirming ? 'Click again to delete' : removeLabel}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </span>
    </li>
  );
}

/**
 * A subtask's time against its estimate. On a completed subtask (when the
 * setting allows it) clicking the time lets you type the real total.
 */
function SubtaskTime({ subtask, spent, tracked, tracking, over, editable, onSave }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [invalid, setInvalid] = useState(false);
  const cancelled = useRef(false);
  const edited = subtask.done && subtask.timeOverride != null;

  useEffect(() => {
    if (!editable) setEditing(false);
  }, [editable]);

  const begin = () => {
    setDraft(formatClock(spent));
    setInvalid(false);
    cancelled.current = false;
    setEditing(true);
  };
  const commit = () => {
    if (cancelled.current) return;
    const ms = parseDuration(draft);
    if (ms == null) {
      setInvalid(true);
      return;
    }
    // Typing back the timer's own value just clears the edit.
    onSave(Math.round(ms / 1000) === Math.round(tracked / 1000) ? null : ms);
    setEditing(false);
  };

  if (editing) {
    return (
      <form
        className="flex shrink-0 items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          commit();
        }}
      >
        <input
          autoFocus
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setInvalid(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              cancelled.current = true;
              setEditing(false);
            }
          }}
          onBlur={commit}
          aria-label={`Total time for ${subtask.title}`}
          title="e.g. 1:30, 90 (minutes), 1h 30m"
          className={`${inputClass} h-6 w-24 px-1.5 py-0 font-mono text-xs ${invalid ? 'ring-rose-500 focus:ring-rose-500' : ''}`}
        />
        {edited && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              cancelled.current = true;
              onSave(null);
              setEditing(false);
            }}
            className="text-[11px] font-medium text-slate-500 hover:underline"
            title={`Back to the tracked ${formatClock(tracked)}`}
          >
            Reset
          </button>
        )}
      </form>
    );
  }

  const label = (
    <>
      {spent > 0 ? formatClock(spent) : '–'}
      {edited && <span className="font-sans text-amber-600 dark:text-amber-400">*</span>}
      <span className="font-sans font-normal text-slate-400"> / {formatMinutes(subtask.estimate)}</span>
    </>
  );
  const tone = tracking
    ? 'font-semibold text-emerald-700 dark:text-emerald-400'
    : over
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-slate-500 dark:text-slate-400';
  const title = edited
    ? `Edited to ${formatClock(spent)} (timer tracked ${formatClock(tracked)})`
    : `Tracked ${formatClock(spent)}${subtask.estimate ? ` of ${formatMinutes(subtask.estimate)} estimated` : ''}`;

  if (!editable) {
    return (
      <span className={`tabular shrink-0 font-mono text-xs ${tone}`} title={title}>
        {label}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={begin}
      className={`tabular group/time inline-flex shrink-0 items-center gap-1 rounded px-1 font-mono text-xs hover:bg-slate-100 dark:hover:bg-slate-800 ${tone}`}
      title={`${title}. Click to edit.`}
    >
      {label}
      <Pencil className="h-3 w-3 text-slate-400 opacity-0 group-hover/time:opacity-100" aria-hidden="true" />
    </button>
  );
}

/**
 * Edit a subtask's name, estimate and Jira key in place. Enter or clicking outside
 * saves; Escape cancels. A blank name keeps the old one. Reset (two clicks)
 * puts the subtask back to new: no tracked time, not done.
 */
function SubtaskEditForm({ subtask, spent = 0, onSave, onCancel, onReset }) {
  const [title, setTitle] = useState(subtask.title);
  const [estimate, setEstimate] = useState(String(subtask.estimate ?? 0));
  const [jira, setJira] = useState(subtask.jira ?? '');
  const [confirmReset, setConfirmReset] = useState(false);
  const done = useRef(false);
  const canReset = onReset && (spent > 0 || subtask.done || subtask.timeOverride != null);

  useEffect(() => {
    if (!confirmReset) return;
    const id = setTimeout(() => setConfirmReset(false), 3000);
    return () => clearTimeout(id);
  }, [confirmReset]);
  const finish = (save) => {
    if (done.current) return;
    done.current = true;
    const name = title.trim() || subtask.title;
    const minutes = Math.max(0, Math.round(Number(estimate) || 0));
    // Something that isn't a Jira key keeps the old key.
    const key = jira.trim() ? parseIssueKey(jira) || (subtask.jira ?? '') : '';
    if (save && (name !== subtask.title || minutes !== subtask.estimate || key !== (subtask.jira ?? ''))) onSave({ title: name, estimate: minutes, jira: key });
    else onCancel();
  };
  const keys = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      finish(true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      finish(false);
    }
  };
  return (
    <div
      className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) finish(true);
      }}
    >
      <input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onFocus={(e) => e.target.select()}
        onKeyDown={keys}
        aria-label="Subtask name"
        className={`${inputClass} min-w-0 flex-1 basis-40 px-2 py-1 text-sm`}
      />
      <EstimatePicker value={estimate} onChange={(v) => setEstimate(String(v))} onKeyDown={keys} />
      <input
        value={jira}
        onChange={(e) => setJira(e.target.value)}
        onKeyDown={keys}
        placeholder="Jira key"
        aria-label="Jira key"
        className={`${inputClass} w-28! px-2 py-1 font-mono text-sm uppercase placeholder:font-sans placeholder:normal-case`}
      />
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => finish(true)}
        className="shrink-0 rounded p-1 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/10"
        aria-label="Save"
        title="Save (Enter)"
      >
        <Check className="h-4 w-4" />
      </button>
      {canReset && (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            if (!confirmReset) return setConfirmReset(true);
            done.current = true;
            onReset();
          }}
          className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-1 text-xs font-medium ${
            confirmReset
              ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400'
              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
          }`}
          aria-label={confirmReset ? `Click again to delete ${formatClock(spent)} from this subtask` : 'Reset subtask'}
          title={confirmReset ? 'Click again to confirm' : 'Back to new: deletes its tracked time and unchecks it (the estimate stays)'}
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          {confirmReset ? `Delete ${formatClock(spent)}?` : 'Reset'}
        </button>
      )}
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => finish(false)}
        className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
        aria-label="Cancel"
        title="Cancel (Esc)"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

/** Free-text stakeholder name; saves on Enter or when the field loses focus; Escape undoes the edit. */
function StakeholderInput({ value, onSave }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const save = () => {
    const next = draft.trim();
    if (next !== value) onSave(next);
    setDraft(next);
  };
  return (
    <input
      className={inputClass}
      value={draft}
      aria-label="Stakeholder"
      placeholder="Who is this for? e.g. Maria Lopez, Finance"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') setDraft(value);
      }}
    />
  );
}
