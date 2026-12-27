// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MessageBubble from './MessageBubble';

const status = () => screen.getByRole('status');

/** Clicks the button and lets the copy finish. */
async function clickCopy(name: string) {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
}

const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms));

describe.each([
  { sender: 'user', name: 'Copy message' },
  { sender: 'poseidon', name: "Copy Poseidon's reply" },
] as const)('CopyButton on a $sender message', ({ sender, name }) => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  function show(copied: boolean) {
    const onCopy = vi.fn(async () => copied);
    render(
      <MessageBubble
        message={{ id: '1', sender, text: 'The sea is deep.', timestamp: 1 }}
        onCopy={onCopy}
      />,
    );
    return onCopy;
  }

  it('says "Copied" for two seconds', async () => {
    const onCopy = show(true);
    expect(status()).toBeEmptyDOMElement();

    await clickCopy(name);
    expect(onCopy).toHaveBeenCalledWith('The sea is deep.');
    expect(status()).toHaveTextContent('Copied');

    pass(1999);
    expect(status()).toHaveTextContent('Copied');
    pass(1);
    expect(status()).toBeEmptyDOMElement();
  });

  it('says "Couldn\'t copy" when it failed', async () => {
    show(false);

    await clickCopy(name);

    expect(status()).toHaveTextContent("Couldn't copy");
  });

  it('starts the two seconds again on another copy', async () => {
    show(true);

    await clickCopy(name);
    pass(1500);
    await clickCopy(name);
    pass(1500);

    expect(status()).toHaveTextContent('Copied');
  });
});
