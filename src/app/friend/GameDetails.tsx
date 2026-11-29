import { useEffect, useRef, useState, type ReactNode } from "react";
import CopyButton from "../CopyButton";
import DrawIcon from "../DrawIcon";
import FlagIcon from "../FlagIcon";
import ShareIcon from "../ShareIcon";
import TakebackIcon from "../TakebackIcon";
import UndoTakebackIcon from "../UndoTakebackIcon";
import { ariaCombo, describeCombo, type KeyBindings } from "../keyBindings";
import { describeHandicap } from "../../chess/handicap";
import { halfMoves } from "./counting";
import { endingOf } from "./ending";
import { OPPONENT_CHOOSES } from "../../../worker/protocol";
import { gameLink } from "./connection";
import InviteDetails from "./InviteDetails";
import { spellGameId } from "./storage";
import { takingBackSaid } from "./takingBack";
import { askedTwice } from "../askedTwice";
import type { Link, Notice, Phase } from "./useFriendGame";

interface GameDetailsProps {
  phase: Phase;
  /** How the line stands, at both ends of it. */
  link: Link;
  /** This player's own name, for the end of the line they are at. */
  myName: string;
  /** How many moves the line on the board holds, in plies. */
  movesPlayed: number;
  /** Whether a move can be taken back at this moment. */
  canTakeBack: boolean;
  /** Why it can or cannot, for the button to say without being pressed. */
  takebackReason: string;
  /**
   * Whether the last takeback can be undone, and why or why not — or null
   * where this player is not taking back, and there is no button.
   */
  undoTakeBack: { can: boolean; why: string } | null;
  /**
   * Whether there are games in the list below.
   *
   * It changes what an empty panel has to say: with games under it the reader
   * is one click from a game and only has to be told so, and with none they
   * have to be told how a game is come by at all.
   */
  anyGames: boolean;
  onTakeBack: () => void;
  onUndoTakeBack: () => void;
  onLeave: () => void;
  onResign: () => void;
  /* Whether Resign is asking: see `LiveControlsProps`. */
  resignAsking: boolean;
  onResignAsking: (asking: boolean) => void;
  /** The keys the game's buttons have as well, said on them: see `LIVE_ACTIONS`. */
  keys: KeyBindings;
  onOfferDraw: () => void;
  onAnswerDraw: (accept: boolean) => void;
  /** Something the object said no to, while the game goes on. */
  notice: Notice | null;
  onDismissNotice: () => void;
}

/**
 * One light on the line: green for up, red for down, grey for not knowable
 * from here.
 *
 * The colour is not the whole of it — it carries the same three states in
 * words, for anyone who cannot tell the first two apart or is not looking at
 * it with their eyes.
 */
/**
 * The line, drawn as it is: two hops, each with a light on it.
 *
 * The middle one is the object, which is the only thing either player is
 * actually connected to — they are never connected to each other, and a picture
 * that suggested otherwise would make the wrong half look broken when one of
 * them walks away.
 *
 * Shown while a game is being opened as well as while one is being played. A
 * game that will not open and a server that cannot be reached look the same
 * from the outside — "Opening game 230 998 632…" and then nothing — and this is
 * the difference, said in the same picture the reader already knows.
 */
function LinkLine({
  myName,
  opponent,
  link,
  known,
}: {
  myName: string;
  /** Null while it is not known who is at the other end yet. */
  opponent: string | null;
  link: Link;
  /** Whether the far end is worth reporting at all. */
  known: boolean;
}) {
  return (
    <p
      className="link-row"
      aria-label={`Connection: ${
        link.mine ? "connected" : "not connected"
      } to the server, opponent ${
        link.theirs === null ? "unknown" : link.theirs ? "connected" : "not connected"
      }`}
    >
      <span className="link-name">{myName} (me)</span>
      <span className="link-wire" />
      <LinkDot up={link.mine} what="Your connection to the server" />
      <span className="link-name">Server</span>
      <span className="link-wire" />
      <LinkDot
        /*
          Unknown once the game is over, whatever was last heard: the probes
          have stopped, and a light nothing is checking should not be reporting.
          Also unknown when this end's own line is down, since the far end is
          only ever knowable through it.
        */
        up={link.mine && known ? link.theirs : null}
        what={
          opponent === null
            ? "Your opponent's connection to the server"
            : `${opponent}'s connection to the server`
        }
      />
      <span className="link-name">{opponent ?? "…"}</span>
    </p>
  );
}

function LinkDot({ up, what }: { up: boolean | null; what: string }) {
  const state = up === null ? "unknown" : up ? "up" : "down";
  const said =
    up === null ? "unknown" : up ? "connected" : "not connected";
  return (
    <span
      className={`link-dot link-dot-${state}`}
      role="img"
      aria-label={`${what}: ${said}`}
      title={`${what}: ${said}`}
    />
  );
}

/** The terms worth saying, run together; the ones that say nothing are left out. */
function terms(parts: (string | null)[]): string {
  return parts.filter((part) => part !== null).join(" \u00b7 ");
}

/** How a finished game reads to the player looking at it. */

/**
 * How the friendly game stands, beside the board rather than over it.
 *
 * There is no way to walk out of a game in progress, and that is deliberate:
 * leaving quietly would strand the opponent in front of a board waiting for a
 * move that is never coming. Resigning is how a game is given up, and it says
 * so to the other side.
 *
 * A panel and not a dialog: waiting for a friend to answer can take as long as
 * it takes to send them a message and for them to read it, and there is no
 * reason to hold the whole app still meanwhile. The board stays usable.
 *
 * The invite is offered two ways, because two ways are how people actually
 * pass one on: a link to send, and a number to read out. The number is nine
 * digits in three groups, which is a thing that can be said down a telephone.
 */
/**
 * A time as somebody in the room would say it: the clock alone for something
 * that happened today, the day as well for anything older. Whose clock is the
 * reader's own, so a game played in another timezone reads as the hour it was
 * here.
 */
function whenOf(at: number): string {
  const then = new Date(at);
  const clock = then.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const now = new Date();
  const sameDay =
    then.getFullYear() === now.getFullYear() &&
    then.getMonth() === now.getMonth() &&
    then.getDate() === now.getDate();
  return sameDay
    ? clock
    : `${then.toLocaleDateString([], { day: "numeric", month: "short" })}, ${clock}`;
}

/**
 * What a game is, in the three facts that are not on the board: when it began,
 * how far it has got, and when it finished.
 *
 * The count is of half-moves; `halfMoves` says why. It gives the stage a game
 * is at without anyone reading the line, which is what tells a game left at the
 * third move from one left at the fortieth.
 */
function facts(
  startedAt: number | null,
  endedAt: number | null,
  movesPlayed: number
): string {
  const said: string[] = [];
  if (startedAt !== null) {
    said.push(`Started ${whenOf(startedAt)}`);
  }
  said.push(halfMoves(movesPlayed));
  if (endedAt !== null) {
    said.push(`ended ${whenOf(endedAt)}`);
  }
  return said.join(" \u00b7 ");
}

export default function GameDetails({
  phase,
  link,
  myName,
  movesPlayed,
  canTakeBack,
  takebackReason,
  undoTakeBack,
  anyGames,
  onTakeBack,
  onUndoTakeBack,
  onLeave,
  onResign,
  resignAsking,
  onResignAsking,
  keys,
  onOfferDraw,
  onAnswerDraw,
  notice,
  onDismissNotice,
}: GameDetailsProps) {
  /* A button's title with its key after it — on a greyed one as well, after
     why it is greyed: the key is learnt from the button, whether or not it
     would do anything just now. */
  const withKey = (title: string, action: keyof KeyBindings) => `${title} (${describeCombo(keys[action])})`;
  /*
    Whether the game's link and number are being shown again. Held here rather
    than in the app: nothing outside this panel opens it, and the button that
    does is a few lines below.

    Both hooks run on every render, in every phase, which is the only way a
    component may call them.
  */
  const [showingLink, setShowingLink] = useState(false);
  /** Who is taking moves back, and how far they have got; see `takingBackSaid`. */
  const takingBackNow =
    phase.kind === "playing"
      ? takingBackSaid({
          you: phase.you,
          opponent: phase.opponent,
          takingBack: phase.takingBack,
          abandoned: phase.abandoned,
          initialFEN: phase.terms.initialFEN,
          played: movesPlayed,
        })
      : null;
  /** The panel as it last stood, for the moment between one game and the next. */
  const kept = useRef<ReactNode>(null);
  const linkDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = linkDialog.current;
    if (element === null) {
      return;
    }
    if (showingLink && !element.open) {
      element.showModal();
    } else if (!showingLink && element.open) {
      element.close();
    }
  }, [showingLink]);


  /*
    A frame of its own around the game in front of the reader, drawn whether or
    not there is one.

    The frame is what says "this one" with several more games listed
    underneath, and it is there in every phase for the same reason. Going from
    one game to another passes through a moment of having none: drawn only when
    there was a game, the panel went, everything below it jumped up, and it came
    back a fraction of a second later — the list a reader was clicking in moved
    under their hand at every click. Empty, it says so, and its height does not
    depend on what is in it, so nothing below it moves.
  */
  const noGame =
    phase.kind === "idle" ||
    phase.kind === "challenging" ||
    phase.kind === "invited";

  const body = (
    <>
      {noGame && (
        <p className="invite-heading">
          {anyGames
            ? "Please select a game"
            : "Send a challenge or accept one from your friend to start a game"}
        </p>
      )}
      {/* The address named a game and the object has not said what it is yet.
          Said plainly, because the wait is a round trip and the id is the one
          thing already known to be true. */}
      {phase.kind === "opening" && (
        <>
          <p className="invite-heading">
            Opening game {spellGameId(phase.gameId)}
            {"\u2026"}
          </p>
          {/* Which of the two waits this is: a round trip, or a server that is
              not answering. The picture says it without a word, and it goes on
              saying it while the app keeps trying. */}
          <LinkLine myName={myName} opponent={null} link={link} known={false} />
          {link.mine === false && (
            <p className="invite-note">
              The server cannot be reached just now. This keeps trying, and the
              game comes up as soon as it answers.
            </p>
          )}
        </>
      )}

      {phase.kind === "waiting" && (
        <>
          <p className="invite-heading">Waiting for your opponent…</p>

          <InviteDetails gameId={phase.gameId} link={phase.link} />

          {/* The terms, at the size of the panel rather than of a note: this is
              what was offered, which is the substance of the thing being waited
              on, not an aside about it. */}
          <p className="invite-note invite-terms-line">
            {terms([
              phase.you === OPPONENT_CHOOSES
                ? "My opponent picks a side"
                : phase.you === "w"
                  ? "I play White"
                  : "I play Black",
              // Said only when there is one: "None" on its own reads as a
              // riddle rather than as the absence of odds.
              phase.terms.handicap === null
                ? null
                : describeHandicap(phase.terms.handicap, "challenger"),
              phase.terms.takebacks > 0
                ? `${phase.terms.takebacks} takebacks each`
                : null,
            ])}
          </p>

          <div className="pgn-dialog-actions">
            <button type="button" className="reset-button" onClick={onLeave}>
              Cancel challenge
            </button>
          </div>
        </>
      )}

      {phase.kind === "playing" && (
        <>
          {/* What game this is, first: everything under it is about this game,
              and the reader who has two of them open needs to know which one
              they are looking at before they read a control. */}
          <div className="invite-heading-row">
            <p className="invite-heading">
              {phase.over === null
                ? `Playing ${phase.opponent} — you are ${phase.you === "w" ? "White" : "Black"}`
                : endingOf(phase.over, phase.you)}{" "}
              {/* Which game this is, said where the game is named. The list goes
                  by the players, and two games against the same person are told
                  apart by nothing else — and it is the number one reads out to
                  somebody whose browser has fallen over. */}
              <span className="invite-heading-id">
                ({spellGameId(phase.gameId)})
              </span>
            </p>
            {/* The link and the number, which the invite showed and then took
                away with it. Wanted again more often than one would think: an
                opponent whose browser has fallen over needs the link a second
                time, and the number is otherwise nowhere on the page — it is
                in the address bar, which is no place to read anything from. */}
            <button
              type="button"
              className="reset-button"
              title="Show this game's challenge link and id again"
              onClick={() => setShowingLink(true)}
            >
              <ShareIcon />
              Challenge link
            </button>
          </div>

          {/* When it began, how far it has got, and when it ended — the three
              things about a game that the board does not show. */}
          <p className="invite-facts">
            {facts(phase.startedAt, phase.endedAt, movesPlayed)}
          </p>

          <dialog
            ref={linkDialog}
            className="pgn-dialog"
            onClose={() => setShowingLink(false)}
          >
            <h2 className="challenge-title">This game</h2>
            <InviteDetails
              gameId={phase.gameId}
              link={gameLink(phase.gameId)}
              idPrefix="playing-invite"
            />
            <p className="invite-note">
              The same link the invite carried. Anyone opening it takes the seat
              this game is still holding — which is your opponent's, and nobody
              else's, so a browser that has fallen over comes back to the game
              it left.
            </p>
            <div className="pgn-dialog-actions">
              <button
                type="button"
                className="reset-button"
                onClick={() => setShowingLink(false)}
              >
                Close
              </button>
            </div>
          </dialog>

          {/*
            The line, drawn as it is: two hops, each with a light on it. The
            middle one is the object, which is the only thing either player is
            actually connected to — they are never connected to each other, and
            a picture that suggested otherwise would make the wrong half look
            broken when one of them walks away.
          */}
          <LinkLine
            myName={myName}
            opponent={phase.opponent}
            link={link}
            known={phase.over === null}
          />

          {/*
            A draw offered to me is a question, and questions come with the two
            answers rather than a note saying one was asked.

            Under the line and over the buttons that end the game: it is about
            this game and it is waiting on the reader, so it goes where they are
            already looking rather than under everything else the panel has to
            say. The panel grows by a row while the question stands and gives
            the row back when it is answered — which is a box changing size
            because something happened in the game, not because the reader
            clicked about.
          */}
          {phase.drawOffered !== null && phase.drawOffered !== phase.you && (
            <div className="board-controls invite-question">
              <span className="from-opponent">{phase.opponent} offers a draw</span>
              {/* The two answers as the row under the board has them: Decline,
                  then Accept, each with the half the draw is scored as, in the
                  title's colour — see `.live-answer`. */}
              <div className="button-pair controls-end">
                <button
                  type="button"
                  className="reset-button live-answer"
                  aria-label="Decline the draw"
                  onClick={() => onAnswerDraw(false)}
                >
                  Decline <DrawIcon />
                </button>
                <button
                  type="button"
                  className="reset-button live-answer"
                  aria-label="Accept the draw"
                  onClick={() => onAnswerDraw(true)}
                >
                  Accept <DrawIcon />
                </button>
              </div>
            </div>
          )}

          {/*
            In the order of the row under the board in boards only — the same
            things to do, so in the same places: Takeback (and its Undo, while
            there is one), Suggest draw, Resign. All alike and evenly apart, as
            there: Resign last, at the row's end, the one that cannot be undone.

            Takeback is there only where the game allows any: a control that
            can never be enabled is a question the reader has to answer every
            time they look at the panel.
          */}
          {phase.over === null && (
            <div className="board-controls invite-actions">
              {phase.terms.takebacks > 0 && (
                <button
                  type="button"
                  className="reset-button live-control-livery"
                  disabled={!canTakeBack}
                  title={withKey(takebackReason, "takeback")}
                  aria-keyshortcuts={ariaCombo(keys.takeback)}
                  onClick={onTakeBack}
                >
                  <TakebackIcon />
                  Takeback
                </button>
              )}
              {/* Beside the takeback it undoes, and only while there is one —
                  as in the row under the board:
                  from a takeback until the next move, which is as long as
                  undoing one means anything. Greyed after the first, which
                  is never undone. */}
              {phase.terms.takebacks > 0 && undoTakeBack !== null && (
                <button
                  type="button"
                  className="reset-button live-control-livery"
                  disabled={!undoTakeBack.can}
                  title={withKey(undoTakeBack.why, "undoTakeback")}
                  aria-keyshortcuts={ariaCombo(keys.undoTakeback)}
                  onClick={onUndoTakeBack}
                >
                  <UndoTakebackIcon />
                  Undo takeback
                </button>
              )}
              <button
                type="button"
                className="reset-button live-control-livery"
                /* Not while a draw is on the table, whoever put it there.
                   Mine is with the opponent and offering it again says nothing;
                   theirs is a question, and the answer to a question is not to
                   ask it back. The two answers are on the row below. */
                disabled={phase.drawOffered !== null}
                aria-keyshortcuts={ariaCombo(keys.offerDraw)}
                title={withKey(
                  phase.drawOffered === null
                    ? "Offer to end the game evenly"
                    : phase.drawOffered === phase.you
                      ? "Already offered — it is with your opponent"
                      : `${phase.opponent} has offered one — answer it above`,
                  "offerDraw"
                )}
                onClick={onOfferDraw}
              >
                <DrawIcon />
                Suggest draw
              </button>
              <button
                type="button"
                className={`reset-button live-control-resign${resignAsking ? " live-asking" : ""}`}
                title={resignAsking ? `Press again, or ${describeCombo(keys.confirmResign).replace(/\+(?=.)/g, " + ")}, to confirm the resignation` : withKey("Give the game up", "resign")}
                aria-label={resignAsking ? "Resign?" : undefined}
                aria-keyshortcuts={ariaCombo(keys.resign)}
                {...askedTwice(resignAsking, onResignAsking, onResign)}
              >
                <FlagIcon />
                <span className="live-ask-word">Resign</span>
              </button>
            </div>
          )}

          {/* The odds are not repeated here. They were a thing to agree to,
              and once the game is on they are in the position itself — where
              the reader can see them. What is left to spend cannot be seen on
              the board, so that is what this line is for.

              Directly under the button it counts for: a count that has drifted
              a line away from the button it belongs to reads as a count of
              something else. A draw offered by the other player used to come
              between the two; it is asked further up now, over the buttons
              rather than under them. */}
          {phase.terms.takebacks > 0 && (
            <p className="invite-note invite-tally">
              {`Takebacks: me ${
                phase.takebacksLeft?.[phase.you] ?? 0
              }, ${phase.opponent} ${
                phase.takebacksLeft?.[phase.you === "w" ? "b" : "w"] ?? 0
              }`}
            </p>
          )}

          {/* While somebody is taking moves back, how far they have gone and
              what is waited for — held for as long as it lasts, where the
              notice under it says only the last step. Most of all for the
              other player, whose board goes back and forward with nobody at
              it having moved. */}
          {phase.over === null && takingBackNow !== null && (
            <p
              className={
                phase.takingBack?.by === phase.you
                  ? "invite-note invite-taking-back"
                  : "invite-note invite-taking-back from-opponent"
              }
              role="status"
            >
              {takingBackNow}
            </p>
          )}

          {/* Said and then let go of: the game is what matters, not the last
              thing that could not be done, nor the last thing the other
              player did. Theirs in the title's colour, refusals in red: see
              `Notice`. */}
          {notice !== null && (
            <p
              className={notice.from === "opponent" ? "invite-notice from-opponent" : "invite-notice"}
              role="status"
              onClick={onDismissNotice}
            >
              {notice.text}
            </p>
          )}

          {/*
            Nothing here for a game that has ended. Giving one up is done in the
            list below, where it is done to any of them and to several at once —
            a button here would be a second way to do one thing, and the two
            would have to be kept saying the same about what "giving up" means.
          */}
        </>
      )}

      {phase.kind === "declined" && (
        <>
          <p className="invite-heading">
            {phase.mine
              ? "You turned that challenge down."
              : "Your invite was declined."}
          </p>
          <div className="pgn-dialog-actions">
            <button
              type="button"
              className="reset-button"
              title="Forget this game"
              onClick={onLeave}
            >
              Dismiss
            </button>
          </div>
        </>
      )}

      {phase.kind === "error" && (
        <>
          <p className="invite-heading">{phase.reason}</p>
          <div className="pgn-dialog-actions">
            <button
              type="button"
              className="reset-button"
              title="Forget this game"
              onClick={onLeave}
            >
              Dismiss
            </button>
          </div>
        </>
      )}
    </>
  );

  /*
    A game gives way to the next one in a single change.

    Going from one game to another passes through `opening`, which knows the
    number and nothing else: drawn, it takes down everything the panel was
    showing — the heading, the line, the controls — and puts a fresh set up a
    moment later when the object answers. Two changes, and the second undoes
    the first. What a reader sees of that is a blink.

    So the panel that was there stays there until there is something to replace
    it with, and then is replaced once. It is the same element tree as the last
    render, so nothing is torn down and nothing is rebuilt: the page is
    untouched for as long as the wait lasts. Held dim and `inert` while it
    waits, because what it shows is the game just left — true a moment ago,
    and not to be resigned or drawn by a click meant for the game coming.

    Not held once the game has been gone back for. That wait is not a round
    trip and has no end in sight, and a stale panel dimmed for minutes says far
    less than the notice that says the server is down. The line's own lights are
    no use for telling the two apart: this end goes down at the start of every
    switch, because the switch is what closes it.
  */
  if (phase.kind !== "opening") {
    kept.current = body;
  }
  const holding =
    phase.kind === "opening" && kept.current !== null && !phase.retried;

  return (
    <aside
      className={`invite-panel game-details${holding ? " game-details-waiting" : ""}`}
      aria-label="Game with a friend"
      aria-busy={holding || undefined}
      inert={holding}
    >
      {holding ? kept.current : body}
    </aside>
  );
}
