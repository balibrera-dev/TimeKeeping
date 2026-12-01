import { addDays, startOfDay } from './time.js';
import { countsAsWork, subtaskTotals, taskSessions } from './sessions.js';

/**
 * When a piece of a task's time counts as submitted (to Jira), or null while open.
 * A subtask is submitted when it is checked off (`doneAt`); time not on a
 * subtask, and open subtasks of a finished task, when the task is completed.
 * Subtasks checked off before `doneAt` existed get 0 (submitted on an unknown earlier day).
 */
function submittedAt(task, subtask) {
  const taskDone = task.status === 'completed' && task.completedAt != null ? task.completedAt : null;
  if (!subtask) return taskDone;
  if (subtask.done) return subtask.doneAt ?? taskDone ?? 0;
  return taskDone;
}

/** Breaks, lunch and idle are not Jira hours. Calls are (as meetings). */
function countsTowardJira(task) {
  if (!countsAsWork(task)) return false;
  return task.kind !== 'interruption' || task.interruptType === 'call';
}

/**
 * Hours for the daily bar.
 * - submitted: whole time (manual edits included) of every subtask checked off
 *   on that day, plus tasks and calls completed that day, even if the time was
 *   logged on earlier days. This is what went into Jira that day.
 * - open: time tracked on that day on anything not submitted yet, the running
 *   timer included.
 * @param {import('../types').Task[]} tasks
 * @param {number} now
 * @param {number} [day]  Any timestamp in the day to measure (default: today).
 * @returns {{ submitted: number, open: number }} milliseconds
 */
export function dailyHours(tasks, now, day = now) {
  const dayStart = startOfDay(day);
  const dayEnd = addDays(dayStart, 1);
  let submitted = 0;
  let open = 0;
  for (const task of tasks) {
    if (!countsTowardJira(task)) continue;
    const sessions = taskSessions(task, now);
    for (const [key, ms] of subtaskTotals(task, now)) {
      const subtask = key == null ? null : task.subtasks.find((s) => s.id === key) ?? null;
      const at = submittedAt(task, subtask);
      if (at != null) {
        if (at >= dayStart && at < dayEnd) submitted += ms;
        continue;
      }
      for (const s of sessions) {
        if (s.subtaskId !== key) continue;
        open += Math.max(0, Math.min(s.endTime, dayEnd) - Math.max(s.startTime, dayStart));
      }
    }
  }
  return { submitted, open };
}
