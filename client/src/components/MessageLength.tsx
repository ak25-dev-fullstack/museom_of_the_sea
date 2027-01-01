/**
 * @module MessageLength
 *
 * The characters left, under a text box whose message is nearly or already too long. A message that
 * is too long stays in the box, so nothing is lost, and this says why it can't be sent.
 */
import { charactersLeft, isCountShown, MAX_MESSAGE_LENGTH } from '../utils/messageLimit';
import './MessageLength.css';

interface MessageLengthProps {
  /** What the visitor has typed so far. */
  text: string;
  /** For the text box's `aria-describedby`. */
  id: string;
}

export default function MessageLength({ text, id }: MessageLengthProps) {
  if (!isCountShown(text)) return null;
  const left = charactersLeft(text);
  const isTooLong = left < 0;

  return (
    <div className="message-length" data-too-long={isTooLong}>
      <p id={id}>
        {isTooLong
          ? `Too long to send: ${MAX_MESSAGE_LENGTH - left} of ${MAX_MESSAGE_LENGTH} characters.`
          : `${left} ${left === 1 ? 'character' : 'characters'} left`}
      </p>
      {/* No count in here, or screen readers would read it out with every letter. */}
      <span className="visually-hidden" role="status">
        {isTooLong
          ? `Your message is too long to send. The limit is ${MAX_MESSAGE_LENGTH} characters.`
          : `Your message is close to the limit of ${MAX_MESSAGE_LENGTH} characters.`}
      </span>
    </div>
  );
}
