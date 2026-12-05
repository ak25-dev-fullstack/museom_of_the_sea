# Changing sea: handover after Phase 3 (data pipeline)

Branch `feat/changing-sea-content`, built on `feat/changing-sea-spec` (PR #8, still open, so this
branch's PR should go in after it, or be retargeted to `main` once #8 merges). Not pushed.

## What is done

| Area                 | Where                                                                                       | Notes                                                                                                                                                                                                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CSV parser           | `server/src/content/import/csv.ts`                                                          | Small RFC 4180 parser, no package. Never trims or changes a value.                                                                                                                                                                                                                     |
| Events import        | `server/src/content/import/events.ts`, `server/scripts/importEvents.ts`                     | `npm run import:events` → `server/content/changing-sea/events.generated.json` (366 `Fact`s, spec §13.3). Word for word; only Yes/No → boolean, Year → number, empty → `null`. Fails with a full list of problems and exit code 1 on bad data. Deterministic: re-running gives no diff. |
| Schemas              | `server/src/content/schemas/` (`fact.ts`, `node.ts`, `room.ts`, `line.ts`), `categories.ts` | Strict Zod schemas for every file in spec §12. Content types stay on the server (not `shared/`).                                                                                                                                                                                       |
| Loader               | `server/src/content/loader.ts`                                                              | `loadContent()` validates every file plus the links between them, and throws a `ContentError` naming file and field. `server/src/index.ts` calls it before `listen`.                                                                                                                   |
| Text helpers         | `server/src/content/normalise.ts`                                                           | `normalise()` (§6.1), `containsTerm()` (whole word), `isNormalised()`. Pure, for the engine to reuse.                                                                                                                                                                                  |
| Hand-written content | `server/content/changing-sea/*.json`                                                        | `guide`, `exhibits`, `nodes` (intro, hub, 15 entries), `quiz` (§9.1, verbatim), `lexicon` (§12.2 + a profanity list kept out of the docs), `templates` (lines for every reply kind, openers for all 17 categories, farewells, endings, 8 suggestions).                                 |
| Content checks       | `server/tests/content/`                                                                     | All of spec §12.3, plus import, parser, loader and lexicon tests. 164 server tests pass (plus 1 todo).                                                                                                                                                                                 |
| Spot-check sheet     | `docs/rooms/changing-sea/SPOT_CHECK.md`                                                     | 10 events, CSV value next to JSON value, filled in by script.                                                                                                                                                                                                                          |
| Docs                 | `README.md`, `PLAN.md` (Phase 3 checklist), `docs/AI_USE_LOG.md`                            |                                                                                                                                                                                                                                                                                        |

## What is not done

- **Phase 3 gate, part 2:** the 10 events in `SPOT_CHECK.md` have not been checked by a person.
  This is yours to do and tick in `PLAN.md`.
- **No engine, no API, nothing in `server/tests/examples/enabled.ts`.** That is Phase 4 and 5.
  `npm run test:examples` is still 27 of 27 red at `POST /api/sessions` → 404, as expected.
- `yearly-indicators.csv` is **not imported**: nothing in the spec uses it yet.
- The guide's wording (`nodes.json`, `templates.json`) is a first draft by Claude Code. It passes
  the rules (no cause claims, no invented figures, noMatch rule, no guide name outside
  `guide.json`), but the team should read it for voice.

## The exact next step

**Phase 4, engine slice 1: room intro and moving through the dialogue with choices.**

1. Merge PR #8, then open a PR for this branch and get a review.
2. Fresh Claude Code session, plan mode, on a new branch from this one (e.g.
   `feat/changing-sea-engine-intro`).
3. Write the failing engine tests first in `server/tests/engine/`, with plain state objects
   (examples 01 and 02 show the expected views).
4. Build pure functions in `server/src/engine/` that take `ChangingSeaContent` (from
   `loadContent()`, passed in as an argument, never read from disk in the engine) and return
   `{ state, view }`.
5. Slice 2 (typed questions) should replace `server/tests/content/support/referenceMatcher.ts`
   with the engine's matcher in `suggestions.test.ts`, then delete the reference matcher.

## Data problems (reported by `npm test` as `[content check]`, never failing)

- **Fixed in the spreadsheet during Phase 3** (committed with this branch): Climate link filled in
  for CL-2024-019, CL-2025-018 and CL-2025-026; the 2026 caveat added to CL-2026-045's Notes.
- **Still open, 7 cause-mismatch rows** (What happened mentions a cause, Climate link empty):
  CL-2021-026, CL-2021-052, CL-2022-033, CL-2025-022, CL-2026-017, CL-2026-034, CL-2026-058.
  CL-2026-034 is a curated entry (Rising seas 2). The fact text is shown as is (D15); the guide's own
  lines there make no cause claim.
- **Possible 11th mismatch, not in the spec's list: CL-2022-012** (East Antarctica heatwave). What
  happened says "about 2 °C of it was attributed to warming", but Climate link is empty. I reported it
  rather than adding it to the list; decide whether to fill its Climate link.
- None of the 10 listed rows uses an exact §11 cause phrase, so the check reports the spec's list
  rather than trying to find mismatches itself.

## Open questions and decisions made along the way

- **Placeholders in guide lines.** Lines may use only `{guideName}`, `{total}`, `{items}` and
  `{more}`, and each template key allows a fixed subset (checked by the schema). The engine must
  fill them. The guide's name reaches lines only through `{guideName}`.
- **Template keys beyond the spec's short list:** `stillFlooded` (input while flooded, versus
  `flood` on the turn it starts), `listMore` (the `and N more` sentence) and the quiz lines
  `quizStart`, `quizCorrect`, `quizWrong`, `quizPass`, `quizFail`, `quizStop`. Check these suit
  the engine slices.
- **Speaker ids.** Every node's `speaker` is the guide's id (`poseidon`), as the agreed node schema
  requires, and the loader checks it matches `guide.json`. Swapping the figure means changing
  `guide.json` and the 17 `speaker` fields; the loader will say so if one is missed. The engine
  could take the speaker from `guide.json` instead.
- **Name index** (§6.2 step 4): the reference matcher follows `matcher.py` and leaves out words
  that are only digits or are synonym phrases. The spec text doesn't say this; the engine should
  match `matcher.py`, or the spec should be updated.
- **Lexicon kept to the spec's lists** (plus the profanity list), so `matcher.py` and the examples
  stay in step. For example, "COP28" already works through the name index, so no `cop28` synonym
  was added.
- **Quiz distractors from the same fact.** `q.warming-waters.1.a` (25.19 °C),
  `q.warming-waters.2.b` (68.2%) and `q.ice-poles.1.b` (17.5 °C) are real figures from the same
  event's What happened (the North Atlantic reading and earlier records), not the answer to the
  question. That fits §9.1 ("use real numbers"), but they are close calls for a visitor; review them.
- **Test output:** `server/vitest.config.ts` now sets `silent: false`. Vitest 5 otherwise hides
  console output from passing tests, which would hide the `[content check]` report.
- **Generated file and Prettier:** `*.generated.json` is in `.prettierignore`, so Prettier can't
  re-wrap it and break the "re-run gives no diff" test.

## How to check the work

From the repo root:

```sh
npm run import:events && git diff --exit-code server/content/changing-sea/events.generated.json
npm test                 # 164 server (+1 todo) and 3 client tests; read the [content check] lines
npm run lint
npm run typecheck
npm run format:check
python3 docs/rooms/changing-sea/examples/tools/check_examples.py   # 0 problems
npm run start            # prints "Loaded changing-sea content: 366 events", then listening
npm run test:examples    # still 27 failing at POST /api/sessions → 404 (expected until Phase 5)
```

Then go through `SPOT_CHECK.md` against the spreadsheet and tick the gate in `PLAN.md`.

To see the loader catch bad content, change `"correct": "b"` to `"d"` in `quiz.json` and run
`npm run start`. It stops with
`quiz.json → questions[0].correct: Invalid option: expected one of "a"|"b"|"c"`.
Undo the change afterwards.
