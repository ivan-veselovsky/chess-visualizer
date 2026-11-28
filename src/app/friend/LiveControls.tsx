import DrawIcon from "../DrawIcon";
import FlagIcon from "../FlagIcon";
import TakebackIcon from "../TakebackIcon";
import UndoTakebackIcon from "../UndoTakebackIcon";
import { ariaCombo, describeCombo, type KeyBindings, type LiveAction } from "../keyBindings";
import type { Phase } from "./useFriendGame";

type Playing = Extract<Phase, { kind: "playing" }>;

interface LiveControlsProps {
  phase: Playing;
  keys: KeyBindings;
  takeback: { can: boolean; why: string };
  /** Whether the last takeback can be undone, and why or why not; null where there is none to undo. */
  undoTakeback: { can: boolean; why: string } | null;
  onTakeBack: () => void;
  onUndoTakeBack: () => void;
  onOfferDraw: () => void;
  onAnswerDraw: (accept: boolean) => void;
  onResign: () => void;
}

/**
 * The live game's controls, in the row under the boards, after the name at
 * that end: what the Live tab has, where it can be reached with the panel
 * shown or not — in boards-only mode, the only place they are. See
 * `boardsOnly.ts`.
 *
 * One line, whatever the row's width: the row is as tall as a line of its
 * text and the boards hang off it, so nothing here may make it taller. The
 * buttons as their icons, what each does and its key in its tooltip; the
 * takeback ones at one end and the two that end the game at the other, as on
 * the Live tab, so that a slip of the pointer between them does not end it.
 *
 * A draw the opponent has offered takes the row while it stands: the question
 * and its two answers, rather than buttons to do something else with it
 * still open. Never in the way of the board: nothing here takes the pointer
 * or the keys from it, as a clock, if there is ever one, would run on under
 * anything that did.
 */
export default function LiveControls({
  phase,
  keys,
  takeback,
  undoTakeback,
  onTakeBack,
  onUndoTakeBack,
  onOfferDraw,
  onAnswerDraw,
  onResign,
}: LiveControlsProps) {
  /*
    What each button is, and its key, spaced as it is said — "Shift + R" —
    rather than written tight as the key settings write it. The same words
    whether the button can be pressed or not: why it cannot is the Live tab's
    to say, at length, and a tooltip that changed under the pointer read as
    the button changing.
  */
  const withKey = (title: string, action: LiveAction) =>
    `${title} (${describeCombo(keys[action]).replace(/\+(?=.)/g, " + ")})`;

  if (phase.drawOffered !== null && phase.drawOffered !== phase.you) {
    return (
      <span className="player-controls live-question">
        <span className="live-question-text from-opponent">{phase.opponent} offers a draw</span>
        <button
          type="button"
          className="reset-button live-control live-answer live-control-livery"
          title={withKey("Accept the draw", "acceptDraw")}
          aria-label="Accept the draw"
          aria-keyshortcuts={ariaCombo(keys.acceptDraw)}
          onClick={() => onAnswerDraw(true)}
        >
          {/* With the half the draw is scored as, in the colour the button
              that offers one has its own in: what is being accepted. */}
          Accept <DrawIcon />
        </button>
        <button
          type="button"
          className="reset-button live-control live-answer"
          title={withKey("Decline it, and play on", "declineDraw")}
          aria-keyshortcuts={ariaCombo(keys.declineDraw)}
          onClick={() => onAnswerDraw(false)}
        >
          Decline
        </button>
      </span>
    );
  }

  const takebacks = phase.terms.takebacks > 0;
  return (
    <span className="player-controls">
      {takebacks && (
        <button
          type="button"
          className="reset-button live-control live-control-livery"
          disabled={!takeback.can}
          title={withKey("Takeback", "takeback")}
          aria-label="Takeback"
          aria-keyshortcuts={ariaCombo(keys.takeback)}
          onClick={onTakeBack}
        >
          <TakebackIcon />
        </button>
      )}
      {takebacks && undoTakeback !== null && (
        <button
          type="button"
          className="reset-button live-control live-control-livery"
          disabled={!undoTakeback.can}
          title={withKey("Undo takeback", "undoTakeback")}
          aria-label="Undo takeback"
          aria-keyshortcuts={ariaCombo(keys.undoTakeback)}
          onClick={onUndoTakeBack}
        >
          <UndoTakebackIcon />
        </button>
      )}
      {/* The two that end the game, held apart from the takebacks. */}
      <span className="live-controls-end">
        <button
          type="button"
          className="reset-button live-control live-control-livery"
          /* Not while a draw is on the table: mine is with the opponent, and
             offering it again says nothing. */
          disabled={phase.drawOffered !== null}
          title={withKey("Suggest draw", "offerDraw")}
          aria-label={phase.drawOffered === null ? "Suggest draw" : "Draw offered"}
          aria-keyshortcuts={ariaCombo(keys.offerDraw)}
          onClick={onOfferDraw}
        >
          <DrawIcon />
        </button>
        <button
          type="button"
          className="reset-button live-control live-control-resign"
          title={withKey("Resign", "resign")}
          aria-label="Resign"
          aria-keyshortcuts={ariaCombo(keys.resign)}
          onClick={onResign}
        >
          <FlagIcon />
        </button>
      </span>
    </span>
  );
}
