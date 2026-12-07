# The changing sea: decision log

Decisions made in Phase 1 (design interview, 21 Nov 2026), so the report can cite them. Each
entry gives the decision, the options we considered, and why. Section numbers (§) point to
[`CONVERSATION_SPEC.md`](CONVERSATION_SPEC.md).

To change a decision: add a new entry that replaces the old one (say which), then update the spec
and the examples.

---

### D1. Storage: in-memory sessions, data in `server/content/changing-sea/`

- **Decision:** visits are anonymous in-memory sessions, with no accounts. Generated and
  hand-written room data live in `server/content/changing-sea/`.
- **Options:** SQLite with users and progress tables under `data/topics/changing-sea/` (the
  original backend plan); in-memory with data at the repo root.
- **Why:** the repo had already decided in-memory sessions and `server/content/`. With no
  accounts, nothing needs to persist, and losing visits on restart is accepted. SQLite would add a
  dependency, a schema and migrations for no user benefit. One content folder per room keeps the
  rooms consistent. (§4, §12)

### D2. One `/turns` route for clicks and typed questions

- **Decision:** `POST /api/sessions/:id/turns` takes `{ type: 'choice', choiceId }` or
  `{ type: 'text', text }`. `/choices` stays as a thin alias. (`/ask` was reserved for the
  optional AI extra at first; D21 later dropped it, and AI runs as a `noMatch` fallback inside
  `/turns`.)
- **Options:** separate `/choices` and `/questions` routes; reuse `/ask`.
- **Why:** both kinds of input go through the same classification order (a typed "sorry" and a
  clicked "Apologise" must behave the same), so one handler keeps that order in one place. Using
  `/ask` would make markers think the room uses an LLM. (§3, §13.1)

### D3. Mood is the shared `favour`; the flood is a flag

- **Decision:** the guide's mood is the existing `favour` number. The flood is
  `flags.flooded`.
- **Options:** a new irritation level (0–8+) for this room only; irritation that drives favour.
- **Why:** one mood system to explain and test. The existing favour conditions and text variants
  keep working, and other rooms (and any museum ending) can read how this room went. (§8)

### D4. Agreed node schema plus `eventId`, and answer templates

- **Decision:** intro, hub and exhibit entries are nodes in the agreed schema, with one optional
  new field `eventId` that pulls facts from the generated event data. Answers to typed questions
  are built from per-category templates that wrap the fact fields word for word.
- **Options:** lines per mood (original plan); every event as a node with its facts copied in.
- **Why:** facts live in one place (generated from the spreadsheet), so they can't drift. The
  graph checker still works. 366 copied nodes would break the "never hand-edit facts" rule. (§11.1,
  §12.1)

### D5. Hub with free exhibit order; leave at any time except during the flood

- **Decision:** the intro is a hub offering five exhibits in any order. Typed questions work
  everywhere. `leave` is in every view **except while flooded**, when the only choice is
  `apologise`.
- **Options:** a fixed linear tour; exhibits that unlock in sequence.
- **Why:** free order gives real agency with no dead ends (UX marks). The museum's gallery unlocks
  already show the unlock mechanic. Removing `leave` during the flood (amended after review,
  matching D9) makes the flood a real consequence instead of something to walk away from. (§7.1)

### D6. Five exhibits, three curated events each

- **Decision:** Warming waters, Ice and the poles, Storms and floods, Rising seas, What mortals
  have done, using the 15 events in §7.2.
- **Options:** the same with some events swapped; four exhibits (drop Rising seas).
- **Why:** all are ocean-relevant and cover 2020–2026. They include three events with a source
  climate link, so the guide can state a cause where the data does. "What mortals have done"
  covers the room's second theme. 15 entries is enough for a 6-minute demo without padding. (§7.2)

### D7. Matching typed questions: normalise, filter, scored pick

- **Decision:** normalise the text, pull out years, category synonyms, topic words and known
  words, filter the events, then sort by Ocean link, then Climate link, then Year, then ID
  (highest first), skipping events already told. "Most recent" is Year then ID, descending; the
  free-text Date column is never parsed.
- **Options:** a fixed phrase → event lookup table; TF-IDF or fuzzy similarity.
- **Why:** deterministic and explainable, so every case can be an exact test. It handles
  combinations like "storms in 2022" that a lookup table would miss, and shows technical depth
  without an LLM. Fuzzy matching stays a possible later extra. Parsing dates like "Sep 2019 – Mar
  2020" would be fragile, while IDs are already in order within a year. (§6)

### D8. Favour numbers

- **Decision:** start 0, clamp −10..+10. Rude −3, off-topic −1, new typed answer +1, correct quiz
  answer +1. The flood starts at favour ≤ −5. All numbers in one `moodConfig` object.
- **Options:** gentler (flood at −8); harsher (rude −5, so one rude message floods).
- **Why:** two rude messages flood the room, so it's easy to show in the demo, but a polite visitor
  never floods by accident. +1 only for a new event stops farming favour by repeating a question.
  (§8)

### D9. The flood: only an apology works; repenting sets favour to −2

- **Decision:** while flooded, all other text gets a flood reply and changes nothing, and the only
  choice is `apologise`. Repenting clears the flood, sets favour to −2 and sends the `calm`
  effect. A rude message straight after (−2 − 3 = −5) floods again, on purpose.
- **Options:** block all input for a number of turns; reset favour to 0 on repent.
- **Why:** a timeout takes away agency; a reset to 0 would make rudeness free ("be rude, say sorry,
  back to normal"). −2 means forgiven, but on thin ice. (§8.2)

### D10. Quiz after each exhibit; one token per exhibit

- **Decision:** after all three entries of an exhibit are seen, the visitor can take a
  three-question multiple-choice quiz. Two correct earns the token `token:<exhibitId>`. A wrong
  answer shows the correct fact with its source. After a fail, the visitor must re-read an entry
  before retrying.
- **Options:** one question and one token per entry (15 tokens); typed answers.
- **Why:** five tokens are clear progress for the visitor and the hub. Choice answers are marked
  exactly, so tests are exact and visitors aren't failed for spelling. Re-reading before a retry
  stops guessing through. Tokens reuse the existing `learn` / `knows` mechanics. (§9)

### D11. The room has its own ending, decided by tokens

- **Decision:** `leave` ends the visit with one of three endings: 5 tokens Keeper of the Tides,
  2–4 Student of the Sea, 0–1 Landlubber. Favour changes only the farewell wording. After the
  ending, turns return `409 VISIT_ENDED`.
- **Options:** feed tokens into the museum-wide trial only; endings by favour; 4–6 endings by
  tokens × favour.
- **Why:** the room can be finished and tested on its own before the other rooms exist. Basing the
  ending on learning, not politeness, fits an educational brief. Tokens and favour stay in the
  shared state, so a museum trial can still use them later. (§10)

### D12. One `TurnResponse` view; favour shown only as a band

- **Decision:** every turn returns one view (§13.3) with reply, facts with sources, choices,
  suggestions, quiz info, progress and effects. The client gets `favourBand` (`warm`, `neutral`,
  `cold`, `stormy`), never the favour number.
- **Options:** the same with the raw favour exposed; a minimal text-and-choices response.
- **Why:** the client never sees the dialogue graph, and sources always arrive with the fact. Hiding
  the number stops gaming it and lets us retune numbers without changing the client. The
  FavourMeter shows the band. (§8.1, §13.3)

### D13. Edge cases

- **Decision:** empty or whitespace text → 400; over 300 characters → 400 (10kb body limit as a
  backstop); questions outside the data or years → `noMatch` with no favour change; a repeated
  question → the next untold event, then `alreadyTold`; off-topic means no climate or sea words at
  all.
- **Options:** treat every unmatched question as off-topic; reject repeats with a 409.
- **Why:** an honest question the guide can't answer shouldn't cost favour, or a curious visitor
  could flood the room. Repeating a question is normal in conversation, so it isn't an error.
  (§14)

### D14. Rude, repent and meta word lists in `lexicon.json`

- **Decision:** word lists live in content, matched as whole words or phrases on normalised text.
  Rude is checked before repent. An apology when not flooded gets `noNeed` and changes nothing, **at
  any favour level** (amended after review: no longer "only when favour < 0").
- **Options:** lists hard-coded in the engine; a sentiment library.
- **Why:** content can change without code. Whole-word matching avoids false positives like
  "Scunthorpe". A library would be a new dependency (blocked) and less predictable. Making
  apologies matter only during the flood keeps one clear rule. (§5, §12.2)

### D15. The cause rule covers the guide's own words

- **Decision:** the guide's lines may say climate change caused or worsened an event only when the
  event's Climate link is filled. Quoted fact text is the source speaking and is shown as is. A
  Phase 3 check lists the 10 rows whose What happened states a cause while Climate link is empty,
  so their Climate link can be filled in the spreadsheet.
- **Options:** swap CL-2026-034 out of the Rising seas exhibit and keep the rule strict; hide all
  10 mismatched rows until fixed.
- **Why:** changing a quote would break "facts word for word". The mismatched rows are mostly
  attribution studies, some of the most relevant content, so hiding them would weaken the room. The
  real fix belongs in the source data. (§11)

### D16. Classification order, seeded wording and authored quiz content (defaults)

- **Decision:** input is classified in the order rude → repent → quiz answer → choice → climate
  question → meta → off-topic (list questions were later added before climate questions, D19). Each session has a `seed` that only picks between equivalent guide
  lines. Quiz wording and wrong options are authored content; the correct option quotes the fact
  word for word.
- **Options:** other orders (e.g. climate question first); unseeded random wording; quiz options
  generated from data.
- **Why:** rude first means an apology can't hide an insult. A fixed seed makes replies
  replayable and testable while still varied. Authored quizzes read better than generated ones, and
  quoting the fact keeps the right answer accurate. (Defaults adopted in the plan; §5, §9.1,
  §12.4)

### D17. A neutral "meta" input kind

- **Decision:** greetings and questions about the conversation itself (hello, help, who are you,
  what can I ask) get a `meta` reply with suggestions and no favour change. They're checked after
  climate questions and before off-topic. Phrases live in `lexicon.meta`.
- **Options:** treat them as off-topic (−1); check them before climate questions.
- **Why:** saying hello or asking for help is polite, not off-topic, so it shouldn't cost favour.
  Checking climate questions first means "what can you tell me about storms?" is still answered as
  a question. (Added after review; §5)

### D18. A flood pauses an in-progress quiz

- **Decision:** if the flood starts during a quiz, the quiz state is kept. After repenting, the
  same question is shown again with earlier answers kept.
- **Options:** cancel the quiz on flood; count the flood as a failed quiz.
- **Why:** the flood is a mood consequence, not a test result. Losing quiz progress as well would
  punish twice, and resuming in place is easy to show and test (example 10). (Added after review;
  §8.2, §9)

### D19. List questions ("how many…", "list…")

- **Decision:** a typed question with a count phrase (`how many`, `list`, `count`, `name all`…)
  and climate filters gets a `list` reply. It uses the same filters and order as a normal
  question, gives the total "in my records", names up to 8 events (then "and N more"), and offers
  a `hear.<id>` choice for each. No favour change. Hearing one counts as an answer (+1 if new).
  It is checked after choices and before ordinary climate questions.
- **Options:** answer only with the top event (no count); list all matches with no cap; typed
  follow-ups ("tell me about the third one") instead of choices.
- **Why:** "how many" questions are natural, and a single event would answer the wrong question.
  Eight names fit on a phone screen. "In my records" keeps the count honest, because our 366 rows
  are a selection, not every event in the world. Choices to hear one turn a list into a branch the
  visitor controls, with no fuzzy follow-up parsing. No favour for the list itself stops farming. A single match is still a list (the visitor asked for
  a count), and a list asked during a quiz leaves the quiz untouched.
  (Added after review; §6.5, example 14)

### D20. Exhibit context in matching

- **Decision:** when the visitor is inside an exhibit (`currentNodeId` is `cs.<exhibit>.1–3`), the
  first sort key for typed questions and lists is "the event's Category is one of this exhibit's
  `categories`" (listed in `exhibits.json`). It only reorders candidates and never filters them,
  and an exact event name still wins.
- **Options:** no context; filter to the exhibit's categories only; a score bonus mixed with the
  other keys.
- **Why:** "What happened in 2020?" asked in front of the ice exhibit should bring up ice, which
  makes the guide feel aware of where the visitor is standing. Filtering would hide relevant
  answers from other categories. A plain first sort key is exact and testable, while a weighted
  bonus would be hard to explain. (Added after review; §6.3, §6.6, example 15)

### D21. Optional AI fallback on `noMatch` (off by default)

- **Decision:** the module leader approved an optional AI extra; it is built later. Design only
  for now: on a `noMatch` reply to typed text (not while flooded), if `AI_ENABLED` is on, a separate
  server-side service may answer instead, as reply kind `aiAnswer` labelled **"AI, unverified"**,
  with no facts, no favour change and nothing added to `told`. Keys live only in env vars, read in
  `config/env.ts`. AI is never called from the engine or the frontend. Any failure falls back to
  the normal `noMatch`. Off by default, and all tests run with it off.
- **Options:** no AI at all; AI through the reserved `/ask` route only; AI for every question.
- **Why:** the brief allows AI only as an extra outside the core conversation, through Express.
  Running it only on `noMatch` means it can never replace a sourced, word-for-word fact, and the
  label makes clear its answer is not from our data. Keeping it in a service outside the pure
  engine keeps the engine testable and the core AI-free. Off by default keeps tests deterministic
  and costs at zero. (Added after review; §3, §17)

### D22. Sessions expire after 2 hours without a request (wording fix to §13.5)

- **Decision:** a session's idle time is counted from its last **request** that finds it (a `GET`
  or any turn, including a refused one), not from its last successful turn. §13.5 now says
  "without a request".
- **Options:** count only successful turns, so a visitor who only reloads the page (`GET`) still
  expires; count every request.
- **Why:** the session store (`server/src/services/sessionStore.ts`) marks a session active
  whenever it is read or written, so a visitor who has the page open and resumes it is not
  dropped. The spec said "without a turn", which didn't match the code. This is a wording fix,
  not a behaviour change. (Stage 1 check, 5 Dec 2026; §13.5)

### D23. The flood's choices, lines and repentance (engine slice 3)

- **Decision:**
  1. After repenting, the visitor gets the **current node's choices**, so `hear.*` choices from a
     list asked before the flood are dropped (§8.2 read literally). A paused quiz (slice 4) will
     resume its question instead (D18).
  2. The turn that **starts** the flood uses the `flood` lines and `effects: ["flood"]`. Every
     later turn while flooded uses the `stillFlooded` lines with no effect. Both are reply kind
     `flood`.
  3. Whether flooded text is a repent is decided by the normal classifier, so rude still beats
     repent while flooded: "sorry, you idiot" keeps the room flooded.
  4. While flooded, every view offers only `apologise`, whatever reply built it. That includes a
     view rebuilt from a stored flooded state (the test harness).
  5. The `apologise` choice is only handled while flooded. When not flooded it isn't on screen,
     so it is refused with `409 CHOICE_NOT_AVAILABLE`. A typed apology when not flooded is still
     `noNeed` (D14).
- **Options:** keep the `hear.*` choices from before the flood; use the `flood` lines on every
  flooded turn; let any apology word end the flood even next to an insult.
- **Why:** the flood is a reset of the conversation. Coming back to a list the visitor may no
  longer have on screen would be confusing, and the list can be asked for again for free. Two
  sets of lines make the start of the flood feel like an event and the turns after it like a
  wall, while the client still only needs to check the `flood` kind. Reusing the classifier keeps
  one rule for what counts as rude, and an insulting "apology" shouldn't calm the sea. Enforcing
  `apologise` in one place (`buildResponse`) means no other choice can leak into a flooded view.
  (Engine slice 3, 6 Dec 2026; §5, §8.2, examples 07–09)

### D24. How the quiz runs, and no more "not built yet" (engine slice 4)

- **Decision:**
  1. During a quiz the visitor stays on the entry where they chose `quiz.start`
     (`currentNodeId` doesn't change). The result and `quiz.stop` both go to `cs.hub`.
  2. Reply texts: `quiz.start` is a start line, then question 1. An answer is a "correct" or
     "wrong" line, then (if wrong) the entry's fact word for word, then the next question, or
     after the third answer the pass or fail line. So a wrong third answer still shows its fact,
     before the result. The fact also goes in `facts` with its sources. It isn't added to `told`
     again (the visitor read all three entries before the quiz).
  3. `quiz.stop` uses reply kind `hub` (no new kind): a stop line, then the hub's text.
  4. Repenting with a paused quiz is reply kind `repent`: the apology line, then the same
     question, with its options, `quiz.stop` and `leave` (D18).
  5. A state restored with a quiz in progress (the test harness, or `GET`) shows the current
     question as reply kind `quiz`, or the flood if flooded.
  6. `NOT_IMPLEMENTED` (501) is removed from the engine and the service. Every choice the engine
     offers is handled, so a turn is only refused as `CHOICE_NOT_AVAILABLE` or `VISIT_ENDED`. A
     test walks the room from several states and takes every offered choice.
  7. **Known limit, not capped:** a visitor can fail a quiz on purpose, re-read an entry and retry,
     earning +1 favour for each correct answer every time. We accept this: favour is clamped at
     +10, it only changes the guide's wording (the band and the farewell), never the ending, and
     the client never sees the number. If it matters later, the fix is to give the +1 only on an
     exhibit's first attempt.
- **Options:** move the visitor to a quiz node; a new `quizStop` reply kind; a new reply kind for
  resuming; cancel the quiz on repent; cap quiz favour per exhibit now.
- **Why:** staying on the entry means `leave`, typed questions and exhibit context (§6.6) work
  during a quiz with no extra state, and the result already says where to go next. Reusing `hub`
  and `repent` keeps the client's list of reply kinds unchanged. Showing the fact before the
  result means a visitor always sees the right answer, even on the last question. Removing the 501
  means the type system and a test, not a comment, guarantee that an offered choice works.
  (Engine slice 4, 6 Dec 2026; §9, §10, §13.4, examples 10 and 17; resolves HANDOVER open
  question 8)

### D25. Follow-ups and layered answers

- **Decision:**
  1. A typed `answer`, a `hear.*` choice and `alreadyTold` show only **layer 1** of an event
     (opener, Event, Date, What happened, the 2026 caveat). Human impact (layer 2), the Climate
     link (layer 3), and the Notes and a related event (layer 4) come one at a time through
     follow-ups. Exhibit entries and a wrong quiz answer still show layers 1–3 at once.
  2. Follow-ups ("tell me more", "why?", "explain", "expand", "what happened next?"…) refer to
     the last event told (`changingSea.focus`) and show the next layer that has something in it,
     as a new reply kind **`followUp`**. They cost and earn no favour and add nothing to `told`.
     `changingSea.depth` records the layers shown per event, so text is never repeated, even
     when the visitor comes back to an event later.
  3. No focus, or no layer left → `noMatch`.
  4. "Another one" tells the **related event** (same Category and Year first, then same Category,
     untold, in the usual sort order) as an ordinary `answer` (+1 if new), which becomes the new
     focus.
  5. A text is a follow-up only if nothing but stop words is left once the follow-up phrase is
     removed, so "tell me more about hurricanes" is still an ordinary question.
- **Options:** keep the full answer and let follow-ups jump straight to notes; a separate
  follow-up per layer ("why" = climate link only); treat "another one" as "tell me more"; keep the
  follow-up context on the client.
- **Why:** visitors naturally ask "tell me more" and "why?". Before, these fell through to
  `offTopic` and cost favour, and a full answer left nothing to expand into. Layers make the
  conversation feel like it goes deeper, and skipping an empty Climate link keeps the cause rule
  (D15) automatic. A "why?" about an event with no Climate link gets the next layer, never an
  invented cause. Keeping `focus` and `depth` in the server state keeps the engine pure and the
  client view-only. (6 Dec 2026; §4, §5, §6.4, §6.7, §11.1, example 19)

### D26. Topic word with unknown words, and sea words with no match, are `noMatch`

- **Decision:**
  1. When a question's only filters are topic words ("sea", "ocean"…) and it also has a word
     nothing recognises ("why is the sea **salty**?"), the answer is `noMatch`, not the top-ranked
     event of all 366. Words from the meta, follow-up and "another" lists don't count as unknown.
  2. A new `lexicon.domain` list holds sea and climate words the records don't filter on
     (sharks, plastic, tsunami, endangered…). Text that is not a climate question but has a domain
     word gets `noMatch` (0 favour) instead of `offTopic` (−1). It is checked after the climate
     check, so a domain word that is also in the name index still finds its events.
- **Options:** drop topic words as a climate signal; make every unknown word a `noMatch`;
  stemming or fuzzy matching.
- **Why:** answering "why is the sea salty?" with the 2020 hurricane season looks broken, and
  punishing "are sharks endangered?" as off-topic punishes the visitor for staying on the theme.
  `noMatch` is honest and stays in character (it names what the records hold). Topic-only
  questions with no unknown words ("tell me about the ocean") still get an answer, as before.
  (6 Dec 2026; §5, §6.2 step 6, §6.3 step 1, §12.2, example 19)

### D27. Typed quiz answers

- **Decision:** during a quiz (not flooded), typed text that isn't rude or repent counts as an
  answer when it names exactly one option: the letter (`b`, `B)`, `option b`, `I think it's b`),
  the option text with only stop or lead words around it, or a part of the option text of 2+
  characters (`21.02` for `21.02 °C`). It is marked exactly like clicking the option. Text that
  matches two options, or none, is handled as ordinary text.
- **Options:** buttons only (as before); accept letters only; fuzzy matching of option text.
- **Why:** visitors type answers in a chat, and "b" used to be off-topic (−1) in the middle of a
  quiz. Requiring exactly one match keeps marking exact, and checking rude first means "b, you
  idiot" is still rude. (6 Dec 2026; §5, §9, example 19)

### D28. Small talk: greetings, "how are you", thanks, goodbye, "ok"

- **Decision:**
  1. A new `lexicon.smallTalk` with five groups: `greeting`, `howAreYou`, `thanks`, `bye`, `ack`.
     Greetings move out of `meta`, which keeps help and "who are you".
  2. A text that is **only** small-talk phrases and stop words gets a short line from that
     group's `replies.smallTalk` lines. When several groups match, the first in the order
     howAreYou → thanks → bye → greeting → ack answers. The reply kind is `meta` (no new kind),
     with suggestions, the choices kept, and **0 favour**.
  3. Small talk is checked after follow-ups and before list and climate questions. Follow-up
     and "another" phrases may have small talk around them ("thanks, tell me more"), and
     small-talk phrases never count as unknown words.
  4. The guide's name (from `guide.json`, never hard-coded) may appear too: "good evening, <name>"
     and "thanks, <name>" are small talk. The name alone is not.
  5. "bye" never ends the visit. Its lines point to Leave the room, which stays a choice.
  6. "yes" and "no" are left out for now. After "Shall I tell it?" they mean something else,
     which is a separate decision.
- **Options:** a new `smallTalk` reply kind; give thanks +1 favour; let "bye" leave; keep
  greetings as plain `meta`.
- **Why:** "thanks!" and "ok" were off-topic (−1), and "great, thanks" told a random event,
  because "great" is a word from an event name. That punished polite visitors and looked broken.
  Requiring the text to be small talk alone means "hello, tell me about hurricanes" is still a
  question, and checking it before climate questions stops name-index words like "great" from
  matching. Reusing `meta` means the client needs no change. No favour for politeness avoids an
  easy way to farm it. (6 Dec 2026; §5, §6.2 step 6, §6.7, §12.2, example 13)

### D29. Exact in the fact card, retold in speech

- **Decision:**
  1. The reply text is the guide **speaking**; `facts[]` is the **fact card** with the source's
     exact fields and links. The old rule "facts word for word" now applies to the fact card only.
  2. The 15 curated events get hand-written spoken retellings in `retellings.json`, one per layer
     the event has (What happened, Human impact, Climate link, Notes): short sentences, first
     person where natural, dates and units said as speech (°C → degrees Celsius, % → per cent).
     They change no number, name, date or place and add no fact. The loader checks the ids and
     that a layer is retold exactly when the event has it; a content test checks every number
     (digits and number words) against the event's data and that each quiz answer's numbers are
     in its entry's retelling. A person reviews names, places and meaning.
  3. The other 351 events use seeded `layer1` templates ("This was {event}, {when}.
     {whatHappened}") with the date said as speech (`spokenDate`), and spoken lead-ins ("And the
     cost to mortals?") before the exact Human impact, Climate link and Notes.
  4. Lead-ins that cite are removed ("Of the climate, the source says this:", "Here is what the
     record says.", "The record carries a note:"); a content test bans them.
  5. The cause rule (D15) is unchanged: a retelling claims a cause only when the Climate link is
     filled or the source's own What happened says so.
- **Options:** keep quoting word for word; hand-retell all 366 events now; generate retellings
  with an LLM (not allowed in the core conversation); retell at runtime with rules (too fragile to
  keep numbers safe).
- **Why:** quoting the record made the guide sound like a database. The fact card keeps accuracy
  and sources visible, so speech can sound natural. Hand-written retellings for the curated
  events (the ones every visitor sees) give the best voice where it matters most, and the
  number test makes "no changed numbers" checkable rather than a promise. Templates keep the
  other events exact. (6 Dec 2026; §11, §11.1, §12)

### D30. Follow-ups that end cleanly, fewer openers, and typed topic words in the pick

- **Decision:**
  1. Layer 4 speaks only **spoken Notes**: the Notes without the 2026 caveat and without
     sentences that only name a source. 42 events had only the caveat as notes, so "why?" repeated
     it.
  2. The related event is never read out (`relatedLead` is removed). It is offered as a `hear.*`
     choice on the event's last layer.
  3. With no layer left, a follow-up gets a `nothingMore` line (reply `followUp`, no facts) and the
     related event's choice, instead of `noMatch`.
  4. A typed `answer` or `hear.*` choice starts with an opener only on a new topic (a Category
     different from the focus event's).
  5. A new sort key after Ocean link: events whose Event, Location or Region contains a synonym
     phrase the visitor typed come first.
- **Options:** strip notes in the import script; keep `noMatch` at the end; filter (not rank) by
  the typed word, which made "storms" pick a minor 2026 land storm over the 2020 hurricane season.
- **Why:** a test conversation (`CONVERSATION_REWORK.md`, change 1) showed "why?" giving "2026
  figures may be revised. If you would hear of a kindred event, ask me of US moves to dismantle
  ocean observatory network.", every answer opening with a stock line, and "what about coral?"
  picking the hottest-day record. Keeping the notes untouched in the data keeps the fact card
  exact (D29); only the spoken layer changes. Ranking, not filtering, keeps the flagship events on
  top for broad words. (7 Dec 2026; §6.3, §6.7, §11.1, example 19)
