import { useEffect, useState } from "react";
import {
  bind,
  comboOf,
  defaultBindings,
  describeCombo,
  KEY_ACTIONS,
  LIVE_ACTIONS,
  sameCombo,
  VIEW_ACTIONS,
  WALK_ACTIONS,
  type KeyAction,
  type KeyBindings,
} from "./keyBindings";
import { LabelWithInfo } from "./InfoButton";

const NAMES: Record<KeyAction, string> = {
  previous: "Previous position",
  next: "Next position",
  first: "First position",
  last: "Last position",
  tourBack: "Every line, a move back",
  tourForward: "Every line, a move on",
  play: "Play / stop",
  resign: "Resign",
  confirmResign: "Resign, answering yes",
  offerDraw: "Suggest draw",
  takeback: "Takeback",
  undoTakeback: "Undo takeback",
  acceptDraw: "Accept a draw offered",
  declineDraw: "Decline a draw offered",
  fullScreen: "Full screen, on / off",
  boardsOnly: "Boards only, on / off",
};

interface KeyBindingsFieldProps {
  bindings: KeyBindings;
  onChange: (bindings: KeyBindings) => void;
}

/**
 * The keys that walk a game, and those that play one with a friend under
 * them, each to be set by pressing it: a button showing
 * what the action is on now, which, pressed, listens for the next key and the
 * modifiers held with it. Escape, or the button pressed again, leaves it as it
 * was. A combination another action has changes places with it: see `bind`.
 */
export default function KeyBindingsField({ bindings, onChange }: KeyBindingsFieldProps) {
  const [listening, setListening] = useState<KeyAction | null>(null);

  useEffect(() => {
    if (listening === null) {
      return;
    }
    /* Ahead of everything else on the page, so the key being set is not also
       the key it used to be — nor the game's at all. */
    const hear = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === "Escape") {
        setListening(null);
        return;
      }
      const pressed = comboOf(event);
      if (pressed === null) {
        return;
      }
      onChange(bind(bindings, listening, pressed));
      setListening(null);
    };
    window.addEventListener("keydown", hear, true);
    return () => window.removeEventListener("keydown", hear, true);
  }, [listening, bindings, onChange]);

  const defaults = defaultBindings();
  const asDefault = KEY_ACTIONS.every((action) => sameCombo(bindings[action], defaults[action]));

  return (
    <div className="key-bindings">
      <LabelWithInfo
        label={<span className="key-bindings-title">Keys</span>}
        hint="The keys that step through a game and play it, and, while a game with a friend is on, the ones that resign it, offer a draw and take moves back — on whichever tab is open. To change one, press its button and then the key, with whatever is held with it — Ctrl, Alt (⌥), Shift, ⌘. Escape leaves it as it was. A key another action has changes places with it. Kept in this browser."
      />
      <div className="key-bindings-grid">
        {[...WALK_ACTIONS, ...VIEW_ACTIONS, null, ...LIVE_ACTIONS].map((action) =>
          action === null ? (
            /* The live game's under a heading of their own: they do nothing
               but in a game with a friend, and a reader looking for how to
               step back should not have to read past them. */
            <span className="key-bindings-group" key="live">
              In a live game
            </span>
          ) : (
            <div className="key-binding" key={action}>
              <span className="key-binding-name">{NAMES[action]}</span>
              <button
                type="button"
                className={`reset-button key-capture${listening === action ? " key-capture-listening" : ""}`}
                aria-pressed={listening === action}
                aria-label={`${NAMES[action]}: ${describeCombo(bindings[action])}. Press to change.`}
                onClick={() => setListening(listening === action ? null : action)}
                onBlur={() => setListening((now) => (now === action ? null : now))}
              >
                {listening === action ? "Press a key…" : describeCombo(bindings[action])}
              </button>
            </div>
          )
        )}
      </div>
      <button type="button" className="reset-button key-bindings-reset" disabled={asDefault} onClick={() => onChange(defaults)}>
        Reset keys
      </button>
    </div>
  );
}
