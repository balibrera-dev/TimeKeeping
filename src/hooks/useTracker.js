import { useEffect, useMemo, useReducer, useRef } from 'react';
import { reducer, sanitizeState } from '../utils/reducer.js';
import { STORAGE_KEY, loadState, saveState } from '../utils/storage.js';
import { uid } from '../utils/id.js';

/**
 * App state: templates, tasks, timers and logs. Persists every change to
 * localStorage and picks up changes made in another tab of the app.
 */
export function useTracker() {
  const [state, dispatch] = useReducer(reducer, undefined, loadState);
  const fromOtherTab = useRef(false);

  useEffect(() => {
    if (fromOtherTab.current) {
      fromOtherTab.current = false;
      return;
    }
    saveState(state);
  }, [state]);

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        const next = sanitizeState(JSON.parse(e.newValue));
        if (next) {
          fromOtherTab.current = true;
          dispatch({ type: 'HYDRATE', state: next });
        }
      } catch {
        /* ignore malformed writes */
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const actions = useMemo(() => {
    const now = () => Date.now();
    return {
      saveClient: (client) => dispatch({ type: 'CLIENT_SAVE', client, now: now() }),
      deleteClient: (id) => dispatch({ type: 'CLIENT_DELETE', id }),
      saveTemplate: (template) => dispatch({ type: 'TEMPLATE_SAVE', template, now: now() }),
      deleteTemplate: (id) => dispatch({ type: 'TEMPLATE_DELETE', id }),
      /** Creates a task (not started unless `startNow`) and returns its id. */
      createTask: (input) => {
        const id = uid();
        dispatch({ type: 'TASK_CREATE', ...input, id, now: now() });
        return id;
      },
      updateTask: (id, patch) => dispatch({ type: 'TASK_UPDATE', id, patch }),
      renameTask: (id, title) => dispatch({ type: 'TASK_RENAME', id, title }),
      /** Save the manual order of the tasks in `ids` (the rest keep their place). */
      reorderTasks: (ids) => dispatch({ type: 'TASK_REORDER', ids }),
      deleteTask: (id) => dispatch({ type: 'TASK_DELETE', id }),
      /**
       * Start or switch: pauses whatever is running in the same update. Pass a
       * subtaskId to put the time on that subtask (also moves a running timer).
       */
      start: (id, subtaskId) => dispatch({ type: 'TASK_START', id, subtaskId, now: now() }),
      pause: (id) => dispatch({ type: 'TASK_PAUSE', id, now: now() }),
      pauseAll: () => dispatch({ type: 'PAUSE_ALL', now: now() }),
      reset: (id) => dispatch({ type: 'TASK_RESET', id }),
      complete: (id) => dispatch({ type: 'TASK_COMPLETE', id, now: now() }),
      reopen: (id) => dispatch({ type: 'TASK_REOPEN', id }),
      hold: (id) => dispatch({ type: 'TASK_HOLD', id, now: now() }),
      unhold: (id) => dispatch({ type: 'TASK_UNHOLD', id }),
      /** Call / break / lunch: stops current work and tracks the interruption. */
      startInterruption: (interruptType, title, clientId) =>
        dispatch({ type: 'INTERRUPT_START', id: uid(), interruptType, title, clientId, now: now() }),
      endInterruption: (id, resume = true) => dispatch({ type: 'INTERRUPT_END', id, resume, now: now() }),
      toggleSubtask: (taskId, subtaskId) => dispatch({ type: 'SUBTASK_TOGGLE', taskId, subtaskId, now: now() }),
      /** Add a subtask; with `start` the timer goes onto it right away (starting or switching its task). */
      addSubtask: (taskId, title, estimate, start = false) => dispatch({ type: 'SUBTASK_ADD', taskId, title, estimate, start, now: now() }),
      /** Back to new: drops the subtask's tracked time, manual total and done mark (keeps its estimate). */
      resetSubtask: (taskId, subtaskId) => dispatch({ type: 'SUBTASK_RESET', taskId, subtaskId, now: now() }),
      /** Delete one logged session of a task, by its start time (the running one restarts from now). */
      removeLog: (taskId, startTime) => dispatch({ type: 'LOG_REMOVE', taskId, startTime, now: now() }),
      removeSubtask: (taskId, subtaskId) => dispatch({ type: 'SUBTASK_REMOVE', taskId, subtaskId, now: now() }),
      renameSubtask: (taskId, subtaskId, title) => dispatch({ type: 'SUBTASK_RENAME', taskId, subtaskId, title }),
      /** Add minutes to a subtask's estimate (or the task's, when subtaskId is null). */
      extendEstimate: (taskId, subtaskId, minutes) => dispatch({ type: 'ESTIMATE_EXTEND', taskId, subtaskId, minutes }),
      /** Change a subtask's name, estimate (minutes) and/or Jira key; omitted fields stay as they are. */
      editSubtask: (taskId, subtaskId, { title, estimate, jira }) => dispatch({ type: 'SUBTASK_EDIT', taskId, subtaskId, title, estimate, jira }),
      /** Save the Subtasks page's manual order for the rows in `ids`. */
      reorderSubtaskView: (ids) => dispatch({ type: 'SUBTASK_VIEW_REORDER', ids }),
      reorderSubtasks: (taskId, ids) => dispatch({ type: 'SUBTASK_REORDER', taskId, ids }),
      /** Delete the time that isn't on any subtask. */
      removeUnassigned: (taskId) => dispatch({ type: 'UNASSIGNED_REMOVE', taskId, now: now() }),
      /** Move the time that isn't on any subtask into a new subtask. */
      unassignedToSubtask: (taskId, title) => dispatch({ type: 'UNASSIGNED_TO_SUBTASK', taskId, title }),
      setSubtaskNotes: (taskId, subtaskId, notes) => dispatch({ type: 'SUBTASK_NOTES_SET', taskId, subtaskId, notes }),
      /** Set (ms) or clear (null) the manual total of a completed subtask. */
      setSubtaskTime: (taskId, subtaskId, ms) => dispatch({ type: 'SUBTASK_TIME_SET', taskId, subtaskId, ms }),
      updateSettings: (patch) => dispatch({ type: 'SETTINGS_UPDATE', patch }),
      setNotes: (id, notes) => dispatch({ type: 'NOTES_SET', id, notes }),
    };
  }, []);

  const activeTask = state.tasks.find((t) => t.status === 'active') ?? null;

  return { state, actions, activeTask };
}
