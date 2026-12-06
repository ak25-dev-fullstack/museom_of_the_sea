/**
 * @module StarterChips
 *
 * Example questions the visitor can tap instead of typing. The server sends
 * suggestions that its matcher understands (`suggestions` in each view).
 */
import './StarterChips.css';

interface StarterChipsProps {
  /** The questions to offer. */
  prompts: string[];
  onSelectPrompt?: (prompt: string) => void;
  disabled?: boolean;
}

/**
 * Renders the suggested questions as chips.
 *
 * @param props - The component props.
 * @returns The chips, or nothing when there are no prompts.
 */
export default function StarterChips({ prompts, onSelectPrompt, disabled }: StarterChipsProps) {
  if (prompts.length === 0) return null;
  return (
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
  );
}
