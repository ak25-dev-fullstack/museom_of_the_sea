# Changing sea: handover after engine slice 3 (mood, the flood, repentance)

Branch `finish-engine`, cut from `main` at b409685. Not pushed: review it, then open the PR. See
`PLAN.md` for the checklists.

## What is done

The room runs end to end over HTTP: start a visit, walk the five exhibits, ask typed climate
questions and list questions, hear listed events, anger the guide into a flood and apologise, and
leave with one of the three endings.

### Slice 3: mood, the flood and repentance (spec §5, §8; D23)

| Where                                 | What it does                                                                                                                                                                                                                              |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `engine/turn.ts` `moodConfig`         | Every mood number: `rude: -3`, `offTopic: -1`, `answer: +1`, `floodAt: -5`, `repentTo: -2`, clamp −10..+10.                                                                                                                               |
| `engine/turn.ts` `changeFavour`       | The only way favour changes: add, clamp, then start the flood if ≤ −5 and not flooded. Used by rude, off-topic and answers.                                                                                                               |
| `engine/turn.ts` `floodReply`         | Reply kind `flood`: the `flood` lines and `effects: ["flood"]` on the turn the flood starts, the `stillFlooded` lines and no effect after that.                                                                                           |
| `engine/turn.ts` `floodedTurn`        | While flooded, only a repent is acted on: the `apologise` choice, or text that `classifyText` calls `repent` (rude still wins, so "sorry, you idiot" stays flooded). Repent → favour −2, `effects: ["calm"]`, the current node's choices. |
| `engine/view.ts` `buildResponse`      | Any flooded state offers only `[apologise]`, whatever the reply asked for. `restoreView` on a flooded state shows the flood (`stillFlooded` lines).                                                                                       |
| `engine/turn.ts` (not-flooded branch) | The unreachable "`apologise` when not flooded" fallback is gone: availability returns 409 first. Typed "sorry" when not flooded is still `noNeed` (D14).                                                                                  |

- `hear.*` choices from before the flood are dropped after repenting (D23, §8.2).
- The purity test now also starts from a flooded state and sends "I'm sorry" and "sorry, you
  idiot".
- New tests: 14 in `turn.test.ts` (one runs 6 flooded inputs), the rewritten rude test, and 1 API
  test (flood → `leave` 409 → `apologise`). 489 server tests pass (1 skipped).
- `server/src/data/gods.json` and `mythological-creatures.json` (from commit 36dcd72 on `main`)
  failed `format:check`, so CI on `main` was red. They are reformatted with Prettier on this
  branch, with no data change (checked by comparing the parsed JSON). This could be its own
  commit.

### Examples: 21 of 27 scenarios pass under `npm run test:examples`

Enabled in `npm test`: **01–09 and 11–16**.

| Example          | Result | Why the rest fail                                                                     |
| ---------------- | ------ | ------------------------------------------------------------------------------------- |
| 10               | ✗      | `quiz.start` → 501: slice 4. Its flood-in-a-quiz scenario also needs the paused quiz. |
| 17               | ✗      | Needs the quiz view (question options, `quiz` field): slice 4.                        |
| 18 (4 scenarios) | ✗      | AI fallback: slice 5. Only `aiCalls`/AI reply fail.                                   |

## What is not done

- **Quiz (slice 4):** `quiz.start`, `q.*` and `quiz.stop` are refused with `501 NOT_IMPLEMENTED`.
  `quiz` in every view is `null`. A repent that ends a flood during a quiz must resume the same
  question (D18): see the `TODO(engine slice 4)` in `floodedTurn`.
- **AI fallback (slice 5):** the harness accepts AI options and ignores them. It must never run
  while flooded (§17).
- **The client doesn't use the API yet.** On `main`, `ChatPage` shows hard-coded demo messages;
  the old API client, `useVisit` and `VisitPage` were removed, `StormScene` is only on the intro,
  and nothing shows a mood word. So the storm and the mood word couldn't be checked in the
  browser. For the frontend owner: start the storm when `effects` has `flood`, keep it while
  `status === 'flooded'`, fade it on `calm`; show a mood word from `progress.favourBand`
  (`warm`/`neutral`/`cold`/`stormy`); show only `apologise` while flooded (the server already
  sends only that).
- Phase 3's gate part 2 (spot-check 10 events by hand) is still open.

## The exact next step

**Engine slice 4: the quiz and tokens** (spec §9, §10; examples 10, 17).

1. Fresh session, plan mode, on a new branch from `main` after this PR is merged.
2. `quiz.start` / `q.*` / `quiz.stop` in `engine/turn.ts`, the `quiz` field in `view.ts`, tokens
   as `token:<exhibitId>` knowledge, `review` after a fail. Remove the 501 and `NOT_IMPLEMENTED`.
3. A flood during a quiz pauses it (`quiz.paused: true`); repent shows the same question again
   with its options, `quiz.stop` and `leave` (D18). `buildResponse` already forces `[apologise]`
   while flooded, so only the repent path needs to change.
4. Enable 10 and 17 in `enabled.ts`.

Then slice 5 (replay by seed and the AI fallback; 18).

## Spec questions still open

1. **`alreadyTold` text** is built like an answer (§6.4 "Shows the fact again").
2. **A year outside 2020–2026 beats an exact name** (§6.3 step order).
3. **Years are de-duplicated** ("2020 and 2020" → `[2020]`).
4. **Suggestions on the intro.** §13.3 lists them for `meta`, `offTopic` and `noMatch` only;
   example 01 expects them at the intro.
5. **`factKind` at the hub** is `null`.
6. **Session id in the state.** The engine reads it from `lastView.sessionId`.
7. **`currentNodeId` after `leave`** stays where the visitor was.
8. **The 501 for on-screen quiz choices** isn't in §13.4. It is temporary.
9. **The name index** leaves out digit-only words and single-word synonym phrases, as
   `matcher.py` does.

(Resolved in this slice: what "choices stay as they were" means after repenting → D23.)

## How to check the work

```sh
npm test                 # 489 server (1 skipped)
npm run lint
npm run typecheck
npm run format:check
npm run test:examples    # 21 of 27 pass (table above)
npm start                # then, in another terminal:
npm run chat -- --seed 42
```

In the chat: `How many storms were there in 2020?` (eight `hear` choices), `You are useless`
(rude, `cold`, the `hear` choices stay), `Shut up, you idiot` (flood, `stormy`, `effects: flood`,
only Apologise), `Tell me about coral` (a different, "still flooded" line), `sorry, you idiot`
(still flooded), `I'm sorry` (repent, `calm`, `cold`, the room's choices without `hear`), then
`You are useless` (floods again at −5) and pick Apologise. `npm run chat` needs typed input: it
stops if you pipe lines into it.
