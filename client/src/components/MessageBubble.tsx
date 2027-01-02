/**
 * @module MessageBubble
 *
 * A single row in the chat feed: either a visitor's message or Poseidon's reply.
 */

import { useCallback, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { FamilyTreeFocus } from '@museum/shared';
import { GUIDE_NAME } from '../content/guide';
import type { ChatMessage } from '../types/museumOfTheSea';
import { charactersLeft, isCountShown } from '../utils/messageLimit';
import CitationBox from './CitationBox';
import CopyButton from './CopyButton';
import FamilyTreeInvite from './FamilyTreeInvite';
import Trident from './icons/Trident';
import MessageLength from './MessageLength';
import ReplyRecording from './ReplyRecording';
import SongPlayer from './SongPlayer';
import SpokenText from './SpokenText';
import WantedPoster from './WantedPoster';
import './MessageBubble.css';

interface MessageBubbleProps {
  /** The chat message to display. */
  message: ChatMessage;
  /** Called with the message text when the Copy button is clicked. Resolves to whether it worked. */
  onCopy?: (text: string) => Promise<boolean>;
  /** Called with the message id and the new text when the visitor saves an edit to their own message. */
  onEdit?: (messageId: string, newText: string) => void;
  /** How many questions come after this one. Saving an edit removes them, so it asks first. */
  laterQuestions?: number;
  /** Called with the message id when the visitor deletes their own message. */
  onDelete?: (messageId: string) => void;
  /** Called when the visitor clicks "Switch to Immersion Mode" on a fourth-wall reply in Learning Mode. */
  onSwitchToImmersion?: () => void;
  /** Called when the visitor opens the family tree. Left out: replies never offer it. */
  onOpenFamilyTree?: (focus: FamilyTreeFocus) => void;
  /** Called as a new reply appears word by word, so the feed can keep it in view. */
  onGrow?: () => void;
  /** Called with the message id once the whole reply is showing. */
  onSpoken?: (messageId: string) => void;
  /** Called when his voice starts and stops, but never for a care reply. Must be stable. */
  onVoiceChange?: (isPlaying: boolean) => void;
  /** Called when the visitor says the reply is not what they asked. Left out: no button. */
  onRegenerate?: () => void;
  /** Called when the visitor asks the failed question again. Left out: no Retry button. */
  onRetry?: () => void;
  /** True when the visitor asked for a better reply and there was none. */
  hasNoBetterReply?: boolean;
  /** Whether to play this reply's recording, if it has one. */
  isVoiceOn?: boolean;
  /** Whether this reply's song is playing, if it has one. */
  isSongOpen?: boolean;
  /** Called with the message id when the visitor plays or stops the song. */
  onToggleSong?: (messageId: string) => void;
  /** True until Poseidon has finished answering, so an edit cannot be sent yet. */
  isBusy?: boolean;
}

/** A phone number in a care reply, such as "999" or "116 123". */
const PHONE_NUMBER = /(\d[\d ]*\d)/;

/**
 * Renders one chat message.
 *
 * Visitor messages appear as a right-aligned blue pill, with Edit, Copy and
 * Delete buttons underneath. Poseidon's replies appear on the left with a
 * gold trident badge and a Copy button. Care replies (help lines, kind words)
 * are plain text with no buttons and no animation.
 */

export default function MessageBubble({
  message,
  onCopy,
  onEdit,
  laterQuestions = 0,
  onDelete,
  onSwitchToImmersion,
  onOpenFamilyTree,
  onGrow,
  onSpoken,
  onVoiceChange,
  onRegenerate,
  onRetry,
  hasNoBetterReply = false,
  isVoiceOn = false,
  isSongOpen = false,
  onToggleSong,
  isBusy = false,
}: MessageBubbleProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [showCitations, setShowCitations] = useState(false);
  const [draftText, setDraftText] = useState(message.text);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const editDialogRef = useRef<HTMLDialogElement>(null);
  const citationToggleRef = useRef<HTMLButtonElement>(null);
  const toggleTopBeforeOpen = useRef<number | null>(null);

  const lengthId = useId();

  const messageId = message.id;
  const handleSpoken = useCallback(() => onSpoken?.(messageId), [onSpoken, messageId]);

  useLayoutEffect(() => {
    const toggle = citationToggleRef.current;
    const scroller = toggle?.closest('.visit__scroll');
    if (showCitations || toggleTopBeforeOpen.current === null || !toggle || !scroller) return;

    scroller.scrollTop += toggle.getBoundingClientRect().top - toggleTopBeforeOpen.current;
    toggleTopBeforeOpen.current = null;
  }, [showCitations]);

  function handleToggleCitations() {
    if (!showCitations) {
      toggleTopBeforeOpen.current = citationToggleRef.current?.getBoundingClientRect().top ?? null;
    }
    setShowCitations(!showCitations);
  }

  function handleStartEdit() {
    setDraftText(message.text);
    setIsEditing(true);
  }

  function handleCancelEdit() {
    setDraftText(message.text);
    setIsEditing(false);
  }

  function handleSaveClick() {
    if (laterQuestions > 0) editDialogRef.current?.showModal();
    else handleSaveEdit();
  }

  function handleSaveEdit() {
    const trimmed = draftText.trim();
    if (!trimmed) {
      return;
    }

    onEdit?.(message.id, trimmed);
    setIsEditing(false);
  }

  function handleEditKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      handleCancelEdit();
    }
  }

  function handleConfirmDelete() {
    deleteDialogRef.current?.close();
    onDelete?.(message.id);
  }

  if (message.sender === 'user') {
    if (isEditing) {
      const isTooLong = charactersLeft(draftText) < 0;
      const canSave = draftText.trim().length > 0 && !isTooLong && !isBusy;

      return (
        <div className="message-row message-row-user">
          <div className="user-edit-box">
            <textarea
              className="user-edit-textarea"
              rows={2}
              value={draftText}
              aria-label="Edit your message"
              aria-invalid={isTooLong || undefined}
              aria-describedby={isCountShown(draftText) ? lengthId : undefined}
              autoFocus
              onChange={(event) => setDraftText(event.target.value)}
              onKeyDown={handleEditKeyDown}
            />
            <MessageLength text={draftText} id={lengthId} />

            <div className="user-edit-actions">
              <button
                type="button"
                className="user-edit-btn user-edit-cancel-btn"
                onClick={handleCancelEdit}
              >
                Cancel
              </button>

              <button
                type="button"
                className="user-edit-btn user-edit-save-btn"
                disabled={!canSave}
                onClick={handleSaveClick}
              >
                Save and Resend
              </button>
            </div>

            {/* The keys stop React from reusing this open dialog as the delete one. */}
            <dialog
              key="edit"
              ref={editDialogRef}
              className="delete-dialog"
              aria-label="Confirm edit"
            >
              <p className="delete-dialog-text">
                {laterQuestions === 1
                  ? 'This removes the question you asked after this one, and its answer.'
                  : `This removes the ${laterQuestions} questions you asked after this one, and their answers.`}{' '}
                You can&apos;t get them back.
              </p>

              <div className="user-edit-actions">
                <button
                  type="button"
                  className="user-edit-btn user-edit-cancel-btn"
                  onClick={() => editDialogRef.current?.close()}
                >
                  Cancel
                </button>

                <button
                  type="button"
                  className="user-edit-btn user-edit-save-btn"
                  onClick={handleSaveEdit}
                >
                  Remove and Resend
                </button>
              </div>
            </dialog>
          </div>
        </div>
      );
    }

    return (
      <div className="message-row message-row-user">
        <div className="user-message-group">
          <div className="user-bubble">
            <p className="message-text">
              <span className="visually-hidden">Visitor: </span>
              {message.text}
            </p>
          </div>

          <div className="user-actions" role="group" aria-label="Message actions">
            <button
              type="button"
              className="user-action-btn"
              onClick={handleStartEdit}
              aria-label="Edit message"
              title="Edit"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
            </button>

            <CopyButton
              text={message.text}
              onCopy={onCopy}
              label="Copy message"
              title="Copy"
              className="user-action-btn"
              iconSize={16}
            />

            <button
              type="button"
              className="user-action-btn user-action-delete"
              onClick={() => deleteDialogRef.current?.showModal()}
              aria-label="Delete message"
              title="Delete"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 6h18" />
                <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                <path d="M10 11v6" />
                <path d="M14 11v6" />
              </svg>
            </button>
          </div>

          <dialog
            key="delete"
            ref={deleteDialogRef}
            className="delete-dialog"
            aria-label="Confirm delete"
          >
            <p className="delete-dialog-text">
              This deletes your question and its answer, and Poseidon forgets them. You can&apos;t
              get them back.
            </p>

            <div className="user-edit-actions">
              <button
                type="button"
                className="user-edit-btn user-edit-cancel-btn"
                onClick={() => deleteDialogRef.current?.close()}
              >
                Cancel
              </button>

              <button
                type="button"
                className="user-edit-btn user-edit-save-btn"
                onClick={handleConfirmDelete}
              >
                OK
              </button>
            </div>
          </dialog>
        </div>
      </div>
    );
  }

  if (message.kind === 'care') {
    return (
      <div className="message-row message-row-poseidon care-reply">
        <span className="care-reply-name">{GUIDE_NAME}</span>
        <p className="care-reply-text">
          {/* Splitting on a captured group puts the phone numbers at the odd positions. */}
          {message.text.split(PHONE_NUMBER).map((part, index) =>
            index % 2 === 1 ? (
              <strong key={index} className="care-reply-number">
                {part}
              </strong>
            ) : (
              part
            ),
          )}
        </p>
        {isVoiceOn && message.voice && <ReplyRecording voice={message.voice} />}
      </div>
    );
  }

  const isLearningMode = message.mode === 'learning';
  const hasCitations = isLearningMode && Boolean(message.citations && message.citations.length > 0);
  const showImmersionSwitch = isLearningMode && Boolean(message.isFourthWall);
  const citationBoxId = `citations-${message.id}`;

  return (
    <div
      className={`message-row message-row-poseidon poseidon-node poseidon-node-message${
        message.isTributeAcceptance ? ' poseidon-node-acceptance' : ''
      }`}
    >
      <div className="poseidon-node-header">
        <div className="poseidon-node-avatar" aria-hidden="true">
          <Trident size={14} />
        </div>
        <span className="poseidon-node-name">{GUIDE_NAME}</span>
      </div>

      <div className="poseidon-node-body">
        {message.animation === 'wantedPoster' && <WantedPoster />}

        {/* The greeting and the error line show at once, unless he is saying them. */}
        {message.isSpoken || (isVoiceOn && message.voice) ? (
          <SpokenText
            text={message.text}
            voice={isVoiceOn ? message.voice : null}
            onGrow={onGrow}
            onDone={handleSpoken}
            onVoiceChange={onVoiceChange}
          />
        ) : (
          <p className="poseidon-node-text">{message.text}</p>
        )}

        {message.familyTree && onOpenFamilyTree && (
          <FamilyTreeInvite
            focus={message.familyTree}
            mode={message.mode}
            onOpen={onOpenFamilyTree}
          />
        )}

        {message.song && (
          <SongPlayer
            song={message.song}
            isOpen={isSongOpen}
            onToggle={() => onToggleSong?.(message.id)}
            onGrow={onGrow}
          />
        )}

        {hasCitations && showCitations && message.citations && (
          <CitationBox id={citationBoxId} citations={message.citations} />
        )}

        {showImmersionSwitch && (
          <div className="easter-egg-action-row">
            <button
              type="button"
              className="switch-immersion-btn easter-egg-switch-btn"
              onClick={onSwitchToImmersion}
            >
              <Trident size={14} />
              <span>Switch to Immersion Mode</span>
            </button>
          </div>
        )}
      </div>

      <div className="poseidon-node-actions" role="toolbar" aria-label="Poseidon message actions">
        <CopyButton
          text={message.text}
          onCopy={onCopy}
          label={`Copy ${GUIDE_NAME}'s reply`}
          title="Copy reply"
          className="copy-icon-btn node-action-btn"
          iconSize={14}
        />

        {hasCitations && (
          <button
            ref={citationToggleRef}
            type="button"
            className={`citation-toggle-btn node-action-btn ${
              showCitations ? 'node-action-active' : ''
            }`}
            onClick={handleToggleCitations}
            aria-expanded={showCitations}
            aria-controls={citationBoxId}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
              <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
            </svg>
            <span>Sources ({message.citations?.length})</span>
          </button>
        )}

        {onRetry && (
          <button
            type="button"
            className="node-action-btn retry-btn"
            onClick={onRetry}
            disabled={isBusy}
          >
            Retry
          </button>
        )}

        {onRegenerate && (
          <button
            type="button"
            className="node-action-btn regenerate-btn"
            onClick={onRegenerate}
            disabled={isBusy}
          >
            Not what I asked
          </button>
        )}

        {/* There as soon as the button is, because screen readers only announce changes to a status they know. */}
        {(onRegenerate || hasNoBetterReply) && (
          <span className="regenerate-status" role="status">
            {hasNoBetterReply && 'No better answer right now'}
          </span>
        )}
      </div>
    </div>
  );
}
