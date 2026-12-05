# Changing sea: handover after the walking skeleton

Branch `feat/changing-sea-engine`, not pushed. It sits on `feat/changing-sea-content` (Phase 3,
the data pipeline, pushed), which sits on `feat/changing-sea-spec` (PR #8). See `PLAN.md` for both
checklists.

## What is done

The room runs end to end over HTTP: start a visit, walk the five exhibits, go back to the hub,
and leave with one of the three endings.

| Area           | Where                                     | Notes                                                                                                                                                                                                                                                                                                  |
| -------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| API types      | `shared/src/index.ts`                     | `StartSessionRequest`, `TurnRequest`, `ChoiceRequest`, `TurnResponse`, `Fact`, `Source`, `ReplyKind`… exactly as spec §13.2–13.3. API shapes only.                                                                                                                                                     |
| Engine         | `server/src/engine/`                      | `types.ts` (VisitState §4), `random.ts` (mulberry32, seed + turn), `classify.ts` (§5 order, §6.2 filters), `view.ts` (choices §7.1, progress, favour band, fact text §11.1, `buildResponse`), `turn.ts` (`startVisit`, `takeTurn`, `restoreView`). Pure: ESLint bans I/O, `Math.random` and the clock. |
| Services       | `server/src/services/`                    | `SessionStore` (2 h idle TTL, 1,000 cap dropping the longest idle, lazy expiry plus a sweeper started in `index.ts`), `TurnsService` (load → engine → save; refusals become `HttpError`s and never change state).                                                                                      |
| Routes         | `server/src/routes/sessions.ts`, `app.ts` | `POST /api/sessions` (201), `GET /api/sessions/:id`, `POST /api/sessions/:id/turns`, `POST /api/sessions/:id/choices` (alias). Zod schemas from §13.2; params are checked before the body, both before the lookup. `createApp({ content, store })`.                                                    |
| Startup        | `server/src/index.ts`                     | Loads and validates the content once, starts the session sweeper, then listens.                                                                                                                                                                                                                        |
| Test harness   | `server/src/testing/harness.ts`           | `createTestHarness()`: fresh app and store; `setState` merges over the start state and rebuilds the view; `getState`. ESLint stops anything else in `server/src` importing `testing/`.                                                                                                                 |
| Content        | `templates.json`, `schemas/room.ts`       | New `labels` key for the fixed button labels (Next, Back to the hall, Leave the room…).                                                                                                                                                                                                                |
| Tests          | `server/tests/{engine,services,api}/`     | Engine with plain state objects (incl. purity: no mutation, same input → same output), session store with a fake clock, the API with Supertest, the harness. 253 server tests pass.                                                                                                                    |
| Examples on CI | `server/tests/examples/enabled.ts`        | **01, 02, 11, 12** run in `npm test`.                                                                                                                                                                                                                                                                  |

### Examples under `npm run test:examples`: 7 of 27 scenarios pass

| Example                | Result                    | Why the rest fail                                                                              |
| ---------------------- | ------------------------- | ---------------------------------------------------------------------------------------------- |
| 01 start visit         | ✅ pass                   |                                                                                                |
| 02 exhibit walkthrough | ✅ pass                   |                                                                                                |
| 11 leave and endings   | ✅ pass (all 3 scenarios) | The ending was meant for prompt 3, but it already matches.                                     |
| 12 validation          | ✅ pass (all 13 turns)    | Nothing deferred: turn 13 (300 × "a") is a real `offTopic` −1.                                 |
| 07 off-topic           | 1 of 2                    | "Off-topic at −4 starts the flood": the flood is slice 3.                                      |
| 03, 04, 05, 06, 15     | ✗                         | Typed climate questions (`answer`, `alreadyTold`, `noMatch`): slice 2.                         |
| 14, 16                 | ✗                         | List questions: slice 2.                                                                       |
| 08, 09                 | ✗                         | Rude, the flood, repentance: slice 3.                                                          |
| 13                     | ✗ (turn 1 `hello` passes) | `noNeed` for an apology when not flooded: slice 3.                                             |
| 10, 17                 | ✗                         | `quiz.start` is refused with 501 `NOT_IMPLEMENTED`: the quiz is slice 4 (17 also needs lists). |
| 18                     | ✗                         | AI fallback, plus `noMatch` from slice 2.                                                      |

## What is not done (temporary behaviour to replace)

- **Typed text:** rude, repent, list and climate questions are classified correctly but get a
  temporary `meta` reply that changes nothing except `turn` (`engine/turn.ts`, the `default:`
  branch).
- **Off-topic never starts the flood** yet, so favour can sit at −5 without flooding (TODO in
  `turn.ts`).
- **Quiz, `hear.*` and `apologise` choices** are refused with `501 NOT_IMPLEMENTED` if they are on
  screen. Only `quiz.start` can be on screen today. Remove this refusal when slice 4 lands.
- `quiz` in every view is `null`, `list` is `null`, and `effects` is always `[]`.
- The AI options passed to `createTestHarness` are accepted and ignored.
- Phase 3's gate part 2 (spot-check 10 events by hand) is still open for you.

## The exact next step

**Engine slice 2: typed climate questions and list questions** (spec §6, examples 03, 04, 05, 06,
14, 15, 16).

1. Fresh session, plan mode, on this branch or a new one from it.
2. In `server/src/engine/`, add the pick (§6.3) and list (§6.5) using `extractFilters` and
   `nameTextOf` from `classify.ts`. Build `answer`, `alreadyTold`, `noMatch` and `list` replies
   in `turn.ts` in place of the temporary `meta`. Handle `hear.<id>` choices.
3. Point `server/tests/content/suggestions.test.ts` at the engine's matcher and delete
   `server/tests/content/support/referenceMatcher.ts`.
4. Enable 03, 04, 05, 06, 14, 15 and 16 in `enabled.ts` as they pass.

Then slice 3 (mood: rude, flood, repent, noNeed; examples 07–09, 13), slice 4 (quiz; 10, 17) and
slice 5 (replay by seed and the AI fallback; 18).

## Spec questions (the example's reading was followed)

1. **Suggestions on the intro.** §13.3 says suggestions are for `meta`, `offTopic` and `noMatch`,
   but example 01 expects them at the intro. The intro and the hub both offer 3 suggestions now.
2. **`factKind` at the hub.** §13.3 says `myth` only for the intro, so the hub's `factKind` is
   `null`, although `cs.hub` is a `myth` node.
3. **Session id in the state.** §4's `VisitState` has no `sessionId`. The engine reads it from
   `lastView.sessionId`.
4. **Choices after typed text.** "Choices stay as they were" (§5) is built as "the current node's
   choices". That matters once `hear.*` lists exist: a later typed message drops the `hear.*`
   choices. Slice 2 should confirm that's intended.
5. **`currentNodeId` after `leave`** isn't specified. It is left where the visitor was.
6. **A 501 for on-screen choices of unbuilt slices** isn't in §13.4. It is temporary.
7. **The name index** (§6.2 step 4) leaves out words that are only digits or are synonym phrases,
   as `matcher.py` does. The spec text doesn't say this.

## How to check the work

```sh
npm test                 # 253 server (1 skipped: the runner's no-harness fallback) + 3 client
npm run lint
npm run typecheck
npm run format:check
npm run test:examples    # 7 of 27 pass (table above)
npm run dev              # then, in another terminal:
npm run chat -- --seed 42
```

In the chat: pick an exhibit, `next`, `next` (see the 2026 caveat on Warming waters 3), go back to
the hub and leave. Typing `???` gives `clarify`; `What's for lunch?` gives `offTopic`.
