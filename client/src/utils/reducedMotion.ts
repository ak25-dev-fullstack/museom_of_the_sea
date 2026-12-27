/** Whether the visitor has asked the OS to reduce motion. */
export const reducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
