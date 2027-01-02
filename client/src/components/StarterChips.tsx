/**
 * @module StarterChips
 *
 * Questions the visitor can tap instead of typing: fixed ones before the first
 * reply, then the `suggestions` the server sends with each reply. After the
 * visitor's first question they fold away behind a button, to leave more room
 * for the conversation.
 */
import './StarterChips.css';

interface StarterChipsProps {
  /** The questions to offer. */
  prompts: string[];
  onSelectPrompt?: (prompt: string) => void;
  disabled?: boolean;
  /** Whether the chips can fold away. When false they always show, without the button. */
  isCollapsible?: boolean;
  /** Whether collapsible chips are showing. */
  isOpen?: boolean;
  onToggle?: () => void;
}

/**
 * Renders the suggested questions as chips, with a button to show or hide them when collapsible.
 *
 * @param props - The component props.
 * @returns The chips, or nothing when there are no prompts.
 */
export default function StarterChips({
  prompts,
  onSelectPrompt,
  disabled,
  isCollapsible = false,
  isOpen = false,
  onToggle,
}: StarterChipsProps) {
  if (prompts.length === 0) return null;
  return (
    <div className="starter-prompts">
      {isCollapsible && (
        <button type="button" className="starter-toggle" aria-expanded={isOpen} onClick={onToggle}>
          <span>Suggested questions</span>
          <svg
            className="starter-toggle-chevron"
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m6 15 6-6 6 6" />
          </svg>
        </button>
      )}
      {(!isCollapsible || isOpen) && (
        <div className="starter-chips" role="group" aria-label="Suggested questions">
          {prompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              className="starter-chip"
              disabled={disabled}
              onClick={() => onSelectPrompt?.(prompt)}
            >
              {prompt}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
