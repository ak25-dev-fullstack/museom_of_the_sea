/**
 * @module pages/ChatPage
 *
 * The conversation with the guide. Chat state comes from `useMuseumChat`,
 * which sends questions to `/api/chat`. Switching mode asks for confirmation
 * first (ModeSwitchModal) unless the visitor chose "Don't ask again" for
 * that direction this visit. New Audience asks first too (NewAudienceModal),
 * unless there is nothing to lose. Asked about music, Poseidon plays his
 * favourite song once he has answered, until the next question. A question
 * about Medusa turns the page to stone (StoneSpell) once he has answered it.
 * In Learning Mode, an answer about a creature brings up its picture
 * (CreaturePopup).
 */
import { useCallback, useEffect, useState } from 'react';
import type { FamilyTreeFocus } from '@museum/shared';
import { unlockReplyPlayer } from '../audio/replyPlayer';
import { StormAudio } from '../audio/stormAudio';
import { chooseStormLevel } from '../audio/stormLevels';
import ChatFeed from '../components/ChatFeed';
import CommandDock from '../components/CommandDock';
import { CreaturePopup } from '../components/CreaturePopup';
import FamilyTreeDialog from '../components/FamilyTreeDialog';
import ModeSwitchModal from '../components/ModeSwitchModal';
import Nav from '../components/Header';
import NewAudienceModal from '../components/NewAudienceModal';
import { PoseidonMoodBackdrop } from '../components/PoseidonMoodBackdrop';
import { WrathBlackout } from '../components/PoseidonRitual';
import { PoseidonShadow } from '../components/PoseidonShadow';
import { chooseShadowLook } from '../components/poseidonShadowLooks';
import StarterChips from '../components/StarterChips';
import { StoneSpell } from '../components/StoneSpell';
import { findCreaturePicture } from '../content/creaturePictures';
import { useMuseumChat } from '../hooks/useMuseum';
import { useStormSound } from '../hooks/useStormSound';
import type { ChatMode } from '../types/museumOfTheSea';
import { findMedusaQuestion } from '../utils/medusa';
import { clearSkipModeSwitchWarning, shouldSkipModeSwitchWarning } from '../utils/modeSwitchChoice';
import './ChatPage.css';

/** Shown before the first reply. After that, the server suggests what to ask next. */
const STARTER_PROMPTS = [
  'Who are you, Poseidon?',
  'Why did you punish Odysseus?',
  'Tell me about Medusa',
  'What has plastic done to your sea?',
];

/** Always the last chip. The server answers it with a random museum entry. */
const SURPRISE_PROMPT = 'Surprise me';

/** Time to take in the end of his answer before the page turns to stone, in ms. */
const STONE_DELAY_MS = 1200;

export interface ChatPageProps {
  /** The storm from the intro. Without one, the page makes its own. */
  storm?: StormAudio;
  /** Whether the visitor left the sound on in the intro. */
  startsWithSound?: boolean;
}

export function ChatPage({ storm: introStorm, startsWithSound = false }: ChatPageProps) {
  /** Whether Poseidon speaks. Off until the visitor asks for it, and only in Immersion Mode. */
  const [voiceOn, setVoiceOn] = useState(false);
  const {
    mode,
    messages,
    isThinking,
    suggestions,
    regeneration,
    canRetry,
    mood,
    isLocked,
    remainingLockoutSeconds,
    isApologySpent,
    offerings,
    wrathMode,
    isWrathBlackout,
    voicePhase,
    consecratingOffering,
    sendMessage,
    retryQuestion,
    regenerate,
    selectOffering,
    editMessage,
    deleteMessage,
    switchMode,
    resetChat,
  } = useMuseumChat(voiceOn);
  const [pendingMode, setPendingMode] = useState<ChatMode | null>(null);
  const [visit, setVisit] = useState(0);
  const [hasDraft, setHasDraft] = useState(false);
  /** Whether the visitor opened the suggested questions again after their first question. */
  const [areChipsOpen, setAreChipsOpen] = useState(false);
  const [isConfirmingReset, setIsConfirmingReset] = useState(false);
  /** Who the family tree is open on. Null while it is closed. */
  const [treeFocus, setTreeFocus] = useState<FamilyTreeFocus | null>(null);
  /** The `src` of the creature picture the visitor closed. */
  const [closedPicture, setClosedPicture] = useState<string | null>(null);

  function toggleVoice() {
    if (!voiceOn) unlockReplyPlayer();
    setVoiceOn(!voiceOn);
  }

  // The last reply to arrive, which is the only one he speaks. It stays the same when that reply is
  // edited away or deleted, so he does not go back to an older one.
  const lastReply = messages.findLast((m) => m.sender === 'poseidon');
  const [newest, setNewest] = useState(lastReply);
  if (
    lastReply &&
    lastReply.id !== newest?.id &&
    Number(lastReply.timestamp) >= Number(newest?.timestamp ?? 0)
  ) {
    setNewest(lastReply);
  }

  /** Ids of the replies that have finished appearing word by word. */
  const [spokenIds, setSpokenIds] = useState<ReadonlySet<string>>(new Set());
  const handleSpoken = useCallback((id: string) => {
    setSpokenIds((ids) => (ids.has(id) ? ids : new Set(ids).add(id)));
  }, []);
  /** True while his voice is playing. Stays false for a care reply, so that one blocks nothing. */
  const [isVoicePlaying, setIsVoicePlaying] = useState(false);
  // The next question waits until the whole answer is showing, and until he has finished saying it.
  const isAppearing = messages.some((m) => m.isSpoken && !spokenIds.has(m.id));
  const isSpeaking = isAppearing || isVoicePlaying;

  /** The reply whose song is playing. It starts by itself once he has finished his answer. */
  const [songId, setSongId] = useState<string | null>(null);
  const [lastStartedSongId, setLastStartedSongId] = useState<string | null>(null);
  if (newest?.song && newest.id !== lastStartedSongId && !isSpeaking && mode === 'immersion') {
    setLastStartedSongId(newest.id);
    setSongId(newest.id);
  }
  // A deleted reply takes its song with it.
  const openSongId = messages.some((m) => m.id === songId) ? songId : null;

  function toggleSong(id: string) {
    setSongId(id === openSongId ? null : id);
  }

  /** Stops the song first, so it never plays under his next answer. */
  function ask(text: string) {
    setSongId(null);
    void sendMessage(text);
  }

  function retry() {
    setSongId(null);
    void retryQuestion();
  }

  function saveEdit(messageId: string, newText: string) {
    setSongId(null);
    void editMessage(messageId, newText);
  }

  /** Turns his voice off too, so he doesn't start speaking on the way back to Immersion Mode. */
  function changeMode(newMode: ChatMode) {
    setVoiceOn(false);
    setSongId(null);
    switchMode(newMode);
  }

  //CommandDock's mode toggle calls this. Ask for confirmation first, unless the
  // visitor has ticked "Don't ask again" for this direction.
  function handleRequestModeChange(newMode: ChatMode) {
    if (shouldSkipModeSwitchWarning(newMode)) {
      changeMode(newMode);
      return;
    }
    setPendingMode(newMode);
  }

  function handleConfirmModeSwitch() {
    if (pendingMode) {
      changeMode(pendingMode);
    }
    setPendingMode(null);
  }

  function handleNewAudience() {
    // A fresh conversation holds only the opening greeting.
    if (messages.length > 1 || hasDraft) {
      setIsConfirmingReset(true);
      return;
    }
    startNewVisit();
  }

  function startNewVisit() {
    setIsConfirmingReset(false);
    clearSkipModeSwitchWarning();
    resetChat();
    setClosedPicture(null);
    setAreChipsOpen(false);
    setVisit((n) => n + 1);
  }

  /** Resolves to true once the text is on the clipboard, or false if it could not be copied. */
  async function handleCopy(text: string): Promise<boolean> {
    try {
      // Over plain HTTP from another machine there is no `navigator.clipboard`, so this throws.
      await navigator.clipboard.writeText(text);
      return true;
    } catch (error) {
      console.error('Copy failed:', error);
      return false;
    }
  }

  const questions = suggestions ?? STARTER_PROMPTS;
  // No questions, as after an insult, means no chips at all.
  const prompts = questions.length > 0 ? [...questions, SURPRISE_PROMPT] : [];

  const hasAsked = messages.some((m) => m.sender === 'user');

  // After a care reply the page stays calm and quiet, even in a lockout, until his next reply.
  const isCare = lastReply?.kind === 'care';
  const showLocked = isLocked && !isCare;
  const showWrath = wrathMode && !isCare;
  const shownMood = isCare ? 'calm' : mood;
  const [storm] = useState(() => introStorm ?? new StormAudio());
  const stormLevel = chooseStormLevel({
    mood: shownMood,
    mode,
    isLocked: showLocked,
    isWrathMode: showWrath,
    isWrathBlackout,
  });
  const { soundOn, toggleSound } = useStormSound(
    storm,
    stormLevel,
    startsWithSound,
    openSongId !== null,
  );
  // The picture stays while the next answer is on its way, and goes when its reply is deleted.
  const hasNewest = isThinking || messages.some((m) => m.id === newest?.id);
  // Only in Learning Mode, and only for an answer given in it.
  const canShowPicture = mode === 'learning' && newest?.mode === 'learning' && hasNewest;
  const picture =
    canShowPicture && !isLocked && !isWrathBlackout ? findCreaturePicture(newest.entryId) : null;
  // A closed picture stays closed until he talks about another creature.
  if (picture && closedPicture !== null && picture.src !== closedPicture) setClosedPicture(null);
  // Medusa turns the page to stone after his whole answer, once for each question about her.
  const [stone, setStone] = useState<'none' | 'whole' | 'broken'>('none');
  const [lastStoneQuestion, setLastStoneQuestion] = useState<string | null>(null);
  const medusaQuestion = findMedusaQuestion(messages);
  const isStoneDue =
    medusaQuestion !== null &&
    medusaQuestion !== lastStoneQuestion &&
    mode === 'immersion' &&
    !isLocked &&
    !isThinking &&
    !isSpeaking &&
    pendingMode === null &&
    treeFocus === null &&
    !isConfirmingReset;
  useEffect(() => {
    if (!isStoneDue) return undefined;
    const timer = setTimeout(() => {
      setLastStoneQuestion(medusaQuestion);
      setStone('whole');
    }, STONE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [isStoneDue, medusaQuestion]);

  const dockSubmerged = showLocked || voicePhase === 'consecrating';

  return (
    <div
      className="ocean-bg visit poseidon-page"
      data-mode={mode}
      data-mood={shownMood}
      data-locked={showLocked ? 'true' : 'false'}
      data-wrath={showWrath ? 'true' : 'false'}
      data-voice-ripped={dockSubmerged ? 'true' : 'false'}
      data-voice-phase={voicePhase}
      data-wrath-blackout={isWrathBlackout ? 'true' : 'false'}
      data-reading={hasAsked}
      data-stone={stone === 'whole' ? 'true' : 'false'}
    >
      <div className="ocean-glow" aria-hidden="true" />
      <PoseidonMoodBackdrop
        mood={mood}
        isLocked={showLocked}
        isWrathMode={showWrath}
        isWrathBlackout={isWrathBlackout}
        isCare={isCare}
      />
      <PoseidonShadow
        look={chooseShadowLook({
          mood: shownMood,
          mode,
          isLocked: showLocked,
          isWrathBlackout,
        })}
        isThinking={isThinking}
        isFrozen={stone === 'whole'}
        onStrike={() => storm.strike()}
      />
      <Nav
        onNewAudience={handleNewAudience}
        voiceOn={voiceOn}
        onToggleVoice={mode === 'immersion' ? toggleVoice : undefined}
        soundOn={soundOn}
        onToggleSound={toggleSound}
      />
      <div className="visit__scroll">
        <ChatFeed
          messages={messages}
          onCopy={handleCopy}
          onEdit={saveEdit}
          onDelete={deleteMessage}
          onSwitchToImmersion={() => handleRequestModeChange('immersion')}
          onOpenFamilyTree={setTreeFocus}
          regeneration={regeneration}
          onRegenerate={regenerate}
          onRetry={canRetry ? retry : undefined}
          isLocked={showLocked}
          isWrathBlackout={isWrathBlackout}
          wrathMode={showWrath}
          offerings={offerings}
          onSelectOffering={selectOffering}
          consecratingOffering={consecratingOffering}
          isThinking={isThinking}
          isSpeaking={isSpeaking}
          onSpoken={handleSpoken}
          onVoiceChange={setIsVoicePlaying}
          openSongId={openSongId}
          onToggleSong={toggleSong}
          speakingId={voiceOn ? (newest?.id ?? null) : null}
        />
      </div>
      <footer className="visit-dock">
        {/* The key makes each new creature pop up afresh. */}
        {picture && picture.src !== closedPicture && (
          <CreaturePopup
            key={picture.src}
            picture={picture}
            onClose={() => setClosedPicture(picture.src)}
          />
        )}
        {!isLocked && !isCare && !isWrathBlackout && voicePhase === 'idle' && (
          <StarterChips
            prompts={prompts}
            onSelectPrompt={ask}
            disabled={isThinking || isSpeaking}
            isCollapsible={hasAsked}
            isOpen={areChipsOpen}
            onToggle={() => setAreChipsOpen(!areChipsOpen)}
          />
        )}
        <CommandDock
          key={visit}
          mode={mode}
          isThinking={isThinking}
          isSpeaking={isSpeaking}
          isVoicePlaying={isVoicePlaying}
          isLocked={showLocked}
          lockoutSeconds={remainingLockoutSeconds}
          isApologySpent={isApologySpent}
          mood={shownMood}
          voicePhase={voicePhase}
          isWrathMode={showWrath}
          isWrathBlackout={isWrathBlackout}
          onSend={ask}
          onDraftChange={setHasDraft}
          onRequestModeChange={handleRequestModeChange}
        />
      </footer>
      {isWrathBlackout && <WrathBlackout />}
      <ModeSwitchModal
        isOpen={pendingMode !== null}
        targetMode={pendingMode ?? 'learning'}
        onConfirm={handleConfirmModeSwitch}
        onCancel={() => setPendingMode(null)}
      />
      <NewAudienceModal
        isOpen={isConfirmingReset}
        onConfirm={startNewVisit}
        onCancel={() => setIsConfirmingReset(false)}
      />
      <FamilyTreeDialog focus={treeFocus} mode={mode} onClose={() => setTreeFocus(null)} />
      {stone !== 'none' && (
        <StoneSpell
          onCrack={(strength) => storm.crack(strength)}
          onBreak={() => setStone('broken')}
          onDone={() => setStone('none')}
        />
      )}
    </div>
  );
}
