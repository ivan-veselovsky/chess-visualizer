/**
 * Full screen: the page asking the browser for the whole screen, rather than
 * the reader pressing F11.
 *
 * The browser's own full screen (F11) is the browser's — in Firefox the
 * toolbars slide down over the page whenever the pointer touches the top edge,
 * which on the way to another monitor reads as the page blinking. A page that
 * asks for the screen itself gets one with no toolbars to reveal: the browser
 * says once that it is full screen, and Esc gives it back.
 *
 * Asked for the whole document rather than for the boards, so that the
 * header and its switches — this one among them — stay on the page, and
 * boards only is still a thing to switch on beside it. The browser decides
 * whether it may: only from a click or a key, and not at all on some phones —
 * an iPhone gives the screen to a video and nothing else. Where it will not,
 * there is no switch.
 *
 * Not kept across a reload, as boards only is: no browser lets a page start
 * full screen, and a switch that came up on when it was not would say what
 * is not so.
 *
 * Safari before 16.4 has the same thing under its own `webkit` names; they
 * are tried after the standard ones.
 */

interface WebkitDocument {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface WebkitElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

/** Whether this browser lets the page have the screen at all. */
export function fullScreenAvailable(): boolean {
  if (typeof document === "undefined") {
    return false;
  }
  const webkit = document as Document & WebkitDocument;
  return document.fullscreenEnabled === true || webkit.webkitFullscreenEnabled === true;
}

/** Whether the page has the screen now — by this switch, or by anything else that asked for it. */
export function isFullScreen(): boolean {
  if (typeof document === "undefined") {
    return false;
  }
  const webkit = document as Document & WebkitDocument;
  return (document.fullscreenElement ?? webkit.webkitFullscreenElement ?? null) !== null;
}

/**
 * Asks for the screen, or gives it back. What the browser says to it comes
 * later, as a `fullscreenchange`: see `onFullScreenChange`. A refusal is let
 * go of — the switch then simply stays off, which says it.
 */
export function toggleFullScreen(): void {
  const webkit = document as Document & WebkitDocument;
  const root = document.documentElement as HTMLElement & WebkitElement;
  const asked = (call: (() => Promise<void> | void) | undefined, on: object) => {
    if (call === undefined) {
      return;
    }
    try {
      void Promise.resolve(call.call(on)).catch(() => undefined);
    } catch {
      /* Refused there and then, as some browsers do rather than reject. */
    }
  };
  if (isFullScreen()) {
    asked(document.exitFullscreen ?? webkit.webkitExitFullscreen, document);
  } else {
    asked(root.requestFullscreen ?? root.webkitRequestFullscreen, root);
  }
}

/** Calls `then` each time the page gains or loses the screen; returns what stops it. */
export function onFullScreenChange(then: () => void): () => void {
  document.addEventListener("fullscreenchange", then);
  document.addEventListener("webkitfullscreenchange", then);
  return () => {
    document.removeEventListener("fullscreenchange", then);
    document.removeEventListener("webkitfullscreenchange", then);
  };
}
