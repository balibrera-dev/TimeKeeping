import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialState, reducer, sanitizeState } from './reducer.js';
import { dailyHours } from './dailyHours.js';

const MIN = 60_000;
const DAY1 = new Date(2026, 11, 1, 9, 0, 0).getTime(); // Mon 09:00
const DAY2 = new Date(2026, 11, 2, 9, 0, 0).getTime(); // Tue 09:00

function withTask(subtasks = [{ title: 'A', estimate: 60 }, { title: 'B', estimate: 60 }]) {
  let s = { ...initialState(DAY1), tasks: [] };
  s = reducer(s, { type: 'TASK_CREATE', id: 't', title: 'Task', category: 'Development', subtasks, now: DAY1 });
  return s;
}
const sub = (s, i) => s.tasks[0].subtasks[i].id;

test('checking off a subtask stamps doneAt, unchecking clears it', () => {
  let s = withTask();
  s = reducer(s, { type: 'SUBTASK_TOGGLE', taskId: 't', subtaskId: sub(s, 0), now: DAY1 + 5 * MIN });
  assert.equal(s.tasks[0].subtasks[0].doneAt, DAY1 + 5 * MIN);
  s = reducer(s, { type: 'SUBTASK_TOGGLE', taskId: 't', subtaskId: sub(s, 0), now: DAY1 + 6 * MIN });
  assert.equal(s.tasks[0].subtasks[0].doneAt, null);
});

test('running time on an open subtask is open; checking it off moves it to submitted', () => {
  let s = withTask();
  s = reducer(s, { type: 'TASK_START', id: 't', now: DAY1 });
  assert.deepEqual(dailyHours(s.tasks, DAY1 + 30 * MIN), { submitted: 0, open: 30 * MIN });
  s = reducer(s, { type: 'SUBTASK_TOGGLE', taskId: 't', subtaskId: sub(s, 0), now: DAY1 + 45 * MIN });
  // Timer moved on to B at 45 min; 15 more minutes on B.
  assert.deepEqual(dailyHours(s.tasks, DAY1 + 60 * MIN), { submitted: 45 * MIN, open: 15 * MIN });
});

test('a subtask counts in full on the day it is checked off, including earlier days', () => {
  let s = withTask();
  s = reducer(s, { type: 'TASK_START', id: 't', now: DAY1 });
  s = reducer(s, { type: 'TASK_PAUSE', id: 't', now: DAY1 + 120 * MIN });
  s = reducer(s, { type: 'TASK_START', id: 't', now: DAY2 });
  s = reducer(s, { type: 'TASK_PAUSE', id: 't', now: DAY2 + 60 * MIN });
  // Before checking off: Monday shows 2h open, Tuesday 1h open.
  assert.deepEqual(dailyHours(s.tasks, DAY2 + 61 * MIN, DAY1), { submitted: 0, open: 120 * MIN });
  assert.deepEqual(dailyHours(s.tasks, DAY2 + 61 * MIN), { submitted: 0, open: 60 * MIN });
  s = reducer(s, { type: 'SUBTASK_TOGGLE', taskId: 't', subtaskId: sub(s, 0), now: DAY2 + 61 * MIN });
  assert.deepEqual(dailyHours(s.tasks, DAY2 + 62 * MIN), { submitted: 180 * MIN, open: 0 });
  assert.deepEqual(dailyHours(s.tasks, DAY2 + 62 * MIN, DAY1), { submitted: 0, open: 0 });
});

test('a manual time edit replaces the tracked time in submitted', () => {
  let s = withTask();
  s = reducer(s, { type: 'TASK_START', id: 't', now: DAY1 });
  s = reducer(s, { type: 'TASK_PAUSE', id: 't', now: DAY1 + 20 * MIN });
  s = reducer(s, { type: 'SUBTASK_TOGGLE', taskId: 't', subtaskId: sub(s, 0), now: DAY1 + 21 * MIN });
  s = reducer(s, { type: 'SUBTASK_TIME_SET', taskId: 't', subtaskId: sub(s, 0), ms: 90 * MIN });
  assert.deepEqual(dailyHours(s.tasks, DAY1 + 30 * MIN), { submitted: 90 * MIN, open: 0 });
});

test('time not on a subtask is submitted when the task is completed', () => {
  let s = withTask([]);
  s = reducer(s, { type: 'TASK_START', id: 't', now: DAY1 });
  assert.deepEqual(dailyHours(s.tasks, DAY1 + 40 * MIN), { submitted: 0, open: 40 * MIN });
  s = reducer(s, { type: 'TASK_COMPLETE', id: 't', now: DAY1 + 40 * MIN });
  assert.deepEqual(dailyHours(s.tasks, DAY1 + 50 * MIN), { submitted: 40 * MIN, open: 0 });
  s = reducer(s, { type: 'TASK_REOPEN', id: 't', now: DAY1 + 51 * MIN });
  assert.deepEqual(dailyHours(s.tasks, DAY1 + 52 * MIN), { submitted: 0, open: 40 * MIN });
});

test('calls count when they end; breaks, lunch and idle never count', () => {
  let s = withTask([]);
  s = reducer(s, { type: 'INTERRUPT_START', id: 'c', interruptType: 'call', title: 'Call', now: DAY1 });
  assert.deepEqual(dailyHours(s.tasks, DAY1 + 10 * MIN), { submitted: 0, open: 10 * MIN });
  s = reducer(s, { type: 'INTERRUPT_START', id: 'l', interruptType: 'lunch', title: 'Lunch', now: DAY1 + 10 * MIN });
  s = reducer(s, { type: 'INTERRUPT_END', id: 'l', resume: false, now: DAY1 + 70 * MIN });
  assert.deepEqual(dailyHours(s.tasks, DAY1 + 80 * MIN), { submitted: 10 * MIN, open: 0 });
});

test('reset drops the subtask from both totals', () => {
  let s = withTask();
  s = reducer(s, { type: 'TASK_START', id: 't', now: DAY1 });
  s = reducer(s, { type: 'TASK_PAUSE', id: 't', now: DAY1 + 30 * MIN });
  s = reducer(s, { type: 'SUBTASK_TOGGLE', taskId: 't', subtaskId: sub(s, 0), now: DAY1 + 30 * MIN });
  s = reducer(s, { type: 'SUBTASK_RESET', taskId: 't', subtaskId: sub(s, 0), now: DAY1 + 31 * MIN });
  assert.equal(s.tasks[0].subtasks[0].doneAt, null);
  assert.deepEqual(dailyHours(s.tasks, DAY1 + 32 * MIN), { submitted: 0, open: 0 });
});

test('subtasks done before doneAt existed are not counted as today or as open', () => {
  let s = withTask();
  s = reducer(s, { type: 'TASK_START', id: 't', now: DAY1 });
  s = reducer(s, { type: 'TASK_PAUSE', id: 't', now: DAY1 + 30 * MIN });
  const raw = JSON.parse(JSON.stringify(s));
  raw.tasks[0].subtasks[0].done = true;
  delete raw.tasks[0].subtasks[0].doneAt;
  const loaded = sanitizeState(raw);
  assert.equal(loaded.tasks[0].subtasks[0].doneAt, null);
  assert.equal(loaded.settings.dailyTargetHours, 10);
  assert.deepEqual(dailyHours(loaded.tasks, DAY1 + 40 * MIN), { submitted: 0, open: 0 });
});

test('a session across midnight only counts its own day as open', () => {
  let s = withTask();
  const lateMon = new Date(2026, 11, 1, 23, 0, 0).getTime();
  s = reducer(s, { type: 'TASK_START', id: 't', now: lateMon });
  s = reducer(s, { type: 'TASK_PAUSE', id: 't', now: lateMon + 90 * MIN });
  assert.deepEqual(dailyHours(s.tasks, DAY2, DAY2), { submitted: 0, open: 30 * MIN });
});
