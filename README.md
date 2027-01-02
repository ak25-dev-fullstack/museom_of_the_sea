# Museum of the Sea

Talk to Poseidon. **Learning Mode** gives museum facts with their sources. **Immersion Mode** lets
the god answer in his own voice, and he has a temper.

## Run it

Needs Node 20 or newer.

```
npm install
cp server/.env.example server/.env
npm run dev
```

Open http://localhost:5173. The API runs on port 3001.

## Run it for visitors

One server gives visitors both the page and the API:

```
npm run build
NODE_ENV=production npm start
```

Open http://localhost:3001. When hosted behind a proxy, also set `TRUST_PROXY=1`.

## Settings (`server/.env`)

| Setting             | Default                 | What it does                                       |
| ------------------- | ----------------------- | -------------------------------------------------- |
| `PORT`              | `3001`                  | The server's port                                  |
| `CLIENT_ORIGIN`     | `http://localhost:5173` | The page allowed to call the API in development    |
| `AI_FALLBACK`       | `false`                 | `true`: Claude answers what the museum doesn't     |
| `AI_DAILY_LIMIT`    | `200`                   | Most questions sent to Claude per day              |
| `ANTHROPIC_API_KEY` | none                    | Needed when `AI_FALLBACK=true`. Never commit it    |
| `TRUST_PROXY`       | `0`                     | Proxies in front of the server, usually `1` hosted |

## How an answer is found

1. Messages from someone in danger get help lines, never a joke.
2. Insults, small talk and questions about Poseidon himself have their own replies.
3. Everything else is searched in the museum's entries (`server/src/data`) with BM25.
4. If nothing fits and `AI_FALLBACK=true`, Claude answers, marked "AI, unverified".
5. With the AI on, the latest museum answer has a "Not what I asked" button. Claude then answers
   that question again, using the last few messages, and its reply takes the old one's place.
   This works once per question and counts towards `AI_DAILY_LIMIT`.

Conversations are kept in memory for 30 minutes and are never written to disk. With the AI on, a
question the museum can't answer, or got wrong, is sent to Anthropic with the last few messages.

## The family tree

A question about Poseidon's family ("Show me your family tree", "Who is Athena?") gets a reply with
a way into his family tree. `server/src/services/familyTree.ts` decides when, and who it opens on.
The people and their stories are in `client/src/content/familyTree.ts`, and their pictures in
`client/public/images/family-tree/`. The pictures are the project's own artwork or paintings in the
public domain, with a credit on each card.

## Colours and contrast

The museum is dark only. `prefers-color-scheme: light` is left out on purpose, because Poseidon, the
storm and every colour are made for the dark deep sea.

Visitors who need other colours can use their system's high contrast mode (forced colours), and the
page then takes its colours from their system, light or dark. Each component's CSS has its rules for
this under `@media (forced-colors: active)`. To see it, open the Rendering tab in Chrome DevTools and
set "Emulate CSS media feature forced-colors" to "active".

## Check it

```
npm test
npm run typecheck
npm run lint
npm run format:check
npm run eval -w server
```

`npm run eval` scores the search on 292 test questions.
