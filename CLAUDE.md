# CLAUDE.md: Museum of the Sea

Context for Claude Code sessions in this repo. Humans: see `README.md`.

## Project

Bournemouth University, Level 5 Software Engineering group coursework (team of four):
**"Historical Figure – Interactive Conversational Experience"**, worth 70% of the unit.
Deadline: **15 December 2026, 12:00 midday**. Marked on the app and source code, a 6-minute
demo video, a 12-page group report, and the GitHub history.

Repo: https://github.com/ak25-dev-fullstack/museom_of_the_sea

**Concept:** the user is a visitor to the Museum of the Sea. A guide/curator (currently
Poseidon; see open decisions) leads them through two rooms (decided 5 Dec 2026, replacing
the four rooms of 18 Nov): **the changing sea** and **mythological creatures**. The changing
sea is built end to end. Mythological creatures is a frontend-only room page for now
(`client/src/pages/PreparingRoomPage.tsx`, listed in `client/src/content/rooms.ts`), with no
content or engine yet.
The user talks to the guide through branching dialogue. Their choices change the guide's favour,
what they learn, which galleries unlock, a final quiz ("the trial"), and which ending they reach.
Content must be historically grounded and label **myth** and **historical fact** separately.

## Hard rules (from the brief: do not break these)

- **No LLM or generative AI for the core conversation.** Dialogue comes from our JSON content
  plus our own engine. AI may only be an optional extra, and any AI call must go through
  Express, **never from the frontend**, with keys in env vars only. The module leader approved it
  (decision D21 in `docs/rooms/changing-sea/DECISIONS.md`): off by default (`AI_ENABLED`), used
  only as a fallback when the engine returns `noMatch`, in a service outside the engine, labelled
  "AI, unverified". There is no separate `/ask` route.
- The backend must do real work (state, logic, validation). It must not be a static file server.
- User choices must genuinely change the conversation (branching, state, consequences, unlocks).
- Responsive UI for mobile and desktop.
- JSDoc/TSDoc on significant functions, components and modules (the top marking band asks for it).
- No secrets in the repo. Only `.env.example` is committed.
- Every team member's contributions must be visible in GitHub: branches, PRs, issues, reviews.

## Marking weights (prioritise accordingly)

- **40% Architecture & implementation:** design, frontend/backend integration, quality,
  technical depth beyond taught examples.
- **30% UX & interaction:** engaging, varied conversation; polished, consistent, responsive UI.
- **30% SE practice:** requirements and design rationale, GitHub collaboration, systematic
  testing, security, error handling, robustness.

## Tech stack (decided)

- TypeScript everywhere (strict). npm workspaces monorepo: `shared/`, `server/`, `client/`.
- Server: Express 5, Zod (validation), helmet, cors, express-rate-limit, run with `tsx`.
- Client: React 19 + Vite. The Vite dev server proxies `/api` to `localhost:3001`.
- Tests: Vitest everywhere; Supertest (API); React Testing Library (components).
- ESLint (flat config at the root) + Prettier; GitHub Actions CI (`.github/workflows/ci.yml`).
- **Sessions are in memory** on the server (decided). They are lost on restart, which is
  acceptable.

## Architecture

**The server is in charge.** The engine and all game state live on the server. The client
only receives the _current node view_ (the text plus currently available choices), never the
full dialogue graph. This stops cheating and spoilers, and gives the backend real work.

```
React UI ──fetch──▶ Express API ──▶ in-memory session store
  (view only)        │ validate (Zod)
                     ▼
              Conversation engine (pure functions, no Express imports)
                     ▲
              Content loader ◀── server/content/*.json (schema + graph checked at startup)
```

- `server/src/app.ts` builds the app (no `listen`) so Supertest can use it; `index.ts` listens.
- Middleware order: helmet → cors → json (10kb limit) → rate limit → routes → notFound → errorHandler.
- Errors: throw `HttpError(status, code, message)`. `errorHandler` returns
  `{ error: { code, message, details? } }` (the `ApiErrorBody` type in `shared`).
- Validate input with `validate({ body, params })` from `server/src/middleware/validate.ts`.
- The engine must stay pure: `(state, input) → newState`. No I/O and no Express, so it is easy
  to unit-test. ESLint enforces this: files in `server/src/engine/` can't import Express,
  `fs`/`http`, or routes, middleware and services.
- `shared/` holds **only** API request/response types. Content types belong to the server.
- The client talks to the API **only** through `client/src/api/client.ts`.

### Planned API

| Method | Route                                          | Notes                                                |
| ------ | ---------------------------------------------- | ---------------------------------------------------- |
| GET    | `/api/health`                                  | done                                                 |
| POST   | `/api/sessions`                                | start a visit → session id + first node view         |
| GET    | `/api/sessions/:id`                            | resume                                               |
| GET    | `/api/sessions/:id/galleries`                  | galleries with locked/unlocked status                |
| POST   | `/api/sessions/:id/galleries/:galleryId/enter` | 403 if locked                                        |
| POST   | `/api/sessions/:id/choices` `{ choiceId }`     | 400 for bad input, 409 if the choice isn't available |
| POST   | `/api/sessions/:id/trial/answers`              | final quiz                                           |

### Dialogue content schema (agreed shape; implement with Zod in `server/src/content/`)

```json
{
  "id": "sounion.columns",
  "gallery": "sounion",
  "speaker": "poseidon",
  "text": {
    "default": "These Doric columns were raised around 440 BC…",
    "variants": [
      { "when": [{ "type": "favour", "op": "<", "value": 0 }], "text": "Look, then. Quickly." }
    ]
  },
  "kind": "history",
  "source": "Temple of Poseidon, Sounion, c. 444–440 BC",
  "choices": [
    {
      "id": "ask-why-cape",
      "label": "Why build a temple on a cliff edge?",
      "next": "sounion.cape",
      "conditions": [],
      "effects": [
        { "type": "favour", "delta": 1 },
        { "type": "learn", "fact": "sounion-landmark" }
      ]
    }
  ]
}
```

- `kind`: `"history" | "myth"`. Every node must say which it is; history nodes should carry a `source`.
- Conditions: `favour` (op + value), `flag`, `knows` (a fact), `visited` (a node), `galleryUnlocked`.
- Effects: `favour` (delta), `setFlag`, `learn`, `unlockGallery`, `goto`.
- Visitor state: `{ currentNodeId, favour, flags, knowledge[], visited[], unlockedGalleries[], trialScore, ending }`.
- A graph checker (run in tests/CI) must ensure: no broken `next` links, no unreachable nodes,
  and every gallery can reach at least one ending.

## Team split and milestones

| Person | Technical area                                                                               | Also              |
| ------ | -------------------------------------------------------------------------------------------- | ----------------- |
| A      | Engine: schema, loader, conditions/effects, endings, graph checker, engine tests             | Gallery 1 content |
| B      | API & security: routes, validation, session store, security middleware, Supertest            | Gallery 2 content |
| C      | Frontend core: API client, state, DialoguePanel, ChoiceList, FavourMeter, Journal, RTL tests | Gallery 3 content |
| D      | UX & DevOps: design system, responsive layout, a11y, GalleryMap, Trial/Ending views, CI      | Gallery 4 content |

Milestones: M1 foundations (weeks 1–2) → M2 core loop (3–4) → M3 content and progression
(5–6) → M4 endings and hardening (7) → M5 README, video and report (8).
Branches: `feat/<issue#>-short-name`; merge to `main` only through a PR with one approving review.

## Open decisions (check before relying on these)

- **Historical figure:** Poseidon is a god, not a historical figure, which is a risk against the
  brief. The team is to ask the module leader. Fallback: a real guide (e.g. Themistocles,
  Pytheas of Massalia, Herodotus), with Poseidon as an exhibit subject. Keep content and
  wording easy to swap; don't hard-code "Poseidon" outside content files.
- How the room designs fit the gallery mechanics above (unlocks, favour, the trial). Each room
  settles this in its own spec under `docs/rooms/<room>/`.

## Claude Code setup

- `.claude/settings.json` (shared) pre-approves `npm test` and `npm run …`, and denies reading
  `.env` files.
- **Never add, install, update or remove dependencies.** Installing packages (`npm install`,
  `npx`, `yarn`, `pnpm`, `pip`, `brew`…) is blocked, and editing a `package.json` asks the user
  first. If you think a new package is needed, stop and explain why; the user decides and
  installs it. Use the existing `npm run` scripts instead of `npx`. Personal overrides go in
  `.claude/settings.local.json` (git-ignored).
- Hooks run on every Edit/Write: `.claude/hooks/protect-files.mjs` blocks hand edits to
  `*.generated.*` files and `.env`; `.claude/hooks/format-and-lint.mjs` runs Prettier and
  ESLint on the edited file and reports remaining errors back to you. Fix those before moving on.
- Generated data files are named `*.generated.json`. Change the import script or its source
  data and re-run it; never edit them by hand.
- Room plans, specs and research live in `docs/rooms/<room>/` (each may have its own CLAUDE.md).
  Private copies of the brief and rubric, if present, are in `docs/_private/` (git-ignored).
- Log notable AI-assisted work in `docs/AI_USE_LOG.md`. The brief allows AI (Tier 3) but
  requires all AI use to be acknowledged.

## Working conventions for Claude

- Commands: `npm run dev`, `npm test`, `npm run lint`, `npm run typecheck`,
  `npm run format`, `npm run build` (all from the repo root).
- Run `npm test`, `npm run lint` and `npm run typecheck` before calling work done.
- Add tests with every engine change, route and significant component.
- Add JSDoc/TSDoc on new modules, exported functions and components.
- **Keep `README.md` up to date** whenever setup, scripts, routes or the folder structure change.
- This is assessed group work: help the team learn and keep each member's contributions their
  own. Prefer explaining and reviewing over writing whole features nobody asked for.
- npm gotcha: npm 11.4 crashes (`Cannot read properties of null (reading 'edgesOut')`) on
  this repo. Use Node 22/24 LTS with a current npm, or `npx npm@latest install`.
