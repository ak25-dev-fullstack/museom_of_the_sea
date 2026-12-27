import type { IconProps } from '../../types/museumOfTheSea';

/** A loudspeaker: with sound waves when on, crossed out when off. */
export default function Speaker({ className, size = 24, isOn }: IconProps & { isOn: boolean }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      height={size}
      width={size}
      className={className}
      aria-hidden="true"
    >
      <path d="M11 5 6 9H2v6h4l5 4z" />
      {isOn ? (
        <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
      ) : (
        <path d="m16 9 6 6M22 9l-6 6" />
      )}
    </svg>
  );
}
