/**
 * @module pages/RoomsPage
 *
 * The room-choice screen shown after the intro's "Begin your visit". One card per room
 * in {@link ROOMS}; rooms still being prepared are tagged, but can still be entered to
 * see their (empty) room page.
 */
import { ROOMS, ROOMS_COPY, type RoomId } from '../content/rooms';
import './RoomsPage.css';

export interface RoomsPageProps {
  /** Called with the room the visitor chose. */
  onChoose: (room: RoomId) => void;
}

/**
 * Renders the room choice.
 *
 * @param props - The component props.
 * @returns The rooms page.
 */
export function RoomsPage({ onChoose }: RoomsPageProps) {
  return (
    <div className="ocean-bg rooms">
      <div className="ocean-glow" aria-hidden="true" />
      <main className="rooms__content">
        <h1 className="rooms__title">{ROOMS_COPY.title}</h1>
        <p className="rooms__subtitle">{ROOMS_COPY.subtitle}</p>
        <ul className="rooms__list">
          {ROOMS.map((room) => (
            <li key={room.id}>
              <button
                type="button"
                className={`room-card room-card--${room.status}`}
                onClick={() => onChoose(room.id)}
                aria-label={`${ROOMS_COPY.enter} ${room.name}`}
              >
                <span className="room-card__name">{room.name}</span>
                <span className="room-card__blurb">{room.blurb}</span>
                {room.status === 'preparing' && (
                  <span className="room-card__tag">{ROOMS_COPY.preparingTag}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
