# Parked: guide voice feature (PR #31)

Set aside on 5 Dec 2026: not part of the current UI plan. Nothing imports
these files; they are kept so the work is not lost.

## What is here

Files keep their original repo paths so they can be moved back as-is.

- `client/src/audio/captions.ts` (+ test) — caption timing helpers
- `client/src/audio/useGuideVoice.ts` (+ test) — speaks the reply per its kind
- `client/src/components/VoiceCaption.tsx/.css/.test.tsx` — word-by-word captions
- `client/public/audio/poseidon/` — the recorded lines (ElevenLabs; licence
  check noted in the PR is still open)

## To restore

1. Move everything back to the same paths under `client/`.
2. In `client/src/content/guide.ts`, re-add
   `GUIDE_VOICE: Partial<Record<ReplyKind, string>> = { intro: '/audio/poseidon/cs.intro.mp3' }`
   (or restructure per the UI spec's no-utility-types rule).
3. In `client/src/content/intro.ts`, re-add `INTRO_VOICE` and
   `INTRO_VOICE_CAPTIONS` (see `git show 9d2d8f8:client/src/content/intro.ts`).
4. Wire `VoiceCaption` into `IntroPage` and `useGuideVoice` into `VisitPage`
   (see `git show 9d2d8f8` for both).
5. Storm volume was 0.35 to sit under the voice; restore if wanted.
