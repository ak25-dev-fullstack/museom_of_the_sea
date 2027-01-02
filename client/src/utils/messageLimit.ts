/** The most characters the server accepts in one message (`MAX_TEXT_LENGTH` in its chat route). */
export const MAX_MESSAGE_LENGTH = 500;

/** With this many characters left or fewer, the visitor is shown the count. */
export const SHOW_COUNT_BELOW = 50;

/** Whether the count is showing, so a text box can name it as its description. */
export function isCountShown(text: string): boolean {
  return charactersLeft(text) <= SHOW_COUNT_BELOW;
}

/** How many more characters fit. Below 0 is too long. Like the server, it ignores spaces around the text. */
export function charactersLeft(text: string): number {
  return MAX_MESSAGE_LENGTH - text.trim().length;
}
