/**
 * @module content/rooms
 *
 * The museum's rooms and the wording of the room-choice screen. Kept in one place so a
 * room can be renamed or opened without touching the components.
 *
 * Only the changing sea has content and a server side. Mythological creatures is a
 * frontend shell for now: its room page shows empty display cases until its content
 * and engine are built.
 */

/** Ids of the museum's rooms. `changing-sea` matches the server's `room` value. */
export type RoomId = 'changing-sea' | 'mythological-creatures';

/** A room as shown on the room-choice screen. */
export interface Room {
  id: RoomId;
  /** Display name. */
  name: string;
  /** One line on what the room is about. */
  blurb: string;
  /** `open`: the conversation works. `preparing`: only the empty room page exists. */
  status: 'open' | 'preparing';
}

/** The rooms, in the order they are shown. */
export const ROOMS: readonly Room[] = [
  {
    id: 'changing-sea',
    name: 'The Changing Sea',
    blurb: 'Storms, heatwaves and rising waters, 2020 to 2026.',
    status: 'open',
  },
  {
    id: 'mythological-creatures',
    name: 'Mythological Creatures',
    blurb: 'The monsters and beings of Greek sea myth.',
    status: 'preparing',
  },
];

/** Fixed wording on the room-choice screen and the rooms still being prepared. */
export const ROOMS_COPY = {
  title: 'Choose a room',
  subtitle: 'Where would you like to begin?',
  enter: 'Enter',
  preparingTag: 'In preparation',
  preparingTitle: 'This room is being prepared',
  preparingText: 'The display cases are empty for now. Come back soon to meet what lives here.',
  emptyCase: 'Empty case',
  backToRooms: 'Back to the rooms',
} as const;
