// @vitest-environment jsdom
// The client has no shared test setup, so this file sets up its own DOM.
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PoseidonMoodBackdrop } from './PoseidonMoodBackdrop';

describe('PoseidonMoodBackdrop', () => {
  afterEach(cleanup);

  it('marks the wash decorative and ties it to the mood', () => {
    const { container } = render(<PoseidonMoodBackdrop mood="calm" />);
    const backdrop = container.querySelector('.poseidon-mood-backdrop');

    expect(backdrop).toHaveAttribute('aria-hidden', 'true');
    expect(backdrop).toHaveAttribute('data-mood', 'calm');
    expect(container.querySelectorAll('.poseidon-mood-wash')).toHaveLength(3);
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
});
