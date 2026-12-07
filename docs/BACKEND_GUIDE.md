# Museum of the Sea: Backend Guide (Team Edition)

> Converted from _Poseidon Backend Guide (Team Edition).docx_ on 7 Dec 2026. The Word file was the
> team's original; this copy is the one to edit from now on. Where this guide clashes with the
> brief's hard rules (myth/history labels, server-created session ids, AI only as a fallback),
> see `docs/CONVERSATION_REWORK.md`.

A plain-English guide to how our Express backend works and how it plugs cleanly into the React frontend. You do not need SQL, machine learning, or paid AI APIs. Everything runs locally in Node.js, TypeScript, Express, BM25 keyword scoring, and JSON files.

## 1. Folder layout and what each file does

Here is the clean directory layout inside the `server` folder:

```
server/
├── src/
│   ├── data/
│   │   ├── insults.json
│   │   ├── lore.json
│   │   ├── offerings.json
│   │   └── sessions.json
│   ├── models/
│   │   └── storage.ts
│   ├── services/
│   │   ├── bm25Service.ts
│   │   ├── insultService.ts
│   │   └── patienceService.ts
│   ├── controllers/
│   │   └── chatController.ts
│   ├── views/
│   │   └── chatView.ts
│   └── routes/
│       └── chatRoutes.ts
└── tests/
    ├── bm25Service.test.ts
    ├── chatController.test.ts
    ├── insultService.test.ts
    ├── patienceService.test.ts
    └── storage.test.ts
```

Each folder has one clear job so backend files stay modular and easy to test:

- **src/data:** Holds our local JSON files for verified ocean and myth entries (`lore.json`), insult patterns (`insults.json`), tribute gifts (`offerings.json`), and active kiosk sessions (`sessions.json`).
- **src/models:** Handles safely reading and saving session data in `storage.ts`. If we ever swap storage later, we only change code in this folder.
- **src/services:** Holds the core logic: `bm25Service.ts` scores `lore.json` entries using BM25, `insultService.ts` catches disrespectful language accurately, and `patienceService.ts` manages Poseidon's patience (3 down to 0), mood, offerings, and wrath mode.
- **src/controllers:** Receives HTTP requests from React, runs the services in order, updates the session, and hands the result to the view layer.
- **src/views:** Shapes the response payload so React always receives the exact JSON fields matching `client/src/types/museumOfTheSea.ts`.
- **src/routes:** Maps `POST /api/chat`, `POST /api/tribute`, and `POST /api/reset` to the controller functions.
- **tests:** Holds Vitest unit and integration tests to verify scoring, insult filters, patience transitions, and API contracts before merging.

## 2. Step-by-step: What happens when a visitor sends a message

Every visitor message flows through the Express server in clear, predictable steps:

1. React sends a `POST /api/chat` request containing `sessionId`, `text`, and `mode` (strictly `"learning"` or `"immersion"`).
2. The server loads the visitor's session state from storage (`patience` from 3 down to 0, `isLocked`, `lockoutCount`, `wrathMode`, `offerings`, and `hasUsedAnchovy`).
3. If `isLocked` is `true` (patience is already 0), the server rejects normal chat input and returns the locked voice-swallow status along with the current `offerings` list.
4. If `mode` is `"learning"`:
   - Anger mechanics are turned off and `patience` never drops.
   - If the visitor sends an insult, the server returns a polite fourth-wall reply with `isFourthWall: true` so React displays the one-click **Switch to Immersion Mode** button.
   - Otherwise, `bm25Service` scores `lore.json` and returns Poseidon's factual Learning Mode answer along with structured `citations` (`id`, `title`, `source`, `snippet`). If no entry beats the minimum BM25 threshold, it returns a polite out-of-scope fallback.
5. If `mode` is `"immersion"`:
   - Citations are omitted so the mythical atmosphere is never broken.
   - If the visitor asks a meta-question about Poseidon's mood (such as "why are you still mad?"), Poseidon replies in character based on his current `patience` without running lore search.
   - If `insultService` detects an insult, `patience` drops by 1 (3 to 2, 2 to 1, or 1 to 0).
   - If `patience` hits 0, `isLocked` flips to `true`, `lockoutCount` increases by 1 (`wrathMode` turns `true` once `lockoutCount` reaches 3), and the server generates `offerings`: 3 genuine gifts (Minor +1, Medium +2, Grand +3) plus the one-time cursed **Rotten Anchovy** (`isCursed: true`) if `hasUsedAnchovy` is still `false`.
   - If the message is polite and `patience` is above 0, `bm25Service` finds the best match in `lore.json` and picks the response tone matching Poseidon's current mood (`calm` at 3, `agitated` at 2, `furious` at 1, or heavier `wrathMode` dialogue).
6. The server saves the updated session and returns the formatted JSON payload to React.

### How lockout recovery works

When `patience` hits 0 (`isLocked: true`), the bottom input dock sinks and becomes `inert` on the frontend. The visitor can recover in two ways:

- **Pick a tribute offering (**`POST /api/tribute`**):**
  - Picking a genuine gift (Minor +1, Medium +2, or Grand +3) restores `patience` by `patienceRestore`, clears `offerings`, sets `isLocked` back to `false`, and returns Poseidon's acceptance message.
  - Picking the cursed **Rotten Anchovy** (`isCursed: true`) marks `hasUsedAnchovy: true`, keeps `isLocked: true`, returns `wrathBlackoutActive: true` so the frontend plays the 5-second "HOW DARE YOU / MERE MORTAL" blackout, and returns only the 3 genuine gifts afterwards so the anchovy never appears twice in one session.
- **Click New Audience (**`POST /api/reset`**):** Resets `patience` to 3, clears `isLocked`, `lockoutCount`, `wrathMode`, `offerings`, and `hasUsedAnchovy`, and returns Poseidon's fresh opening greeting.

## 3. Exact JSON data sent between React and Express

These payloads match the shared frontend types in `client/src/types/museumOfTheSea.ts` (`ChatMode`, `PatienceLevel`, `MoodLevel`, `TributeOffering`, `ChatCitation`, and `ChatMessage`).

### Chat message exchange (POST /api/chat)

Request sent by React:

```json
{
  "sessionId": "kiosk_01",
  "text": "Why did Poseidon draw the sea?",
  "mode": "learning"
}
```

Response in Learning Mode (includes `citations`):

```json
{
  "message": {
    "id": "msg_1042",
    "sender": "poseidon",
    "text": "In Greek mythology, Poseidon drew the sea when the three brothers divided the cosmos after the Titanomachy.",
    "timestamp": 1733142600000,
    "mode": "learning",
    "citations": [
      {
        "id": "cit_iliad_15",
        "title": "The Iliad (Book XV)",
        "source": "Homer",
        "snippet": "Poseidon received the grey sea to dwell in forever when the lots were shaken."
      }
    ],
    "isFourthWall": false
  },
  "state": {
    "patience": 3,
    "mood": "calm",
    "isLocked": false,
    "lockoutCount": 0,
    "wrathMode": false,
    "offerings": [],
    "hasUsedAnchovy": false,
    "wrathBlackoutActive": false
  }
}
```

Response on a Learning Mode insult (triggers the one-click **Switch to Immersion Mode** button):

```json
{
  "message": {
    "id": "msg_1043",
    "sender": "poseidon",
    "text": "System Notice: Learning Mode keeps Poseidon calm and protects patience. Switch to Immersion Mode if you wish to test the Sea God's temper.",
    "timestamp": 1733142615000,
    "mode": "learning",
    "isFourthWall": true
  },
  "state": {
    "patience": 3,
    "mood": "calm",
    "isLocked": false,
    "lockoutCount": 0,
    "wrathMode": false,
    "offerings": [],
    "hasUsedAnchovy": false,
    "wrathBlackoutActive": false
  }
}
```

Response in Immersion Mode when `patience` hits 0 (voice swallowed lockout):

```json
{
  "message": {
    "id": "msg_1044",
    "sender": "poseidon",
    "text": "Enough! The abyss swallows your voice until you bring a worthy tribute.",
    "timestamp": 1733142630000,
    "mode": "immersion"
  },
  "state": {
    "patience": 0,
    "mood": "refusal",
    "isLocked": true,
    "lockoutCount": 1,
    "wrathMode": false,
    "offerings": [
      {
        "id": "off_shell",
        "label": "Polished Conch Shell",
        "level": "minor",
        "patienceRestore": 1
      },
      {
        "id": "off_amphora",
        "label": "Sunken Wine Amphora",
        "level": "medium",
        "patienceRestore": 2
      },
      {
        "id": "off_pearl",
        "label": "Crown Pearl of Atlantis",
        "level": "grand",
        "patienceRestore": 3
      },
      {
        "id": "off_anchovy",
        "label": "Rotten Anchovy",
        "level": "minor",
        "patienceRestore": 1,
        "isCursed": true
      }
    ],
    "hasUsedAnchovy": false,
    "wrathBlackoutActive": false
  }
}
```

### Tribute offering exchange (POST /api/tribute)

Request sent by React when a visitor clicks a gift on the offering shelf:

```json
{
  "sessionId": "kiosk_01",
  "offeringId": "off_amphora"
}
```

Response for a genuine gift (restores patience and unlocks input):

```json
{
  "message": {
    "id": "msg_1045",
    "sender": "poseidon",
    "text": "Your offering is accepted. Speak again, mortal, and choose your words wisely.",
    "timestamp": 1733142650000,
    "mode": "immersion"
  },
  "state": {
    "patience": 2,
    "mood": "agitated",
    "isLocked": false,
    "lockoutCount": 1,
    "wrathMode": false,
    "offerings": [],
    "hasUsedAnchovy": false,
    "wrathBlackoutActive": false
  }
}
```

_(Note: If_ `offeringId` _is_ `"off_anchovy"`_, the server keeps_ `patience: 0` _and_ `isLocked: true`_, sets_ `hasUsedAnchovy: true` _and_ `wrathBlackoutActive: true`_, and returns_ `offerings` _with only the 3 genuine gifts.)_

### Audience reset exchange (POST /api/reset)

Request sent by React when a visitor clicks **New Audience**:

```json
{
  "sessionId": "kiosk_01"
}
```

Response returned by Express:

```json
{
  "message": {
    "id": "msg_0001",
    "sender": "poseidon",
    "text": "Speak, mortal. The ocean listens.",
    "timestamp": 1733142700000,
    "mode": "immersion"
  },
  "state": {
    "patience": 3,
    "mood": "calm",
    "isLocked": false,
    "lockoutCount": 0,
    "wrathMode": false,
    "offerings": [],
    "hasUsedAnchovy": false,
    "wrathBlackoutActive": false
  }
}
```

## 4. Plain-English testing checklist (What we test and why)

Running Vitest tests across each backend layer makes sure new changes never break existing rules.

### Insult detection (insultService.test.ts)

- Ensure normal words like `"classification"` do not trigger false alarms from partial substring matches.
- Check the 3 words before an insult for negation words like `"not"` or `"never"` so phrases like `"not weak"` do not count as an insult.
- Normalize leetspeak and stretched letters (`"f4ke"`, `"fooooool"`) without corrupting real measurements like `"11000 metres"`.

### BM25 lore search (bm25Service.test.ts)

- Verify rare, specific words (`"Polyphemus"`, `"Mariana"`, `"trident"`) outscore common filler words (`"the"`, `"ocean"`, `"Poseidon"`).
- Verify shorter, focused lore entries beat long loosely related passages (length normalization).
- Verify off-topic questions like `"how to bake a cake"` fall below the minimum score threshold and return a clean fallback reply instead of guessing.
- Verify Learning Mode returns `citations` while Immersion Mode omits them.

### Patience, lockout, and tributes (patienceService.test.ts)

- Verify `"learning"` mode never drops patience and marks insult replies with `isFourthWall: true`.
- Verify `"immersion"` mode drops patience by 1 per insult and stops cleanly at 0 (`3 = calm`, `2 = agitated`, `1 = furious`, `0 = refusal`).
- Verify hitting 0 sets `isLocked: true`, increments `lockoutCount`, flips `wrathMode: true` on lockout 3, and includes the Rotten Anchovy only once per session.
- Verify picking a genuine offering restores `patience` by 1, 2, or 3 and unlocks input, while picking the Rotten Anchovy keeps input locked, sets `wrathBlackoutActive: true`, and removes the anchovy permanently for that session.
- Verify `POST /api/reset` restores patience to 3 and clears lockout, wrath mode, and anchovy state.

### Storage and controller safety (storage.test.ts and chatController.test.ts)

- Verify malformed JSON data files fail fast with a clear error message when the server boots.
- Verify invalid mode strings (anything other than `"learning"` or `"immersion"`) or fake client-supplied patience numbers are rejected or ignored so the server stays authoritative.

## 5. Optional future phase: Plugging in an AI model (LLM) later

Our Phase 1 backend runs 100% locally with BM25 and needs zero external API keys. If we ever add an optional LLM polish layer later, the Express server still stays in full control:

1. Express runs insult detection, updates patience (3 down to 0), and retrieves the verified fact from `lore.json` via BM25 first.
2. Express injects only that verified fact and Poseidon's current mood into the system prompt so the model cannot hallucinate lore or override lockout rules.
3. The server validates the output and returns the exact same JSON shape to React.

```ts
interface PromptInput {
  userMessage: string;
  loreFact: string;
  patience: 0 | 1 | 2 | 3;
  mood: 'calm' | 'agitated' | 'furious' | 'refusal';
}

export function buildPoseidonSystemPrompt(input: PromptInput): string {
  const baseIdentity = 'You are Poseidon, Greek God of the Ocean. Speak with divine authority.';
  const moodInstruction = `Current Mood: ${input.mood} (Patience: ${input.patience}/3).`;
  const factContext = `Use only this verified fact to answer: "${input.loreFact}". Do not invent facts.`;

  if (input.patience === 0) {
    return `${baseIdentity} Your patience is exhausted and you have swallowed the mortal's voice. Demand a worthy tribute.`;
  }

  return `${baseIdentity} ${moodInstruction} ${factContext} Visitor said: "${input.userMessage}"`;
}
```
