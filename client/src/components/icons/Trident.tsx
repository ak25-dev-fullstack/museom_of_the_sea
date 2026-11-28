import type { IconProps } from '../../types/poseiden';

export default function Trident({ className, size = 24 }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      id="Trident--Streamline-Tabler"
      height={size}
      width={size}
      className={className}
      aria-hidden='true'
    >
      <path d="m3 6 2 -2v3a7 7 0 0 0 14 0V4l2 2" stroke-width="2"></path>
      <path d="M12 21V3l-2 2m4 0 -2 -2" stroke-width="2"></path>
    </svg>
  );
}
