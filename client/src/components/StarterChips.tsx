/**
 * @module StarterChips
 *
 * Suggested questions the visitor can tap instead of typing. They come from
 * the server: up to 3 `suggestions` with every `/api/chat` and `/api/reset`
 * response, fetched through `api/client.ts`. Each one leads to a real answer.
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
