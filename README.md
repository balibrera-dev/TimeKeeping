# BALISOFT TimeKeeping

A local time-tracking and multitasking dashboard for BALISOFT developers and BI analysts. React + Vite + Tailwind CSS + Lucide icons, running on `localhost`. All data stays in your browser's `localStorage`.

## Setup

Requires Node.js 20.19+ (or 22+).

```bash
npm install
npm run dev      # opens http://localhost:5173
```

**On your phone (same Wi-Fi):** the dev server also listens on your network. Open `http://<your-PC-IP>:5173` (Vite prints it as *Network*). On Windows, allow Node.js through the firewall if prompted. Notifications don't work on that plain-http address; sound and everything else do.

Other scripts:

```bash
npm run build    # production build into dist/
npm run preview  # serve the production build locally
npm test         # timer engine / export unit tests (node:test)
```

## What it does

- **Clients**: create, rename, recolor and delete clients in the *Clients* tab. Each task can belong to a client; its color tags the task card, calendar blocks, charts and the switcher, and the calendar shows time *By client*. Filter the task list by client.
- **Templates**: reusable blueprints (title, category, subtasks with default estimates in minutes). Create, edit, duplicate, delete. Three starter templates are seeded on first run: *New Development*, *Add Visual to Existing Report*, *Fix Data Pipeline Issue*.
- **Tasks**: create from a template (copies its checklist and estimates, which you can tweak) or ad-hoc. Creating a task does **not** start it: a prompt offers *Start* / *Switch* (or use *Create & start*). Task cards are collapsed by default; expand one for subtasks, comments, client and sessions.
- **Time per subtask**: click a subtask's name to put the timer on it. Clicking another subtask moves the timer there (the time so far stays on the first one), and clicking a subtask of a paused task switches to that task on that subtask. Each subtask shows tracked time vs. its estimate; the task total is the sum. Checking off the running subtask moves the timer to the next open one.
- **Quick subtasks**: type a name, pick an estimate with the *15 / 30 / 60* buttons (or type any minutes), then press <kbd>Enter</kbd> (or **+**) to add it, or <kbd>Shift</kbd>+<kbd>Enter</kbd> (or the green **Play** button) to add it and start its timer right away. The same 15 / 30 / 60 buttons appear when you edit a subtask's estimate (pencil on the subtask, or the Subtasks page).
- **Reset a subtask**: open the subtask's pencil and click *Reset* twice. It goes back to new: its tracked time, manual total and done mark are deleted (the estimate stays).
- **Delete a session**: in *Recent sessions* (expand a task) hover a block and click the trash icon twice to delete just that block. *Show all* lists every session. Deleting the running block discards its time so far and keeps the timer going from now.
- **One-click switch**: the sticky header always shows the active task and subtask. *Switch* (or press <kbd>S</kbd> anywhere) pauses the running timer and starts the chosen task in one atomic update. Type a new name in the switcher to create an ad-hoc task. Only one timer can run at a time.
- **Call / Break / Lunch / Idle**: one click in the header stops current work and tracks the interruption as its own entry (a call asks for a name and optional client). *Back to …* ends it and resumes the task you were on; *End* just stops. Find them under *Calls & breaks* in the task list. **Idle** is recorded (hatched on the calendar) but never counts toward tracked totals or exports.
- **Estimate alerts**: a ping when the subtask the timer is on (or a task without subtasks) is about to use up its estimate (1 minute before by default). You choose: *Stay on it* (default), *Next subtask*, or *Done & next*. In Settings you can switch to moving to the next subtask automatically (with *Undo*), change the warning time, turn the sound off, and turn on **Windows / desktop notifications** so you see it while the browser is in the background.
- **Controls**: Start / Pause / Resume / Done / Reset on every task. <kbd>Space</kbd> pauses the active task (or ends a call and resumes), or resumes the last one.
- **Comments**: one comment per subtask (tasks without subtasks have one task comment), with a one-click timestamp. An optional **Improve with AI** button (off by default, see *Feature flags*) rewrites a comment with Claude, using each user's own Anthropic API key.
- **Editing completed subtask times**: click the time of a checked-off subtask to type its real total (`1:30`, `90`, `1h 30m`). The task total follows; an asterisk marks edited times and *Reset* goes back to the tracked value. Calendar sessions and the daily export keep what the timer recorded. Turn this off in Settings (gear icon) to lock times.
- **Calendar**: Outlook-style Day and Week views with your tracked sessions as blocks (labelled with the subtask), a live "now" line, per-day totals, and click-a-day to drill in. Side panel shows total tracked, sessions, per-task and per-client breakdowns, and progress against subtask estimates.
- **Export**: CSV or JSON of the shown day's sessions (today by default) with client, task, subtask, type (task / call / break / lunch; idle is left out) and comment, for timesheets.
- **Daily hours bar**: a thin line across the top of the page fills toward your daily target (10 h by default, change it in Settings). Sky is time submitted today: every subtask you checked off today counts in full (even hours logged on earlier days, since that's when you log it in Jira), plus tasks and calls completed today. Amber is time tracked today that isn't checked off yet; it moves while a timer runs. Past the target, the extra shows in rose. Hover (or tap on a phone) for the numbers. Breaks, lunch and idle don't count. Subtasks checked off before this feature existed have no date, so they never count.
- **Light / dark theme** toggle.

## How time is measured

Elapsed time is always computed from `Date.now()` timestamps (`sum(closed sessions) + (now − activeStart)`). The 1-second interval only re-renders the UI, so backgrounded tabs, sleep, or a laggy machine never cause drift. A running timer survives a page refresh or browser restart. Sessions that cross midnight are split across days in the calendar and exports.

## Project layout

```
src/
  components/   UI: ActiveBar, SwitchMenu, InterruptMenu, TasksView, TaskCard, CommentBox, ClientsView, TemplatesView,
                CalendarView, CalendarGrid, MetricsPanel, SettingsModal, StartPrompt, ui primitives
  hooks/        useTracker (state + persistence + cross-tab sync), useNow (clock), useTheme, useAdsConsent, useLegalRoute
  legal/        Terms, Privacy, Cookie & Ads policy, Disclaimer text
  types/        JSDoc data shapes (Template, Task, TimeLog)
  utils/        reducer (timer engine), sessions (math), export (CSV/JSON), ai (comment rewrite), storage, time formatting
```

## Feature flags

Copy `.env.example` to `.env.local` and restart the dev server (or rebuild) to change them.

- `VITE_ENABLE_AI=true` shows the **Improve with AI** button and the API-key fields in Settings. It's off by default.
- `VITE_ADSENSE_CLIENT` + `VITE_ADSENSE_SLOT` turn on one Google AdSense unit below the page, the cookie banner, and **Privacy choices** in the footer. Without both, no ad code is loaded. The build also writes `/ads.txt` from the client ID.
- `VITE_ADS_CONSENT_MODE=google` hides the built-in banner and lets AdSense's certified **Privacy & messaging** consent message ask instead (Google requires a certified one for personalized ads in the EEA, UK and Switzerland). Default `builtin`: ads load only after **Accept**; **Essential only** and a browser Global Privacy Control signal keep ad code out entirely.
- `VITE_LEGAL_OPERATOR`, `VITE_LEGAL_CONTACT_EMAIL`, `VITE_LEGAL_GOVERNING_LAW` fill in the legal pages.

On Vercel, set these under Project Settings > Environment Variables and redeploy.

## Legal pages

Terms of Use, Privacy Policy, Cookie & Advertising Policy and Disclaimer live in `src/legal/documents.jsx` and open at `#/legal/terms`, `#/legal/privacy`, `#/legal/cookies` and `#/legal/disclaimer`, linked from the footer. They are templates written for this app, not legal advice; have them reviewed before relying on them commercially.

## Data

Stored under the `balisoft-timekeeping:v1` key in `localStorage` (data from earlier versions is upgraded automatically). AI settings are kept separately under `balisoft-timekeeping:ai`. Clearing site data for `localhost:5173` wipes it, so export regularly if you need a record. Changes made in one tab show up in other open tabs of the app.

If you host the built app (for example on Vercel), nothing changes about storage: there is no server or database, so each person's data lives only in their own browser on their own machine. It isn't shared between users, doesn't sync across devices or browsers, and is lost if they clear site data. The JSON/CSV export is the way to back it up or hand it over.

Each address is its own storage, even on the same PC: `http://localhost:5173`, `http://<your-PC-IP>:5173` and the Vercel URL each have separate data, and so does every browser and device.
