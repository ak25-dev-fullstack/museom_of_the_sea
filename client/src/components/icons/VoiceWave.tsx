import type { IconProps } from '../../types/museumOfTheSea';

/** The bars of a voice: Poseidon speaking. */
export default function VoiceWave({ className, size = 24 }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      height={size}
      width={size}
      className={className}
      aria-hidden="true"
    >
      <path d="M3 10v4M7.5 7v10M12 3v18M16.5 7v10M21 10v4" />
    </svg>
  );
}
