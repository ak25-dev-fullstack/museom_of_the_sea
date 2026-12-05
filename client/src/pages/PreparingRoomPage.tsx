/**
 * @module pages/PreparingRoomPage
 *
 * The page for a room whose content is not built yet (for now, mythological creatures).
 * It is frontend only: no session is started and nothing is sent to the API. It shows the
 * room's name, a short note, a row of empty display cases and the way back to the rooms.
 */
import { ROOMS, ROOMS_COPY, type RoomId } from '../content/rooms';
import './RoomsPage.css';

/** How many empty display cases the room shows. */
const EMPTY_CASES = 4;

export interface PreparingRoomPageProps {
  /** The room to show. */
  room: RoomId;
  /** Goes back to the room choice. */
  onBack: () => void;
}

/**
 * Renders a room that is still being prepared.
 *
 * @param props - The component props.
 * @returns The room page.
 */
export function PreparingRoomPage({ room, onBack }: PreparingRoomPageProps) {
  const name = ROOMS.find((r) => r.id === room)?.name ?? '';

  return (
    <div className="ocean-bg rooms">
      <div className="ocean-glow" aria-hidden="true" />
      <main className="rooms__content">
        <h1 className="rooms__title">{name}</h1>
        <p className="rooms__subtitle">{ROOMS_COPY.preparingTitle}</p>
        <p className="rooms__note">{ROOMS_COPY.preparingText}</p>
        <ul className="room-cases" aria-label={`${name} exhibits`}>
          {Array.from({ length: EMPTY_CASES }, (_, i) => (
            <li key={i} className="room-case">
              {ROOMS_COPY.emptyCase}
            </li>
          ))}
        </ul>
        <button type="button" className="rooms__back" onClick={onBack} autoFocus>
          {ROOMS_COPY.backToRooms}
        </button>
      </main>
    </div>
  );
}
