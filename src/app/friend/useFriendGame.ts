import { useCallback, useEffect, useRef, useState } from "react";
import type { Color } from "chess.js";
import type { Handicap } from "../../chess/handicap";
import type {
  ColorChoice,
  EndReason,
  ErrorCode,
  GameResult,
  GameStatus,
  Tally,
  Terms,
  TakingBack,
} from "../../../worker/protocol";
import {
  answerTo,
  OPPONENT_CHOOSES,
  PROBE_EVERY,
  PROBE_SILENT,
  PROTOCOL_VERSION,
} from "../../../worker/protocol";
import { note, say as sayAloud } from "./log";
import { moveSaid, takenBackInAll } from "./takingBack";
import {
  noLongerAtGame,
  gameHere,
  gameLink,
  askGame,
  openGame,
  nowAtGame,
  type Connection,
  type FromClient,
  type FromServer,
} from "./connection";
import {
  forgetGame,
  forgetSeats,
  gameOf,
  markGameOver,
  isChallengerSeat,
  loadGame,
  newGameId,
  newToken,
  gamesRevision,
  noteOutsideChange,
  saveGame,
  saveName,
  savedGames,
  savedName,
  seatOf,
  type SavedGame,
} from "./storage";

/**
 * What to tell a player, for each way the object can say no.
 *
 * The object's own wording is written from where it stands — "that game
 * already exists" is exact, and means nothing to someone who has pressed a
 * button once. These are the same events, said to the person in front of them.
 */
function explain(code: ErrorCode): string {
  switch (code) {
    case "colorNeeded":
      return "Choose a side before accepting.";
    case "gameExists":
      return "That game id is taken. Try sending the challenge again.";
    case "noSuchGame":
      return "Game not found.";
    case "alreadyAnswered":
      return "That game is under way.";
    case "gameOver":
      return "That game is over.";
    case "ownInvite":
      return "This is your own challenge — send it to a friend instead.";
    case "unknownToken":
      return "This browser is not one of the players in that game.";
    case "versionMismatch":
      return "This page is out of date. Reload it to carry on.";
    case "badPosition":
      return "That position cannot be played from.";
    case "badLine":
      return "That game cannot be continued.";
    case "termsConflict":
      return "Choose odds or a game to continue, not both.";
    case "notYourTurn":
      return "It is not your move.";
    case "illegalMove":
      return "That move cannot be played here.";
    case "staleMove":
      return "That was for an earlier position — the game has moved on.";
    case "notPlaying":
      return "That game is not being played.";
    case "nothingToTakeBack":
      return "There is no move of yours to take back.";
    case "noTakebacksLeft":
      return "You have no takebacks left.";
    case "nothingToUndo":
      return "There is no takeback of yours to undo.";
    case "opponentTakingBack":
      return "Your opponent is taking moves back — wait for their move.";
    case "noDrawOffered":
      return "There is no draw on offer to you.";
    case "challengeCancelled":
      return "That challenge was taken back.";
    case "notYourInvite":
      return "That challenge is not yours to take back.";
    case "badMessage":
      return "Something went wrong talking to the server.";
    case "serverFull":
      return "The server has as many games as it can keep. Try again later.";
  }
}

/**
 * Eight characters of nothing in particular, minted fresh for every question.
 *
 * Drawn from the same source the tokens are, for no reason but that it is the
 * source at hand; nothing here is a secret. What matters is only that the
 * opponent cannot have seen this one before, so that answering it means having
 * read it — a fixed question could be answered by anything that had ever heard
 * the answer once.
 */
function newProbe(): string {
  const letters = "abcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => letters[b % letters.length]).join("");
}

/**
 * The refusals that happen inside a game that is otherwise fine.
 *
 * Everything else means this browser is not in the game it thinks it is, and
 * there is nothing to go back to.
 */
/**
 * What a game hands out when it says nothing about it.
 *
 * A record written by an older build has no such field, and a client that
 * reads one should show a game it cannot take back moves in rather than fall
 * over. Cheap insurance against exactly the kind of rename this field has
 * already been through once.
 */
const NO_TAKEBACKS: Tally = { w: 0, b: 0 };

/**
 * Something said under the game's buttons, and let go of as soon as anything
 * else happens: what the other player has just done, or why something this
 * player asked for was refused.
 *
 * Told apart because they are read differently. A refusal is about the
 * reader's own press and wants a second look; what the other player did is
 * news from across the board, and is shown as theirs — in the colour the
 * page's title wears — so that it reads as the other side speaking rather
 * than as something having gone wrong.
 */
export interface Notice {
  text: string;
  from: "opponent" | "refusal";
}

/** What a player may ask of the object about takebacks; see `courtesies`. */
type Courtesy = "takeBack" | "undoTakeBack";

const DURING_PLAY = new Set<ErrorCode>([
  "notYourTurn",
  "illegalMove",
  "staleMove",
  "nothingToTakeBack",
  "noTakebacksLeft",
  "nothingToUndo",
  "opponentTakingBack",
  "noDrawOffered",
]);

/**
 * How the line stands, from this end.
 *
 * `mine` is known here: the socket is open and answering, or it is not.
 * `theirs` can only be told by the object, so it is `null` — not false —
 * whenever this end cannot reach the object. A light that cannot be seen is
 * not a light that is off, and saying otherwise would be reporting an outage
 * on somebody else's side of the world on no evidence at all.
 */
export interface Link {
  mine: boolean;
  theirs: boolean | null;
}

const OFFLINE: Link = { mine: false, theirs: null };

/** What the challenger fills in. */
export interface ChallengeTerms {
  name: string;
  /** `OPPONENT_CHOOSES` leaves the side to whoever takes the game up. */
  color: ColorChoice;
  handicap: Handicap | null;
  takebacks: number;
  /**
   * A game to be taken up where it was left, instead of odds: where it began
   * and what has been played. Null for a game starting from nothing played.
   *
   * The two are alternatives because they are two answers to one question —
   * where this game starts — and a game that has been played for twenty moves
   * is not a game that starts with a piece missing.
   */
  continueFrom: { initialFEN: string; moves: string[] } | null;
}

/**
 * Where the friendly game has got to, from this browser's point of view.
 *
 * One phase at a time, each carrying exactly what its screen needs. A phase
 * that has a game id has one because the game exists; nothing here holds a
 * half-made game waiting for a field to be filled in.
 */
export type Phase =
  | { kind: "idle" }
  /** Composing a challenge; nothing has been created yet. */
  | { kind: "challenging" }
  /*
    A game named by the address, before the server has said what it is. The
    address carries an id and nothing else, so until the object answers there
    is no telling whether this is a seat to take up, a game to come back to, or
    somebody else's game entirely — and showing any one of the three on a guess
    would mean showing the wrong one for as long as the round trip takes.
  */
  | {
      kind: "opening";
      gameId: string;
      /**
       * Whether this has been gone back for, which is what tells a round trip
       * from a server that is not there.
       *
       * The panel waits differently for the two. A round trip is over before
       * it is worth saying anything about, so the game just left stays up
       * until the next one can replace it; a server that is down keeps this
       * phase for as long as it stays down, and a stale panel dimmed for
       * minutes says nothing worth knowing.
       */
      retried: boolean;
    }
  /** Created, invite out, nobody has answered. */
  | {
      kind: "waiting";
      gameId: string;
      link: string;
      you: ColorChoice;
      terms: Terms;
    }
  /** Looking at someone else's invite. */
  | {
      kind: "invited";
      gameId: string;
      challenger: string;
      /** `OPPONENT_CHOOSES` when picking a side is part of answering. */
      you: ColorChoice;
      terms: Terms;
    }
  | {
      kind: "playing";
      gameId: string;
      you: Color;
      opponent: string;
      terms: Terms;
      /** Takebacks each side has left. */
      takebacksLeft: Tally;
      /** The takeback under way, and whose; see the object's `takingBack`. */
      takingBack: TakingBack | null;
      /**
       * Every line taken back so far, whole and oldest first, as the object
       * keeps them: what the game is written out and replayed with, as
       * variations where each left the line that was played.
       */
      abandoned: string[][];
      /** Who has a draw on offer, when one is standing. */
      drawOffered: Color | null;
      /**
       * The game's revision as this phase shows it — what the player is
       * looking at, and so what anything they ask of the game is asked of.
       * See the object's `revision`.
       */
      revision: number;
      /** How it ended, once it has; the game stays on screen either way. */
      over: { result: GameResult; reason: EndReason } | null;
      /**
       * When the game began and when it finished, as the object has them.
       *
       * Its clock and not this one's: two players in different places have two
       * clocks and one game, and the times a game is described by should be the
       * same for both of them. Null until the object has said — a game ending
       * while it is being watched is stamped from here, and corrected by the
       * object's own answer the next time this comes back to it.
       */
      startedAt: number | null;
      endedAt: number | null;
    }
  /** Over before it began: turned down by one side or the other. */
  | { kind: "declined"; mine: boolean }
  | { kind: "error"; reason: string };

/**
 * What the object says about a seat, as of the last time the list was read.
 *
 * Held apart from the saved record rather than written into it: the record is
 * what this browser knows on its own, and this is what the game itself says.
 * When the two disagree it is this one that is right, and the record is brought
 * up to date behind it.
 */
export interface Standing {
  status: GameStatus;
  result: GameResult;
  reason: EndReason | null;
  opponent: string | null;
  /** How far the game has got, in plies. */
  moves: number;
  startedAt: number | null;
  endedAt: number | null;
  /** When anything last happened to it, which is what the list is ordered by. */
  touchedAt: number;
}

/**
 * The friendly-game side of the app: one connection, one phase, and the moves
 * between them.
 *
 * Every phase change comes from something the server said, not from what was
 * sent — a challenge is `waiting` because the object said `created`, and
 * `playing` because it said `joined` or `answered`. What the client believes
 * therefore cannot drift from what the object holds.
 */
/** What the app is told when the game moves on without it. */
export interface FriendListeners {
  /** A move that has been played, by either side, and where it left the board. */
  onMoved: (move: { ply: number; san: string; fen: string }) => void;
  /** A move unmade, and the position it went back to. */
  onTookBack: (back: { ply: number; fen: string }) => void;
  /**
   * A takeback undone: the moves put back, to be played from the position it
   * left — and the whole line they make, for a board that has come apart from
   * the game and has to be given all of it.
   */
  onPutBack: (back: { ply: number; fen: string; restored: string[]; line: { initialFEN: string; moves: string[] } }) => void;
  /** The whole line, on joining or coming back to a game. */
  onLine: (line: { initialFEN: string; moves: string[] }) => void;
}

export function useFriendGame(listeners: FriendListeners) {
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  /**
   * Something the object said no to, while the game goes on.
   *
   * A move out of turn or a takeback too late is a player being told no, not
   * a game falling over — and telling them so must not cost them the game they
   * are in the middle of.
   */
  const [notice, setNotice] = useState<Notice | null>(null);
  const [name, setName] = useState(savedName);
  const [link, setLink] = useState<Link>(OFFLINE);
  /**
   * The question put to the opponent that has not been answered yet, and when
   * the last one was answered properly.
   *
   * Every question is new. A fixed one could be answered by anything that had
   * ever seen the answer — a stale reply still in flight, a socket replaying
   * what it heard last time — and the whole reason for asking this way is that
   * the answer has to be worked out from the question just sent.
   */
  const asked = useRef<{ text: string; at: number } | null>(null);
  const answeredAt = useRef(0);
  /*
    The games this browser could still walk back into, read when there is a
    reason for the answer to have changed. Every one of them is entered or left
    through a phase change, so that is when to look again.
  */
  const [games, setGames] = useState<SavedGame[]>(savedGames);
  /*
    What each of those games says about itself, by seat, and whether the object
    could be reached at all to ask. A list nobody could refresh is shown as it
    was last known and said to be out of date, rather than quietly presented as
    the truth.
  */
  /* Null against a seat means the object was asked and said there is no such
     game: a game swept away after its keep, rather than one nobody could ask
     about. */
  const [standings, setStandings] = useState<Map<string, Standing | null>>(
    new Map()
  );
  /**
   * What the list says about one game, changed on its own.
   *
   * The list is read from the server all at once, which is a socket per game
   * and worth doing only when somebody asks for it. Everything the object says
   * about the game being watched arrives on the connection that is already
   * open, though — a move, an ending, the state on coming back — and it is the
   * same account the list asks for. So the row is kept up from that, and going
   * to a game asks about that game and nothing else.
   */
  const noteStanding = useCallback(
    (mine: string, from: (was: Standing | null) => Standing | null) => {
      setStandings((all) => {
        const next = new Map(all);
        next.set(mine, from(all.get(mine) ?? null));
        return next;
      });
    },
    []
  );

  const [reading, setReading] = useState(false);
  const [reachedThem, setReachedThem] = useState(true);
  /* Whether the games have been asked at all since the page opened. Before
     that, a row saying "in play" is this browser's own memory and is not
     claiming to be more. */
  const [beenAsked, setBeenAsked] = useState(false);
  const connection = useRef<Connection | null>(null);
  /* Every change of phase, said once: the phase is what the whole panel is
     drawn from, and "what was it before" is the first question asked of any
     surprise on it. */
  const wasPhase = useRef(phase.kind);
  useEffect(() => {
    if (wasPhase.current !== phase.kind) {
      note(`phase ${wasPhase.current} → ${phase.kind}`, phase);
      wasPhase.current = phase.kind;
    }
  }, [phase]);
  /*
    Held in a ref and refreshed every render. The socket's handler is set up
    once, and a handler that closed over the app's first render would be
    telling a version of the app that no longer exists.
  */
  const told = useRef(listeners);
  told.current = listeners;
  const token = useRef<string | null>(null);
  /* The phase as of the last render, for the same handler: whose takeback an
     answer is about is told by which side this is. */
  const phaseNow = useRef(phase);
  phaseNow.current = phase;
  /*
    The takeback under way and the lines taken back, as last heard rather
    than as last drawn: set as each message carrying them is read. What the
    end of a takeback says is worked out from these, and the page may not
    have been drawn between the message that changed them and the move that
    ends it.
  */
  const heard = useRef<{ takingBack: TakingBack | null; abandoned: string[][] }>({ takingBack: null, abandoned: [] });
  /**
   * The game's revision as last heard on this connection, and whether the
   * whole game has been asked for again and is on its way.
   *
   * Every change is told in order, each one revision on from the last — see
   * the object's `revision` — so a change that is not is either old news,
   * and ignored, or the sign that one went missing. Then nothing that arrives
   * is acted on until the whole game does: what was missed is in it, and so
   * is anything after. Null until the connection has said how the game
   * stands.
   */
  const heardRevision = useRef<number | null>(null);
  const catchingUp = useRef(false);
  /**
   * Takebacks, and the undoing of them, asked of the object one at a time.
   *
   * Takeback pressed three times goes three moves back. But each is of the
   * game as the player saw it (see `takeBack`), and a second press sent
   * before the first is answered would be of a game the first is about to
   * change, and refused for it. So a press made while one is on its way
   * waits its turn, and goes when the answer comes, of the game that answer
   * left. Anything else the object says — a move, a refusal, the whole game
   * again — drops what is waiting: it was asked of a game that is not there.
   * So does an undo the answer has left nothing for — pressed once more than
   * there were takebacks to undo, which the button had no time to show.
   */
  const courtesies = useRef<{ waiting: boolean; queued: Courtesy[] }>({ waiting: false, queued: [] });
  const ask = useCallback((kind: Courtesy, revision: number) => {
    const asked = courtesies.current;
    if (asked.waiting) {
      asked.queued.push(kind);
      return;
    }
    if (token.current !== null && connection.current !== null) {
      asked.waiting = true;
      connection.current.send({ type: kind, revision, token: token.current });
    }
  }, []);
  /** The one on its way answered, at `revision`: the next waiting goes, of the game as that left it. */
  const askedAnswered = useCallback(
    (revision: number, takingBack: TakingBack | null) => {
      const asked = courtesies.current;
      asked.waiting = false;
      const next = asked.queued.shift();
      if (next === "undoTakeBack" && (takingBack?.count ?? 0) < 2) {
        asked.queued = [];
        return;
      }
      if (next !== undefined) {
        ask(next, revision);
      }
    },
    [ask]
  );
  const askedNoMore = () => {
    courtesies.current = { waiting: false, queued: [] };
  };
  /**
   * Which seat this tab is at — the game's id, with a minus in front of it for
   * the side that offered the game. It is what the address says and what the
   * saved record is filed under, and it is the only thing distinguishing two
   * tabs of one browser sitting at the two ends of one board.
   */
  const seat = useRef<string | null>(null);
  /**
   * Whether the address this tab was opened at named a seat of its own — the
   * minus in front of the id.
   *
   * It decides what silence means. A number somebody read out, or a link a
   * friend sent, that turns out to name no game is worth saying so about: the
   * digits are wrong, or the game is long gone, and the reader can do
   * something about it. One's own old address is not. It is a page left open
   * in a tab since last week, or a bookmark of a game that has since been
   * played and forgotten, and the useful thing to do with it is to put a clean
   * board up and say nothing at all.
   */
  const cameFromOwnAddress = useRef(false);
  /** A retry waiting to happen, and how many have been waited for. */
  const retry = useRef<number | null>(null);
  /** Consecutive failures, which is what the waiting is measured against. */
  const attempts = useRef(0);
  /**
   * Whether this page has been told it is older than the game it is playing.
   *
   * Nothing is retried after that. A page that cannot be understood will not
   * be understood any better on the fourth attempt, and going quiet is what
   * makes the one thing worth doing — reloading — the only thing left to do.
   */
  const [outdated, setOutdated] = useState(false);
  /** The challenge being made, kept in case its id turns out to be taken. */
  const offering = useRef<{ terms: ChallengeTerms; tries: number } | null>(
    null
  );

  const stopRetrying = useCallback(() => {
    if (retry.current !== null) {
      window.clearTimeout(retry.current);
      retry.current = null;
    }
  }, []);

  const disconnect = useCallback(() => {
    stopRetrying();
    connection.current?.close();
    connection.current = null;
    setLink(OFFLINE);
  }, [stopRetrying]);

  /**
   * Goes back for a game whose line has dropped.
   *
   * Nothing about the phase is touched. A connection coming and going is not
   * something happening to the game — the game is on the object, and this end
   * is only finding its way back to it — so the board stays as it was and the
   * lights say what is going on. What comes back from `resume` is the truth
   * about the game, and it lands through the ordinary handler.
   *
   * Held in a ref so that the close handler, which was made once, can reach
   * today's version of it.
   */
  const comeBack = useRef<() => void>(() => undefined);

  const connect = useCallback(
    (gameId: string, onMessage: (message: FromServer) => void) => {
      disconnect();
      /* A new line knows nothing yet: what it is told first is the game. */
      heardRevision.current = null;
      catchingUp.current = false;
      /*
        Everything heard from here on is about this game, and nothing from
        the line put down above can arrive after it to be taken for news of
        this one. Not by anything checked here, but by how a WebSocket is
        defined: a message is handed to the page only if the socket is still
        open when its turn comes, and `disconnect` has already closed that
        one — so even a message read off the wire before it closed is
        dropped. A line that went down by itself is closed before anything
        reconnects, and the list's readings have sockets of their own. So
        messages carry no game id, and none is needed.
      */
      connection.current = openGame(
        gameId,
        onMessage,
        () => comeBack.current(),
        // Losing this end makes the other end unknowable, which is a different
        // thing from knowing it is gone.
        (up) => {
          if (up) {
            // Back on the line: the next drop starts its waiting over.
            attempts.current = 0;
          }
          setLink((was) => (up ? { ...was, mine: true } : OFFLINE));
        }
      );
      return connection.current;
    },
    [disconnect]
  );

  /** Everything the object can say, and what this browser does about it. */
  const handle = useCallback(
    (gameId: string, message: FromServer) => {
      if (!inOrder(message)) {
        return;
      }
      switch (message.type) {
        case "created":
          offering.current = null;
          // From here the tab is at this game, and its address says so.
          nowAtGame(seat.current ?? gameId);
          /*
            And the list knows how it stands, because the object has just said
            so by making it.

            Without this the row was marked as unconfirmed — red, meaning "this
            is from memory, the server could not be reached to ask" — which was
            plainly untrue of a game the server had created a moment earlier.
            The mark went by whether the list had been read since the page
            opened, and a game made after that reading had never been asked
            about at all. Being told is as good as asking.
          */
          if (seat.current !== null) {
            noteStanding(seat.current, () => ({
              status: "planning",
              result: "*",
              reason: null,
              opponent: null,
              moves: 0,
              startedAt: null,
              endedAt: null,
              /* This end's clock rather than the object's, which did not say.
                 It stands until anything real is heard about the game. */
              touchedAt: Date.now(),
            }));
          }
          setPhase({
            kind: "waiting",
            gameId,
            link: gameLink(gameId),
            you: message.you,
            terms: message.terms,
          });
          break;
        case "challenge":
          setPhase({
            kind: "invited",
            gameId,
            challenger: message.challenger,
            you: message.you,
            terms: message.terms,
          });
          break;
        case "moved":
          setNotice(null);
          /* Something has just happened in this game, which is what the list is
             ordered by. Said here as well as read on the next refresh, so a
             game being played does not sink under games nobody is touching in
             between two readings. */
          if (seat.current !== null) {
            const held = loadGame(seat.current);
            if (held !== null) {
              saveGame({ ...held, touchedAt: Date.now() });
            }
            noteStanding(seat.current, (was) =>
              was === null
                ? was
                : {
                    ...was,
                    status: message.status,
                    result: message.result,
                    reason: message.reason,
                    /* The move's own ply, counted from 0: one more have
                       been played with it. */
                    moves: message.ply + 1,
                    touchedAt: Date.now(),
                  }
            );
          }
          // A move can be the one that ends it — mate, or a draw on the board.
          if (message.status === "finished" && message.reason !== null) {
            markGameOver(gameId, {
              result: message.result,
              reason: message.reason,
            });
          }
          askedNoMore();
          /* The move that ends the opponent's takeback, and with it the
             whole of what it took back: the steps were said one at a time,
             and this is what they came to. */
          {
            const was = phaseNow.current;
            if (was.kind === "playing") {
              const inAll = takenBackInAll({
                you: was.you,
                opponent: was.opponent,
                takingBack: heard.current.takingBack,
                abandoned: heard.current.abandoned,
                initialFEN: was.terms.initialFEN,
                ply: message.ply,
                san: message.san,
              });
              if (inAll !== null) {
                setNotice({ from: "opponent", text: inAll });
              } else if (was.drawOffered === was.you && message.fen.split(" ")[1] === was.you) {
                /* A move answers a draw offer as surely as declining it does
                   — the object takes the offer down — and the one who made
                   it is owed the answer in words, not only a button come
                   back to life. */
                setNotice({ from: "opponent", text: `${was.opponent} played on rather than take your draw offer.` });
              }
            }
            heard.current = { ...heard.current, takingBack: null };
          }
          told.current.onMoved(message);
          setPhase((current) =>
            current.kind === "playing"
              ? {
                  ...current,
                  takebacksLeft: message.takebacksLeft ?? NO_TAKEBACKS,
                  // Takebacks are undone only until the game goes on.
                  takingBack: null,
                  drawOffered: null,
                  over:
                    message.status === "finished" && message.reason !== null
                      ? { result: message.result, reason: message.reason }
                      : current.over,
                  /* Stamped here, because a move carries no time: it is
                     happening now, and now is accurate to the millisecond it
                     took to arrive. The object's own stamp replaces this the
                     next time the game is come back to. */
                  endedAt:
                    message.status === "finished"
                      ? (current.endedAt ?? Date.now())
                      : current.endedAt,
                }
              : current
          );
          break;
        case "tookBack":
          setNotice(null);
          heard.current = { takingBack: message.takingBack ?? null, abandoned: message.abandoned ?? heard.current.abandoned };
          if (phaseNow.current.kind === "playing" && message.by === phaseNow.current.you) {
            askedAnswered(message.revision, message.takingBack ?? null);
          }
          /* The list says how far the game has got, and it has got less far. */
          if (seat.current !== null) {
            noteStanding(seat.current, (was) => (was === null ? was : { ...was, moves: message.ply, touchedAt: Date.now() }));
          }
          told.current.onTookBack(message);
          {
            /*
              Said to the player whose moves went, since nothing else tells
              them why their board stepped back. Numbered: "Bc5" alone does
              not say which Bc5, in a run of takebacks.

              Said here, as the message is read, and not from inside the
              update below. An update is run when React gets to it, and two
              messages read before it does — a takeback, and the refusal of
              a press that crossed it — would have this said after the
              refusal, which came later and is the one that should stand.
              Who the opponent is and where the game started are the same
              in every phase of one game, so the phase as last drawn will do.
            */
            const was = phaseNow.current;
            const undone = message.undone ?? [];
            if (was.kind === "playing" && message.by !== undefined && message.by !== was.you && undone.length > 0) {
              const said = (at: number) => moveSaid(was.terms.initialFEN, message.ply + at, undone[at]);
              setNotice({
                from: "opponent",
                text:
                  undone.length === 2
                    ? `${was.opponent} took back their move ${said(0)} and your reply ${said(1)}.`
                    : `${was.opponent} took back their move ${said(0)}.`,
              });
            }
          }
          setPhase((current) => {
            if (current.kind !== "playing") {
              return current;
            }
            return {
              ...current,
              takebacksLeft: message.takebacksLeft ?? NO_TAKEBACKS,
              abandoned: message.abandoned ?? current.abandoned,
              takingBack: message.takingBack ?? null,
              drawOffered: null,
            };
          });
          break;
        case "putBack":
          setNotice(null);
          heard.current = { takingBack: message.takingBack, abandoned: message.abandoned };
          if (phaseNow.current.kind === "playing" && message.by === phaseNow.current.you) {
            askedAnswered(message.revision, message.takingBack ?? null);
          }
          if (seat.current !== null) {
            noteStanding(seat.current, (was) => (was === null ? was : { ...was, moves: message.ply, touchedAt: Date.now() }));
          }
          {
            /* The line put back, as this end was last told of it: the newest
               line taken back, before the answer takes it off the list. */
            const was = phaseNow.current;
            told.current.onPutBack({
              ...message,
              line: {
                initialFEN: was.kind === "playing" ? (was.terms.initialFEN ?? "") : "",
                moves: was.kind === "playing" ? (was.abandoned[was.abandoned.length - 1] ?? []) : [],
              },
            });
          }
          {
            /* Said to the other player, as a takeback is, and as the message
               is read for the same reason: their board has stepped forward
               with nobody there having moved. */
            const was = phaseNow.current;
            const restored = message.restored;
            if (was.kind === "playing" && message.by !== was.you && restored.length > 0) {
              const said = (at: number) => moveSaid(was.terms.initialFEN, message.ply - restored.length + at, restored[at]);
              setNotice({
                from: "opponent",
                text:
                  restored.length === 2
                    ? `${was.opponent} undid their takeback: their move ${said(0)} and your reply ${said(1)} are back.`
                    : `${was.opponent} undid their takeback: their move ${said(0)} is back.`,
              });
            }
          }
          setPhase((current) => {
            if (current.kind !== "playing") {
              return current;
            }
            return {
              ...current,
              takebacksLeft: message.takebacksLeft,
              abandoned: message.abandoned,
              takingBack: message.takingBack,
              drawOffered: null,
            };
          });
          break;
        case "ended":
          setNotice(null);
          {
            /* Given up by the other player: said, in the title's colour, as
               the other things they do across the board are. The heading
               says the same as a result; this says it as news. Not on coming
               back to a game they resigned while this one was away — that is
               the heading's alone, as the game's standing. */
            const was = phaseNow.current;
            const winner = message.result === "1-0" ? "w" : message.result === "0-1" ? "b" : null;
            if (was.kind === "playing" && message.reason === "resignation" && winner === was.you) {
              setNotice({ from: "opponent", text: `${was.opponent} has resigned.` });
            }
          }
          markGameOver(gameId, {
            result: message.result,
            reason: message.reason,
          });
          if (seat.current !== null) {
            noteStanding(seat.current, (was) =>
              was === null
                ? was
                : {
                    ...was,
                    status: "finished",
                    result: message.result,
                    reason: message.reason,
                    endedAt: message.at,
                    touchedAt: message.at,
                  }
            );
          }
          setPhase((current) =>
            current.kind === "playing"
              ? {
                  ...current,
                  drawOffered: null,
                  over: { result: message.result, reason: message.reason },
                  endedAt: message.at,
                }
              : current
          );
          break;
        case "drawOffered":
          setNotice(null);
          setPhase((current) =>
            current.kind === "playing"
              ? { ...current, drawOffered: message.by }
              : current
          );
          break;
        case "drawDeclined":
          setNotice(null);
          {
            /* Declined by the other player when the offer was this one's:
               said, as the offer was. */
            const was = phaseNow.current;
            if (was.kind === "playing" && was.drawOffered === was.you) {
              setNotice({ from: "opponent", text: `${was.opponent} declined your draw offer.` });
            }
          }
          setPhase((current) =>
            current.kind === "playing"
              ? { ...current, drawOffered: null }
              : current
          );
          break;
        case "joined":
          nowAtGame(seat.current ?? gameId);
          askedNoMore();
          heard.current = { takingBack: message.takingBack ?? null, abandoned: message.abandoned ?? [] };
          told.current.onLine({
            initialFEN: message.terms.initialFEN ?? "",
            moves: message.moves,
          });
          saveGame({
            gameId,
            token: token.current ?? "",
            you: message.you,
            myName: nameAt(seat.current),
            opponentName: message.opponent,
            role: "opponent",
            touchedAt: message.touchedAt,
          });
          if (seat.current !== null) {
            noteStanding(seat.current, () => ({
              status: "inProgress",
              result: "*",
              reason: null,
              opponent: message.opponent,
              moves: message.moves.length,
              startedAt: message.startedAt,
              endedAt: message.endedAt,
              touchedAt: message.touchedAt,
            }));
          }
          setPhase({
            kind: "playing",
            gameId,
            revision: message.revision,
            you: message.you,
            opponent: message.opponent,
            terms: message.terms,
            takebacksLeft: message.takebacksLeft ?? NO_TAKEBACKS,
            abandoned: message.abandoned ?? [],
            takingBack: message.takingBack ?? null,
            drawOffered: null,
            over: null,
            startedAt: message.startedAt,
            endedAt: message.endedAt,
          });
          break;
        case "answered":
          setNotice(null);
          heard.current = { takingBack: null, abandoned: [] };
          /*
            The record was written when the invite went out, when there was
            nobody to name. Now there is, and the list of games to come back to
            is read from these records — a game that says "waiting for an
            answer" long after one arrived is a list telling the reader
            something that stopped being true.
          */
          if (message.accepted && token.current !== null) {
            saveGame({
              gameId,
              token: token.current,
              you: message.you,
              myName: nameAt(seat.current),
              opponentName: message.opponent,
              role: "challenger",
              touchedAt: message.touchedAt,
            });
            if (seat.current !== null) {
              noteStanding(seat.current, () => ({
                status: "inProgress",
                result: "*",
                reason: null,
                opponent: message.opponent,
                moves: message.moves.length,
                startedAt: message.startedAt,
                endedAt: message.endedAt,
                touchedAt: message.touchedAt,
              }));
            }
          }
          /*
            The board the game starts from, which the challenger may be seeing
            for the first time: the terms settle at the moment somebody answers,
            and until then this browser was showing whatever was on it.
          */
          if (message.accepted && message.terms.initialFEN !== null) {
            told.current.onLine({
              initialFEN: message.terms.initialFEN,
              // Empty for a game starting from scratch; the carried line for
              // one being continued, which the challenger's board must show
              // whatever they have been pushing around since offering it.
              moves: message.moves,
            });
          }
          setPhase((current) =>
            current.kind === "waiting" && message.accepted
              ? {
                  kind: "playing",
                  gameId,
                  revision: message.revision,
                  // Whatever the challenger asked for, what they have now is
                  // whatever the answer left them.
                  you: message.you,
                  opponent: message.opponent,
                  terms: message.terms,
                  takebacksLeft: {
                    w: message.terms.takebacks,
                    b: message.terms.takebacks,
                  },
                  abandoned: [],
                  takingBack: null,
                  drawOffered: null,
                  over: null,
                  startedAt: message.startedAt,
                  endedAt: message.endedAt,
                }
              : { kind: "declined", mine: false }
          );
          break;
        case "declined":
          setPhase({ kind: "declined", mine: true });
          break;
        case "state":
          nowAtGame(seat.current ?? gameId);
          askedNoMore();
          heard.current = { takingBack: message.takingBack ?? null, abandoned: message.abandoned ?? [] };
          /*
            The record is rewritten before it is marked, not after. Writing it
            is writing the whole of it, so a rewrite that knows nothing about
            an ending is a rewrite that removes one — and coming back to a game
            that finished last week would quietly turn it into a game still
            being played.
          */
          // Coming back is a chance to hear who the opponent turned out to be,
          // for a browser that left before they answered.
          if (
            message.opponent !== null &&
            token.current !== null &&
            seat.current !== null
          ) {
            saveGame({
              gameId,
              token: token.current,
              you: message.you,
              myName: nameAt(seat.current),
              opponentName: message.opponent,
              /*
                Read off the seat this tab came back to, not looked up by the
                game. A browser can hold both seats at one game, and asking the
                game which of them this is has two answers — one of which files
                this player's token over the other player's record.
              */
              role: isChallengerSeat(seat.current)
                ? "challenger"
                : "opponent",
            });
          }
          if (seat.current !== null) {
            noteStanding(seat.current, () => ({
              status: message.status,
              result: message.result,
              reason: message.reason,
              opponent: message.opponent,
              moves: message.moves.length,
              startedAt: message.startedAt,
              endedAt: message.endedAt,
              touchedAt: message.touchedAt,
            }));
          }
          // And now the ending, which outlasts everything above it.
          if (message.status === "finished" && message.reason !== null) {
            markGameOver(gameId, {
              result: message.result,
              reason: message.reason,
            });
          }
          /*
            The board shows the game it is at, challenge or not.

            A challenge has a position of its own — the board it starts from,
            which odds or a game carried in may have made something other than
            the usual one — and that is what a reader picking it out of the list
            is asking to see. It was left off the board for a while, on the
            grounds that nothing can be played in it yet; what that produced was
            a challenge wearing the position of whatever game was looked at
            before it, which is a stranger thing to see than an empty board.
          */
          if (message.terms.initialFEN !== null) {
            told.current.onLine({
              initialFEN: message.terms.initialFEN,
              moves: message.moves,
            });
          }
          /*
            A reconnection says what the game is, not what the reader is doing.

            The line to a game drops and is picked up again on its own, and what
            comes back is a `state` — which was written straight over the phase,
            whatever it was. Somebody filling in a challenge had the dialog shut
            in their face a second after opening it, because the game they were
            already at had quietly reconnected behind them. The two dialog
            phases are the reader's own and are left alone; the game they
            describe is in the list either way.
          */
          setPhase((current) =>
            current.kind === "challenging" || current.kind === "invited"
              ? current
              : message.opponent === null || message.you === OPPONENT_CHOOSES
              ? {
                  kind: "waiting",
                  gameId,
                  link: gameLink(gameId),
                  you: message.you,
                  terms: message.terms,
                }
              : {
                  kind: "playing",
                  gameId,
                  revision: message.revision,
                  you: message.you,
                  opponent: message.opponent,
                  terms: message.terms,
                  takebacksLeft: message.takebacksLeft ?? NO_TAKEBACKS,
                  abandoned: message.abandoned ?? [],
                  takingBack: message.takingBack ?? null,
                  drawOffered: message.drawOfferedBy,
                  over:
                    message.status === "finished" && message.reason !== null
                      ? { result: message.result, reason: message.reason }
                      : null,
                  startedAt: message.startedAt,
                  endedAt: message.endedAt,
                }
          );
          break;
        case "presence":
          /*
            The object's own view, which is worth having at the moment a game
            is joined or come back to: it is right there and there is no reason
            to look at an unknown light for three seconds waiting for a probe.
            After that the probes are the measure, and a probe that goes
            unanswered puts the light out whatever this said.
          */
          setLink((was) => ({ ...was, theirs: message.opponent }));
          if (message.opponent) {
            answeredAt.current = Date.now();
          }
          break;
        case "probe":
          // Their question. Answering it is what proves this end is a player
          // and not a socket somebody forgot to close.
          if (token.current !== null) {
            connection.current?.send({
              type: "probed",
              token: token.current,
              text: answerTo(message.text),
            });
          }
          break;
        case "probed":
          // Ours, answered. Only the answer to the question actually
          // outstanding counts; anything else is late, or was not worked out.
          if (
            asked.current !== null &&
            message.text === answerTo(asked.current.text)
          ) {
            asked.current = null;
            answeredAt.current = Date.now();
            setLink((was) => ({ ...was, theirs: true }));
          }
          break;
        case "error":
          askedNoMore();
          /*
            Nine digits are short enough to say down a telephone and short
            enough to collide, once in a very long while. The object is the
            arbiter — it is single-threaded, so of two clients arriving at the
            same number one is simply second — and being second is recoverable:
            pick another number and offer again.

            Which is why the id is minted here rather than asked for. A server
            handing them out would have to be asked, and an answer that went
            astray would leave a game nobody could reach; minting locally means
            a retry carries the same token to the same object, and the object
            recognises it.
          */
          if (
            offering.current !== null &&
            offering.current.tries < 10 &&
            message.code === "gameExists"
          ) {
            const retry = offering.current;
            offering.current = null;
            offer(retry.terms, retry.tries + 1);
            break;
          }
          offering.current = null;
          if (DURING_PLAY.has(message.code)) {
            setNotice({ from: "refusal", text: explain(message.code) });
            break;
          }
          /*
            A token the object does not recognise, or a game it has never heard
            of, is a saved game that has stopped being one — the record was
            wiped, or the id was mistyped in the first place. Dropped here so
            that the list of games to come back to does not go on offering a
            door that opens onto nothing.
          */
          if (message.code === "versionMismatch") {
            setOutdated(true);
            stopRetrying();
            break;
          }
          const gone =
            message.code === "unknownToken" || message.code === "noSuchGame";
          if (gone && seat.current !== null) {
            forgetGame(seat.current);
          }
          /*
            An address of this tab's own that names nothing: an old link, a
            game since forgotten, an object long collected. Nothing to tell
            anybody — the board is cleared of it and the page is as it would
            have been had they typed the address without the question.
          */
          if (gone && cameFromOwnAddress.current) {
            cameFromOwnAddress.current = false;
            seat.current = null;
            noLongerAtGame();
            setPhase({ kind: "idle" });
            break;
          }
          setPhase({ kind: "error", reason: explain(message.code) });
          break;
      }
      /* The phase shows the game at the revision just heard, whatever the
         message was: one place, after whatever the case above made of it. */
      if ("revision" in message) {
        const revision = message.revision;
        setPhase((current) => (current.kind === "playing" ? { ...current, revision } : current));
      }
    },
    [name, noteStanding]
  );

  /**
   * Whether a message is the next thing to happen to the game, as this
   * connection has heard it; see `heardRevision`.
   *
   * A whole account of the game — made, answered, joined, declined, come
   * back to — is
   * where the count starts, whatever it was before. A change is one on from
   * the last; anything else is said in the console whether the log is on or
   * not, since neither should ever happen, and either is the first thing to
   * know when two boards disagree.
   */
  function inOrder(message: FromServer): boolean {
    if (!("revision" in message)) {
      return true;
    }
    const revision = message.revision;
    if (
      message.type === "created" ||
      message.type === "answered" ||
      message.type === "joined" ||
      message.type === "declined" ||
      message.type === "state"
    ) {
      heardRevision.current = revision;
      catchingUp.current = false;
      return true;
    }
    if (catchingUp.current) {
      return false;
    }
    const last = heardRevision.current;
    if (last === null || revision === last + 1) {
      heardRevision.current = revision;
      return true;
    }
    if (revision <= last) {
      sayAloud(`told of ${message.type} at revision ${revision}, already past it at ${last}; ignored`, message);
      return false;
    }
    sayAloud(
      `told of ${message.type} at revision ${revision} after ${last}: ` +
        `${revision - last - 1} change${revision - last - 1 === 1 ? "" : "s"} missed; asking for the whole game again`,
      message
    );
    catchingUp.current = true;
    if (token.current !== null) {
      connection.current?.send({ type: "resume", v: PROTOCOL_VERSION, token: token.current });
    }
    return false;
  }

  /** Offers a game, and holds the invite open until it is answered. */
  const offer = useCallback(
    (terms: ChallengeTerms, tries = 0) => {
      offering.current = { terms, tries };
      const gameId = newGameId();
      token.current = newToken();
      seat.current = seatOf(gameId, "challenger");
      setName(terms.name);
      saveName(terms.name);
      saveGame({
        // Written before the message is sent: a reply that never arrives must
        // not take the only copy of the token with it.
        gameId,
        token: token.current,
        you: terms.color,
        myName: terms.name,
        opponentName: null,
        role: "challenger",
      });
      connect(gameId, (message) => handle(gameId, message)).send({
        type: "create",
        v: PROTOCOL_VERSION,
        token: token.current,
        name: terms.name,
        color: terms.color,
        handicap: terms.handicap,
        takebacks: terms.takebacks,
        // Sent only when there is one; an absent line is a game that starts
        // where games start.
        ...(terms.continueFrom === null
          ? {}
          : {
              initialFEN: terms.continueFrom.initialFEN,
              line: terms.continueFrom.moves,
            }),
      });
    },
    [connect, handle]
  );

  const challenge = useCallback(
    (terms: ChallengeTerms) => offer(terms),
    [offer]
  );

  /**
   * Goes to a game by its id alone, which is all a link or a spoken number
   * carries.
   *
   * What comes back decides what it was: an invite to take up, a game already
   * under way, or nothing at all. Held in `opening` until then rather than
   * guessed at.
   */
  const openInvite = useCallback(
    (gameId: string) => {
      seat.current = null;
      setPhase({ kind: "opening", gameId, retried: false });
      connect(gameId, (message) => handle(gameId, message)).send({
        type: "peek",
        v: PROTOCOL_VERSION,
      });
    },
    [connect, handle]
  );

  /**
   * Back into a game this browser still holds a token for.
   *
   * The token is what does it — the id alone would only ask to be let in, and
   * the object would rightly say the seat is taken.
   */
  const rejoinQuietly = useCallback(
    (mine: string) => {
      const saved = loadGame(mine);
      if (saved === null) {
        return;
      }
      const gameId = gameOf(mine);
      token.current = saved.token;
      seat.current = mine;
      connect(gameId, (message) => handle(gameId, message)).send({
        type: "resume",
        v: PROTOCOL_VERSION,
        token: saved.token,
      });
    },
    [connect, handle]
  );

  const rejoin = useCallback(
    (mine: string) => {
    note("going back to a seat");
      if (loadGame(mine) === null) {
        return;
      }
      // Said out loud, unlike the one the retry uses: this is somebody asking
      // for a game, and the wait is theirs to see.
      setPhase({ kind: "opening", gameId: gameOf(mine), retried: false });
      rejoinQuietly(mine);
    },
    [rejoinQuietly]
  );

  /** Answers one, either way. Both spend the invite. */
  const answer = useCallback(
    (accept: boolean, myName: string, color?: Color) => {
      if (phase.kind !== "invited") {
        return;
      }
      token.current = newToken();
      seat.current = seatOf(phase.gameId, "opponent");
      setName(myName);
      saveName(myName);
      const mine = phase.you === OPPONENT_CHOOSES ? (color ?? "w") : phase.you;
      saveGame({
        gameId: phase.gameId,
        token: token.current,
        you: mine,
        myName,
        opponentName: phase.challenger,
        role: "opponent",
      });
      connection.current?.send({
        type: "answer",
        v: PROTOCOL_VERSION,
        token: token.current,
        name: myName,
        accept,
        // Sent only when the challenge asked for it; sending it otherwise is
        // an attempt to change terms that were already settled.
        ...(phase.you === OPPONENT_CHOOSES && color !== undefined
          ? { color }
          : {}),
      });
    },
    [phase]
  );

  /**
   * Offers a move. Nothing is put on the board here: the object decides, and
   * what comes back is what happened — which is also what the opponent is told,
   * so the two boards cannot come to differ.
   */
  /**
   * The game's revision as the player sees it: the phase as last drawn,
   * which is what was on the screen when they pressed. Not as last heard —
   * a reply read a moment ago and not yet drawn is not something they have
   * seen, and what they asked for was not asked of it. See the object's
   * `revision`.
   */
  const seenRevision = () => {
    const now = phaseNow.current;
    return now.kind === "playing" ? now.revision : (heardRevision.current ?? 0);
  };

  const move = useCallback((ply: number, san: string) => {
    if (token.current === null) {
      return;
    }
    connection.current?.send({
      type: "move",
      token: token.current,
      ply,
      san,
      revision: seenRevision(),
    });
  }, []);

  /** The four things a player can do besides move. */
  const say = useCallback((message: Omit<FromClient, "token">) => {
    if (token.current !== null) {
      connection.current?.send({
        ...message,
        token: token.current,
      } as FromClient);
    }
  }, []);

  /** Of the game as the player sees it. Pressed again before it is answered, it waits: see `courtesies`. */
  const takeBack = useCallback(() => ask("takeBack", seenRevision()), [ask]);
  /** The last takeback undone; as for a takeback. */
  const undoTakeBack = useCallback(() => ask("undoTakeBack", seenRevision()), [ask]);
  /* Giving up is not asked of a revision: see the protocol's `resign`. */
  const resign = useCallback(() => say({ type: "resign" } as never), [say]);
  const offerDraw = useCallback(
    () => say({ type: "offerDraw", revision: seenRevision() } as never),
    [say]
  );
  const answerDraw = useCallback(
    (accept: boolean) => say({ type: "answerDraw", accept, revision: seenRevision() } as never),
    [say]
  );

  const start = useCallback(() => setPhase({ kind: "challenging" }), []);

  /**
   * The name a seat was taken under, which is not always the name this browser
   * goes by now.
   *
   * Somebody who played a game as Bob and has since renamed themselves is still
   * Bob in that game — it is what the other player saw, what the object holds,
   * and what a PGN of it says. Written afresh on every rejoin, the record was
   * quietly restating the game's history in the present tense, and a list that
   * names its rows by their players was the first thing to show it.
   */
  const nameAt = useCallback(
    (where: string | null) =>
      (where === null ? null : loadGame(where)?.myName) ?? name,
    [name]
  );

  /**
   * Remembers the name to play under, whether or not a game comes of it.
   *
   * Naming yourself is naming yourself: somebody who types a name and then
   * thinks better of the game has still said what they are called, and being
   * asked again by the next dialog — with the old name in the field — is being
   * told the first answer was not listened to. Answering a challenge and
   * offering one both already keep it; this is the same thing for the ways out
   * that are not a game.
   */
  const remember = useCallback((typed: string) => {
    note("opening the challenge dialog");
    const named = typed.trim();
    if (named === "") {
      return;
    }
    setName(named);
    saveName(named);
  }, []);

  /**
   * Asks every game this browser holds a seat at how it stands.
   *
   * The list is only as true as its last answer, and the object is the only
   * thing that knows: a game left this morning may have been resigned since,
   * and nothing would have said so to a browser that was looking elsewhere. So
   * the list asks, whenever it is opened and whenever the reader asks it to.
   *
   * A few at a time rather than all at once: thirty games is thirty sockets,
   * and a browser that opens thirty at once spends longer on the last of them
   * than on all the rest. Each is asked with `standing`, which reads the game
   * without joining it, so no opponent sees a light blink for this.
   *
   * What comes back is also written into the records, since a game that has
   * ended since it was last seen should still say so if the next refresh
   * cannot reach anyone.
   */
  const readGames = useCallback(async () => {
    const seats = savedGames();
    setReading(true);
    const found = new Map<string, Standing | null>();
    let answers = 0;
    const AT_ONCE = 5;
    for (let from = 0; from < seats.length; from += AT_ONCE) {
      await Promise.all(
        seats.slice(from, from + AT_ONCE).map(async (game) => {
          const said = await askGame(
            game.gameId,
            { type: "standing", v: PROTOCOL_VERSION, token: game.token },
            ["state"]
          );
          if (said !== null && said.type === "error") {
            /* The object answered, so the line is up; what it said was that
               this game is not there. A game is kept for a while after the
               last thing that happened to it — days, or months, by how many
               games the server keeps — and then swept away, so a seat can
               outlive the game it is at. */
            answers += 1;
            if (said.code === "noSuchGame" || said.code === "unknownToken") {
              found.set(seatOf(game.gameId, game.role), null);
            }
            return;
          }
          if (said === null || said.type !== "state") {
            return;
          }
          answers += 1;
          found.set(seatOf(game.gameId, game.role), {
            status: said.status,
            result: said.result,
            reason: said.reason,
            opponent: said.opponent,
            moves: said.moves.length,
            startedAt: said.startedAt,
            endedAt: said.endedAt,
            touchedAt: said.touchedAt,
          });
          /* Brought up to date while the answer is here. */
          const ending =
            said.status === "finished" && said.reason !== null
              ? { result: said.result, reason: said.reason }
              : undefined;
          const changed =
            (said.opponent ?? null) !== game.opponentName ||
            (ending !== undefined) !== (game.ending !== undefined) ||
            said.touchedAt !== game.touchedAt;
          if (changed) {
            saveGame({
              ...game,
              opponentName: said.opponent ?? game.opponentName,
              ending: ending ?? game.ending,
              touchedAt: said.touchedAt,
            });
          }
        })
      );
    }
    setStandings(found);
    setBeenAsked(true);
    /* Nothing answered, and there was something to ask: the line is down, and
       the list says so rather than showing yesterday as though it were now. */
    setReachedThem(seats.length === 0 || answers > 0);
    setGames(savedGames());
    listedAt.current = gamesRevision();
    setReading(false);
  }, []);

  /**
   * Gives up seats, which for a challenge nobody has answered means taking it
   * back.
   *
   * A seat at a game that can still be played is not a thing to drop quietly:
   * the token is the only way back to it, and a challenge whose token is gone
   * would go on standing, answerable by anyone holding the link, with nobody
   * able to play the game it made. So a challenge still waiting is withdrawn at
   * the object first, and only then forgotten here.
   *
   * One seat at a time, not one game: a browser can hold both ends of a game,
   * and the row that was ticked is one of them.
   */
  const forgetSelected = useCallback(
    async (seats: readonly string[]) => {
      for (const dropping of seats) {
        const saved = loadGame(dropping);
        if (saved === null) {
          continue;
        }
        const standing = standings.get(dropping);
        /* A game the object no longer has cannot be taken back at it, and one
           nobody could ask about is taken back on what this browser knew. */
        const waiting =
          standing === undefined
            ? saved.ending === undefined && saved.opponentName === null
            : standing !== null && standing.status === "planning";
        if (waiting) {
          await askGame(
            saved.gameId,
            { type: "cancel", token: saved.token },
            ["ended"],
            3000
          );
        }
        forgetGame(dropping);
        /* The one being shown goes with it: what the panel above is describing
           has just stopped being anything this browser holds. */
        if (dropping === seat.current) {
          seat.current = null;
          disconnect();
          noLongerAtGame();
          setPhase({ kind: "idle" });
        }
      }
      setGames(savedGames());
      await readGames();
    },
    [disconnect, readGames, standings]
  );

  /**
   * A game taken up without leaving the one being played.
   *
   * A browser can hold a seat at any number of games, and only one of them is
   * on the board — so accepting somebody's challenge is not a reason to walk
   * out of the game in front of you. The connection is: there is one, and the
   * game being played has it. So this does its business on a line of its own,
   * opened for one exchange and dropped, and the new game appears in the list
   * as a game to go to.
   *
   * Offering a game is the other way round and goes through `challenge`, which
   * takes the board: what one does with a challenge is send its link, and the
   * link is on the panel of the game being shown.
   */
  /** What a challenge is, for somebody deciding whether to take it up. */
  const lookAside = useCallback(
    async (
      gameId: string
    ): Promise<{
      gameId: string;
      challenger: string;
      you: ColorChoice;
      terms: Terms;
    } | null> => {
      const said = await askGame(
        gameId,
        { type: "peek", v: PROTOCOL_VERSION },
        ["challenge"]
      );
      if (said === null || said.type !== "challenge") {
        return null;
      }
      return {
        gameId,
        challenger: said.challenger,
        you: said.you,
        terms: said.terms,
      };
    },
    []
  );

  /** Answering one of those, still without leaving the game being played. */
  const answerAside = useCallback(
    async (
      looked: { gameId: string; challenger: string; you: ColorChoice },
      accept: boolean,
      myName: string,
      color?: Color
    ): Promise<string | null> => {
      const mine = newToken();
      const side = looked.you === OPPONENT_CHOOSES ? (color ?? "w") : looked.you;
      setName(myName);
      saveName(myName);
      saveGame({
        gameId: looked.gameId,
        token: mine,
        you: side,
        myName,
        opponentName: looked.challenger,
        role: "opponent",
      });
      const said = await askGame(
        looked.gameId,
        {
          type: "answer",
          v: PROTOCOL_VERSION,
          token: mine,
          name: myName,
          accept,
          ...(looked.you === OPPONENT_CHOOSES && color !== undefined
            ? { color }
            : {}),
        },
        ["joined", "declined"]
      );
      if (said === null || !accept) {
        forgetGame(seatOf(looked.gameId, "opponent"));
        setGames(savedGames());
        return null;
      }
      setGames(savedGames());
      await readGames();
      return seatOf(looked.gameId, "opponent");
    },
    [readGames]
  );

  const leave = useCallback(() => {
    note("leaving the game being shown");
    /*
      An invite still waiting for its answer is taken back, not merely
      forgotten: the object would otherwise go on offering a game to whoever
      held the link, while this browser threw away the token needed to play it.
    */
    if (phase.kind === "waiting" && token.current !== null) {
      connection.current?.send({ type: "cancel", token: token.current });
    }
    /*
      What is kept is what could still be walked back into. An invite just
      withdrawn could not, and neither could a game already over — closing one
      is saying so. A game still being played is kept whatever this tab does
      with it, since the seat is not given up by looking away.

      Both seats go, not only this tab's. A browser holding the two ends of one
      board holds two tokens that can no longer play anything, and closing the
      game is a statement about the game rather than about the chair.
    */
    if (
      seat.current !== null &&
      (phase.kind === "waiting" ||
        (phase.kind === "playing" && phase.over !== null))
    ) {
      forgetSeats(gameOf(seat.current));
    }
    seat.current = null;
    disconnect();
    noLongerAtGame();
    setPhase({ kind: "idle" });
  }, [disconnect, phase]);


  /**
   * Puts the game down without giving it up.
   *
   * The difference from `leave` is what is kept: leaving a game that is over
   * throws the seats away, because there is nothing left to walk back into.
   * This throws nothing away at all — the seat, the token and the row in the
   * list stay exactly as they were, and the game can be picked up again with a
   * click. What ends is this tab's showing of it: the line to the object is
   * hung up, the address stops naming it, and the board is nobody's game.
   *
   * A challenge still waiting for an answer is left standing for the same
   * reason. It is not withdrawn — the link is still good and whoever holds it
   * can still take the game up — it is simply no longer the thing on screen.
   */
  const putDown = useCallback(() => {
    note("putting the game down");
    seat.current = null;
    disconnect();
    noLongerAtGame();
    setPhase({ kind: "idle" });
  }, [disconnect]);

  /**
   * Goes to a game by id, whichever way the id arrived — a link followed, or
   * nine digits read down a telephone and typed in.
   *
   * Holding a token for it is what decides: with one this is coming back to
   * your own seat, without one it is asking for the empty one. The same id
   * therefore does different things in different browsers, which is what makes
   * a single link enough for both the player who sent it and the friend who
   * received it.
   */
  /*
    A line that dropped while a game was on, gone back for: after a second, then
    two, then four, to a quarter of a minute — quickly enough that a blink is
    hardly noticed, slowly enough that an object which is down stays down
    rather than being knocked on thirty times a minute.
  */
  useEffect(() => {
    comeBack.current = () => {
      const mine = seat.current;
      if (mine === null || outdated || retry.current !== null) {
        return;
      }
      const wait = Math.min(1000 * 2 ** attempts.current, 15_000);
      retry.current = window.setTimeout(() => {
        retry.current = null;
        if (seat.current === null || outdated) {
          return;
        }
        attempts.current += 1;
        // A game still being opened has now been waited on twice, which is
        // worth saying: see `retried`.
        setPhase((was) =>
          was.kind === "opening" ? { ...was, retried: true } : was
        );
        // If this one does not take either, its own close comes back here.
        rejoinQuietly(mine);
      }, wait);
    };
  });

  const goTo = useCallback(
    (asked: string) => {
    note("going to a game by its number");
      if (loadGame(asked) !== null) {
        rejoin(asked);
        return;
      }
      /*
        A challenger's address, opened by a browser that holds no such seat.
        The seat it names is the one seat nobody else can have — it belongs to
        whoever offered the game, and only their token opens it — so this is
        somebody who copied their own address bar instead of the invite. Read
        as the invite they meant to send, which is the only thing it can be.
      */
      if (isChallengerSeat(asked)) {
        // And the address is put right at once, so that a refresh does the
        // same thing as the first visit and nobody is shown a mark for a seat
        // they do not have.
        nowAtGame(gameOf(asked));
        goTo(gameOf(asked));
        return;
      }
      openInvite(asked);
    },
    [openInvite, rejoin]
  );

  /*
    On the way in the address is the whole of it: a tab is at the game its own
    URL names, and at no game at all when it names none. Nothing is resumed
    behind the reader's back — a tab opened for something else stays free, and
    the games worth coming back to are offered instead of entered.

    Which of the two things a named game is, this does not decide: a token for
    it means coming back, no token means asking to be let in, and the object
    settles the rest.
  */
  useEffect(() => {
    const gameId = gameHere();
    if (gameId !== null) {
      cameFromOwnAddress.current = isChallengerSeat(gameId);
      goTo(gameId);
    }
    // Once, on the way in. Later changes are driven by what the player does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /*
    Asking the opponent, for as long as there is one to ask.

    Only while a game is on: an invite nobody has answered has nobody at the
    other end, and a question sent into that is one the object must wake up to
    carry nowhere. It also keeps the second light honest — it is about a
    person, and until somebody answers the invite there is no person.
  */
  useEffect(() => {
    if (phase.kind !== "playing" || phase.over !== null) {
      asked.current = null;
      /*
        Nobody is being asked any more, so nothing is known about them. A game
        that has ended needs no opponent — there is no move to wait for — and a
        light left showing the last answer would go on making a claim that
        nothing is checking, which is worse than saying nothing.
      */
      setLink((was) => ({ ...was, theirs: null }));
      return;
    }
    answeredAt.current = Date.now();
    const tick = () => {
      if (token.current === null) {
        return;
      }
      /*
        Unanswered for too long, and their light goes out. This end's own light
        is left alone: it is measured by its own heartbeat, and "my line is
        down" and "they are not answering" are different things to be told.
      */
      if (Date.now() - answeredAt.current > PROBE_SILENT) {
        setLink((was) => ({ ...was, theirs: was.mine ? false : null }));
      }
      const text = newProbe();
      asked.current = { text, at: Date.now() };
      connection.current?.send({ type: "probe", token: token.current, text });
    };
    tick();
    const timer = window.setInterval(tick, PROBE_EVERY);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase.kind, phase.kind === "playing" ? phase.over : null]);

  /*
    The records re-read, in the order the list is already in.

    Order comes from when each game was last touched, and that is a good order
    to read a list in — but only to arrive in. Re-sorted underneath somebody
    who is clicking through it, a row moves away from the pointer that is on
    it: the game just opened has been touched more recently than the rest and
    climbs to the top, taking every row below it down one. So a re-read keeps
    the order it found, and the sort is what a refresh is for. Anything new
    goes to the top, where the newest belongs.
  */
  /** What `games` was last read at; see `gamesRevision`. */
  const listedAt = useRef(-1);

  const relist = useCallback(() => {
    /* Nothing has been written since this last read them, so there is nothing
       to read: an ordinary switch from one game to another writes no seat at
       all, and passes through here twice. */
    if (listedAt.current === gamesRevision()) {
      return;
    }
    listedAt.current = gamesRevision();
    setGames((was) => {
      const at = new Map(
        was.map((game, index) => [seatOf(game.gameId, game.role), index])
      );
      return savedGames().sort(
        (one, other) =>
          (at.get(seatOf(one.gameId, one.role)) ?? -1) -
          (at.get(seatOf(other.gameId, other.role)) ?? -1)
      );
    });
  }, []);

  useEffect(() => relist(), [phase.kind, relist]);

  /*
    And when another tab changes what this browser is in. Storage events fire
    in every tab but the one that wrote, which is exactly the set of tabs whose
    idea of the list has just gone stale — a game entered in one window should
    not still be offered as unentered in the next window along.
  */
  useEffect(() => {
    const reread = () => {
      /* Another tab wrote it, and its count is not this one's. */
      noteOutsideChange();
      relist();
    };
    window.addEventListener("storage", reread);
    return () => window.removeEventListener("storage", reread);
  }, [relist]);

  useEffect(() => disconnect, [disconnect]);

  return {
    phase,
    link,
    /** Whether this page has been told it is older than the game it is in. */
    outdated,
    notice,
    dismissNotice: () => setNotice(null),
    name,
    remember,
    start,
    challenge,
    goTo,
    rejoin,
    /** Games this browser holds a seat at, whether or not one is being shown. */
    games,
    /** What the object last said about each of them, by seat. */
    standings,
    /** Whether the last reading of the list reached the object at all. */
    reachedThem,
    /** Whether the games have been asked how they stand since the page opened. */
    asked: beenAsked,
    /** Whether a reading is going on now. */
    reading,
    readGames,
    forgetSelected,
    /** The seat the panel above the list is showing, if any. */
    showingSeat: seat.current,
    lookAside,
    answerAside,
    answer,
    move,
    takeBack,
    undoTakeBack,
    resign,
    offerDraw,
    answerDraw,
    leave,
    putDown,
    loadGame,
  };
}
