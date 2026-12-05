/**
 * @module Composer
 *
 * The text box for typing a question to the guide. Enter sends, Shift+Enter
 * adds a new line. The text stays in the box until the guide has replied, so
 * nothing is lost if the request fails.
 */
import { useId, useState, type FormEvent, type KeyboardEvent } from 'react';
import SendPlane from './icons/SendPlane';

interface ComposerProps {
  /** Most characters the server accepts (from the view's `input.maxLength`). */
  maxLength: number;
  /** Visible label for screen readers and the placeholder. */
  label: string;
  placeholder: string;
  disabled?: boolean;
  /** Sends the text; resolves `true` when it was accepted, which clears the box. */
  onSend: (text: string) => Promise<boolean>;
}

/** Show the character count once the visitor is this close to the limit. */
const COUNT_FROM = 40;

/**
 * Renders the question box and Send button.
 *
 * @param props - The component props.
 * @returns The composer form.
 */
export default function Composer({
  maxLength,
  label,
  placeholder,
  disabled,
  onSend,
}: ComposerProps) {
  const [text, setText] = useState('');
  const id = useId();
  const left = maxLength - text.length;
  const empty = text.trim().length === 0;

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (empty || disabled) return;
    if (await onSend(text)) setText('');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submit();
    }
  };

  return (
    <form className="composer" onSubmit={(e) => void submit(e)}>
      <label htmlFor={id} className="visually-hidden">
        {label}
      </label>
      <textarea
        id={id}
        className="composer-input"
        rows={1}
        value={text}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        aria-describedby={left <= COUNT_FROM ? `${id}-count` : undefined}
      />
      {left <= COUNT_FROM && (
        <span id={`${id}-count`} className="composer-count" aria-live="polite">
          {left} left
        </span>
      )}
      <button
        type="submit"
        className="composer-send"
        disabled={empty || disabled}
        aria-label="Send"
      >
        <SendPlane size={18} />
      </button>
    </form>
  );
}
