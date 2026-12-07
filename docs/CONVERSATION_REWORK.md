# Conversation rework plan (refined for the BM25 backend)

**Status:** R1–R4 built, 7 Dec 2026; insults, patience and tributes are not built yet.
Replaces the first version of this plan, which was written for the old rule-based engine.
**Based on:** _Poseidon Backend Guide (Team Edition)_ (the team's BM25 design) and the data on
`main` and `origin/41-update-json-to-fit-a-set-schema`.

## What changed since the first plan

- **PR #40 (7 Dec) removed the old changing sea engine from `main`.** The team is moving to the
  guide's design: one `POST /api/chat` route, BM25 keyword search over a lore JSON file, Poseidon's
  patience (3 → 0), insults, offerings, and learning/immersion modes.
- **The first plan's change 4 ("one chat, ask anything") is now the team's design.** Its other
  changes were fixes to the old engine and are dropped. The work is kept on
  `fix/follow-up-and-openers` for reference only; **don't merge it**.
- **The problems found in testing still apply.** They came from _how a conversation works_, not
  from the old engine. A BM25 search will hit most of them again unless the plan below covers them.

## What the guide already fixes

| Problem from the test conversation                  | How the guide's design handles it                                               |
| --------------------------------------------------- | ------------------------------------------------------------------------------- |
| Two ways to talk (exhibit mode plus free questions) | One chat only                                                                   |
| "What about coral?" picked the wrong event          | BM25 weights rare words such as "coral" above common ones                       |
| No answers to "what is El Niño", "tell me a myth"   | These are simply lore entries, found by search                                  |
| The fact card repeated the spoken reply             | Each entry has `poseidonDialogue` (spoken) and `historicalContext` (fact) apart |
| Off-topic questions punished                        | Only insults cost patience; anything else gets a fallback                       |

## What the guide doesn't cover yet

These will make the chat feel off again, so the plan adds them:

1. **Follow-ups.** "Why?", "Tell me more" and "Another one" have no rare words, so BM25 finds
   nothing and Poseidon gives the out-of-scope fallback. Visitors say these all the time.
2. **No suggested questions.** The response has no suggestions, so visitors have to guess what
   the lore covers. The frontend already has `StarterChips` waiting for them.
3. **Repeats.** Asking about a topic twice gives the same entry, word for word.
4. **Small talk.** "Hi", "how are you", "thanks" and "ok" fall below the BM25 threshold and get
   the out-of-scope reply.
5. **A flat fallback.** "I don't know that" with nowhere to go next ends the conversation.

## Clashes with the brief and our rules (settle these first)

| #   | The guide says                                             | The issue                                                                                                                                | Suggested fix                                                                                                                            |
| --- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| A   | Citations have no myth/history label                       | **Hard rule:** content must label myth and historical fact separately                                                                    | Add `kind: "myth" \| "history"` to every entry and every reply                                                                           |
| B   | Immersion mode drops citations                             | The myth/history label still has to show                                                                                                 | Drop the citation list in immersion, keep the `kind` badge                                                                               |
| C   | Citations are text only ("Classical Greek Cult Epigraphy") | "Historically grounded": vague sources are weak in the report and the demo                                                               | Give each citation a `publisher`, `title` and `url`. Reuse the 366 sourced events in `research/events.csv` for the 2020–2026 entries     |
| D   | Sessions are saved in `sessions.json`                      | The team decided on in-memory sessions. A file written on every message can corrupt when two requests overlap                            | Keep sessions in memory behind `models/storage.ts`, so a file or database can still be swapped in later                                  |
| E   | React sends `sessionId: "kiosk_01"`                        | A client-chosen id lets one visitor read or reset another's session (SE practice marks security)                                         | The server creates a random UUID on the first `/api/chat` or `/api/reset` and returns it                                                 |
| F   | Future phase: an LLM polishes every reply                  | **Hard rule:** no generative AI in the core conversation. D21 (module leader) allows AI only as a labelled fallback when nothing matches | Keep the guide's prompt idea, but only for below-threshold questions, off by default and labelled "AI, unverified"                       |
| G   | Choices change patience and offerings only                 | The brief wants choices that change the conversation (branching, consequences, unlocks)                                                  | Make suggestions depend on what the visitor has seen and on Poseidon's mood (change R3). Consider unlocking a topic after N entries seen |
| H   | No input validation or error format                        | Our rules: Zod on every route, errors as `{ error: { code, message } }`                                                                  | Add a Zod schema per route (mode must be exactly `learning` or `immersion`, text 1–300 characters)                                       |
| I   | The types file is `client/src/types/museumOfTheSea.ts`     | Our rules: API types live in `shared/`, and the client currently has `types/poseiden.ts`                                                 | Put the request and response types in `shared/src/index.ts` and import them on both sides                                                |

## The refined changes, in build order

Each change is one branch, made from the previous change's branch. The chain goes in as one
pull request.

### R1: Lore entry schema and content rules (content + loader)

Fix the content shape before writing code on top of it.

- **Schema** (Zod, checked at startup, as the guide's `storage.test.ts` asks): start from the
  `origin/41` shape (`id`, `title`, `topic`, `mood`, `keywords`, `historicalContext`,
  `poseidonDialogue`, `semanticConcepts`, `citations`) and add:
  - `kind`: `"myth"` or `"history"` (clash A)
  - `citations[]`: `{ publisher, title, url }` (clash C)
  - `followUps`: up to 2 more short spoken lines, for "tell me more" (used in R2)
  - `related`: ids of up to 3 other entries, for "another one" and suggestions (used in R2 and R3)
- **Content rules** carried over from the old engine (they were good):
  - **Say a cause only when the source does.** `poseidonDialogue` never claims climate change
    caused an event unless `historicalContext` says so.
  - **2026 figures are provisional.** Any 2026 figure is followed by "may be revised".
  - **Speech never changes a number.** A content test checks that every number in
    `poseidonDialogue` also appears in `historicalContext`.
- **Content test:** every entry has a `kind` and at least one citation with a URL (or is listed
  in `tests/content/missing-citation-urls.json` until it has one), every `related` id exists,
  and no two entries share an `id`.

**Files:** `server/src/data/*.json`, a schema next to `models/storage.ts`,
`tests/storage.test.ts`. **Size:** about 1 day, mostly content.

### R2: A conversation layer before BM25 (`conversationService.ts`)

A new, pure service the controller calls **before** `bm25Service`. It needs new session fields,
kept on the server: `lastEntryId`, `seenEntryIds`, and counts of the follow-up and small-talk
lines already used.

In order:

1. **Small talk:** greetings, "how are you", thanks, goodbye and "ok" get a short in-character
   line matched to the mood. No search, no patience change.
2. **Follow-up** ("tell me more", "why?", "go on"): the next unused `followUps` line of
   `lastEntryId`. If none is left: "That is all I will say of it", plus suggestions (R3).
3. **"Another one":** the first `related` entry not in `seenEntryIds`, then the first unseen
   entry with the same topic.
4. **"What can I do?":** the first unseen entry from _Ocean Governance & Recovery_.
5. **Otherwise, BM25.** If the best hit is already in `seenEntryIds`, take the next-best unseen hit
   above the threshold. Only if every hit is seen, give a short reminder, never the same full
   text again.
6. The reply's entry goes into `seenEntryIds` and becomes `lastEntryId`.

Insult handling and patience stay exactly as the guide says. This layer runs only when the
message isn't an insult and Poseidon isn't locked.

**Tests:** each step, plus a **replay test** built from the 15-turn test conversation that
started this plan ("how are you", "what is happening to the sea?", "what about coral?",
"why?", "is it getting worse?", "what can I do?", "tell me a myth", "ok", "thanks"…). None of
those may get the out-of-scope fallback, and no reply may repeat an earlier one.
**Size:** 1–2 days.

### R3: Suggested questions in every reply

Add `suggestions: string[]` (up to 3) to the `/api/chat` and `/api/reset` responses, built from
the session:

1. "Tell me more" when the last entry has follow-up lines left.
2. "Tell me about {title}" for an unseen `related` entry.
3. An unseen entry from a topic the visitor hasn't touched yet.
4. If slots are still free, unseen entries from topics already touched.
5. While Poseidon is agitated or furious: a calming option ("I meant no offence, great
   Poseidon"). This makes mood change the choices on offer (clash G).

Every suggestion must lead to a real answer when sent back. A test sends each suggestion
offered during the replay conversation back to `/api/chat` and checks that none hits the
fallback.

**Files:** `suggestionService.ts`, `conversationController.ts`, `shared/src/index.ts`.
**Size:** about 1 day.

### R4: A fallback that keeps the conversation going

Below the BM25 threshold, Poseidon says (in character, by mood) that his records don't hold that,
then **names two or three topics** and sends R3's suggestions. The optional AI fallback (clash F)
would plug in here, off by default.

**Tests:** the guide's "how to bake a cake" case, plus a check that the fallback always comes
with suggestions. **Size:** half a day.

## What we keep from the old engine

These pieces are still useful and are kept on the old branches:

- `research/events.csv` (366 events, each sourced with a URL) is the best source for the
  2020–2026 entries and their citations (R1).
- The 15 hand-written retellings in `retellings.json` can become `poseidonDialogue` lines.
- The content rules (cause rule, 2026 caveat, numbers unchanged) and the number-checking test
  idea (R1).
- The example conversation from this plan, used as the replay test (R2).

## Timing

| Change              | Size        | Needs    |
| ------------------- | ----------- | -------- |
| Settle clashes A–I  | one meeting | –        |
| R1 schema + content | ~1 day      | A, C     |
| R2 conversation     | 1–2 days    | R1, D, E |
| R3 suggestions      | ~1 day      | R2       |
| R4 fallback         | ½ day       | R3       |

That's about 4–5 days before the 15 December deadline. If time runs short, R2 matters most,
because follow-ups and small talk are what visitors type first.

## Questions for the team

1. **Clashes A, E and F** touch hard rules from the brief. Can we agree on the fixes before
   building on the guide?
2. **Who owns what?** The guide's services (BM25, insults, patience) look like Kaleb's area.
   R1 (content) and R2–R3 (conversation) could be Aliya's, so each person's work stays visible
   in GitHub.
3. **Scope of the changing sea room.** The new data runs from antiquity to 2026 (Titanic,
   SOLAS). The research covers 2020–2026 in depth. Do we keep the broad range, the recent
   depth, or both?
4. **The quiz and exhibits are gone.** Are we happy that patience, offerings and state-driven
   suggestions are enough "consequences" for the brief?
5. **Where does this guide live?** Settled: it is in the repo as `docs/BACKEND_GUIDE.md`.
