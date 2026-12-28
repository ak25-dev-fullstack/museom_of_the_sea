// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Nav from './Header';

afterEach(cleanup);

describe("Header: Poseidon's voice", () => {
  it('says what a press does, on and off', () => {
    const onToggleVoice = vi.fn();
    const { rerender } = render(<Nav onToggleVoice={onToggleVoice} />);
    fireEvent.click(screen.getByRole('button', { name: 'Hear Poseidon speak' }));
    expect(onToggleVoice).toHaveBeenCalledOnce();

    rerender(<Nav onToggleVoice={onToggleVoice} voiceOn />);
    expect(screen.getByRole('button', { name: 'Text only' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Hear Poseidon speak' })).toBeNull();
  });

  it('comes before the storm sounds button', () => {
    render(<Nav onToggleVoice={vi.fn()} onToggleSound={vi.fn()} />);
    const voice = screen.getByRole('button', { name: 'Hear Poseidon speak' });
    const storm = screen.getByRole('button', { name: 'Storm sounds' });
    expect(voice.compareDocumentPosition(storm)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('is hidden until there is a voice to turn on', () => {
    render(<Nav onToggleSound={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Hear Poseidon speak' })).toBeNull();
  });
});
