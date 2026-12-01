import { useEffect, useRef, useState } from 'react';
import { dailyHours } from '../utils/dailyHours.js';
import { HOUR, MINUTE, formatDuration } from '../utils/time.js';
import { DEFAULT_SETTINGS } from '../utils/reducer.js';

/**
 * Thin loading-style line across the top of the header: time submitted today
 * (subtasks checked off today, completed tasks and calls) in sky, then time
 * tracked today that isn't submitted yet in amber, against the daily target.
 * Hover (or tap on touch) grows it and shows the numbers.
 */
export function DailyBar({ tasks, settings, now, running }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  // Tap outside closes the numbers on touch screens.
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  if (settings?.showDailyBar === false) return null;
  const hours = Number(settings?.dailyTargetHours);
  const target = (hours > 0 ? hours : DEFAULT_SETTINGS.dailyTargetHours) * HOUR;
  const { submitted, open: pending } = dailyHours(tasks, now);
  const total = submitted + pending;
  const over = Math.max(0, total - target);
  // Round what's left up to the minute so the three numbers add up to the target.
  const left = Math.ceil((target - total) / MINUTE) * MINUTE;
  const scale = Math.max(total, target);
  const pct = (ms) => `${(ms / scale) * 100}%`;

  const summary =
    total === 0
      ? `Nothing tracked yet today · ${formatDuration(target)} to go`
      : `Submitted ${formatDuration(submitted)} · Open ${formatDuration(pending)} · ${
          left > 0 ? `${formatDuration(left)} to go` : `+${formatDuration(over)} over ${formatDuration(target)}`
        }`;

  return (
    <div ref={ref} className="group absolute inset-x-0 top-0 z-10 h-2.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="block h-full w-full cursor-default focus-visible:outline-none"
        aria-label={`Daily hours: ${summary}`}
        aria-expanded={open}
      >
        <span
          className={`flex w-full overflow-hidden bg-slate-200 transition-[height] duration-150 group-hover:h-1.5 group-focus-within:h-1.5 dark:bg-slate-800 ${open ? 'h-1.5' : 'h-[3px]'}`}
        >
          <span className="h-full bg-sky-500 transition-[width] duration-500 dark:bg-sky-400" style={{ width: pct(Math.min(submitted, scale)) }} />
          <span
            className={`h-full bg-amber-400 transition-[width] duration-500 dark:bg-amber-500 ${running && pending > 0 ? 'daily-crawl' : ''}`}
            style={{ width: pct(pending) }}
          />
        </span>
        {over > 0 && (
          <span
            className={`pointer-events-none absolute top-0 bg-rose-500 dark:bg-rose-400 ${open ? 'h-1.5' : 'h-[3px]'} group-focus-within:h-1.5 group-hover:h-1.5`}
            style={{ left: pct(target), right: 0 }}
          />
        )}
      </button>
      <div
        role="status"
        className={`pointer-events-none absolute left-1/2 top-3 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-md text-center bg-slate-900 px-2.5 py-1 text-xs font-medium text-white shadow-lg group-focus-within:block group-hover:block dark:bg-slate-100 dark:text-slate-900 ${
          open ? 'block' : 'hidden'
        }`}
      >
        <span className="mr-1.5 inline-block h-2 w-2 rounded-sm bg-sky-400 align-middle dark:bg-sky-500" />
        <span className="tabular">{summary}</span>
      </div>
    </div>
  );
}
