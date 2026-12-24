# Night Med Reg

A fictional NHS-inspired night-shift medical registrar browser game.

You navigate a district general hospital overnight, prioritising bleeps, ward reviews, sick patients, system problems, resources, delegation, oversight, and the final handover.

This is a game for entertainment and professional in-joke value. It is not medical education, clinical guidance, or a substitute for local policy, supervision, or judgement.

## Play Locally

```bash
npm install
npm run dev
```

Open the local URL shown by Vite, usually:

```text
http://127.0.0.1:5173/
```

## Controls

On desktop the top bleep responds to keyboard shortcuts: `A` attend, `C`
clarify, `E` escalate, `H` flag for handover, `D` defer, `X` ignore. While a
patient encounter is open, press `1`–`5` to pick a choice. Your in-progress
shift is saved automatically and resumes if you reload the page.

## Checks

```bash
npm test            # run the Vitest suite
npm run test:watch  # watch mode
npm run typecheck   # tsc --noEmit
npm run lint        # ESLint
npm run format      # Prettier write
npm run build       # type-check + production build
```

Continuous integration (`.github/workflows/ci.yml`) runs type-check, lint,
format check, tests, and a production build on every push and pull request, plus
a non-blocking Lighthouse pass on the built site.

### Test layout

| File                         | Covers                                                |
| ---------------------------- | ----------------------------------------------------- |
| `src/game.test.ts`           | Core engine: time, spawning, deterioration, teams     |
| `src/engine.test.ts`         | RNG reproducibility, stat clamping, endings           |
| `src/content.test.ts`        | Content schema integrity; every encounter is playable |
| `src/App.test.tsx`           | UI render, interactions, save/resume                  |
| `src/keyboard.test.tsx`      | Keyboard shortcuts                                    |
| `src/a11y.test.tsx`          | Accessibility (axe) audits                            |
| `src/persistence.test.ts`    | localStorage save/load/clear                          |
| `src/ErrorBoundary.test.tsx` | Crash recovery screen                                 |

## Deploy With Vercel

1. Create a new GitHub repository.
2. Push this project to GitHub.
3. Go to Vercel and import the GitHub repository.
4. Use the default Vite settings:
   - Build command: `npm run build`
   - Output directory: `dist`
5. Deploy and share the generated Vercel URL.

## Deploy With Netlify

1. Create a new GitHub repository.
2. Push this project to GitHub.
3. Import the repository in Netlify.
4. Use:
   - Build command: `npm run build`
   - Publish directory: `dist`

## Suggested Repo Description

Fictional NHS night-shift medical registrar dungeon-crawler/time-management game.

## Bleep triage

Choose **By risk** to see confirmed critical and high-risk bleeps first,
followed by unknowns, then medium and lower risks. **Due soonest** sorts by
the shortest remaining timer. Desktop shortcuts follow the selected order,
skipping treats. The sort choice resets to risk on reload.

Clarify shows its time cost before you call. The latest update stays on the
bleep card, including after you resume a saved shift. Timers highlight when
there are ten minutes or less left.

## Playing a connected shift

Open **Shift guide & new night** to see what changed, when colleagues will
return, and what counts towards your rank. Expand **Start a different night**
to pick a hospital and pace. A new night replaces the active save. Existing
saves continue with their original tasks until you start another shift.

| Hospital          | Opening problem                       |
| ----------------- | ------------------------------------- |
| Bridge End DGH    | One bed and two ambulances            |
| Quayside General  | A patient caught between specialties  |
| Hilltop Infirmary | A monitor stuck in demonstration mode |

All three hospitals share a map. The selected hospital changes the opening
ward's acuity, the patient story and the systems call after midnight.
Attending the opening case leads to a second decision and a callback.
Closing the callback before the first routine spawn after midnight makes
the later systems problem easier.

Supported starts at 22 pressure and adds 10 minutes between routine bleeps.
Standard starts at 32. Relentless starts at 38 and shortens the interval
by 6 minutes, with a minimum of 10. Patient callbacks follow their own clock.

Travel refreshes oversight. If a ward has open calls, you can pick one
on arrival. Attending from the same ward takes one minute, compared with
five from elsewhere. Case decisions and handling time are additional.

The shift overview shows actual changes after each action. Scroll across
the change list or open the guide to see every listed change. The log
includes team reports, calls and deterioration during the action.
Achievements are saved separately from the active run in browser storage.

## Ward calls and surgery

Attend moves a call from the stack into an encounter. The ward stays in
the shift header while you decide. The time range covers the available
choices. Effects appear after you choose. An unfinished call resumes on
reload, including any surgical referral in progress.

To try **Referral tennis**, choose Quayside General and attend Mr Bell.
Select **Refer to surgeons**. Surgery always declines the transfer. Read
the objection and use the buttons or keys 1–3 to argue for a bedside review.
Each round takes one minute. Hanging up returns to the same patient.

## On call

Take the lift or walk from MAU to floor 6 for CCU, HDU and Renal HDU.
Each unit has three two-stage cases. A full night also brings one
emergency bleep from each unit, in a varying order. Time advances when
you act. You can read the observations without racing a real-time clock.

- **Emergency bleep** interrupts routine work. Attend now to pause your
  current review and return afterwards. If you are already with another
  patient and cover is free, you can send the emergency team instead.
- **Escalate** opens the phone. Choose a colleague and ask for advice,
  a joint review or a takeover. Advice gives more information. If help
  arrives before a queued job deteriorates, you gain ten minutes.
  Only an accepted takeover clears the job. Takeovers and emergency
  dispatches tie up cover for 45 minutes.
- **Defer** promises a review in 15, 30 or 60 minutes. The job stays
  under Promised reviews until you bring it back or the ward calls.
  Deterioration can trigger an earlier call. Miss the promised time by
  five minutes and the ward chases you, costing reputation.
