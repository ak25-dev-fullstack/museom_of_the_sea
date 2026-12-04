interface StarterChipsProps {
  onSelectPrompt?: (prompt: string) => void;
}

const STARTER_PROMPTS = [
  'Who are you, Poseidon?',
  'How deep is the Mariana Trench?',
  'Tell me about the Odyssey',
  'Why do ocean tides happen?',
];

export default function StarterChips({ onSelectPrompt }: StarterChipsProps) {
  return (
    <div className="starter-chips" aria-label="Suggested questions">
      {STARTER_PROMPTS.map((prompt) => (
        <button
          key={prompt}
          type="button"
          className="starter-chip"
          onClick={() => onSelectPrompt?.(prompt)}
        >
          {prompt}
        </button>
      ))}
    </div>
  );
}
