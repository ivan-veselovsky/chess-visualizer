/*
  Written with its extension, like the other modules `tests/unit.mjs` runs
  straight from the TypeScript.
*/

/**
 * Boards only: the page with nothing on it but the boards and the rows over
 * and under them — no panel — for a reader who has set everything up and
 * wants only to play or solve, by pointer and keys. See `LayoutInput.panel`.
 *
 * Kept in this browser beside whether the page may scroll, and for the same
 * reason: it is about the screen and what the reader is doing at it, not about
 * how a board is drawn, and a preset carried to another screen should not
 * carry it along. Off, until it is switched on.
 */
const KEY = "cv.boards-only";

export function boardsOnlyMode(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "on";
  } catch {
    return false;
  }
}

export function setBoardsOnlyMode(on: boolean): void {
  try {
    window.localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    /* A browser refusing storage still runs the app; it just opens with the
       panel next time, as a new browser does. */
  }
}
