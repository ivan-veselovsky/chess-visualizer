/*
  Throwing away everything this browser has kept about how the app is set up,
  and nothing it has kept that was made in it.

  What stays is what cannot be had back: the stashed games, and the live games
  this browser holds a seat at, with the name it plays them under. Everything
  else — the settings and their presets, the layout's parameters, the measured
  needs of the panel, which side is at the bottom, boards only, the keys, the
  GIF options, the client log switch — is a preference, and the app opens at
  its defaults without any of it. Which is the point: a preference kept from an
  older build, or measured wrong once, is kept until somebody throws it away.

  Kept by naming what stays rather than what goes, so that a preference added
  later is thrown away too without anybody remembering to add it here.
*/
import { STASH_KEY } from "./stashStore.ts";
import { stopSavingSettings } from "./settingsStore.ts";

/** Everything the app keeps starts with this; nothing else is its to remove. */
const OURS = "cv.";

/** The keys that are games, not preferences: kept whole. */
const KEPT_KEYS = new Set([STASH_KEY, "cv.name"]);
const KEPT_PREFIXES = ["cv.game."];

/** Of these keys, the ones that are the app's preferences. */
export function preferenceKeys(keys: readonly string[]): string[] {
  return keys.filter(
    (key) => key.startsWith(OURS) && !KEPT_KEYS.has(key) && !KEPT_PREFIXES.some((prefix) => key.startsWith(prefix))
  );
}

/**
 * Removes them, and opens the app again.
 *
 * Opened again rather than told: every one of them was read once, when the
 * page came up, into state all over the app — and a page that went on with
 * what it had read would write much of it straight back. The settings are the
 * one thing that writes on its own clock rather than on a change, so they are
 * stopped first, or the page going away would put them back on its way out.
 * Only localStorage: the one thing in sessionStorage is the seat this tab is
 * playing from, which is a game.
 */
export function clearPreferences(): void {
  stopSavingSettings();
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key !== null) {
        keys.push(key);
      }
    }
    for (const key of preferenceKeys(keys)) {
      window.localStorage.removeItem(key);
    }
  } catch {
    /* A browser refusing storage has nothing kept to clear. */
  }
  window.location.reload();
}
