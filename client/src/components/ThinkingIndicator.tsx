/**
 * @module ThinkingIndicator
 *
 * Shown while the guide's reply is on its way.
 */
import { VISIT_COPY } from '../content/guide';
import Trident from './icons/Trident';
import './ThinkingIndicator.css';

/** The guide's avatar with three bouncing dots. */
export default function ThinkingIndicator() {
  return (
    <div className="thinking-row" role="status" aria-live="polite">
      <div className="thinking-avatar">
        <Trident size={18} className="thinking-avatar-icon" />
      </div>

      <div className="thinking-content">
        <span className="thinking-label">{VISIT_COPY.thinking}</span>
        <span className="thinking-dots" aria-hidden="true">
          <span className="thinking-dot" />
          <span className="thinking-dot" />
          <span className="thinking-dot" />
        </span>
      </div>
    </div>
  );
}
