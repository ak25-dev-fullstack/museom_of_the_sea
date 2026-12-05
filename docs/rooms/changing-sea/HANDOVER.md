# Changing sea: handover after engine slice 2 (typed questions)

Branch `feat/changing-sea-engine`, not pushed. It sits on `feat/changing-sea-content` (Phase 3,
the data pipeline, pushed), which sits on `feat/changing-sea-spec` (PR #8). See `PLAN.md` for the
checklists.

## What is done

The room runs end to end over HTTP: start a visit, walk the five exhibits, ask typed climate
questions and list questions, hear listed events, and leave with one of the three endings.

### Stage 1 check (its own commit)

| Fix           | Where                              | Notes                                                                                                                                                                                                     |
| ------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ESLint purity | `eslint.config.js`, engine block   | Bans every `node:*` import, the unprefixed I/O and random built-ins (`https`, `crypto`, `os`, `net`, `child_process`…), `Date()` without `new`, `performance.now()`, `crypto.randomUUID/getRandomValues`. |
| Purity test   | `server/tests/engine/turn.test.ts` | Deep-freezes the content (Maps included) and five starting states, then loops over typed inputs, on-screen and off-screen choices and refusals: no mutation, same input → same output.                    |
| Spec wording  | `CONVERSATION_SPEC.md` §13.5, D22  | Sessions expire after 2 hours "without a request" (the store refreshes on every read or write).                                                                                                           |

How each ESLint ban was shown to work, with no probe files: `echo "<code>" | node_modules/.bin/eslint
--stdin --stdin-filename server/src/engine/probe.ts`. Each banned form gives an error; a normal
engine import gives none.

### Slice 2: typed climate questions

| Module                | What it does                                                                                                                                                                      |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `engine/normalise.ts` | §6.1 `normalise`, whole-word `containsTerm`, `removeTerm`, `isNormalised`. Moved here from `content/` (the loader imports it from the engine now).                                |
| `engine/filters.ts`   | §6.2: count phrases, synonyms longest first, years, topic words, the name index, exact names; `isClimateQuestion`. Lookups are cached per content object in a `WeakMap`.          |
| `engine/pick.ts`      | §6.3/6.6: `candidates` (filter + sort, exhibit context first), `pickEvent` (`answer`/`alreadyTold`/`noMatch`), `listEvents` (total + first 8), `exhibitContext`.                  |
| `engine/replies.ts`   | §6.4/6.5/11.1: `answerReply` (category opener + fact, `causeLead` only with a Climate link, 2026 caveat), `alreadyToldReply`, `noMatchReply` (3 seeded suggestions), `listReply`. |
| `engine/classify.ts`  | §5 order, and `matchQuestion` (classify + pick): the engine's matcher, also used by the §12.3 suggestions check.                                                                  |
| `engine/turn.ts`      | Wires it in: +1 on a new `answer` (`moodConfig.answer`), `hear.<id>` choices, choices kept after typed text, `rude` and `noNeed`/`repent` reply stubs with **no** mood effects.   |

- The test-only `server/tests/content/support/referenceMatcher.ts` is deleted;
  `suggestions.test.ts` uses `matchQuestion`.
- **Choices after typed text** are the last view's choices (your point 4), so `hear.*` choices
  survive a later `meta`, `clarify`, `offTopic`, `rude`, `noNeed`, `answer`, `alreadyTold` or
  `noMatch`. A new list replaces older `hear.*` choices. After a `hear.*` choice the view goes back
  to its choices without `hear.*` (the node's, or in slice 4 the quiz question's options). No
  example contradicts this.
- New unit tests: `normalise`, `filters`, `pick`, `replies` and more `turn` tests (accents,
  punctuation, "hello" ≠ "hell", years outside 2020–2026, empty results, every wording rule across
  40 seeds). 465 server tests pass (1 skipped: the runner's no-harness fallback) plus 3 client.

### Examples: 17 of 27 scenarios pass under `npm run test:examples`

Enabled in `npm test`: **01, 02, 03, 04, 05, 06, 11, 12, 13, 14, 15, 16**. 13 (meta and noNeed)
wasn't in this task's list but passes now, so it is enabled too (the examples README asks each
slice to enable what it makes pass).

| Example          | Result | Why the rest fail                                                                    |
| ---------------- | ------ | ------------------------------------------------------------------------------------ |
| 07 off-topic     | 1 of 2 | Off-topic at −4 should start the flood: slice 3.                                     |
| 08, 09           | ✗      | Rude −3, the flood, repentance: slice 3.                                             |
| 10               | ✗      | `quiz.start` → 501: slice 4.                                                         |
| 17               | ✗      | Needs the quiz view (question options, `quiz` field): slice 4. Lists are ready.      |
| 18 (4 scenarios) | ✗      | AI fallback: slice 5. The `noMatch` replies are right; only `aiCalls`/AI reply fail. |

## What is not done (temporary behaviour to replace)

- **Mood (slice 3):** `rude` replies change no favour; off-topic never starts the flood; `repent`
  while flooded replies `repent` but doesn't end the flood or set favour to −2; flooded text isn't
  turned into a `flood` reply yet. TODOs are in `engine/turn.ts`.
- **Quiz (slice 4):** `quiz.start`, `q.*`, `quiz.stop` and `apologise` choices are refused with
  `501 NOT_IMPLEMENTED`. `quiz` in every view is `null`.
- **AI fallback (slice 5):** the harness accepts AI options and ignores them.
- Phase 3's gate part 2 (spot-check 10 events by hand) is still open for you.

## The exact next step

**Engine slice 3: mood, the flood and repentance** (spec §5, §8; examples 07, 08, 09).

1. Fresh session, plan mode, on this branch.
2. In `engine/turn.ts`: add `rude: -3` and `repentTo: -2` to `moodConfig`; after every favour
   change, start the flood at ≤ −5 (`flags.flooded`, reply `flood`, `effects: ["flood"]`, choices
   `[apologise]`); while flooded, any non-repent text → `flood`/`stillFlooded` reply with no change;
   repent while flooded → favour −2, `effects: ["calm"]`, back to the node's choices (or the paused
   quiz question in slice 4). Handle the `apologise` choice and remove it from the 501 list.
3. Decide what "choices stay as they were" means right after repenting (§8.2 says the node's
   choices, so `hear.*` from before the flood are dropped; confirm).
4. Enable 07, 08 and 09 in `enabled.ts` as they pass.

Then slice 4 (quiz and tokens; 10, 17) and slice 5 (replay by seed and the AI fallback; 18).

## Spec questions (the example's reading was followed)

From this slice:

1. **`alreadyTold` text.** §6.4 says "Shows the fact again". It is built like an answer, with the
   `alreadyTold` line as the opener, so it includes Human impact, the Climate link (with
   `causeLead`) and the 2026 caveat when they apply.
2. **A year outside 2020–2026 beats an exact name** ("Hurricane Helene in 2019" → `noMatch`),
   because §6.3 checks years in step 1, before the exact name in step 2.
3. **Years are de-duplicated** ("2020 and 2020" → `[2020]`). The spec doesn't say; it can't change
   a result.
4. **Example 13 is enabled** although slice 3 owns `noNeed`: an apology when not flooded changes
   nothing, which is already final behaviour.
5. **`repent` while flooded** is stubbed as a `repent` reply that changes nothing, because nothing
   can flood yet except the test harness.

Still open from the walking skeleton:

6. **Suggestions on the intro.** §13.3 lists suggestions for `meta`, `offTopic` and `noMatch` only,
   but example 01 expects them at the intro. The intro and the hub both offer 3.
7. **`factKind` at the hub** is `null` (§13.3 says `myth` only for the intro).
8. **Session id in the state.** §4's `VisitState` has no `sessionId`; the engine reads it from
   `lastView.sessionId`.
9. **`currentNodeId` after `leave`** isn't specified. It stays where the visitor was.
10. **A 501 for on-screen choices of unbuilt slices** isn't in §13.4. It is temporary.
11. **The name index** (§6.2 step 4) leaves out words that are only digits or single-word synonym
    phrases, as `matcher.py` does. The spec text doesn't say this.

(Resolved: "choices after typed text" now keeps the last view's choices, as you asked.)

## How to check the work

```sh
npm test                 # 465 server (1 skipped) + 3 client
npm run lint
npm run typecheck
npm run format:check
npm run test:examples    # 17 of 27 pass (table above)
npm run dev              # then, in another terminal:
npm run chat -- --seed 42
```

In the chat: type `What hurricanes happened in 2020?` (Record-breaking 2020 Atlantic hurricane
season, with sources), ask it again (Super Cyclone Amphan), then `How many storms were there in
2020?` (13, eight names, "and 5 more", eight `hear` choices) and pick one. Type `hello`: the `hear`
choices stay. `Tell me about volcanoes in 2019` gives the in-character `noMatch`.
