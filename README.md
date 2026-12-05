# Museum of the Sea

> ## 👀 Teammates: preview the unified frontend on your computer
>
> This branch (`aliya-idea-gen`) is a **proposal**, not merged into `main`. It joins the storm
> intro (video, Poseidon rising, thunder) with our chat UI from `main` (header, chat feed,
> message bubbles, starter chips, thinking indicator) and wires them to the session API:
> choices, typed questions, fact cards with sources, myth/history labels, mood, tokens, the
> journal, the quiz, the flood (the storm returns until you apologise) and the endings.
>
> **The visit needs the session API**, which is on `feat/changing-sea-engine` and not merged
> yet. Without it, the intro works but the visit shows "No route for POST /api/sessions".
>
> **1. Check you have Node.js 22 or newer** (run `node -v`). If not, install the LTS
> version from https://nodejs.org.
>
> **2. Get the branch.**
>
> If you have **not** cloned the repo yet:
>
> ```bash
> git clone https://github.com/ak25-dev-fullstack/museom_of_the_sea.git
> cd museom_of_the_sea
> git switch aliya-idea-gen
> ```
>
> If you **already** have the repo (commit or stash your own changes first):
>
> ```bash
> cd museom_of_the_sea
> git fetch origin
> git switch aliya-idea-gen
> git pull
> ```
>
> **3. Install and start** (from the repo root):
>
> ```bash
> npm install
> cp server/.env.example server/.env   # first time only
> npm run dev
> ```
>
> If `npm install` crashes with `Cannot read properties of null (reading 'edgesOut')`,
> run `npx npm@latest install` instead.
>
> **4. Open http://localhost:5173** in Chrome, Edge, Firefox or Safari.
> **Turn your sound on**, then click **Enter the storm**. Try **Skip intro**, then
> **Begin your visit**: walk through an exhibit, open the **Journal**, and **Leave the room**
> to see an ending. Reload to see **Continue your visit**. Resize the window to phone size.
> Stop the app with `Ctrl + C` in the terminal.
>
> **5. Go back to your own work** with `git switch main` (or your own branch).
>
> Feedback is welcome: leave a comment on the pull request or message Aliya.
> There is no login: a visit is an in-memory session, and the visit id is kept in
> `localStorage` so a reload can continue it.

An interactive conversational web app. You are a visitor to the Museum of the Sea, and your
guide leads you through galleries about the ancient Greeks and the sea. You talk to them
through branching dialogue, and your choices change their mood, what you learn, which galleries
unlock, and how your visit ends.

Built for the Bournemouth University Level 5 coursework _"Historical Figure – Interactive
Conversational Experience"_. The conversation is driven entirely by our own JSON content and
dialogue engine, with no generative AI at the core.

> **Status:** the changing sea room works end to end over HTTP: start a visit, walk the five
> exhibits, ask typed climate questions (answered with sourced facts) and list questions ("How
> many storms were there in 2020?"), and leave with an ending. Mood (the flood) and the quiz
> are the next engine slices (see `docs/rooms/changing-sea/HANDOVER.md`).

## Tech stack

| Layer    | Tools                                                                      |
| -------- | -------------------------------------------------------------------------- |
| Frontend | React 19, TypeScript, Vite                                                 |
| Backend  | Node.js, Express 5, TypeScript, Zod                                        |
| Security | helmet, CORS, express-rate-limit, input validation, central error handling |
| Testing  | Vitest, Supertest (API), React Testing Library (components)                |
| Quality  | ESLint, Prettier, GitHub Actions CI                                        |

## Getting started

### Prerequisites

- **Node.js 22 LTS or newer** (see `.nvmrc`). Odd-numbered versions such as Node 23 are not
  supported.
- npm 10 or newer.

### Install

```bash
git clone https://github.com/ak25-dev-fullstack/museom_of_the_sea.git
cd museom_of_the_sea
npm install
cp server/.env.example server/.env
```

`server/.env` holds local settings and secrets and is git-ignored. Never commit it.

### Run in development

```bash
npm run dev
```

This starts both apps:

- Client: http://localhost:5173
- API: http://localhost:3001 (the client reaches it through the Vite proxy at `/api`)

The site opens on the storm intro. **Begin your visit** starts a session (`POST /api/sessions`)
and opens the conversation with the guide.

## Scripts

Run these from the repo root.

| Command                 | What it does                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------- |
| `npm run dev`           | Start the API and the client with hot reload                                                |
| `npm test`              | Run all server and client tests                                                             |
| `npm run lint`          | Lint all code with ESLint                                                                   |
| `npm run typecheck`     | Type-check shared, server and client                                                        |
| `npm run format`        | Format all files with Prettier                                                              |
| `npm run format:check`  | Check formatting without changing files (used in CI)                                        |
| `npm run build`         | Production build of the client into `client/dist`                                           |
| `npm start`             | Start the API without hot reload                                                            |
| `npm run test:examples` | Run **all** changing-sea example conversations through the API (red until the API is built) |
| `npm run chat`          | Chat with the running API in the terminal (start `npm run dev` first)                       |
| `npm run import:events` | Rebuild `server/content/changing-sea/events.generated.json` from the research CSV           |

To run one workspace's tests, use `npm test -w server` or `npm test -w client`. For watch
mode, use `npm run test:watch -w server`. For a coverage report, use
`npm run test:coverage -w server`.

`npm test` runs only the example conversations listed in `server/tests/examples/enabled.ts`, so CI
stays green while the room is being built. `npm run test:examples` runs all of them. See
`docs/rooms/changing-sea/examples/README.md`.

### Room content and the content checks

The changing sea room's data lives in `server/content/changing-sea/`:

| File                    | What it holds                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------ |
| `events.generated.json` | All 366 climate events, generated from `docs/rooms/changing-sea/research/events.csv` |
| `nodes.json`            | Intro, hub and the 15 exhibit entries (agreed node schema plus `eventId`)            |
| `exhibits.json`         | The five exhibits, their entries and categories                                      |
| `quiz.json`             | Three quiz questions per exhibit                                                     |
| `templates.json`        | The guide's lines for every kind of reply, plus suggested questions                  |
| `lexicon.json`          | Word lists used to classify typed input (rude, repent, synonyms…)                    |
| `guide.json`            | Who the guide is: the only file that names the figure                                |

**Never edit `events.generated.json` by hand** (a Claude Code hook blocks it, and a test fails if it
drifts). When the spreadsheet changes, export its "Events" sheet to `events.csv` and run
`npm run import:events`. The script fails with a list of problems (missing or duplicate IDs, bad
years, events with no source, unknown columns…) and writes nothing if the data is wrong.

The server checks every content file with Zod when it starts, and stops with an error naming the
file and the field if anything is wrong. `npm test` also runs the content checks in
`server/tests/content/` (spec §12.3): curated events exist, quiz answers quote the facts word for
word, no unsupported cause claims, the lexicon is normalised, and every suggested question gets an
answer. It prints a `[content check]` report of known data problems to fix in the spreadsheet.

`npm run chat` accepts `--seed N` (e.g. `npm run chat -- --seed 42`) and the `API_URL` env var
(default `http://localhost:3001`). Type a number to pick a choice, any other text to ask a
question, and `/quit` to leave.

## API

| Method | Route                       | Description                                                                         |
| ------ | --------------------------- | ----------------------------------------------------------------------------------- |
| GET    | `/api/health`               | Health check: `{ "status": "ok", "uptime": 12 }`                                    |
| POST   | `/api/sessions`             | Start a visit: `{ "room": "changing-sea", "seed"? }` → 201 + view                   |
| GET    | `/api/sessions/:id`         | The last view again (resume after a reload)                                         |
| POST   | `/api/sessions/:id/turns`   | One turn: `{ "type": "choice", "choiceId" }` or `{ "type": "text", "text" }` → view |
| POST   | `/api/sessions/:id/choices` | Alias for a choice turn: `{ "choiceId" }`                                           |

Every view is a `TurnResponse` (types in `shared/src/index.ts`, spec §13.3): the guide's reply,
facts with their sources, choices, suggestions, progress and effects. The client never gets the
dialogue graph or the favour number. Sessions live in memory (2 hours idle, at most 1,000).

Errors: `400 VALIDATION_ERROR` / `INVALID_JSON`, `404 SESSION_NOT_FOUND` / `NOT_FOUND`,
`409 CHOICE_NOT_AVAILABLE` / `VISIT_ENDED`, `413 PAYLOAD_TOO_LARGE`, `429 RATE_LIMITED`, and
`501 NOT_IMPLEMENTED` for a choice whose engine slice isn't built yet (temporary).

Every error response has the same shape:

```json
{ "error": { "code": "NOT_FOUND", "message": "No route for GET /api/nope" } }
```

## Project structure

```
.
├── client/                  React frontend
│   └── src/
│       ├── api/             typed API client (the only place that calls fetch)
│       ├── assets/          media bundled by Vite (e.g. intro storm video)
│       ├── audio/           generated sound effects (Web Audio storm and thunder)
│       ├── components/      reusable UI (chat feed, fact cards, choices, journal, StormScene…)
│       ├── content/         UI wording that may change (guide name, intro text)
│       ├── hooks/           shared React hooks (e.g. lightning timing)
│       ├── pages/           top-level screens (IntroPage, VisitPage)
│       ├── state/           visit state: pure reducer, useVisit hook, saved visit id
│       ├── styles/          global styles and design tokens
│       ├── test/            test setup and API response fixtures
│       └── types/           UI types (chat messages, icons)
├── server/                  Express backend
│   ├── content/             dialogue and gallery data (JSON)
│   │   └── changing-sea/    the changing sea room's content (see above)
│   ├── src/
│   │   ├── app.ts           builds the Express app (used by tests)
│   │   ├── index.ts         checks the content, then starts the server
│   │   ├── config/          environment variable loading and validation
│   │   ├── content/         content schemas (Zod), loader, text normalising
│   │   │   └── import/      CSV parser and events import (used by import:events)
│   │   ├── engine/          conversation engine (pure functions, seeded wording)
│   │   ├── middleware/      validation, 404 and error handling
│   │   ├── routes/          API routes (health, sessions)
│   │   ├── services/        in-memory session store and the turns service
│   │   └── testing/         test harness for the example runner (tests only)
│   ├── scripts/             developer scripts (chat.ts, importEvents.ts)
│   └── tests/               api/, engine/, services/, content/ and examples/ tests
│       └── examples/        runs docs/rooms/*/examples/ through the API
├── shared/                  TypeScript types shared by client and server
├── docs/
│   ├── rooms/<room>/        each room's plan, spec and research
│   └── AI_USE_LOG.md        record of AI-assisted work (the brief requires it)
├── .claude/                 shared Claude Code settings and hooks
├── .github/                 CI workflow, PR and issue templates
├── CLAUDE.md                project context for Claude Code
└── README.md
```

## Contributing

1. Pick or create an issue, and assign yourself.
2. Create a branch: `feat/<issue-number>-short-name`, e.g. `feat/7-engine-conditions`.
3. Commit small, focused changes.
4. Open a pull request using the template, and link the issue (`Closes #7`).
5. Get one approving review from a teammate. CI must pass before merging.

Write JSDoc/TSDoc comments for significant functions, components and modules. Add tests with
every feature. If AI helped produce something you commit, add a row to `docs/AI_USE_LOG.md`.

### Using Claude Code

The repo includes shared Claude Code settings in `.claude/settings.json`. Test, lint and
type-check commands run without prompts, and after every edit Claude Code formats and lints
the changed file automatically (`.claude/hooks/`). Run `npm install` first so the hooks can
find Prettier and ESLint. Put personal settings in `.claude/settings.local.json`, which is
git-ignored.

## Team

| Member | Area                                   |
| ------ | -------------------------------------- |
| _TBC_  | Conversation engine and content schema |
| _TBC_  | API, sessions and security             |
| _TBC_  | Frontend core and dialogue UI          |
| _TBC_  | UX design, accessibility and CI        |
