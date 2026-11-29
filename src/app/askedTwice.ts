/**
 * A button that asks before it does what it does: the first press asks, the
 * second does it. Moving off the button, or taking the focus from it, takes
 * the question back — a press that was meant for something else should not
 * leave a question standing for the next one to answer.
 *
 * The question is held by the caller, not here: Resign asks in two places at
 * once, the Live tab and the row under the board, and its key asks too — one
 * question, which either button or the key answers. Spread what this returns
 * on the button and say `asking` in how it looks.
 *
 * What it looks like asking must not move it: a button that grew by its
 * question went out from under a pointer that had not moved, which took the
 * question back, and the second press found the first one undone. See
 * `AskedTwice` in SettingsPanel and `.live-ask-word`.
 */
export function askedTwice(
  asking: boolean,
  setAsking: (asking: boolean) => void,
  act: () => void
): { onClick: () => void; onMouseLeave: () => void; onBlur: () => void } {
  return {
    onClick: () => {
      if (!asking) {
        setAsking(true);
        return;
      }
      setAsking(false);
      act();
    },
    onMouseLeave: () => {
      if (asking) {
        setAsking(false);
      }
    },
    onBlur: () => {
      if (asking) {
        setAsking(false);
      }
    },
  };
}
