// @vitest-environment jsdom
// The client has no shared test setup, so this file sets up its own DOM.
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PoseidonMoodBackdrop } from './PoseidonMoodBackdrop';

describe('PoseidonMoodBackdrop', () => {
  afterEach(cleanup);

  it('marks the wash decorative and renders the warm and wrath layers', () => {
    const { container } = render(<PoseidonMoodBackdrop mood="calm" />);
    const backdrop = container.querySelector('.poseidon-mood-backdrop');

    expect(backdrop).toHaveAttribute('aria-hidden', 'true');
    expect(backdrop).toHaveAttribute('data-mood', 'calm');
    expect(backdrop).toHaveAttribute('data-wrath', 'false');
    expect(container.querySelectorAll('.atmosphere-warm')).toHaveLength(1);
    expect(container.querySelectorAll('.atmosphere-wrath')).toHaveLength(1);
  });

  it('stays silent on mount and announces mood changes', () => {
    const { rerender } = render(<PoseidonMoodBackdrop mood="calm" />);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('');

    rerender(<PoseidonMoodBackdrop mood="agitated" />);
    expect(status).toHaveTextContent('Poseidon grows agitated.');

    rerender(<PoseidonMoodBackdrop mood="furious" />);
    expect(status).toHaveTextContent('Poseidon grows furious.');

    rerender(<PoseidonMoodBackdrop mood="calm" />);
    expect(status).toHaveTextContent("Poseidon's mood calms.");
  });

  it('shows the calm wash after a care reply without announcing a mood change', () => {
    const { container, rerender } = render(<PoseidonMoodBackdrop mood="furious" />);
    rerender(<PoseidonMoodBackdrop mood="furious" isCare />);

    expect(container.querySelector('.poseidon-mood-backdrop')).toHaveAttribute('data-mood', 'calm');
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('deepens the wash for lockout, full wrath and the blackout', () => {
    const { container, rerender } = render(<PoseidonMoodBackdrop mood="furious" isLocked />);
    const backdrop = container.querySelector('.poseidon-mood-backdrop');
    expect(backdrop).toHaveAttribute('data-locked', 'true');

    rerender(<PoseidonMoodBackdrop mood="furious" isLocked isWrathMode />);
    expect(backdrop).toHaveAttribute('data-wrath', 'true');

    rerender(<PoseidonMoodBackdrop mood="furious" isLocked isWrathMode isWrathBlackout />);
    expect(backdrop).toHaveAttribute('data-wrath-blackout', 'true');
  });
});
