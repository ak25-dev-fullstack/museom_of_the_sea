// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FamilyTreeDialog from './FamilyTreeDialog';

/** Reduced motion skips the opening. */
const setReducedMotion = (matches: boolean) => vi.stubGlobal('matchMedia', () => ({ matches }));

beforeEach(() => {
  setReducedMotion(true);
  // jsdom has no modal dialogs, so open and close them by attribute.
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
  // jsdom has no layout: every element is as big as a laptop screen.
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1288);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(843);
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly measure: () => void) {}
      observe() {
        this.measure();
      }
      disconnect() {}
    },
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const person = (name: RegExp) => screen.getByRole('button', { name });
const card = (name: string) => screen.queryByRole('complementary', { name });

/** Presses a key. Returns whether the card used it up, so the dialog does not see it. */
function press(key: string) {
  const event = createEvent.keyDown(document.body, { key });
  fireEvent(document.body, event);
  return event.defaultPrevented;
}

describe('FamilyTreeDialog', () => {
  it('shows nothing while it is closed', () => {
    const { container } = render(
      <FamilyTreeDialog focus={null} mode="immersion" onClose={vi.fn()} />,
    );
    expect(container.querySelector('dialog')).not.toHaveAttribute('open');
    expect(container.querySelector('.family-tree')).not.toBeInTheDocument();
  });

  it('closes with its button', () => {
    const onClose = vi.fn();
    render(<FamilyTreeDialog focus="everyone" mode="immersion" onClose={onClose} />);
    fireEvent.click(person(/back to the chat/i));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('starts at Poseidon, and opens the card of whoever is chosen', () => {
    render(<FamilyTreeDialog focus="everyone" mode="immersion" onClose={vi.fn()} />);
    expect(person(/^Poseidon/)).toHaveFocus();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();

    fireEvent.click(person(/^Medusa/));
    expect(card('Medusa')).toHaveTextContent('Our son, at least, flew free.');
    expect(screen.getByRole('heading', { name: 'Medusa' })).toHaveFocus();
  });

  it('opens straight on one relative', () => {
    render(<FamilyTreeDialog focus="athena" mode="immersion" onClose={vi.fn()} />);
    expect(card('Athena')).toHaveTextContent('Zeusand Metis');
  });

  it('has Poseidon talk about them in Immersion Mode, with no sources', () => {
    render(<FamilyTreeDialog focus="athena" mode="immersion" onClose={vi.fn()} />);
    expect(screen.getByText(/hear what Poseidon has to say/)).toBeInTheDocument();
    expect(card('Athena')).toHaveTextContent('My gift was salt water.');
    expect(screen.queryByText('Told by')).not.toBeInTheDocument();
    expect(card('Athena')).not.toHaveTextContent('Hesiod');
    expect(screen.getByText('Picture')).toBeInTheDocument();
    expect(card('Athena')).toHaveTextContent('project artwork');
  });

  it('gives the sources in Learning Mode, without his words', () => {
    render(<FamilyTreeDialog focus="athena" mode="learning" onClose={vi.fn()} />);
    expect(
      screen.getByText('Choose anyone to read their story and where it comes from.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/hear what Poseidon has to say/)).not.toBeInTheDocument();
    expect(screen.getByText('Told by')).toBeInTheDocument();
    expect(card('Athena')).toHaveTextContent('Hesiod, Theogony');
    expect(card('Athena')).not.toHaveTextContent('My gift was salt water.');
    expect(screen.getByText('Picture')).toBeInTheDocument();
    expect(card('Athena')).toHaveTextContent('project artwork');
  });

  it('goes to a relative named on the card, and to the next and previous ones', () => {
    render(<FamilyTreeDialog focus="pegasus" mode="immersion" onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Medusa' }));
    expect(card('Medusa')).toBeInTheDocument();
    fireEvent.click(person(/next relative/i));
    expect(card('Thoosa')).toBeInTheDocument();
    press('ArrowLeft');
    expect(card('Medusa')).toBeInTheDocument();
  });

  it('closes the card with the first Escape, and leaves the second to the dialog', () => {
    render(<FamilyTreeDialog focus="athena" mode="immersion" onClose={vi.fn()} />);
    expect(press('Escape')).toBe(true);
    expect(card('Athena')).not.toBeInTheDocument();
    expect(person(/^Athena/)).toHaveFocus();
    expect(press('Escape')).toBe(false);
  });

  it('plays the opening once the picture is there, and then the tree can be used', () => {
    vi.useFakeTimers();
    setReducedMotion(false);
    const { container } = render(
      <FamilyTreeDialog focus="everyone" mode="immersion" onClose={vi.fn()} />,
    );
    const tree = container.querySelector('.family-tree__scroll');
    expect(tree).toHaveAttribute('inert');

    fireEvent.load(container.querySelector('.family-intro__picture')!);
    act(() => vi.advanceTimersByTime(5000));
    expect(container.querySelector('.family-intro')).not.toBeInTheDocument();
    expect(tree).not.toHaveAttribute('inert');
    expect(person(/^Poseidon/)).toHaveFocus();
  });
});
