/** Resolves after `ms` milliseconds. In its own file so tests can skip the wait. */
export const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
