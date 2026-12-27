/**
 * @module CopyButton
 *
 * The Copy button under a message, for the visitor's messages and Poseidon's replies.
 * It shows and announces for a moment whether the text was copied.
 */

import { useEffect, useState } from 'react';
import './CopyButton.css';

/** How long "Copied" or "Couldn't copy" stays, in ms. */
const STATUS_MS = 2000;

interface CopyButtonProps {
  /** The text to copy. */
  text: string;
  /** Called with the text on click. Resolves to whether it was copied. */
  onCopy?: (text: string) => Promise<boolean>;
  /** The button's name for screen readers. */
  label: string;
  /** The tooltip. */
  title: string;
  /** Class names for the button itself. */
  className: string;
  /** Icon size in px. */
  iconSize: number;
}

export default function CopyButton({
  text,
  onCopy,
  label,
  title,
  className,
  iconSize,
}: CopyButtonProps) {
  // A new object for every copy, so copying again restarts the timer.
  const [result, setResult] = useState<{ copied: boolean } | null>(null);

  useEffect(() => {
    if (!result) return undefined;
    const timer = setTimeout(() => setResult(null), STATUS_MS);
    return () => clearTimeout(timer);
  }, [result]);

  async function handleClick() {
    // Emptied first, so that copying again is announced again.
    setResult(null);
    const copied = (await onCopy?.(text)) ?? false;
    setResult({ copied });
  }

  return (
    <>
      <button
        type="button"
        className={className}
        onClick={handleClick}
        aria-label={label}
        title={title}
      >
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </svg>
      </button>
      {/* Always on the page, because screen readers only announce changes to a status they know. */}
      <span className="copy-status" role="status">
        {result && (result.copied ? 'Copied' : "Couldn't copy")}
      </span>
    </>
  );
}
