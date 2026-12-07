# Prompt chain: finishing the backend with the BM25 guide

Paste one prompt at a time into Claude Code. Start a **new chat** (`/clear`) for each prompt.
Each one is written to work on its own.

**Rules for the whole chain**

- After each step: read what changed, run the tests or `npm run dev` yourself, and only then
  go on.
- One step = one branch, made from the previous step's branch. The whole chain goes in as one
  pull request, reviewed by a teammate before merging.
- The old engine is on `feat/spoken-retellings`. Copy single files from it when needed; **never
  merge that branch**.

---

## Step 0: Talk to the team (no Claude)

Before any code, agree with Kaleb:

1. Clashes A–I in the plan, especially **A** (myth/history label), **E** (the server creates the
   session id) and **F** (AI only as a fallback, never polishing every reply).
2. Who builds what. A suggestion: Kaleb does BM25, insults, patience and the routes. You do the
   lore content (R1), the session store, and the conversation layer, suggestions and fallback
   (R2–R4).
3. Whether the changing sea covers antiquity to 2026, or 2020–2026 in depth.

Write the answers down. Steps 2–8 refer to them as "the team's decisions".

---

## Step 1: Save the old work and set up

```
I'm switching the backend to the design in "Poseidon Backend Guide (Team Edition).docx" on my
Desktop. First, keep my old work safe:
1. On branch fix/follow-up-and-openers, commit the uncommitted code as "reference only, not for
   merge" and push it. Leave docs/rooms/changing-sea/CONVERSATION_REWORK.md and
   PROMPT_CHAIN.md uncommitted.
2. Update main from origin, and create a new branch docs/bm25-backend-plan from it.
3. Convert the guide to markdown as docs/BACKEND_GUIDE.md, and move CONVERSATION_REWORK.md and
   PROMPT_CHAIN.md into docs/.
4. Update CLAUDE.md and README.md so they describe the BM25 architecture, not the old engine
   (the architecture section and the API table are out of date). Keep the hard rules.
Show me the diff before committing. Explain each step simply.
```

---

## Step 2: See what exists and what's missing

```
Read docs/BACKEND_GUIDE.md and docs/CONVERSATION_REWORK.md. Then compare them with what's on
origin/main and on any of Kaleb's open branches (for example origin/41-update-json-to-fit-a-set-schema).
Make a short table: each file in the guide's folder layout, whether it exists yet, who is
working on it (from git history), and what's missing. Don't change any code.
```

---

## Step 3: R1, the lore schema and content checks

```
Do change R1 from docs/CONVERSATION_REWORK.md on a new branch from the previous step's branch.
- Write a Zod schema for lore entries: start from the shape in server/src/data/the-changing-sea.json
  and add kind ("myth" | "history"), citations as { publisher, title, url }, followUps (up to 2
  short lines) and related (entry ids).
- Load and check every data file at startup (the guide's storage layer). A bad file must stop
  the server with a clear message.
- Content tests: every entry has a kind and a citation with a URL, every related id exists, ids
  are unique, and every number in poseidonDialogue also appears in historicalContext.
- Update the existing entries to the new shape. Where a fact is missing a URL, list it for me
  instead of inventing one.
Run npm test, lint and typecheck. Explain what you built in plain words.
```

---

## Step 4: Bring in the researched events

```
On a new branch from the previous step's branch: turn my researched 2020–2026 events into lore
entries.
- Copy docs/rooms/changing-sea/research/events.csv and server/content/changing-sea/retellings.json
  from branch feat/spoken-retellings (git show, don't merge).
- Pick the strongest 20–30 events (ocean link, a climate link, the 15 that have retellings first)
  and write a script that converts them to the R1 lore format: historicalContext from the exact
  CSV text, poseidonDialogue from the retelling where there is one, citations with the CSV's
  URLs, kind "history".
- Keep the old content rules: claim a cause only if the Climate link column says so, and add
  "may be revised" to 2026 figures.
- Name the output *.generated.json and never hand-edit it.
Show me 3 converted entries before converting the rest. I'll check them against the sources.
```

---

## Step 5: Sessions, validation and errors

Only if the team agreed in step 0 that this is yours.

```
On a new branch from the previous step's branch, build the guide's models/storage.ts using my old
session store as a starting point: copy server/src/services/sessionStore.ts,
server/src/middleware/validate.ts and server/src/errors.ts from branch feat/spoken-retellings
(git show, don't merge).
- Sessions in memory, behind an interface so storage can be swapped later. The server creates a
  random UUID; the client never chooses the id. Sessions expire after 2 hours.
- Zod schemas for POST /api/chat, /api/tribute and /api/reset bodies (mode must be exactly
  "learning" or "immersion", text 1–300 characters).
- Errors as { error: { code, message } }.
- Put the request and response types in shared/src/index.ts.
Add Supertest tests for bad input (400), unknown session (404) and a fake patience value sent by
the client (ignored). Explain the security choices simply, so I can use them in the report.
```

---

## Step 6: R2, the conversation layer

```
Do change R2 from docs/CONVERSATION_REWORK.md on a new branch from the previous step's branch. Build
server/src/services/conversationService.ts as pure functions, called by the chat controller
before BM25 (insults and lockout still come first, as in the guide).
For the word lists, reuse my old ones: copy the smallTalk, followUp and another lists from
server/content/changing-sea/lexicon.json, and look at how server/src/engine/classify.ts and
normalise.ts on branch feat/spoken-retellings detected them.
Handle, in order: small talk, follow-ups, "another one", then BM25 with no repeats (session
fields lastEntryId and seenEntryIds).
Add a replay test with these messages, none of which may get the out-of-scope reply and no
reply may repeat an earlier one: "hi", "how are you", "what is happening to the sea?", "what
about coral?", "why?", "tell me more", "another one", "is it getting worse?", "what can I
do?", "tell me a myth", "ok", "thanks".
Explain each part simply.
```

---

## Step 7: R3 and R4, suggestions and the fallback

```
Do changes R3 and R4 from docs/CONVERSATION_REWORK.md on a new branch from the previous step's
branch.
- Every /api/chat and /api/reset response gets suggestions: up to 3 questions, built from the
  session (tell me more → an unseen related entry → an untouched topic), plus a calming option
  when Poseidon is agitated or furious.
- Below the BM25 threshold: an in-character reply, by mood, that names 2–3 topics, with
  suggestions.
- Test: send back every suggestion offered during the step 6 replay conversation; none may hit
  the fallback.
Then wire the suggestions into the client's StarterChips through client/src/api/client.ts only.
```

---

## Step 8: Wrap up

```
Final checks before the 15 December deadline:
1. Run npm test, npm run lint, npm run typecheck, npm run format:check and npm run build from
   the repo root. Fix anything red.
2. Check every significant function, component and module has JSDoc/TSDoc.
3. Update README.md (setup, routes, folders) and CLAUDE.md.
4. Add entries to docs/AI_USE_LOG.md for the AI-assisted work in steps 1–7.
5. Write a one-page "design rationale" note for the report: why BM25 plus a conversation layer,
   how state changes the conversation (patience, offerings, suggestions), how myth and history
   are labelled, and the security choices.
List anything from the brief's hard rules that still isn't met.
```
