# Changing sea: handover after spoken retellings (D29)

Branch `feat/spoken-retellings`, cut from `fix/conversation-follow-ups` (main doesn't have the
layers yet). Not pushed. Merge order: slice 3 → slice 4 → conversation fix → this.

### Spoken retellings: exact in the fact card, retold in speech (D29; spec §11, §11.1, §12)

| Where                            | What it does                                                                                                                                                        |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `content/retellings.json` (new)  | Hand-written spoken retellings of the 15 curated events, one per layer the event has (26 texts). **Review these by hand**: names, places, meaning.                  |
| `schemas/retelling.ts`, `loader` | Zod schema; the loader fails if a retelling names an unknown event, retells a layer the event lacks, or leaves out one it has.                                      |
| `engine/tell.ts` (new)           | `spokenDate` (324 of 366 dates said as speech, the rest kept in brackets), `spokenLayer`, and `firstLayerText` / `factText` (moved here from `view.ts`).            |
| `engine/replies.ts`              | `followUpReply` speaks a layer through `spokenLayer`.                                                                                                               |
| `templates.json`                 | New `layer1` lines (`{event}`, `{when}`, `{whatHappened}`); spoken `impactLead`/`causeLead`/`notesLead`; `quizWrong` without "the record". No citing lead-ins left. |
| `scripts/chat.ts`                | Prints a fact card (exact fields + sources) under each reply.                                                                                                       |
| examples tools                   | `generate_examples.py` reads `retellings.json` (`said()`); `check_examples.py` accepts a retelling as included text. Examples 02, 03, 05, 13, 15, 18, 19 changed.   |

Tests (written first; 13 failed and 2 files could not load before the code):
`tests/content/retellings.test.ts` (coverage, numbers in digits and words, quiz answers in the
entry retelling, cause rule, sentence length ≤ 25 words, no citing lead-ins),
`tests/engine/tell.test.ts` (dates, layers, templates, fact card exact in a visit), 3 loader
cases; older tests now expect the retelling for curated events. **815 tests (814 pass, 1
skipped).** `test:examples`: 29 of 32 (only example 18's AI scenarios, as before).

**For the frontend owner:** `reply.text` is now speech. Show `facts[]` as a fact card under the
reply: the Event name and Date, What happened (and Human impact, Climate link, Notes when
present), and each source as a link. That is where the exact wording lives now.

**Flagged in review of the retellings:** "Word of it came on …" / "This was made known on …" for
CL-2026-047 and CL-2021-020, where the data doesn't say what the Date means; "struck" for Helene
(the data says "hit Florida"); "30 millimetres, give or take 6" for 30±6 mm.

---

# Earlier: handover after the conversation fix (follow-ups, layers, typed quiz answers)

Branch `fix/conversation-follow-ups`, cut from `feat/engine-slice-4-quiz` (slices 3 and 4 are
**not on `main` yet**). Merge slice 3 (`finish-engine` → `main`) and slice 4 first; then this PR
(target `feat/engine-slice-4-quiz`, or `main` once both have merged) shows only the conversation
fix. Not pushed. See `PLAN.md` for the checklists.

### Conversation fix (D25–D27; spec §4, §5, §6.2, §6.3, §6.7, §9, §11.1)

| Where                            | What it does                                                                                                                                                                        |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `engine/types.ts`, `turn.ts`     | New state `changingSea.focus` (last event told) and `depth` (layers shown per event). `focusOn` sets them on every answer, `alreadyTold`, `hear.*`, exhibit entry and wrong answer. |
| `engine/filters.ts`              | `isFollowUp` / `isAnother` (phrase + only stop words left); `Filters.unknown`; `onlyTopicAndUnknown`.                                                                               |
| `engine/classify.ts`             | New text kinds `followUp`, `another`, `domain`; order rude → repent → follow-up → another → list → climate → domain → meta → off-topic. `domain` → `noMatch`.                       |
| `engine/pick.ts`                 | Topic words + unknown words → `noMatch` (D26); `relatedEvent` (same Category and Year, then same Category).                                                                         |
| `engine/replies.ts`, `view.ts`   | `answerReply`/`alreadyToldReply` show layer 1 (`firstLayerText`); `nextLayer` and `followUpReply` (reply kind `followUp`). `factText` (full) stays for entries and wrong answers.   |
| `engine/quiz.ts`                 | `typedAnswer`: the letter, the option text, or a unique part of it (D27). `takeTurn` checks it after rude and repent, while a quiz is on.                                           |
| `shared`                         | `ReplyKind` gains `followUp`. **Frontend:** show it like an `answer` (text + the fact card).                                                                                        |
| `lexicon.json`, `templates.json` | New lists `followUp`, `another`, `domain`; new lines `notesLead`, `relatedLead` (`{event}`). Schemas updated.                                                                       |
| `examples/tools`, examples 03–19 | Answers expect layer 1 only (`first_layer`, `answer_excludes`); `matcher.py` has the unknown-word rule; new **example 19** (4 scenarios), enabled.                                  |

Tests (written first; 48 failed before the code): `tests/engine/followUp.test.ts` (new, 22 tests),
plus new cases in `classify`, `quiz`, `replies` and `lexicon` tests. Older tests that expected
the full fact in a typed answer were changed to the D25 rule.

**Small talk (D28, second commit):** `lexicon.smallTalk` (greeting, howAreYou, thanks, bye, ack)
and `replies.smallTalk` lines; `smallTalkGroup` in `filters.ts`; reply kind `meta`, 0 favour,
choices kept; "bye" points to Leave the room. Example 13 gains a "Small talk" scenario (34 failing
tests first).

**Seen in a 30-message run, not fixed (for review):** "is climate change real?" answers with the World Court opinion (the word "change" is in the
name index); "How did that affect people?" is not taken as a follow-up (it picks an event through
the known word "people"). Each is a lexicon or rule change for a later PR.

## What is done

The room runs end to end over HTTP: start a visit, walk the five exhibits, ask typed climate
questions and list questions, hear listed events, anger the guide into a flood and apologise,
take each exhibit's quiz for its token, and leave with one of the three endings. Every choice the
server offers now works: `501 NOT_IMPLEMENTED` is gone.

### Slice 4: the quiz and tokens (spec §9, §10; D24)

| Where                            | What it does                                                                                                                                                                                        |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `engine/quiz.ts` (new)           | Pure helpers: `questionFor` (the question a quiz is on), `quizChoices` (a/b/c with the option text, `quiz.stop`, `leave`), `answerOf` (reads `q.<exhibit>.<n>.<x>`), `quizView` (the `quiz` field). |
| `engine/turn.ts` `startQuiz`     | `quiz.start`: `quiz = { exhibitId, questionIndex: 0, answers: [] }`, a start line + question 1. The visitor stays on the entry (D24).                                                               |
| `engine/turn.ts` `answerQuiz`    | Correct: +1 (`moodConfig.correctAnswer`). Wrong: the entry's fact in the text and `facts`. After 3 answers: `quizResult`, hub; pass (≥ 2) → `token:<exhibitId>` + `token` effect, fail → `review`.  |
| `engine/turn.ts` `takeTurn`      | `q.*` is checked before other choices (§5 order); `quiz.stop` → hub with a stop line (kind `hub`). An unknown choice is now `CHOICE_NOT_AVAILABLE`, never `NOT_IMPLEMENTED`.                        |
| `engine/turn.ts` `floodedTurn`   | Repenting with a paused quiz gives the apology line + the same question, its options, `quiz.stop` and `leave`, with earlier answers kept (D18). The slice 3 TODO is done.                           |
| `engine/turn.ts` `nodeReply`     | A restored state with a quiz shows the current question (needed by example 17's setup and by `GET`).                                                                                                |
| `engine/view.ts` `buildResponse` | `quiz` comes from the state: `{ exhibitId, questionNumber, of: 3, paused }`, `paused` while flooded, `null` once ended.                                                                             |
| `types.ts`, `turnsService.ts`    | `NOT_IMPLEMENTED` and its 501 mapping removed, so the type system rules out a 501.                                                                                                                  |
| `scripts/chat.ts`                | Prints "Quiz: <exhibit>, question N of 3 (paused)", "Token earned!" and the ending with its tokens.                                                                                                 |

Tests (written first; 33 failed before the code):

- `tests/engine/quiz.test.ts` (33 tests): start, right/wrong answers, pass, fail, review and retry,
  a wrong 3rd answer shows its fact before the result line, no `quiz.start` with the token,
  `quiz.stop`, `leave` mid-quiz, typed text and lists mid-quiz, the flood pausing and repent
  resuming (typed and clicked), all three endings through real quizzes, farewell by band. The
  correct letters are typed in from spec §9.1, not read from `quiz.json`, and every option of
  every question is checked against them.
- `tests/engine/offeredChoices.test.ts`: a breadth-first walk from 6 start states (fresh, all
  entries seen, an exhibit's last entry, mid-quiz, flooded mid-quiz, a list mid-quiz) that takes
  every offered choice. It checks each is accepted, that a flooded view offers only `apologise`,
  and that no view offers the same id twice. It stops at 2,000 states (~3,700 choices, ~45 ms)
  and reaches every reply kind a choice can give.
- `tests/api/sessions.test.ts`: the old 501 test is replaced by a quiz over HTTP to a token.
- The purity test also starts from mid-quiz and flooded-mid-quiz states.
- 525 server tests passed after slice 4; **630 pass (1 skipped)** after the conversation fix and small talk.

### Examples: 29 of 32 scenarios pass under `npm run test:examples`

Enabled in `npm test`: **01–17 and 19**. Only example 18's three AI scenarios fail (its fourth, "AI is on
but not needed", passes already). The slice 3 handover's "18 (4 scenarios) ✗" was off by one.

### Checked in the terminal client (`npm run chat` against a live server)

- Seed 42: Warming waters quiz, rude twice mid-quiz (flood, "question 2 of 3 (paused)"), "sorry"
  (the same question 2 back), pass; Ice and the poles `quiz.stop` then a pass; all five tokens →
  **Keeper of the Tides**.
- Seed 7: one pass, then fail Ice and the poles (wrong answers show the fact and source), re-open
  the exhibit (`Take the quiz` is back), retry and pass → **Student of the Sea**.
- Seed 3: fail Warming waters (the wrong 3rd answer shows its fact) → **Landlubber**.

## What is not done

- **AI fallback (slice 5):** the harness accepts AI options and ignores them. It must never run
  while flooded (§17). Replay by seed (§12.4) is also slice 5.
- **The client doesn't use the API yet.** On `main`, `ChatPage` shows hard-coded demo messages.
  For the frontend owner, on top of slice 3's notes (storm on `flood`, keep it while
  `status === 'flooded'`, fade on `calm`, mood word from `progress.favourBand`):
  - show "Question N of 3" from `quiz`, and grey it out or mark it paused when `quiz.paused`;
  - quiz options are ordinary choices (`q.*`), shown before `quiz.stop` and `leave`;
  - celebrate the `token` effect and show `progress.tokens` (0–5) or the per-exhibit `token`;
  - the ending view has `ending.title`, `ending.tokens` and `facts` (everything learned, in order).
- Phase 3's gate part 2 (spot-check 10 events by hand) is still open.
- A favour-farming loop (fail, re-read, retry) is recorded in D24 as a known limit, not capped.

## The exact next step

**Engine slice 5: replay by seed and the AI fallback** (spec §12.4, §17; example 18).

1. Fresh session, plan mode, on a new branch from `main` once slices 3 and 4 are merged.
2. A replay test: the same seed and inputs give identical responses.
3. The AI fallback service outside the engine, off by default (`AI_ENABLED`), only on `noMatch`,
   never while flooded, labelled "AI, unverified", with a timeout and its own rate limit (D21).
4. Enable 18 in `enabled.ts`.

## Spec questions still open

1. **`alreadyTold` text** is built like an answer (§6.4 "Shows the fact again").
2. **A year outside 2020–2026 beats an exact name** (§6.3 step order).
3. **Years are de-duplicated** ("2020 and 2020" → `[2020]`).
4. **Suggestions on the intro.** §13.3 lists them for `meta`, `offTopic` and `noMatch` only;
   example 01 expects them at the intro.
5. **`factKind` at the hub** is `null`.
6. **Session id in the state.** The engine reads it from `lastView.sessionId`.
7. **`currentNodeId` after `leave`** stays where the visitor was.
8. **The name index** leaves out digit-only words and single-word synonym phrases, as
   `matcher.py` does.
9. **Fact dates in brackets.** An exhibit or wrong-answer text reads "(6 Feb 2020 (verified 1 Jul
   2021))" when the Date field has its own brackets. Wording only; `factText` could drop the outer
   brackets for such dates.

(Resolved in this slice: the 501 for on-screen quiz choices → D24.)

## How to check the work

```sh
npm test                 # 814 server pass (1 skipped); the client has no tests on this branch
npm run lint
npm run typecheck
npm run format:check
npm run test:examples    # 29 of 32 pass (only 18's AI scenarios fail)
python3 docs/rooms/changing-sea/examples/tools/check_examples.py
npm start                # then, in another terminal:
npm run chat -- --seed 42
```

In the chat: choose Warming waters, Next, Next, Take the quiz. Answer 2 (21.02 °C, right), type
`You are useless` then `Shut up, you idiot` (flood, "question 2 of 3 (paused)", only Apologise),
type `sorry` (the same question 2 comes back), answer 1 then 3 (pass, "Token earned!"). Then go to
Ice and the poles, read all three entries, take the quiz and get two wrong (fail, the facts shown).
Re-open the exhibit: Take the quiz is back. Leave the room to see the ending and everything
learned. `npm run chat` needs typed input: it stops if you pipe lines into it.

Follow-ups: ask `What hurricanes happened in 2020?`, then `tell me more` (human impact), `why?`
(climate link), `what happened next?` (the related event, with a choice to hear it), `expand`
(noMatch), `another one` (Super Cyclone Amphan). In a quiz, type `b` or `21.02` instead of
clicking.
