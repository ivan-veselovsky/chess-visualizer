import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { CSSProperties } from "react";
import { flushSync } from "react-dom";
import { Chess, DEFAULT_POSITION, type Color, type Square } from "chess.js";
import { glyphSet } from "../visualization/glyphSets";
import PieceGlyph from "../visualization/PieceGlyph";
import {
  canGoNext,
  canGoPrevious,
  currentPosition,
  goFirst,
  goLast,
  goNext,
  goToPosition,
  historyFromLine,
  lineOf,
  indexOfPosition,
  goPrevious,
  pushPosition,
  sameLine,
  startHistory,
  type PositionHistory,
  type HistoryEntry,
} from "../chess/history";
import {
  gameTree,
  lineIndex,
  linesOf,
  lineTree,
  playInto,
  readTree,
  resultShown,
  sharedMoves,
  soleLine,
  tourIndex,
  tourPlaces,
  walk,
  withOnlyLine,
  withoutLinesAfter,
  withoutLinesBefore,
  writeMovetext,
  type MoveTree,
  type Step,
  type TreeLine,
} from "../chess/variations";
import { capturesUpTo } from "../chess/captures";
import { applyMove, isPromotion, type PromotionPiece } from "../chess/moves";
import {
  parsePgn,
  resultOnBoard,
  toPgn,
  UNNAMED,
  withoutUnknownTags,
  type PgnEnding,
  type PgnPlayers,
} from "../chess/pgn";
import { GAME_LIBRARY, type LibraryGame } from "../chess/gameLibrary";
import { gameNameOfPgn, titleOfPgn } from "../chess/gameTitle";
import { DEFAULT_METRICS, regionsOf } from "./layout";
import { allowScrolling, layoutModeFromLocation, layoutParams, setAllowScrolling, setLayoutParams, usePageLayout } from "./usePageLayout";
import LayoutParamsDialog from "./LayoutParamsDialog";
import { checkStats, usePanelLeast, type PanelMeasuredPx } from "./usePanelLeast";
import {
  isStashed,
  nextStashName,
  stashGame,
  stashedGame,
  type GameStash,
} from "../chess/stash";
import {
  clearStash,
  loadStash,
  mergeStash,
  saveStash,
  strangeNames,
} from "./stashStore";
import { parseFen } from "../chess/position";
import { boardDuring, moveBetween, travellersOf } from "../chess/flight";
import { moveSpeed } from "../visualization/moveSpeed";
import {
  flightTime,
  squaresApart,
  type Flight,
} from "../visualization/flightPath";
import CopyButton from "./CopyButton";
import { forgetOpeningInAddress, gameLink, openingFromLocation } from "./sharing";
import Board from "../visualization/Board";
import type { LastMove } from "../visualization/layers/HighlightLayer";
import FenField from "./FenField";
import InfoButton from "./InfoButton";
import MovesSelect from "./MovesSelect";
import NumberField from "./NumberField";
import GearIcon from "./GearIcon";
import ClapperboardIcon from "./ClapperboardIcon";
import type { GifDriver } from "./gif/capture";
import IntensityChooser from "./IntensityChooser";
import LinkIcon from "./LinkIcon";
import GitHubIcon from "./GitHubIcon";
import ShareIcon from "./ShareIcon";
import SponsorIcon from "./SponsorIcon";
import PlayIcon from "./PlayIcon";
import SectionRule from "./SectionRule";
import StepIcon from "./StepIcon";
import LineSelect from "./LineSelect";
import LinePath from "./LinePath";
import ErrorBoundary from "./ErrorBoundary";
import { moveTint } from "../visualization/oklch";
import SettingsPanel, { type SettingsGroup } from "./SettingsPanel";
import TabBar, { type Tab } from "./TabBar";
import AvailableBar from "./AvailableBar";
import { keyboardIsOn } from "./keyboardOn";
import { reducedMotion } from "../visualization/motion";
import CapturedBar from "./CapturedBar";
import PgnDialog from "./PgnDialog";
import PgnExportDialog from "./PgnExportDialog";
import PgnHelp from "./PgnHelp";
import PromotionChooser from "./PromotionChooser";
import BoardEditorPalette, { EditorSignal, EditorTurn, type BoardEditorTool } from "./BoardEditorPalette";
import { asBoardEditorPosition, flipped, place, boardEditorProblems, boardEditorWarnings, shift, TWO_KINGS, turnOf, withTurn } from "../chess/boardEditor";
import { pieceVars } from "../visualization/pieceVars";
import StashDialog from "./StashDialog";
import StashedGames from "./StashedGames";
import ToggleField from "./ToggleField";
import ChallengeDialog from "./friend/ChallengeDialog";
import InviteDialog from "./friend/InviteDialog";
import GameDetails from "./friend/GameDetails";
import { gameHere } from "./friend/connection";
import { loadGame, seatOf, spellGameId } from "./friend/storage";
import JoinDialog from "./friend/JoinDialog";
import { logging, note, say } from "./friend/log";
import ForgetIcon from "./ForgetIcon";
import RefreshIcon from "./RefreshIcon";
import SavedGames from "./friend/SavedGames";
import { describeEnding } from "./friend/ending";
import { friendlyGameName } from "./friend/gameName";
import PlayerName, { Flower } from "./friend/PlayerName";
import LiveControls from "./friend/LiveControls";
import { useFriendGame } from "./friend/useFriendGame";
import type { Heatmap, Settings } from "./settings";
import { OPPONENT_CHOOSES } from "../../worker/protocol";
import type { ColorChoice, Terms } from "../../worker/protocol";
import { PRESETS, STARTING_PRESET } from "./presets";
import { boardSide, setBoardSide } from "./boardSide";
import { actionFor, ariaCombo, describeCombo, isLiveAction, isViewAction, loadBindings, saveBindings, type KeyBindings } from "./keyBindings";
import { boardsOnlyMode, setBoardsOnlyMode } from "./boardsOnly";
import { fullScreenAvailable, isFullScreen, onFullScreenChange, toggleFullScreen } from "./fullScreen";
import ExitIcon from "./ExitIcon";
import { settingsSide, type Orientation } from "../visualization/geometry";
import { loadSettings } from "./settingsStore";
import { usePresets, nameTrouble } from "./usePresets";
import { asking, setAsking } from "./asking";
import {
  setTwoBoardMode,
  setTwoBoardPreset,
  twoBoardMode,
  twoBoardPreset,
} from "./twoBoard";
import SaveAsDialog from "./SaveAsDialog";
import PresetList from "./PresetList";
import type { SideIntensity } from "../visualization/settings";
import {
  heatOver,
  meanColor,
  raysOver,
} from "../visualization/intensityField";

/**
 * What the right-hand column can show. The game comes first and opens by
 * default: it is what the page is for, and the rest is how it looks.
 */
type PanelTab = "game" | "match" | "balance" | "gif" | SettingsGroup;

/** The tabs the settings panel draws, each a group of its own. */
const SETTINGS_TABS = ["board", "pieces", "rays", "heatmap", "check", "keys", "manage"] as const satisfies readonly SettingsGroup[];

/**
 * Every line of a game read from a PGN — each way through its variations — or
 * the one line it has, where it has none.
 *
 * The main line comes first, and it has to be the line the board was given:
 * that is read by chess.js, and the variations by `readTree`. Should the two
 * ever disagree about the main line, the variations are let go rather than
 * trusted — a game with one line and no surprises is better than one whose
 * branches start from a board it was never on.
 */
/**
 * A history cut back to its first `ply` moves — the moves after them dropped
 * from its head, where the newest are — and a place on it moved back with
 * them, as near as it is still there.
 */
function trimTo(history: PositionHistory, ply: number): PositionHistory {
  const gone = Math.max(0, history.entries.length - 1 - ply);
  return {
    entries: history.entries.slice(gone),
    current: Math.max(0, history.current - gone),
  };
}

/**
 * A history whose game is its first `ply` moves and then `played`, newest
 * last — whatever it had after those `ply` let go of — and a place on it kept
 * where it was: further back down the game, the same position; at its head,
 * the new head.
 */
function grownTo(history: PositionHistory, ply: number, played: HistoryEntry[]): PositionHistory {
  const kept = trimTo(history, ply);
  return {
    entries: [...[...played].reverse(), ...kept.entries],
    current: kept.current === 0 ? 0 : kept.current + played.length,
  };
}

function gameLines(pgn: string, given: PositionHistory): TreeLine[] {
  const tree = readTree(pgn);
  const lines = tree === null ? [] : linesOf(tree);
  const main = lineOf(given);
  if (
    lines.length === 0 ||
    lines[0].entries[lines[0].entries.length - 1].fen !== main.initialFEN ||
    lines[0].moves.join(" ") !== main.moves.join(" ")
  ) {
    return [soleLine(given.entries, main.moves)];
  }
  return lines;
}

/*
  Fetched apart from the page rather than with it: making a GIF is something a
  reader does now and then, and the encoder and the rest of it are no reason
  for everybody's first paint to wait.

  But fetched soon after the page is up, while the browser is idle, rather
  than when its tab is first opened — and the video encoder the panel loads
  for an MP4 with it. Left until then, a page open across a deploy asked for
  files the deploy had replaced; the server answered with the page itself, the
  import failed, and the whole app went blank. Fetched early, a page holds the
  code it will need from the start, whatever is deployed after it. See
  `prefetchLazyParts`, and `ErrorBoundary` for when even that fails.
*/
const loadGifPanel = () => import("./GifExportPanel");
const GifExportPanel = lazy(loadGifPanel);

/** The parts fetched apart from the page, fetched now — quietly: a failure is met where the part is used. */
function prefetchLazyParts(): void {
  void loadGifPanel().catch(() => undefined);
  void import("./gif/video").catch(() => undefined);
}


const TABS: readonly Tab<PanelTab>[] = [
  // Where a position is worked on: set up, stepped through, played out against
  // nobody, shared. "Lab" rather than "Game" because the tab beside it is a
  // game too, and the words said nothing about which of them held the person.
  { id: "game", label: "Lab", name: "Lab: the game and the view" },
  // A game against another person, which is a different thing from the game on
  // the board: it is arranged, joined, and given up, and none of that has
  // anything to say about the position or the way it is drawn. Named for what
  // is on the other end of it — somebody, now — rather than for the game.
  { id: "match", label: "Live", name: "Live: play against a friend" },
  // Short because the strip has to stay on one line: nine tabs that wrap cost
  // the selected one its join to the panel, which is what makes it a tab.
  { id: "balance", label: "Balance", name: "Colour balance" },
  { id: "board", label: "Board" },
  { id: "pieces", label: "Pieces" },
  { id: "rays", label: "Rays", name: "Attack rays" },
  { id: "heatmap", label: "Heatmap", name: "Attack heatmap" },
  // Pins with check, which they are about: a pinned piece is one that moving
  // would leave its king in check.
  { id: "check", label: "Check", name: "Check, checkmate and pins" },
  // The keys that walk a game, which are this browser's rather than any
  // preset's: see `keyBindings.ts`.
  { id: "keys", label: "Keys", name: "Keys for stepping through a game" },
  // What the board is made into rather than how it is drawn, so it stands
  // apart from the settings, beside the gear; marked, like the gear, since the
  // strip has no room left for a word.
  { id: "gif", label: <ClapperboardIcon />, name: "Animated Gif/MP4 export" },
  // Marked rather than named: it holds the settings themselves — the file they
  // are written to and read from — rather than any setting, and a gear says
  // that in the space a word would need.
  { id: "manage", label: <GearIcon />, name: "Manage settings" },
];

/**
 * One side's switch, in the gap between the two choosers.
 *
 * No written label: it stands level with the reading it answers for — "Me" at
 * the bottom of each square, "Opponent" at the top — and those say which side
 * it is. The name a screen reader is given says it in words, there being no
 * column to read it off.
 *
 * Indeterminate where the two pictures disagree, which only a hand-written file
 * can arrange: the box then shows neither state rather than picking one of them
 * to show as the truth.
 */
function SideSwitch({
  side,
  of,
}: {
  side: "Mine" | "Opponent";
  of: { both: boolean; mixed: boolean; set: (shown: boolean) => void };
}) {
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (box.current !== null) {
      box.current.indeterminate = of.mixed;
    }
  }, [of.mixed]);

  const name = side === "Mine" ? "my" : "the opponent's";
  return (
    <input
      ref={box}
      type="checkbox"
      className="intensity-side-switch"
      checked={of.both}
      aria-label={`Draw ${name} rays and heatmap`}
      title={
        of.mixed
          ? `${side === "Mine" ? "My" : "The opponent's"} rays and heatmap disagree. Press to draw both.`
          : of.both
            ? `Drawing ${name} rays and heatmap. Press to leave that side out.`
            : `Leaving ${name} rays and heatmap out. Press to draw them.`
      }
      onChange={() => of.set(!of.both)}
    />
  );
}

export default function App() {
  /*
    The settings this browser was last using, read before the first paint
    rather than after it.

    In the initial state and not in an effect: an effect runs after the page is
    on the screen, so the board would be painted in the default colours and
    repainted in the reader's a moment later — a flash of somebody else's
    settings every time the app opens. Anything unreadable — a version this
    build has moved past, a record cut short — leaves the defaults standing.
  */
  /*
    Which way round the board faces, which is where the reader is sitting
    rather than anything about how the board is drawn — see `boardSide`. Read
    here, in the initial state, so the first paint is already the right way
    round.
  */
  /* A shared link may ask for Black at the bottom, for the game it opens: see
     `Opening.blackAtBottom`. Taken here and not kept — the reader's own side
     is what `boardSide` remembers, and turning the board is what changes it. */
  const [side, setSide] = useState<Orientation>(() =>
    openingFromLocation()?.blackAtBottom === true ? "black" : boardSide()
  );
  /*
    The keys that walk a game, as this reader has them — kept in this browser
    with the board's orientation, not in the settings: see `keyBindings.ts`.
  */
  const [keys, setKeys] = useState<KeyBindings>(loadBindings);
  const changeKeys = useCallback((next: KeyBindings) => {
    setKeys(next);
    saveBindings(next);
  }, []);
  const turnBoard = useCallback((wanted: Orientation) => {
    setSide(wanted);
    setBoardSide(wanted);
  }, []);

  const [opened] = useState(loadSettings);
  /* The settings the board opens with: those last in use, or — in a browser
     that has none yet — the preset it opens on. */
  const [settings, setSettings] = useState<Settings>(
    () => opened.working ?? STARTING_PRESET.settings
  );

  /*
    And kept, under whatever name they are being used: the presets, the one in
    hand, and everything not saved yet. Writing is the store's business and the
    rules are `usePresets`; from here it is one hook and a list.
  */
  const presets = usePresets({ settings, apply: setSettings, opened });
  /** Presets ticked for removal, as games are ticked for forgetting. */
  const [tickedPresets, setTickedPresets] = useState<Set<string>>(new Set());
  /** Whether the Save as dialog was opened from the button rather than a
      question about settings with nowhere to go. */
  const [namingPreset, setNamingPreset] = useState(false);
  const [askBeforeDiscard, setAskBeforeDiscard] = useState(asking);
  /*
    The second board, and which preset draws it. Both live in this browser
    rather than in the settings; see `twoBoard.ts` for why.
  */
  const [twoBoard, setTwoBoard] = useState(twoBoardMode);
  /* How the page is laid out: see `usePageLayout`. Read once, as the page opens. */
  const [layoutMode] = useState(layoutModeFromLocation);
  /* Whether that layout may run the page on past the window's foot; kept in this browser. */
  const [scrolling, setScrolling] = useState(allowScrolling);
  /*
    Whether the page has the screen: as the browser says, since Esc, or the
    browser's own way out, gives it back without asking the page. See
    `fullScreen.ts`.
  */
  const [fullScreen, setFullScreen] = useState(isFullScreen);
  useEffect(() => onFullScreenChange(() => setFullScreen(isFullScreen())), []);
  /* Boards only — no panel, the boards the whole page — or the panel with them: see `boardsOnly.ts`. */
  const [boardsOnly, setBoardsOnly] = useState(boardsOnlyMode);
  const toggleBoardsOnly = () =>
    setBoardsOnly((was) => {
      setBoardsOnlyMode(!was);
      return !was;
    });
  /* What the layout is weighed by, and whether the dialog they are set in is open: see `LayoutParams`. */
  const [params, setParams] = useState(layoutParams);
  const [paramsOpen, setParamsOpen] = useState(false);
  /*
    The Lab's "Keep variations": moves played on the board are kept as a tree
    rather than as one line. A move from an earlier position does not throw away
    what came after it there; it starts another branch, and every branch is
    still there to walk, play and export. Off, the board holds one line, as it
    always has. See `playInTree`.
  */
  /* On to begin with: a move tried from an earlier position is kept rather than
     lost, which is what a reader working through a task wants more often than
     not; switching it off is the way back to one line. */
  const [treeMode, setTreeMode] = useState(true);
  /*
    Whether the board editor is open, and what is chosen in its palette.
  */
  const [editor, setEditor] = useState(false);
  const [tool, setTool] = useState<BoardEditorTool | null>(null);
  /*
    Whether something is waiting on the reader to say whether the game on the
    board is stashed first — the editor opening, another game taken from the
    list — and what that is: see `askToStashThen`.
  */
  const [stashingFirst, setStashingFirst] = useState(false);
  const afterStashing = useRef<(() => void) | null>(null);
  /* The positions the editor has been through, for Undo, and the ones undone,
     for Redo: emptied as it opens and closes. */
  const [editorPast, setEditorPast] = useState<string[]>([]);
  const [editorFuture, setEditorFuture] = useState<string[]>([]);
  /*
    A pawn's move to the last rank, waiting for the reader to say what it
    becomes; see `PromotionChooser`. Held with the position it was made in, so
    an answer that comes after the board has moved on is not played on a
    position it was not asked about.
  */
  const [promoting, setPromoting] = useState<{
    from: Square;
    to: Square;
    color: Color;
    fen: string;
    /** Which board it was played on, the left or the right: the chooser stands at its square. */
    board: number;
  } | null>(null);
  /* Which of the two boards last had a piece picked up on it: the other lets go
     of whatever it had picked out, so there is one piece in hand at a time. */
  const [inHand, setInHand] = useState<"left" | "right" | null>(null);
  /*
    An animated GIF being made. The board is the export's while it runs: it is
    stepped through the game and its animations held and set by hand, so the
    board and the tabs are closed to the reader until it is done. Held in a ref
    as well, for the one reader of it that is not a render — the stop that lands
    a piece whose flight has gone on too long, which an export's frames, made
    slower than the flight they show, would otherwise set off.
  */
  const [exporting, setExporting] = useState(false);
  const exportingRef = useRef(false);
  const [rightPreset, setRightPreset] = useState(twoBoardPreset);
  /*
    Every preset the classic board could be drawn with, and the one it is.

    The ones this build cannot read are left off the list: a row that is there
    to say "these are from another version" is not something to draw a board
    from. What is left is the built-ins and the reader's own.

    Until the reader chooses one, the classic board is drawn in Classic green: a
    second board is there to be set against the first, and one that opened in
    the same colours as the first would have nothing to show until somebody
    went and found the switch. It used to take the first row of the list,
    which is the preset the app opens with — so for nearly everybody, the very
    set the main board was already in.

    For the same reason, a main board already in Classic green gets the
    default set on the right instead. And once a preset has been chosen,
    neither applies: the choice stands, whatever the main board is doing.

    The two are looked up by the built-ins' ids rather than their names, which
    are what the list shows and can be reworded.

    A name can stop answering — a preset deleted in another tab, or one from a
    choice made before it was — so the name is checked against the list rather
    than trusted, and the same default stands in for one that no longer does.
    The stored answer is left alone: the reader chose it, and a preset that
    comes back is a preset they get back.
  */
  const rightChoices = presets.rows
    .filter((row) => row.fromVersion === undefined)
    .map((row) => row.name);
  const builtInNamed = (id: string) =>
    PRESETS.find((preset) => preset.id === id)?.name ?? null;
  const green = builtInNamed("classic-green");
  const rightDefault =
    (presets.target === green ? builtInNamed("default") : green) ??
    rightChoices[0] ??
    presets.target;
  const rightNamed =
    rightPreset !== null && rightChoices.includes(rightPreset)
      ? rightPreset
      : rightDefault;
  /* And what it holds: the preset as it is saved — unless it is the preset in
     hand on the main board, when it is the settings as they stand, edits and
     all, so that a change made to that preset shows on both boards rather than
     on one. Falling back to the main board's own settings leaves two boards
     drawn alike, which says plainly that the choice did not land — better than
     a blank half of the page. */
  const rightSettings = rightNamed === presets.target ? settings : (presets.settingsNamed(rightNamed) ?? settings);
  /* The pictures each board draws its men with; the main board's are also the
     bars', the palette's and the title's. */
  const glyphs = glyphSet(settings.pieces.glyphSet);
  const rightGlyphs = glyphSet(rightSettings.pieces.glyphSet);
  /*
    How the GIF would look, for the export tab to tell when an estimate of its
    size has gone stale: both boards' settings, the second only while it is up.
  */
  const gifLook = useMemo(
    () => ({ settings, right: twoBoard ? rightSettings : null }),
    [settings, rightSettings, twoBoard]
  );

  /*
    One colour speaks for a side's rays, though the settings keep one per piece
    kind: their mean. They are the same colour today, and the mean stays honest
    if they are ever parted.
  */
  const rayColors = useMemo(
    () => ({
      mine: meanColor(Object.values(settings.attacks.rays.colors.me)),
      theirs: meanColor(Object.values(settings.attacks.rays.colors.opponent)),
    }),
    [settings.attacks.rays.colors]
  );

  // The board the fields are painted on: a light square, which is what the
  // marks are read against.
  const square = settings.board.squares.lightSquare;

  const rayFieldColor = useCallback(
    (mine: number, opponent: number) =>
      raysOver(
        square,
        rayColors.mine,
        rayColors.theirs,
        mine * settings.attacks.rays.maxOpacity.me,
        opponent * settings.attacks.rays.maxOpacity.opponent
      ),
    [square, rayColors, settings.attacks.rays.maxOpacity]
  );

  /*
    What a whole one comes to, for the far corner of each chooser.

    The corners say nought and one, which is true of the fraction but says
    nothing about what a whole one is worth — and that is the number the reader
    is actually setting. The rays have an opacity apiece, so the pair is written
    out when they differ and once when they do not: two identical numbers side
    by side would read as though they were about to be told apart.
  */
  const rayFull = {
    mine: settings.attacks.rays.maxOpacity.me,
    opponent: settings.attacks.rays.maxOpacity.opponent,
  };
  const heatFull = {
    mine: settings.attacks.heatmap.maxStrength.me,
    opponent: settings.attacks.heatmap.maxStrength.opponent,
  };

  const heatFieldColor = useCallback(
    (mine: number, opponent: number) =>
      heatOver(
        square,
        settings.attacks.heatmap.color.me,
        settings.attacks.heatmap.color.opponent,
        mine * settings.attacks.heatmap.maxStrength.me,
        opponent * settings.attacks.heatmap.maxStrength.opponent
      ),
    [
      square,
      settings.attacks.heatmap.color.me,
      settings.attacks.heatmap.color.opponent,
      settings.attacks.heatmap.maxStrength,
    ]
  );

  /**
   * Moving one or both choosers. Linked, whichever was moved carries the other
   * with it; parted, each keeps its own.
   */
  function setIntensity(moved: { rays?: SideIntensity; heatmap?: SideIntensity }) {
    const linked = settings.attacks.raysAndHeatmapIntensityLinked;
    const next = moved.rays ?? moved.heatmap;
    const rays = linked ? next! : moved.rays ?? settings.attacks.rays.intensity;
    const heat = linked ? next! : moved.heatmap ?? settings.attacks.heatmap.intensity;
    setSettings({
      ...settings,
      attacks: {
        ...settings.attacks,
        rays: { ...settings.attacks.rays, intensity: rays },
        heatmap: { ...settings.attacks.heatmap, intensity: heat },
      },
    });
  }

  /**
   * Whether a side is drawn, and turning it on or off — in both pictures at
   * once, which is what the one switch between the two choosers says.
   *
   * Each picture keeps its own answer, so a file may arrive with them at odds.
   * The switch then shows neither state: it reads as part-drawn, and pressing
   * it turns both on, which is the way out of a state nothing on this panel
   * could have produced.
   */
  function sideShown(side: "Mine" | "Opponent") {
    const rays = settings.attacks.rays[`show${side}`];
    const heatmap = settings.attacks.heatmap[`show${side}`];
    return {
      both: rays && heatmap,
      mixed: rays !== heatmap,
      set: (shown: boolean) =>
        setSettings({
          ...settings,
          attacks: {
            ...settings.attacks,
            rays: { ...settings.attacks.rays, [`show${side}`]: shown },
            heatmap: { ...settings.attacks.heatmap, [`show${side}`]: shown },
          },
        }),
    };
  }

  /** Joining the two, which takes the rays' setting for both, or parting them. */
  function linkIntensity(linked: boolean) {
    const heat = linked
      ? settings.attacks.rays.intensity
      : settings.attacks.heatmap.intensity;
    setSettings({
      ...settings,
      attacks: {
        ...settings.attacks,
        raysAndHeatmapIntensityLinked: linked,
        heatmap: { ...settings.attacks.heatmap, intensity: heat },
      },
    });
  }

  /*
    Which panel the page opens on.

    The board's own tab, unless the address names a game still being played —
    a reload of a tab that was in one, or a link followed back into one. Then it
    opens on the game: that is what the reader came back for, and the panel
    saying whose move it is and who is still connected is there.

    A game that is over is the other way round. There is nothing left to do to
    it, and somebody who left a tab sitting at a finished game was reading it —
    stepping the line, taking the PGN off it — which is the board's tab.

    Whether it is over is asked of the seat this browser holds, which is on hand
    at the first render where the object is a round trip away. An address naming
    a game this browser has no seat at is somebody's challenge being followed,
    and that is a game about to start rather than one already over.
  */
  const [tab, setTab] = useState<PanelTab>(() => {
    const seat = gameHere();
    if (seat === null) {
      return "game";
    }
    return loadGame(seat)?.ending === undefined ? "match" : "game";
  });
  /*
    What the page opens on. A link may name a position; read once, at the first
    render, so that stepping away from it afterwards is not undone by a later
    render reading the address bar again.
  */
  const [opening] = useState(openingFromLocation);
  /* And, read, taken out of the address bar, so that F5 reloads the page and
     not the link: see `forgetOpeningInAddress`. After the first render, which
     is when everything that reads it — this, and which way round the board is
     — has read it. */
  useEffect(() => {
    forgetOpeningInAddress();
  }, []);
  /* The parts of the app fetched apart from the page, fetched once it is up:
     see `loadGifPanel`. When the browser is idle, so the board comes first. */
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 1500));
    idle(prefetchLazyParts);
  }, []);
  const [fen, setFen] = useState(opening?.fen ?? DEFAULT_POSITION);
  const [history, setHistory] = useState<PositionHistory>(() =>
    opening?.entries == null
      ? startHistory(opening?.fen ?? DEFAULT_POSITION)
      : historyFromLine(opening.entries),
  );
  /*
    Playing a game back on its own. The period is how long each position is
    left standing, in seconds — the reader's pace through the game rather than
    a piece's pace across the board, which is the moves' own setting.
  */
  const [playing, setPlaying] = useState(false);
  /* How long a position is held while a game plays itself: a setting, like the
     pace a piece travels at, and kept in the same file. */
  const period = settings.lab.playPeriodPerPositionSec;
  /* And how long it waits before the first of them, from the press of Play. */
  const initialDelay = settings.lab.playInitialDelaySec;
  /* The two paces of a game with variations: back to a fork, and the hold at
     the end of a line. */
  const backStep = settings.lab.playBackStepSec;
  const lineEndHold = settings.lab.playLineEndHoldSec;
  /*
    The walk a game playing itself still has to take, and the step it took
    last.

    Worked out when the game is set playing, from wherever the board is and on
    whichever line, and taken a step at a time: on to the end of the line, back
    to where the next line leaves it, over to that line, and on again. A game
    with no variations is one line, and the walk is simply its moves. Kept by
    the timer below rather than by the button, so that every way a game starts
    playing — the button, or a link that asks for it — is walked the same.

    `at` is the board as the walk last left it, and `paused` says the game was
    stopped there: set playing again with the board unmoved, it carries on with
    the same walk rather than working out a new one from the position — which,
    halfway back to a fork, would go forward to the end of the line again.
  */
  const tour = useRef<{
    steps: Step[];
    last: Step | null;
    at: PositionHistory;
    paused: boolean;
  } | null>(null);
  /*
    The longest the fade a landing sets off may take while a game plays itself
    — in the Lab, or into a GIF: how long the board will stand once the move
    being played is down.

    A fade longer than that was still going when the next move set off, and was
    cut off partway, its marks never reaching what they were fading to. The
    back step period is the pace it happened at most: shorter than the fade by
    default, on purpose, since going back is meant to be quick. Fitted to the
    rest instead, a fade always finishes, and the pace is the one that was set.

    Null while the reader steps by hand: their moves come when they come, and
    the fade is the one the settings say.
  */
  const [fadeWithin, setFadeWithin] = useState<number | null>(null);
  /*
    And the fit waiting for the piece in the air to land. Only the fade a
    landing sets off has the next move coming after it; the marks a piece
    takes with it as it lifts fade while it travels — see `fitted` — and, cut
    to the pace of a step back, a mate's disc went in a flicker where it had
    come in slowly. So a move clears the fit as it sets off, and `land` puts
    this one in its place.
  */
  const landingFade = useRef<number | null>(null);
  /*
    How long the board's marks take to change, as they change now.

    While a piece is in the air, whatever it set fading as it lifted — the
    marks it held, the last move's spots going over to the move it is making,
    a mate's disc as the game steps back from it — has the whole of its flight
    to fade in, and takes it. The flight is the move: half a second, where a
    mark gone in the first fifth of it was gone before the eye had followed the
    piece off its square. From the landing on it is the settings' fade, fitted
    into the rest after the move while a game plays itself; see `fadeWithin`.
    None at all where the settings ask for none.
  */
  const fitted = (fadeMs: number) =>
    fadeMs <= 0
      ? 0
      : flight !== null
        ? flight.ms
        : fadeWithin === null
          ? fadeMs
          : Math.min(fadeMs, fadeWithin);
  /* The same, but never drawn out to a flight: what a mated king turns by,
     falling or standing up — see `Board`'s `steadyFadeMs`. */
  const steady = (fadeMs: number) =>
    fadeMs <= 0 ? 0 : fadeWithin === null ? fadeMs : Math.min(fadeMs, fadeWithin);
  /* Whether a shared link should set the game playing for whoever opens it. */
  const [pgnOpen, setPgnOpen] = useState(false);
  // Which library game the board is on, so the list can keep naming it, and why
  // one would not load, if ever one does not.
  /*
    A game read in from somewhere else — the library, a file, or a link — and
    who it was between.

    Kept beside the line it arrived as, because the names belong to that line
    and not to the board. Step through it and they stand; play a move of your
    own and the line stops being that game, so they go and the board is nobody's
    but yours. See `readGame` below, which is what the two are compared to.

    A link that carried a game opens as one read in, when its PGN says who
    played or how it ended: it is a game somebody handed over, and it should
    arrive the way it left — named over the board, and written out whole again
    if it is passed on. See `Opening.game` for the links that do not.
  */
  const [read, setRead] = useState<{
    players: { white: string; black: string };
    /** As the file said it: "1-0", "0-1", "1/2-1/2", or nothing. */
    result: string | null;
    /**
     * Every way through the game: the main line, and one more for each
     * variation the file gives. The board holds one of them at a time, and is
     * still this game for as long as it does.
     */
    lines: TreeLine[];
    /**
     * The text it was read from, exactly as it came.
     *
     * Kept so the game can be written out again without being rebuilt: the
     * text carries everything a file can say about a game — the players and
     * the result, and the event, the date, the comments, the variations — and
     * a game rebuilt from its moves keeps only the moves. While the line is
     * the one read, it is the same game, and it goes out as it came in.
     *
     * In the Lab's branched mode, written afresh at every move played: the
     * tree the reader is building, tags and all.
     */
    pgn: string;
    /**
     * Built in the Lab's branched mode from a board that held no game, rather
     * than read in: its tags are this app's own, written again from its main
     * line at every move, since nothing else said them.
     */
    recorded?: boolean;
    /**
     * Changed here: a line played that the game did not have, with variations
     * kept, or the lines before one cleared away. Something on the board that
     * the file it came from does not hold.
     */
    changed?: boolean;
  } | null>(() =>
    opening?.game == null ? null : { ...opening.game, lines: gameLines(opening.game.pgn, history) }
  );
  /*
    A game with variations arriving — read in, taken from the stash or the
    library, or from a link — turns Keep variations on: it is a game of more
    than one line, and the switch would otherwise say they were not kept while
    the list of lines offered every one of them.
  */
  useEffect(() => {
    if (read !== null && read.lines.length > 1) {
      setTreeMode(true);
    }
  }, [read]);
  /*
    Which library game the board is on, for as long as it is that game
    untouched: the list goes on naming it while it is read, stepped through or
    looked at line by line, and lets go of it at the first move of the reader's
    own — the game is theirs from there, to keep under a name of their own.
    See `StashedGames`.
  */
  const [libraryGame, setLibraryGame] = useState<string | null>(null);
  const [pgnExportOpen, setPgnExportOpen] = useState(false);
  /* Every stashed game written out at once — and the library's with them, where
     the reader asks for those too: see `allStashedPgn`. Off each time it opens. */
  const [exportAllOpen, setExportAllOpen] = useState(false);
  const [exportWithLibrary, setExportWithLibrary] = useState(false);
  /*
    Games put aside, and the name the one on the board goes by. The name is what
    "Stash it" writes back over; until the game has been given one there is
    nothing to write to, which is what disables that button.

    Read from this browser's store on the way in and written back on every
    change, so a stash outlives the tab it was made in. Another tab of the same
    app writes to the same place, so what is read here may be behind: it is read
    again whenever the list is about to be used or written to. See `stashStore`.
  */
  const [stash, setStash] = useState<GameStash>(() => loadStash());
  const [stashName, setStashName] = useState<string | null>(null);
  const [stashDialogOpen, setStashDialogOpen] = useState(false);
  /*
    What the game on the board is called, in the page's header: the name it is
    stashed under, the library's name for it, or who played it as the file it
    was read from says — see `titleOfPgn`. Kept through the moves played on
    it, the game being that game changed until it is stashed under a name of
    its own, and let go of when a position is set outright.
  */
  const [title, setTitle] = useState<string | null>(() =>
    opening?.game == null ? null : titleOfPgn(opening.game.pgn)
  );
  /*
    And whether that title is the game's own name — the one its file gives it,
    or the one it is stashed under — rather than only who played it: what a
    file made of it is named after. See `suggestedFileName`.
  */
  const [ownName, setOwnName] = useState<string | null>(() =>
    opening?.game == null ? null : gameNameOfPgn(opening.game.pgn)
  );
  /*
    Whether the game on the board is kept nowhere: imported as a PGN, or opened
    from a link — the text pasted from wherever it was, the link cleared from
    the address once it was read. Unsaved from the first, then, as a game of the
    reader's own is: see `unsaved`. A game from the library, the stash or a
    game with a friend is kept where it came from; a game stashed is kept.
  */
  const [unkept, setUnkept] = useState(() => opening?.entries != null);
  /* What the board held when it was last stashed, as `boardSignature` writes
     it: see `unsaved`. */
  const [savedAs, setSavedAs] = useState<string | null>(null);

  /**
   * Replaces the history with a whole game, positioned at the last move it
   * reached. Returns why the text was rejected, for the dialog to show without
   * closing.
   */
  function loadPgn(pgn: string): string | null {
    const { entries, players, result, error } = parsePgn(pgn);
    if (entries === null) {
      return error;
    }
    stepAwayForChange();
    const loaded = historyFromLine(entries);
    setHistory(loaded);
    showPosition(currentPosition(loaded));
    /* Read in from somewhere that still has it. */
    handed.current = lineOf(loaded);
    setRead({ players, result, lines: gameLines(pgn, loaded), pgn });
    setLibraryGame(null);
    setStashName(null);
    setTitle(titleOfPgn(pgn));
    setOwnName(gameNameOfPgn(pgn));
    setUnkept(true);
    setSavedAs(null);
    return null;
  }

  /**
   * A game pasted into the import dialog. Read first, so that what is wrong
   * with it is said in the dialog, as it always was; and then, where the board
   * holds anything unsaved, the reader is asked whether to stash it before the
   * game goes up — as for a game taken from the list — and either answer puts
   * it up. See `askToStashThen`.
   */
  function importPgn(pgn: string): string | null {
    const { entries, error } = parsePgn(pgn);
    if (entries === null) {
      return error;
    }
    askToStashThen(() => {
      loadPgn(pgn);
    });
    return null;
  }

  /**
   * A game chosen from the list: read in exactly as a pasted one is, but the
   * list goes on naming it afterwards.
   */
  function loadLibraryGame(game: LibraryGame) {
    const error = loadPgn(game.pgn);
    if (error === null) {
      setLibraryGame(game.id);
      /* Read in as an imported game is, but kept: it is the library's. */
      setUnkept(false);
      setTitle(game.label);
      /*
        And the board stops being anybody's game.

        A game off the library is somebody else's, played a century ago; it is
        not the game two people were sitting at. Left attached, the panel went
        on naming that game, the row in the list went on being marked as the
        one in front of the reader, and the two players' names stayed over a
        board neither of them was playing on. The list keeps the game — this is
        putting it down, not giving it up — and a click picks it back up.

        Only ever from here: a game still being played locks the library, so
        what is put down is a game already finished or a challenge still out.
      */
      putBoardDown();
    }
  }

  /**
   * The text a game read in came from — pasted in, picked from the library, or
   * carried by a link — while the board still holds that game unchanged.
   *
   * Worth going back for rather than writing the game out again: the text
   * carries the tags the game is actually known by — who played it, how it
   * ended, where and when — and everything else a file can say, and replaying
   * the moves through chess.js would put a roster of question marks in their
   * place. As soon as a move of one's own is played the line stops being that
   * game, and writing it out is the only honest thing left to do.
   *
   * This used to be asked of the library alone, and a game pasted in was
   * written out from its moves: the names and the result it came with were
   * lost on the way out, while the board went on showing them. It is now asked
   * of `readGame`, the one answer there is to "is this still the game that was
   * read?" — the same answer the names over the board are drawn from, so the
   * two cannot disagree about it.
   */
  function originalPgn(): string | null {
    return readGame?.pgn ?? null;
  }

  /** The game as it would be written out, for exporting or for sharing. */
  function sharablePgn(): string | null {
    /*
      A game with a friend has names, a place and a date; a line being studied
      has none of those, and PGN's own "?" is the truer answer for it.
    */
    const live =
      friend.phase.kind === "playing"
        ? {
            white: friend.phase.you === "w" ? friend.name : friend.phase.opponent,
            black: friend.phase.you === "b" ? friend.name : friend.phase.opponent,
            site: window.location.host,
          }
        : null;
    /*
      A game that has been put away still writes itself out in full, for as
      long as the line on the board is the one that was played — which is how
      a game from the library behaves, and for the same reason.
    */
    const remembered =
      played !== null && sameLine(played.entries, history.entries)
        ? played
        : null;
    const players = live ?? remembered?.players ?? null;
    /*
      How it ended, where the board cannot say. A resignation and an agreed
      draw both leave an ordinary position behind, and a PGN written from the
      moves alone would call the game unfinished.
    */
    const ending =
      friend.phase.kind === "playing" && friend.phase.over !== null
        ? {
            result: friend.phase.over.result,
            how: describeEnding(friend.phase.over.reason),
          }
        : (remembered?.ending ?? null);
    /* A game read in goes out as it came, less the tags that say nothing —
       see `withoutUnknownTags`, which `toPgn` writes through as well. */
    const original = originalPgn();
    if (original !== null) {
      return withoutUnknownTags(original);
    }
    const written = toPgn(history, stashName, players, ending);
    /* A game with a friend in which moves were taken back goes out with them,
       each as a variation where it left the line that was played. */
    const abandoned = friend.phase.kind === "playing" ? friend.phase.abandoned : [];
    return written === null || abandoned.length === 0 ? written : withTakenBack(written, abandoned);
  }

  /**
   * Every stashed game as one PGN file — the format's own way of holding many
   * games, each its tags and its moves, a blank line between them — in the
   * order the list has them, and the library's after them where `withLibrary`
   * asks for those too. Each as it was kept: the export it was stashed as, its
   * name the event where nothing else named it; and a game stashed before the
   * export was kept with it, written from its line under its name. Null where
   * there is nothing to write.
   */
  function allStashedPgn(withLibrary: boolean): string | null {
    /* The name it was stashed under, as its event, where nothing else is: a
       game written out before it had a name was written without one. In
       PGN's own quoting, a quote or a backslash escaped. */
    const named = (pgn: string | null, name: string) =>
      pgn === null || /^\[Event\s+"/m.test(pgn)
        ? pgn
        : `[Event "${name.replace(/[\\"]/g, (character) => `\\${character}`)}"]\n${pgn.trimStart()}`;
    const games = [
      ...stash.map((game) => named(game.pgn ?? toPgn(game.history, game.name), game.name)),
      ...(withLibrary ? GAME_LIBRARY.map((game) => withoutUnknownTags(game.pgn)) : []),
    ]
      .filter((text): text is string => text !== null && text.trim() !== "")
      .map((text) => text.trim());
    return games.length === 0 ? null : `${games.join("\n\n")}\n`;
  }

  /**
   * A game's PGN, as `toPgn` writes its one line, with the lines taken back in
   * it put in as variations: the tags as they were, and the moves written
   * again from the tree of them — see `gameTree` — with what the last move
   * said, the way the game ended, kept on it.
   */
  function withTakenBack(written: string, abandoned: string[][]): string {
    const [tags, ...rest] = written.split("\n\n");
    const movetext = rest.join("\n\n");
    const result = /\[Result "([^"]*)"\]/.exec(tags)?.[1] ?? "*";
    const ending = /\{([^}]*)\}\s*(?:1-0|0-1|1\/2-1\/2|\*)\s*$/.exec(movetext)?.[1];
    const tree = gameTree(here.initialFEN, here.moves, abandoned);
    if (ending !== undefined) {
      let last = tree;
      while (last.next.length > 0) {
        last = last.next[0];
      }
      last.comment = [ending, last.comment].filter((text) => text !== "").join("; ");
    }
    return `${tags}\n\n${writeMovetext(tree)} ${result}\n`;
  }

  /**
   * Puts a game on the board, built from where it starts and what has been
   * played — the moves being what the object keeps, so a line rebuilt from
   * them cannot disagree with it.
   */
  function putUp({
    initialFEN,
    moves,
  }: {
    initialFEN: string;
    moves: string[];
  }) {
    const board = new Chess(initialFEN);
    const entries: HistoryEntry[] = [{ fen: initialFEN, move: null }];
    for (const san of moves) {
      try {
        board.move(san);
      } catch {
        break;
      }
      entries.unshift({ fen: board.fen(), move: san });
    }
    setHistory({ entries, current: 0 });
    showPosition(entries[0].fen);
    handed.current = {
      initialFEN,
      /* What was actually played, not what was sent: a line that stopped being
         legal partway is on the board only as far as it got. */
      moves: entries
        .slice(0, -1)
        .reverse()
        .map((entry) => entry.move ?? ""),
    };
    setLibraryGame(null);
    setStashName(null);
    setTitle(null);
    setOwnName(null);
    setUnkept(false);
    setSavedAs(null);
    /* The game as the game has it, and nothing tried on it here: a game that
       is over is made a game read in again, afresh, from what was just put
       up — see `branched` — rather than keeping the lines tried on it before
       it was put back. */
    setRead(null);
    branched.current = null;
  }

  /**
   * This browser's stash as it stands now, taking in whatever another tab has
   * put aside since this one last looked.
   *
   * Called when the list is about to be read or written to, which is as often
   * as is worth reading a browser store.
   */
  const freshStash = useCallback((): GameStash => {
    const merged = mergeStash(stash, loadStash());
    if (merged.length !== stash.length) {
      setStash(merged);
    }
    return merged;
  }, [stash]);

  /**
   * Puts the game aside under a name, and says why not where it will not.
   *
   * A name this tab knows is its own to write over — that is what stashing
   * again is for, and the dialog has already asked. A name only the store
   * knows belongs to another tab: writing there would throw away a game this
   * tab cannot offer back, so the reader is asked for another name instead.
   */
  function putAside(name: string): string | void {
    const held = freshStash();
    if (strangeNames(stash, held).includes(name)) {
      return `Another tab has stashed a game as \u201c${name}\u201d. Try another name.`;
    }
    /* What exporting it would write, kept with it: a stash and an export are
       one thing, the game as PGN, kept in two places. */
    setStash(saveStash(stashGame(held, name, history, sharablePgn() ?? undefined)));
    /* Kept, under this name now: the board is that stashed game, nothing
       about it unsaved, and no longer the library's if it ever was. */
    setSavedAs(boardSignature());
    setTitle(name);
    setOwnName(name);
    setUnkept(false);
    setLibraryGame(null);
  }

  /**
   * Throws away everything put aside, in this browser rather than in this tab.
   *
   * The game on the board is left where it is — it is what the reader is
   * looking at — but it stops being a stashed game, so "Stash game" has
   * nothing to write back over until it is given a name again.
   */
  function forgetStashes() {
    clearStash();
    setStash([]);
    setStashName(null);
  }

  /** Puts the game aside under the name it already goes by. */
  function stashHere(name: string): string | void {
    const refused = putAside(name);
    if (refused !== undefined) {
      return refused;
    }
    setStashName(name);
  }

  /**
   * A game taken back out of the stash, restored as it was left — the same
   * line, at the same position in it — and still going by the same name.
   */
  function loadStashedGame(name: string) {
    const game = stashedGame(freshStash(), name);
    if (game === undefined) {
      return;
    }
    stepAwayForChange();
    setHistory(game.history);
    showPosition(currentPosition(game.history));
    handed.current = lineOf(game.history);
    /*
      Read back as a PGN is read in: its lines, its names, its result — every
      line the export held, where it held more than one — with the board on
      the one it was on. A stash from before PGN was kept with it, or one whose
      line its PGN does not hold, comes back as the line alone.
    */
    setRead(null);
    if (game.pgn !== undefined) {
      const kept = parsePgn(game.pgn);
      const tree = readTree(game.pgn);
      const lines = tree === null ? [] : linesOf(tree);
      const stood = lineOf(game.history);
      if (kept.entries !== null && lineIndex(lines, stood.initialFEN, stood.moves) >= 0) {
        setRead({ players: kept.players, result: kept.result, lines, pgn: game.pgn });
      }
    }
    setStashName(name);
    setLibraryGame(null);
    setTitle(name);
    setOwnName(name);
    setUnkept(false);
    setSavedAs(null);
  }

  /**
   * A position arrived at by playing: recorded after the current one, with
   * anything that had followed dropped.
   */
  function playPosition(fen: string, move: string) {
    showPosition(fen);
    setHistory(pushPosition(history, fen, move));
  }

  /**
   * A position set outright — typed in, chosen from the examples, or reset.
   * That starts a fresh line rather than continuing one: there is no move
   * connecting it to what came before, so nothing to step back through.
   */
  /**
   * A game with a friend is left before the board is given another position:
   * the "Step away" the games panel offers, done for the reader, since what is
   * about to be on the board is no longer that game. A game still being played
   * never gets here — the controls that set a position are closed while it is
   * on — so this is a game that is over, or a challenge waiting for an answer:
   * the one stays in the list, and the other stays offered.
   *
   * Not for stepping through the game's moves, which is reading it.
   */
  function stepAwayForChange() {
    if (friend.phase.kind !== "idle") {
      friend.putDown();
    }
  }

  function setPosition(next: string) {
    stepAwayForChange();
    showPosition(next);
    setHistory(startHistory(next));
    /* Typed, pasted or reset: whatever follows from here is the board's own
       and nobody else's copy of it — nor any game's that was read in, whose
       names and lines go with it, as they do at a move of one's own. */
    handed.current = null;
    setRead(null);
    setLibraryGame(null);
    setStashName(null);
    setTitle(null);
    setOwnName(null);
    setUnkept(false);
    setSavedAs(null);
  }

  /**
   * Lets go of every line but the one on the board — all of that one kept, the
   * moves after where the board stands as well as those before, and the game
   * it is in kept as the game it was: its names, its result, what the file
   * said about its moves. The board stays where it stands. A game with a
   * friend is not the reader's to cut, and keeps every move it has; a game of
   * one line has nothing to let go of.
   */
  function clearOtherLines() {
    if (friend.phase.kind === "playing" || readGame === null || readGame.lines.length < 2 || onLine < 0) {
      return;
    }
    removeLines((tree) => withOnlyLine(tree, readGame.lines, onLine));
  }

  /**
   * Opens the board editor on the position on the board — its men and whose
   * move it is, castling and en passant left to the FEN field. Every change
   * from here on is a position set outright, as one typed in is, so the rays,
   * the pins and a mate are drawn as it is built, and the FEN field follows
   * it. The palette's Clear goes back to the two kings.
   *
   * A board holding more than the one position — a game, a line, a tree of
   * them — has something to lose, and the reader is asked first whether to
   * stash it; either answer opens the editor on the same position.
   */
  function openEditor() {
    if (shown === null) {
      return;
    }
    setPlaying(false);
    askToStashThen(startEditing);
  }

  /**
   * Whether the board holds something that is nowhere else, and would be lost
   * if it were put aside: moves the reader made, a tree of lines built here,
   * or lines added to a game read in. Not a single position, and not a game as
   * it came — from the library, a file, a link, or the stash — which can be
   * had again from where it came from.
   */
  function boardIsDirty(): boolean {
    return dirtyBecause() !== null;
  }

  /**
   * The same, said: why the board holds something of its own, or null where
   * it does not. Kept as words rather than a yes or no so that whatever asks
   * the reader to stash can say in the log what it was asked for — a dialog
   * that comes up when nothing was changed is otherwise a question nobody can
   * answer afterwards. See `noteStashAsked`.
   */
  function dirtyBecause(): string | null {
    if (history.entries.length === 1 && (read === null || read.lines.every((line) => line.moves.length === 0))) {
      return null;
    }
    const here = lineOf(history);
    /* A game read in, while the board is on one of its lines; off them — a
       move of one's own with Keep variations off — it is a line of the
       reader's, as any other. */
    if (read !== null && lineIndex(read.lines, here.initialFEN, here.moves) >= 0) {
      return read.recorded === true
        ? "a game read in, recorded here"
        : read.changed === true
          ? "a game read in, with lines changed here"
          : null;
    }
    if (handed.current === null) {
      return "moves on the board, and no game handed to it";
    }
    if (handed.current.initialFEN !== here.initialFEN) {
      return "the board starts from another position than the game handed to it";
    }
    if (handed.current.moves.join(" ") !== here.moves.join(" ")) {
      return "the board's line is not the game handed to it";
    }
    return null;
  }

  /**
   * Everything the board holds that makes it the game it is — every line of a
   * game read in, while it is on one, or else the one line it has — written
   * out to be compared, with where the board stands on it left out: stepping
   * through a game is not changing it.
   */
  function boardSignature(): string {
    const now = lineOf(history);
    const lines =
      read !== null && lineIndex(read.lines, now.initialFEN, now.moves) >= 0
        ? read.lines.map((line) => ({ initialFEN: line.entries[line.entries.length - 1]?.fen ?? "", moves: line.moves }))
        : [now];
    return lines.map((line) => `${line.initialFEN}|${line.moves.join(" ")}`).join("\n");
  }

  /**
   * Whether the board holds something that would be lost if another game took
   * its place — what the asterisk after the title in the header says, and
   * what the reader is asked to stash first: one answer to both, so the two
   * cannot disagree. See `boardIsDirty`, less what has been stashed since,
   * unchanged — and a game kept nowhere, from the first: see `unkept`. A
   * position and nothing else is never unsaved, whatever it came from.
   */
  function unsaved(): boolean {
    return unsavedBecause() !== null;
  }

  /** The same, said: why, or null where nothing would be lost. See `dirtyBecause`. */
  function unsavedBecause(): string | null {
    if (savedAs === boardSignature()) {
      return null;
    }
    const dirty = dirtyBecause();
    if (dirty !== null) {
      return dirty;
    }
    const moves = history.entries.length > 1 || (read !== null && read.lines.some((line) => line.moves.length > 0));
    return unkept && moves ? "moves on the board, kept nowhere yet" : null;
  }

  /**
   * Says in the log that the reader is being asked to stash, by what, and
   * why: everything that went into the answer, as it stood when it was
   * given. The board's line and the game it was handed are the two things
   * compared, and they are kept differently — one is state, which arrives
   * with a render, and the other a ref that the game's messages change as
   * they are read — so a question asked between the two is a mismatch of
   * timing rather than of games, and this is what tells the two apart.
   *
   * Said whether the log is on or not: see `say`. The reader is looking at
   * the question as it is said, and is the one who will want to know.
   */
  function noteStashAsked(by: string, why: string | null) {
    say(`asking to stash first, from ${by}: ${why ?? "nothing to lose (not asked)"}`, {
      board: lineOf(history),
      atMove: history.entries.length - 1 - history.current,
      handed: handed.current,
      read: read === null ? null : { lines: read.lines.length, recorded: read.recorded, changed: read.changed },
      savedAs,
      unkept,
      replaying: stepping.current === null ? null : { toPly: stepping.current.ply },
      phase: friend.phase.kind,
      takingBack: friend.phase.kind === "playing" ? friend.phase.takingBack : null,
    });
  }

  /**
   * A name to offer for stashing the game on the board under: what it is
   * called, where that is not a stashed game's name already — a library game
   * played on, a game read in — and otherwise, nothing naming it, the day,
   * with which of the day's it is where there is more than one.
   */
  function suggestedName(): string {
    const taken = stash.map((game) => game.name);
    return title !== null && !isStashed(stash, title) ? title : nextStashName(taken);
  }

  /**
   * Does `then` — which is about to put something else on the board — once the
   * reader has said whether to stash what is there, where there is anything
   * there to lose; and at once where there is not. Either answer goes on.
   */
  function askToStashThen(then: () => void) {
    if (!unsaved()) {
      then();
      return;
    }
    noteStashAsked("something about to replace the board", unsavedBecause());
    afterStashing.current = then;
    setStashingFirst(true);
  }

  /** The question answered, either way: on with what was waiting on it, once. */
  function goOnAfterStashing() {
    const then = afterStashing.current;
    afterStashing.current = null;
    setStashingFirst(false);
    then?.();
  }

  function startEditing() {
    if (shown === null) {
      return;
    }
    setEditor(true);
    /* Always set up with White at the bottom, however the board it came from
       was turned: the position is read off it as it stands, and the board
       turns round under it. Black at bottom, over the board, turns it back. */
    turnBoard("white");
    setTool(null);
    setEditorPast([]);
    setEditorFuture([]);
    setPosition(asBoardEditorPosition(shown.fen()) ?? TWO_KINGS);
  }

  /**
   * Closes it, on the position it has built — the start of a game of its own,
   * to play or to record lines from.
   *
   * Both of its Done buttons are closed to a position no game could reach, so
   * that is all it is asked to close on. Should anything else ever close it on
   * one, it closes on the ordinary starting position instead, there being
   * nothing that could be played from the other.
   */
  function closeEditor() {
    const built = shown?.fen() ?? TWO_KINGS;
    setEditor(false);
    setTool(null);
    setEditorPast([]);
    setEditorFuture([]);
    if (boardEditorProblems(built).length > 0) {
      setPosition(DEFAULT_POSITION);
    }
  }

  /**
   * A change made in the editor, where the editor allows it, kept for Undo;
   * `dragged` is a piece carried there by hand, which is not flown.
   */
  function editTo(next: string | null, dragged: Square | null = null) {
    const now = shown?.fen();
    if (next === null || now === undefined || next === now) {
      return;
    }
    if (dragged !== null) {
      draggedTo.current = dragged;
    }
    setEditorPast([...editorPast, now]);
    setEditorFuture([]);
    setPosition(next);
  }

  /** The editor's last change taken back, and kept for Redo. */
  function undoEdit() {
    const now = shown?.fen();
    const back = editorPast[editorPast.length - 1];
    if (back === undefined || now === undefined) {
      return;
    }
    setEditorPast(editorPast.slice(0, -1));
    setEditorFuture([now, ...editorFuture]);
    setPosition(back);
  }

  /** And made again. */
  function redoEdit() {
    const now = shown?.fen();
    const on = editorFuture[0];
    if (on === undefined || now === undefined) {
      return;
    }
    setEditorFuture(editorFuture.slice(1));
    setEditorPast([...editorPast, now]);
    setPosition(on);
  }

  /**
   * What the FEN field reports, which is either of two things.
   *
   * A position already in the list is one of its own suggestions being picked,
   * so the pointer moves to it and the list survives. Anything else is a
   * position typed or pasted in, which starts a fresh line. Deciding by value
   * rather than by how the field was operated also means pasting a FEN you had
   * reached earlier returns you to it rather than discarding what followed.
   */
  function enterPosition(next: string) {
    const at = indexOfPosition(history, next);
    if (at < 0) {
      setPosition(next);
      return;
    }
    setHistory(goToPosition(history, at));
    showPosition(next);
  }

  /**
   * Walks the list without changing it — what the four step buttons call.
   * Whether each is available is `canGoPrevious` / `canGoNext`: reaching an end
   * of the list needs something in that direction, exactly as a step does.
   */
  function showHistory(moved: PositionHistory) {
    setHistory(moved);
    showPosition(currentPosition(moved));
  }

  /*
    Where along the walk through every line the board last stood when it was
    stepped there with Shift and an arrow: a position the walk passes twice —
    going out along a line, and coming back to a fork — is told apart by it.
  */
  const touring = useRef(-1);

  /**
   * One position on or back along the walk through every line — the walk Play
   * takes: Shift and → plays the next move of it, which at the end of a line
   * is the first step back to where the next line leaves, and Shift and ←
   * takes the one before. By hand, at the reader's pace, with nothing else of
   * Play's: no rests, and a move at a time.
   */
  function stepTour(back: boolean) {
    setPlaying(false);
    const places = tourPlaces(walkLines);
    const at = tourIndex(walkLines, places, walkLine, history.entries.length - 1 - history.current, touring.current);
    const to = places[at + (back ? -1 : 1)];
    if (at < 0 || to === undefined) {
      return;
    }
    touring.current = at + (back ? -1 : 1);
    if (to.line !== walkLine) {
      switchLine(to.line, to.depth);
      return;
    }
    showHistory({ ...history, current: history.entries.length - 1 - to.depth });
  }

  function stepHistory(direction: "first" | "previous" | "next" | "last") {
    /* A hand on the controls takes the game back off the clock: whoever is
       stepping through it themselves has stopped watching it play. */
    setPlaying(false);
    /*
      The first position of a game with variations is its first line's: back
      to the start, and over to the main line, whichever line the board was
      on — so that Play from there walks every line, the first first, which is
      what going back to the beginning is nearly always for. Stepping back one
      position at a time stays on the line the board is on: that is reading
      the line, and its first position is where it stops.
    */
    if (direction === "first" && readGame !== null && readGame.lines.length > 1) {
      switchLine(0, 0);
      return;
    }
    /* And the last, the end of its last line: where Play would stop, having
       walked them all. */
    if (direction === "last" && readGame !== null && readGame.lines.length > 1) {
      const last = readGame.lines.length - 1;
      switchLine(last, readGame.lines[last].moves.length);
      return;
    }
    const walk = { first: goFirst, previous: goPrevious, next: goNext, last: goLast };
    showHistory(walk[direction](history));
  }

  /**
   * Sets the game running, or holds it where it stands.
   *
   * A game at its last position has nothing to play, and the button is closed
   * there rather than quietly starting again from the top: whoever wants that
   * says so with the step buttons beside it.
   */
  function playOrStop() {
    setPlaying(!playing);
  }

  /**
   * Puts another of the game's lines on the board, at `depth` moves from the
   * start — the fork where it parts from the line that was there, or before
   * it — so that nothing on the board moves, and the next move played is the
   * new line's.
   */
  function switchLine(index: number, depth: number): PositionHistory | null {
    const line = read?.lines[index];
    if (line === undefined) {
      return null;
    }
    const moved: PositionHistory = {
      entries: line.entries,
      current: Math.max(0, line.entries.length - 1 - depth),
    };
    /* Handed over by the game itself: nothing of the reader's is on the board. */
    handed.current = lineOf(moved);
    showHistory(moved);
    return moved;
  }

  /*
    The board as the GIF export drives it: the walk through the game, a move on
    or back as the board plays one, and another of the game's lines taken up at
    a fork.

    Each is committed before it returns — `flushSync` — so the export finds the
    board already moved, and the flight already set off, the moment it asks.
    The export runs across many turns of the event loop and a render happens
    between most of them, so what it calls is read from the latest render
    rather than from the one it was made in.
  */
  const latest = useRef({ history, read, showHistory, switchLine });
  latest.current = { history, read, showHistory, switchLine };
  const gifDriver = useMemo<GifDriver>(() => {
    /* The lines to walk: the game's own, while the board holds one of them,
       and otherwise the one line the board has. */
    const linesNow = (): TreeLine[] => {
      const { history: now, read: game } = latest.current;
      const here = lineOf(now);
      const index = game === null ? -1 : lineIndex(game.lines, here.initialFEN, here.moves);
      return index >= 0 && game !== null
        ? game.lines
        : [soleLine(now.entries, here.moves)];
    };
    /* Which of those the board is on, and how many of its moves are played. */
    const standing = () => {
      const { history: now, read: game } = latest.current;
      const here = lineOf(now);
      const index = game === null ? -1 : lineIndex(game.lines, here.initialFEN, here.moves);
      return { line: Math.max(index, 0), depth: now.entries.length - 1 - now.current };
    };
    return {
      begin: (from) => {
        const was = latest.current.history;
        const handedWas = handed.current;
        const first = linesNow()[0];
        flushSync(() => {
          setPlaying(false);
          landingFade.current = null;
          setFadeWithin(null);
          /* From where the board is, it is left there; from the beginning,
             it is taken to the first position of the first line. */
          if (from === "beginning") {
            const start: PositionHistory = { entries: first.entries, current: first.entries.length - 1 };
            handed.current = lineOf(start);
            latest.current.showHistory(start);
          }
        });
        /* And back: the line the reader was on, where they were on it, and
           whatever the board thought of it as — theirs, or handed to it. */
        return () =>
          flushSync(() => {
            landingFade.current = null;
            setFadeWithin(null);
            handed.current = handedWas;
            latest.current.showHistory(was);
          });
      },
      steps: (from) => {
        if (from === "beginning") {
          return walk(linesNow(), 0, 0);
        }
        const { line, depth } = standing();
        return walk(linesNow(), line, depth);
      },
      forward: (restMs) => {
        flushSync(() => {
          landingFade.current = restMs;
          setFadeWithin(null);
          latest.current.showHistory(goNext(latest.current.history));
        });
      },
      back: (restMs) => {
        flushSync(() => {
          landingFade.current = restMs;
          setFadeWithin(null);
          latest.current.showHistory(goPrevious(latest.current.history));
        });
      },
      switchTo: (line) => {
        flushSync(() => {
          const now = latest.current.history;
          latest.current.switchLine(line, now.entries.length - 1 - now.current);
        });
      },
    };
  }, []);

  const { position, error } = useMemo(() => parseFen(fen), [fen]);

  /*
    Which two squares the move that reached this position used.

    Replayed rather than recorded: the list keeps a move's notation and the
    position it led to, and every way a line can arrive — played, pasted,
    stashed, read out of the library — already agrees on those two. Asking
    chess.js to play the move again on the position before it is the one step
    that turns notation back into squares, and it costs nothing next to
    everything else drawn on a change of position.
  */
  const lastMove = useMemo<LastMove | null>(() => {
    const entry = history.entries[history.current];
    const before = history.entries[history.current + 1];
    if (entry === undefined || entry.move === null || before === undefined) {
      return null;
    }
    try {
      const board = new Chess(before.fen);
      const { from, to } = board.move(entry.move);
      return { from, to };
    } catch {
      return null;
    }
  }, [history]);

  /*
    The move being played out, if one is.

    Worked out from the two positions rather than from what was just done: a
    move arrives by several routes — played here, played by an opponent, stepped
    forward through a game — and they are all the same thing to watch. What is
    deliberately excluded is a move made by dragging, since the piece has
    already crossed the board under the pointer, and anything more than a single
    move apart, which is a jump rather than a journey.

    Two moments, and only two:

      the piece leaves    its rays and its share of the heatmap go with it,
                          both squares of the move are marked, and it sets off

      it arrives          everything else at once — whatever it took goes, that
                          piece's rays and heatmap go with it, the mover takes
                          the square, and its own rays and heatmap appear there

    A third moment, when the piece first touches the square it is going to, was
    tried and taken out. It falls a fraction of a second before the landing, and
    two changes of highlighting that close together read as a flicker rather
    than as two events. Held to the landing, the piece is seen to settle onto
    what it takes, and the board changes hands once.

    The board is shown a position of its own throughout: everything as it was,
    less whatever is in the air. Without that the rays would already be drawn
    from the square the piece has not reached yet, which is what made the first
    version read as a jump with a glyph sliding after it.
  */
  const [flight, setFlight] = useState<Flight | null>(null);
  /*
    The board shown while a move is crossing it, and the squares whose pieces
    are making the crossing. The two travel together because neither is any use
    alone: the board still holds the travelling piece, so that it goes on
    blocking, and the list is what tells the layers to draw nothing of it.
  */
  const [during, setDuring] = useState<{
    board: Chess;
    flying: Square[];
  } | null>(null);
  /* What the board is showing, as the flight planner last left it. It starts
     where the board starts: the first position is not arrived at, so nothing
     travels to it. */
  const shownFen = useRef<string>(currentPosition(history));
  const draggedTo = useRef<Square | null>(null);
  /*
    What travels when the board goes from one position to another, worked out
    where the position changes rather than noticed afterwards.

    This was a layout effect once: the position was set, React drew it, and the
    effect set the flight that holds it back before anything reached the screen.
    Nothing was ever painted wrongly — but a render happened in between, showing
    the move already made, and everything that watches the board for changes was
    told a story that was never true. The marks believed a pin appeared and went
    again, and that a taken piece's marks vanished and came back, and the fades
    grew a set of graces to wait those phantoms out.

    Called from the same handler that moves the position, all of it lands in one
    commit and there is no in-between to lie about.
  */
  function planJourney(
    before: string,
    after: string,
    dragged: Square | null
  ): { flight: Flight; during: { board: Chess; flying: Square[] } } | null {
    if (
      before === after ||
      settings.pieces.moveMotion.speed <= 0 ||
      reducedMotion()
    ) {
      return null;
    }
    /*
      Which way the board went. Forward is a move played from what was shown;
      backward is the same move seen from the other end — the position now shown
      is the one that move was played from.

      A takeback is worth watching as much as a move is, and watching it undone
      is how a reader checks what it did. So it is played in reverse: the piece
      goes back the way it came, and whatever it took is put back on the board
      as it clears the square.
    */
    const forward = moveBetween(before, after);
    const backward = forward === null ? moveBetween(after, before) : null;
    const move = forward ?? backward;
    if (move === null || (forward !== null && move.to === dragged)) {
      return null;
    }
    const { travellers: played } = travellersOf(move);
    // Going back, each piece retraces its own journey.
    const travellers =
      forward !== null
        ? played
        : played.map((piece) => ({ ...piece, from: piece.to, to: piece.from }));
    /*
      Timed by the longest journey the move contains, not by the king's.

      Castling sends two pieces at once and they have to arrive together, being
      one move. Queenside the rook goes three squares to the king's two, so
      timing the pair by the king made the rook cover half as much ground again
      in the same time — faster than the speed that was asked for. Taking the
      longest instead, nothing ever exceeds it and the shorter piece simply
      travels more gently.
    */
    const squares = Math.max(
      ...travellers.map((piece) =>
        squaresApart(piece.from, piece.to, side)
      )
    );
    /*
      A step back in a game playing itself, or in the frames of one being
      exported, is the way to the next line rather than a move to watch, and
      goes that much faster: the time it is given divided by the Lab's factor,
      and the speed it is given multiplied. Stepping back by hand is reading
      the move again, at its own pace.
    */
    const quicker = backward !== null && (playing || exporting) ? Math.max(settings.lab.playBackStepSpeedup, 0.1) : 1;
    const motion = {
      ...settings.pieces.moveMotion,
      speed: settings.pieces.moveMotion.speed * quicker,
      time: settings.pieces.moveMotion.time / quicker,
    };
    const ms = flightTime(squares, moveSpeed(motion, squares));
    if (ms <= 0) {
      return null;
    }

    /*
      What the board shows while the piece is in the air, in the two stages the
      journey has.

      Forward: everything as it was before the move, less the piece travelling.
      What it takes stays until it is reached — that is what makes the arrival
      read as a capture — and goes at the moment of touching.

      Backward: everything as it is now, less the piece travelling, and less
      what it took as well, since that square is the one being left. The taken
      piece comes back as the square is cleared, which is the same moment in
      the journey seen from the other end.
    */
    /*
      One board for the whole journey: the position the move was played from,
      less whatever is in the air. Going forward that position is what was on
      screen a moment ago; going back it is what is on screen now. Either way
      the piece taken stays where it stands, and the mover is off the board
      until it lands.
    */
    const stood = forward !== null ? before : after;
    const held = boardDuring(stood);
    if (held === null) {
      return null;
    }

    return {
      flight: { travellers, ms },
      /*
        The squares the travelling pieces stand on in that position — which is
        the one the move was played from either way, forward or back, so it is
        always the move's own `from`. They stay on the board and go on blocking;
        what they no longer do is attack, and that is what naming them here
        withholds.
      */
      during: { board: held, flying: played.map((piece) => piece.from) },
    };
  }

  /**
   * The board goes to a position.
   *
   * Every route to another position comes through here — a move played, a step
   * through the list, a game loaded, a move arriving from the other player —
   * and each of them says so in the same breath as it changes the list itself.
   * That is the point of it: the position, the piece in the air and the board
   * held back behind it are three parts of one change, and a reader who saw
   * them arrive separately would be watching a flicker.
   */
  /**
   * The board to the position `ply` moves into the line it holds, at once —
   * no piece travelling, as a move picked in the line over the board asks.
   */
  function jumpToPly(ply: number) {
    const index = history.entries.length - 1 - ply;
    if (index < 0 || index >= history.entries.length || index === history.current) {
      return;
    }
    setPlaying(false);
    const next = history.entries[index].fen;
    shownFen.current = next;
    draggedTo.current = null;
    setFlight(null);
    setDuring(null);
    setHistory({ ...history, current: index });
    setFen(next);
  }

  /*
    A takeback of two moves being played backwards, or put back forwards: the
    first has been played, and this is the second, to be played when the
    first has landed — and how many moves the game will have played then,
    and the board's history once it has. Anything that arrives before then —
    a move, another takeback — finishes it first, so it is always played on
    the position the two of them leave.
  */
  const stepping = useRef<{ ply: number; settled: PositionHistory; finish: () => void; timer: number } | null>(null);
  /** The game as handed, cut back to its first `ply` moves with the board. */
  function handedTo(ply: number) {
    if (handed.current !== null) {
      handed.current = { ...handed.current, moves: handed.current.moves.slice(0, ply) };
    }
  }
  /**
   * Plays the second move of one still being shown, at once; says what the
   * board's history is then, or nothing where there was none to play.
   *
   * Said because it is not yet what `history` is. What arrives next is to be
   * played from the board as the two moves leave it, and this render's
   * history is the board between them — two takebacks pressed in a row are
   * answered well within the first one's flight.
   */
  function finishStep(): PositionHistory | null {
    const pending = stepping.current;
    if (pending === null) {
      return null;
    }
    stepping.current = null;
    window.clearTimeout(pending.timer);
    pending.finish();
    return pending.settled;
  }

  /** Puts `next` on the board, flying the piece where one move apart; says how long the flight takes, nought where there is none. */
  function showPosition(next: string): number {
    const before = shownFen.current;
    shownFen.current = next;
    const dragged = draggedTo.current;
    draggedTo.current = null;
    const journey = planJourney(before, next, dragged);
    /*
      Set either way, so that a position reached while something was still
      travelling brings it down. Left standing it never ended: jumping to the
      start of a game mid-move once left the piece hanging over the board.
    */
    setFlight(journey?.flight ?? null);
    setDuring(journey?.during ?? null);
    setFen(next);
    return journey?.flight?.ms ?? 0;
  }

  /*
    A long stop, not the length of the journey.

    What ends a flight is the piece arriving — the board says so, and `land`
    below is what it says it to. This is only in case it never does: an
    animation the browser refuses to run, a layer that never measured itself.
    Timed at the journey's own length it was a race against it, and one the
    board kept winning: the piece was taken off four fifths of the way there
    and the rest of its journey became a jump.
  */
  useEffect(() => {
    if (flight === null || exportingRef.current) {
      return;
    }
    const landed = window.setTimeout(() => {
      setFlight(null);
      setDuring(null);
    }, flight.ms + 2000);
    return () => window.clearTimeout(landed);
  }, [flight]);

  /*
    A link that asked for the game to play itself.

    Once, on arrival, and only when the link brought a line to play. The board
    opens at the end of the game — which is where a game read rather than
    watched should open — so this winds it back to the beginning first, and the
    pace is whatever this reader's own settings say.
  */
  useEffect(() => {
    if (opening?.autoplay !== true || opening.entries === null) {
      return;
    }
    showHistory(goFirst(history));
    setPlaying(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the opening is
    // read once, at the address the page was opened at; nothing later changes
    // what it asked for.
  }, []);

  /*
    The piece is down: the board can go back to drawing the position it was
    handed. Said by the board itself, when the last of the travelling pieces
    reaches its square.
  */
  function land() {
    setFlight(null);
    setDuring(null);
    setFadeWithin(landingFade.current);
  }

  /** Everything taken on the way to the position on the board. */
  const captures = useMemo(() => capturesUpTo(history), [history]);

  /** The friendly game: whether one is being offered, answered, or played. */
  const friend = useFriendGame({
    /*
      A move that has happened — mine or theirs, the object does not distinguish
      and neither does this. The position comes with it, so the two boards are
      the same board rather than two agreeing accounts of one.
    */
    onMoved: ({ san, fen: after }) => {
      /* A takeback still being played backwards is finished first: the move
         is played on the position the takeback left. */
      const now = finishStep() ?? history;
      /*
        Onto the head of the game, wherever the board is being looked at — and
        a board being looked at further back keeps its place, as it does for a
        takeback. Not `pushPosition`, which plays a move from the position on
        the board: from further back that cut the game there, and the moves
        after it went from the board while the game still had them — which the
        Live tab then saw as another game, and asked whether to stash.
      */
      const watching = now.current;
      setHistory((current) => grownTo(current, current.entries.length - 1, [{ fen: after, move: san }]));
      if (watching === 0) {
        showPosition(after);
      }
      if (handed.current !== null) {
        handed.current = {
          ...handed.current,
          moves: [...handed.current.moves, san],
        };
      }
    },
    /*
      The whole line, on joining a game or coming back to one. Replayed here
      rather than sent as positions: the moves are what the object keeps, and
      a line rebuilt from them is a line that cannot disagree with it.
    */
    /*
      A move unmade. The line is kept newest-first, so the move just played is
      the entry at the head, and dropping it is the whole of it.
    */
    onTookBack: ({ ply, fen: back }) => {
      /*
        Back to the move the object says, however many that is: one, or two
        where the reply went with the move it answered. Played backwards a
        move at a time, the last first, so both players see the moves go
        rather than the board jump — the second when the first has landed.
        A board being looked at somewhere further back keeps its place on it.
      */
      const now = finishStep() ?? history;
      const count = Math.max(0, now.entries.length - 1 - ply);
      if (now.current >= count || count <= 1) {
        const watching = now.current;
        handedTo(ply);
        setHistory((current) => trimTo(current, ply));
        if (watching === 0) {
          showPosition(back);
        }
        return;
      }
      /* The first move back now; the rest when it has landed — or at once,
         should anything else arrive first: see `finishStep`. The game as
         handed goes back with the board, a move at a time, or the board and
         the game would differ in between and the board be taken for another
         game arriving. */
      handedTo(ply + count - 1);
      setHistory((current) => trimTo(current, ply + count - 1));
      const took = showPosition(now.entries[1].fen);
      stepping.current = {
        ply,
        settled: trimTo(now, ply),
        finish: () => {
          handedTo(ply);
          setHistory((current) => trimTo(current, ply));
          showPosition(back);
        },
        timer: window.setTimeout(finishStep, took + 150),
      };
    },
    /*
      A takeback undone: the moves it took, back on the board. Played forwards
      a move at a time, as a takeback is played backwards, so that both
      players see them come back rather than the board jump. Their positions
      worked out here from the moves, as the whole line is on joining: the
      object says where they end, and they are played from where the board's
      game is now.
    */
    onPutBack: ({ ply, restored, line }) => {
      const now = finishStep() ?? history;
      const base = now.entries.length - 1;
      const board = new Chess(now.entries[0].fen);
      const played: HistoryEntry[] = [];
      for (const san of restored) {
        try {
          board.move(san);
        } catch {
          break;
        }
        played.push({ fen: board.fen(), move: san });
      }
      /* Not the moves of this board's game, which has come apart from the
         object's somehow: the whole line instead, as on joining. */
      if (played.length !== restored.length || base + played.length !== ply) {
        if (line.initialFEN !== "" && line.moves.length === ply) {
          putUp(line);
        }
        return;
      }
      /* The first `count` of them on the board's game, and on the game as
         handed with it, for the reason a takeback is: see above. */
      const put = (count: number) => {
        if (handed.current !== null) {
          handed.current = {
            ...handed.current,
            moves: [...handed.current.moves.slice(0, base), ...played.slice(0, count).map((entry) => entry.move!)],
          };
        }
        setHistory((current) => grownTo(current, base, played.slice(0, count)));
      };
      /* A board being looked at further back keeps its place, the moves
         coming back beyond it; one at the head goes with them. */
      const watching = now.current;
      if (watching !== 0 || played.length === 1) {
        put(played.length);
        if (watching === 0) {
          showPosition(played[played.length - 1].fen);
        }
        return;
      }
      put(1);
      const took = showPosition(played[0].fen);
      stepping.current = {
        ply,
        settled: grownTo(now, base, played),
        finish: () => {
          put(played.length);
          showPosition(played[played.length - 1].fen);
        },
        timer: window.setTimeout(finishStep, took + 150),
      };
    },
    onLine: ({ initialFEN, moves }) => {
      /* The whole line again, from the object: a takeback still being played
         backwards has nothing left to finish. */
      if (stepping.current !== null) {
        window.clearTimeout(stepping.current.timer);
        stepping.current = null;
      }
      if (initialFEN === "") {
        return;
      }
      /*
        A game starting would replace whatever is on the board, and what is on
        it may have been an afternoon's work. So it waits: the board is left
        alone until the question has been answered, and the new game goes up
        whichever way it is answered.

        Unless the game starting *is* what is on the board — a game offered to
        be continued comes back as the line it was offered from. There is
        nothing to lose there and so nothing to ask about.
      */
      const here = lineOf(history);
      const same =
        here.initialFEN === initialFEN &&
        here.moves.join(" ") === moves.join(" ");
      /* Still what it was handed, so it is a game that is kept elsewhere and
         there is nothing here to lose. Moving between games in the list is this
         case every time, and it was stopping to ask on every one of them.
         Unless what handed it keeps it nowhere: a game read in from a file
         or pasted is handed too, and was going without a word. */
      const asHanded =
        !unkept &&
        handed.current !== null &&
        handed.current.initialFEN === here.initialFEN &&
        handed.current.moves.join(" ") === here.moves.join(" ");
      if (same) {
        /*
          The line the board already holds. Putting it up again would rebuild it
          and leave the reader at its head — which is where they were not: a
          game in progress can be walked back through, and a `state` arriving
          from a reconnection would have snatched the board back to the last
          move every time it did.
        */
        return;
      }
      if (!asHanded && unsaved()) {
        noteStashAsked("a game's whole line arriving", unsavedBecause());
        setWaitingToStart({ initialFEN, moves });
        return;
      }
      putUp({ initialFEN, moves });
    },
  });
  const [joining, setJoining] = useState(false);
  /*
    Whether the list of games is open, and which of them are ticked for
    forgetting. The list is a way about the games this browser holds rather than
    a thing to be in: it opens under the game being shown, and closes again.
  */
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  /*
    Whether a game is already on the board. What it decides is not whether
    another game may be started — it may — but which way round: the game in
    front of the reader keeps the connection, and anything else is arranged on
    a line of its own and left in the list.
  */
  const aside = friend.phase.kind === "playing" && friend.phase.over === null;
  /* Where the panel was when the challenge dialog was opened, so that thinking
     better of it puts the reader back rather than nowhere. */
  const [wasShowing, setWasShowing] = useState<string | null>(null);
  /*
    Whether the board has players' names above and below it.

    Going from one game to another passes through the moment of being at
    neither, and reading that moment honestly — no game, so no names — took the
    two rows away, let the board grow into the space, and put them back a
    fraction of a second later: the board jumping out and back at every switch.

    So while a game is on its way, the answer is whatever it last was. Between
    two games that both name their players, the rows stay and hold their space;
    between two challenges, which name nobody, they stay away. Either way the
    board is one size for the whole switch, and changes at most once — when the
    new game arrives and turns out to be a different kind of thing from the old
    one.
  */
  /*
    A game read in, while the board still holds it as it was read — or holds
    another of its lines, which is the same game read a different way.

    Stepping about in it keeps the names — that is reading the game. Playing a
    move of one's own does not: the line stops being that game at the first
    move that was not in it, so the names go and the board is the reader's own
    again. The comparison is the line, not the position, so walking back to the
    start and forward again is not a change.
  */
  const here = lineOf(history);
  /* Which of the game's lines the board holds — any of them is the game. */
  const onLine = read === null ? -1 : lineIndex(read.lines, here.initialFEN, here.moves);
  const readGame = onLine >= 0 ? read : null;
  /*
    The lines the board can walk, and what is left of the walk from where it
    stands: every line of a game read in, while the board holds one of them,
    and otherwise the one line the board has. Nothing left is nothing to play.
  */
  const walkLines: TreeLine[] =
    readGame !== null ? readGame.lines : [soleLine(history.entries, here.moves)];
  const walkLine = readGame !== null ? onLine : 0;
  const still = walk(walkLines, walkLine, history.entries.length - 1 - history.current);
  /*
    The lines the board holds, for the list of them and the row over the board:
    a game's, where one is read in, and otherwise the board's own moves as the
    one line there is — with variations kept or not, a line is a line, and a
    move made from the middle of it with them not kept simply gives it a new
    end. And which of them the board is on.
  */
  const fromGame = readGame !== null && readGame.lines.length > 0;
  const boardLines: TreeLine[] = fromGame
    ? readGame.lines
    : [
        soleLine(
          history.entries,
          history.entries
            .map((entry) => entry.move)
            .filter((move): move is string => move !== null)
            .reverse()
        ),
      ];
  const boardLine = fromGame ? Math.max(onLine, 0) : 0;
  /*
    The line the board is on, to be said over it: counted among the rest, and
    the whole way it goes. Nothing on a board with no moves on it, where there
    is no line to say.
  */
  const branch =
    boardLines[boardLine] !== undefined && boardLines[boardLine].moves.length > 0
      ? {
          number: boardLine + 1,
          of: boardLines.length,
          line: boardLines[boardLine],
        }
      : null;
  /*
    And how it came out, which a game with variations says line by line: each
    line's own ending goes up with its name, and changes when the name does.
    Asked as at the line's end, wherever the board is on it: the line is named
    over the board in full from its first position (see `LinePath`), so the
    result beside it is that line's, before its fork as after it.
  */
  const readResult =
    readGame === null
      ? null
      : resultShown(readGame.lines, onLine, readGame.lines[onLine]?.moves.length ?? 0, readGame.result);
  /* Whether "First position" has anywhere to go: back along the line, or —
     at the start of any line of a game with variations but the first — over
     to the first line. See `stepHistory`. */
  const canGoFirst = canGoPrevious(history) || (readGame !== null && readGame.lines.length > 1 && onLine !== 0);
  /* And "Last position": on along the line, or — anywhere but the last line —
     over to the end of the last. */
  const canGoLast = canGoNext(history) || (readGame !== null && readGame.lines.length > 1 && onLine !== readGame.lines.length - 1);

  /*
    Standing somewhere earlier in a game that is still being played.

    Nothing can be played from here — the board is frozen off the head, since a
    move from an earlier position would fork a game that is not this browser's
    to fork — and the counter says which position of the game is on the
    screen. The flowers go on saying whose move it is in the game, not in the
    position looked at: see `turnNow`. A move arriving meanwhile goes onto the
    line and passes the turn, and leaves the board where it is.
  */
  const steppedBack =
    friend.phase.kind === "playing" && friend.phase.over === null && history.current !== 0;
  const playedSoFar = history.entries.length - 1;
  const lookingAt = playedSoFar - history.current;

  /*
    How a game came out, said from nobody's side.

    The panel tells the player what happened to them — "You lost by
    resignation" — because that is what somebody reading their own list wants.
    Over the board, where both names are up, the neutral scoreline is the
    honest form: it is a fact about the game rather than about either of them.
  */
  /*
    What the board is showing, said along the row above it.

    Only where there is a game to say it about: a position of one's own has no
    result and no place in a line, and a row of facts about nothing would be
    worse than the space it takes.
  */
  /* Spaced either side of the colon, as a scoreline is written: "1 : 0" reads
     as two numbers with a result between them, where "1:0" reads as a time. */
  /*
    Where the board is standing in whatever line it holds, said the same way
    wherever it stands.

    "Half-move 47 of 47" at the end rather than "47 half-moves": one form means
    the reader never has to work out which of two things they are being told,
    and the number they are looking for — where am I in this game — is in the
    same place every time. A line with nothing in it says nothing at all.
  */
  const counted =
    playedSoFar === 0 ? "" : `half-move ${lookingAt} of ${playedSoFar}`;

  const scoreOf = (result: string) =>
    result === "1-0" ? "1 : 0" : result === "0-1" ? "0 : 1" : "½ : ½";

  /*
    Whether the game read in says who played it — either of them. A file that
    names nobody is a task or an exercise, and its players are only the colours
    they have; the board says those already, and two rows of "White" and
    "Black" with flowers beside them would take height from it to say nothing.
    Such a game is shown as a board of one's own is, whatever is done on it,
    so nothing over it changes shape as its lines are walked or left.
  */
  const namesKnown =
    readGame !== null &&
    (readGame.players.white !== UNNAMED.white || readGame.players.black !== UNNAMED.black);
  const namesShown = useRef(false);
  const atOne =
    friend.phase.kind === "playing" ||
    friend.phase.kind === "waiting" ||
    (friend.phase.kind === "idle" && namesKnown);
  if (friend.phase.kind !== "opening") {
    namesShown.current = atOne;
  }
  const atAGame = friend.phase.kind === "opening" ? namesShown.current : atOne;
  /*
    Who is at each end.

    A challenge has one player and a chair: the opponent is named for the shape
    of the thing rather than because anybody knows who they are, and the board
    reads as a game waiting for somebody instead of as a position that happens
    to be up. Where the side is still the opponent's to pick, this end is drawn
    as the near one — it is where the reader's own name goes, and the game will
    turn the board round itself the moment it starts.
  */
  const named: { names: Record<Color, string>; mine: Color | null } | null =
    friend.phase.kind === "playing"
      ? {
          names: {
            [friend.phase.you]: friend.name,
            [friend.phase.you === "w" ? "b" : "w"]: friend.phase.opponent,
          } as Record<Color, string>,
          mine: friend.phase.you,
        }
      : friend.phase.kind === "waiting"
        ? (() => {
            const yours =
              friend.phase.you === OPPONENT_CHOOSES
                ? side === "black"
                  ? "b"
                  : "w"
                : friend.phase.you;
            return {
              names: {
                [yours]: friend.name,
                [yours === "w" ? "b" : "w"]: "An opponent",
              } as Record<Color, string>,
              mine: yours as Color,
            };
          })()
        : readGame !== null
          ? {
              /* A game somebody else played: two names and no chair of your
                 own, which is what makes the board a thing to read rather than
                 a thing to sit at. */
              names: { w: readGame.players.white, b: readGame.players.black },
              mine: null,
            }
          : null;
  /*
    A library game played on is the reader's own from the first move of their
    own: the list lets go of it, so "Stash game" has nothing of the library's
    to write over — see `StashedGames`. Its title stays, with the asterisk
    after it, until it is stashed under a name of its own.
  */
  const offTheShelf = libraryGame !== null && unsaved();
  useEffect(() => {
    if (offTheShelf) {
      setLibraryGame(null);
    }
  }, [offTheShelf]);
  /** A challenge being looked at while another game is being played. */
  const [considering, setConsidering] = useState<{
    gameId: string;
    challenger: string;
    you: ColorChoice;
    terms: Terms;
  } | null>(null);
  const [asideTrouble, setAsideTrouble] = useState<string | null>(null);
  /*
    Read afresh whenever it is opened, and whenever this tab arrives at or
    leaves a game — the two moments when what the list says may have stopped
    being true. Nothing polls: a list nobody is looking at is not worth a socket
    a minute, and the button beside it is there for a reader who wants to be
    sure.
  */
  const readGames = friend.readGames;
  /*
    Coming back to the game's own tab.

    While a game is on, the board is free to be walked back through: nothing can
    be sent from a position that is not the last one, so stepping about in it is
    reading rather than playing. Coming back here is coming back to play, so the
    board catches up to the move the game is actually at.

    Not a game that is over, though. There is nothing to come back to play, so
    the position the reader left the board at is the one they meant to be
    looking at — and taking them to the last move of a game that ended a week
    ago is undoing what they just did. Nor is it put back up, or asked about,
    when the board has gone on from it: a game that is over is a record, and
    lines tried on it are the reader's own, as on a library game — see
    `branched`. The game is put back up by choosing it in the list.

    And if what is on the board is no longer that game — a PGN read in, a line
    played out by hand on the other tab — that is asked about before the game
    goes back up, in the same words as anywhere else something made here is
    about to be replaced.

    Asked on coming here, and when a game begins or ends — not every time the
    board changes, which it used to be. While the game is played on this tab
    nothing can take the board off it: a move of the reader's goes to the
    object and comes back as the game's, the game's messages move the board
    and the game as handed together, and the rest of what this tab offers is
    stepping through the moves. So asked on every change it could find nothing
    to catch up but where the reader stood — and every step back was taken
    back at once, the move played again.

    A layout effect, run as the render is put on the page, rather than an
    ordinary one run some time after. What it compares are two things kept
    in step — the board's history, which is state and arrives with a render,
    and the game as handed, which is a ref the game's messages change as
    they are read. An ordinary effect could run with a render's history
    after the next message had already moved the ref on, and take the board
    for some other game. Run with the render, nothing can come between the
    two.
  */
  useLayoutEffect(() => {
    if (
      tab !== "match" ||
      friend.phase.kind !== "playing" ||
      friend.phase.over !== null ||
      handed.current === null
    ) {
      return;
    }
    const here = lineOf(history);
    const game = handed.current;
    const same =
      here.initialFEN === game.initialFEN &&
      here.moves.join(" ") === game.moves.join(" ");
    if (same) {
      if (history.current !== 0 && friend.phase.over === null) {
        showHistory({ ...history, current: 0 });
      }
      return;
    }
    if (unsaved()) {
      noteStashAsked("the Live tab catching the board up", unsavedBecause());
      setWaitingToStart(game);
      return;
    }
    /* Not a question, but the same mismatch: worth a line, as the board is
       about to be rebuilt from the game rather than moved along it. */
    if (logging()) {
      note("the board is not the game on the Live tab; putting the game back up", { board: here, handed: game });
    }
    putUp(game);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- arriving here,
    // and the game beginning or ending, are what this watches; the board is
    // read as it stands then, and not watched (see above). The helpers it
    // calls are the component's own and are the same on every render.
  }, [
    tab,
    friend.phase.kind,
    friend.phase.kind === "playing" ? friend.phase.over : null,
    stashName,
  ]);

  /*
    The list is read from the server when it comes on screen, and not again
    until somebody asks.

    Reading it is a socket per saved game, and it used to be done again on
    every phase change as well — which meant going from one game to another,
    two phase changes, asked every game in the list twice over to learn about
    the one that was clicked. Everything those readings were for now comes from
    the game itself, on the connection already open to it: a move, an ending,
    the state on arriving. Refresh is there for the rest of the list, and says
    what it is doing.
  */
  useEffect(() => {
    if (tab === "match") {
      void readGames();
    }
  }, [tab, readGames]);

  /*
    Nothing is put up on arriving at this tab.

    The list used to open at the game last touched, on the grounds that an empty
    panel over a full list is the app declining to answer a question it can
    answer. It answers a different question badly, though: a reader who has been
    working on the other tab and steps over here to look at the list is handed a
    game, and being handed one means being asked what to do with what they were
    working on — a question they did not ask for, about work they had not
    finished. The panel says to pick a game instead, and picking one is a click.
  */
  const putBoardDown = useCallback(() => {
    if (friend.phase.kind === "idle") {
      return;
    }
    friend.putDown();
  }, [friend]);

  /**
   * A game that has begun but is not on the board yet, because what is on the
   * board has not been dealt with. Held until the question is answered, and
   * only then put up.
   */
  /**
   * The line the board was handed, by whoever handed it one.
   *
   * A game put up from the list, a game from the library, a stash taken out, a
   * PGN pasted in, a line a link carried: all of them are kept somewhere other
   * than the board, and none of them is worth asking whether to keep. What is
   * worth asking about is what somebody made here — moves played on the board
   * by hand, a position typed in — and that is exactly what this tells apart:
   * the board holding something other than what it was handed.
   *
   * Kept level with the game while it is played, since a move of one's own in a
   * game with a friend is the object's move as much as the board's. Otherwise
   * the first move of a game would have made the board look like an afternoon's
   * work, and switching to another game would have stopped to ask about it.
   */
  const handed = useRef<{ initialFEN: string; moves: string[] } | null>(
    lineOf(history)
  );

  const [waitingToStart, setWaitingToStart] = useState<{
    initialFEN: string;
    moves: string[];
  } | null>(null);
  /**
   * A game with a friend that has finished, and what a PGN of it should say.
   *
   * Kept after the panel is put away, for the same reason a game from the
   * library is: the line on the board is still that game, and the things a
   * PGN wants to know about it — who played, where, how it ended — cannot be
   * worked out from the moves. Held only while the line is untouched; playing
   * on from it makes it something else, and then the answer is question marks.
   */
  const [played, setPlayed] = useState<{
    players: PgnPlayers;
    ending: PgnEnding;
    entries: HistoryEntry[];
  } | null>(null);

  /*
    Sitting down at the board: each player sees it from their own side.

    Once, when a game starts, rather than on every render — the toggle stays
    live, and someone who turns the board round to look from the other side
    should find it stays turned round.
  */

  /*
    One position at a time, each left standing for its period.

    The timer is set again on every change of position, which is what makes the
    game walk: each step changes `history`, this runs again, and the next step
    is booked. The steps are the walk through every line of the game — see
    `walk` — and it ends itself at the end of the last one: there is nothing
    to step to, and a game that has played to its end has stopped.

    The period is the time a position stands still, and nothing else: it is
    counted from the moment a piece lands to the moment the next one sets off,
    so a move slower than the period is not cut in half by the next one. What a
    move takes is the move's own business — the two settings then say what they
    sound like, one how long a move takes and the other how long the board rests
    between moves, rather than one silently eating the other.
  */
  useEffect(() => {
    if (!playing) {
      /*
        Stopped: the walk is kept for Play to take up again, and the fades go
        back to the settings' own — once, as it stops. This runs again on every
        change of position while stopped, and a GIF being made changes it with
        every move, its fades fitted by the export; clearing them each time
        undid the fit before the piece had landed.
      */
      if (tour.current !== null && !tour.current.paused) {
        tour.current.paused = true;
        landingFade.current = null;
        setFadeWithin(null);
      }
      return;
    }
    /* Still travelling: the clock has not started. It starts when the board
       says the piece is down, which clears this and runs it again. */
    if (flight !== null) {
      return;
    }
    /*
      Worked out afresh from wherever the board is when there is no walk to
      carry on with — the first Play, or the board moved since the walk left
      it: by hand while stopped, or by something else while playing, a move
      arriving in a game being played or another game loaded — so no step
      meant for one line is ever taken on another. A walk that was going when
      that happened keeps its pace; it is only the first step after Play that
      waits the initial delay.
    */
    const kept = tour.current;
    const walking =
      kept === null || kept.at !== history
        ? {
            steps: still,
            last: kept !== null && !kept.paused ? kept.last : null,
            at: history,
            paused: false,
          }
        : kept;
    if (walking.paused) {
      walking.paused = false;
      walking.last = null;
    }
    tour.current = walking;
    const step = walking.steps[0];
    if (step === undefined) {
      setPlaying(false);
      return;
    }
    /*
      How long the board stands before the step: the initial delay before the
      first, and after that the pace of what comes next — the period before a
      move on, the hold at the end of a line before turning back, the back-step
      period on the way to the fork. Taking up the next line at the fork moves
      nothing, and is done the moment the board gets there: the new line's name
      goes up while the fork is on the board, and the period that follows is
      the time there is to read it.

      The first step is the first taken since the game was set playing — counted,
      not recognised by its position. A game with variations comes back to its
      forks, and a fork at the very start of the game would otherwise have its
      first position mistaken for where the playing began, and be held for the
      initial delay every time the walk came back to it.
    */
    const paceBefore = (next: Step, before: Step): number =>
      next.kind === "switch"
        ? 0
        : next.kind === "back"
          ? before.kind === "forward"
            ? Math.max(lineEndHold, 0)
            : Math.max(backStep, 0)
          : Math.max(period, 0.1);
    const last = walking.last;
    const wait = last === null ? Math.max(initialDelay, 0) : paceBefore(step, last);
    /* Cleared by the cleanup below whenever the game stops or the board
       changes, so the walk it fires on is always the one it was booked for. */
    const next = window.setTimeout(() => {
      walking.steps.shift();
      walking.last = step;
      /* How long the board will stand once this move is down — to the next
         move, over the fork if the next line is taken up there, and not at all
         at the end — which is as long as its fades may take. */
      if (step.kind !== "switch") {
        let before: Step = step;
        let rest: number | null = null;
        for (const next of walking.steps) {
          if (next.kind !== "switch") {
            rest = paceBefore(next, before);
            break;
          }
          before = next;
        }
        landingFade.current = rest === null ? null : rest * 1000;
        setFadeWithin(null);
      }
      const moved =
        step.kind === "forward"
          ? goNext(history)
          : step.kind === "back"
            ? goPrevious(history)
            : switchLine(step.line, history.entries.length - 1 - history.current);
      /* A step that goes nowhere books no timer after it, and the game would
         sit there playing nothing; it is stopped instead. The walk and the
         lines come from the same render, so it is not expected to happen. */
      if (moved === null || moved === history) {
        setPlaying(false);
        return;
      }
      walking.at = moved;
      if (step.kind !== "switch") {
        showHistory(moved);
      }
    }, wait * 1000);
    return () => window.clearTimeout(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `showHistory`
    // and `switchLine` only set state; taking them as dependencies would book a
    // fresh timer on every render and the game would never reach the end of a
    // period.
  }, [playing, history, period, initialDelay, backStep, lineEndHold, flight]);

  /*
    The Lab's keys: Space plays and holds, the arrows step, and with Ctrl they
    run to either end.

    Live whichever tab is open, as long as there is a line on the board to
    walk: in two board mode the panel is under the boards and out of sight, and
    keys that worked on one tab and not the others had the reader remembering
    which one was up. A board with no moves behind it has nothing for them to
    do, and leaves the keys to the page. While they are live they are the Lab's
    even where the step they ask for is not there to take: Space at the end of
    a game plays nothing, rather than scrolling a page somebody is filming —
    which in two board mode, with the boards filling the window and the panel
    under them, is what Space would otherwise do.

    Each key does what its button does, through the same function, so a key
    and a click cannot come to mean different things: a step taken by hand
    stops a game that is playing, and Space does nothing at the last position
    for the reason the button is closed there.

    Not taken from anything that already has a use for them. The keyboard may
    be on something — see `keyboardIsOn` — and then the key is that thing's; a
    control may have answered the key itself, as the tab strip does, and then
    it has had it; a dialog, while one is open, has the whole keyboard; and a
    key pressed with Alt or the command key is somebody else's shortcut:
    Alt+← is the browser's Back. Shift and an arrow is this page's own, and
    walks every line of a game with variations, as Play does — see
    `stepTour`; Shift with anything else is left alone.
  */
  /*
    A dialog closed hands the keyboard back to the page, not to the button that
    opened it.

    The browser puts the focus back on that button as a dialog closes, and a
    dialog closed from the keyboard — Escape, or Enter on its last button —
    leaves a button the keyboard is on, which the arrows and Space are then
    that button's rather than the game's: the reader had to click somewhere
    before the arrows stepped through the game again. Taken off it as soon as
    the browser has put it there, the next key is the game's. A reader working
    the page by Tab starts again from the top of it, which is the price.
  */
  useEffect(() => {
    const handBack = (event: Event) => {
      if (!(event.target instanceof HTMLDialogElement)) {
        return;
      }
      /* After the browser has put the focus back, which it does as the dialog
         closes. */
      setTimeout(() => {
        const focused = document.activeElement;
        if (focused instanceof HTMLElement && focused !== document.body && focused.closest("dialog[open]") === null) {
          focused.blur();
        }
      }, 0);
    };
    /* `close` does not bubble, but it is seen on its way down. */
    document.addEventListener("close", handBack, true);
    return () => document.removeEventListener("close", handBack, true);
  }, []);

  useEffect(() => {
    if (history.entries.length < 2) {
      return;
    }
    const listen = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) {
        return;
      }
      /* Which action the key is, as the reader has the keys set: see
         `keyBindings.ts`. A combination none of them has is somebody else's —
         Alt+← is the browser's Back — and is left alone. */
      const action = actionFor(keys, event);
      /* The live game's keys are the live game's, and the page's are its own: see below. */
      if (action === null || isLiveAction(action) || isViewAction(action)) {
        return;
      }
      if (document.querySelector("dialog[open]") !== null) {
        return;
      }
      if (keyboardIsOn(event.target)) {
        return;
      }
      event.preventDefault();
      if (action === "play") {
        /* Held down, a key would repeat, and a game that starts and stops
           thirty times a second is not what anybody holding it meant. */
        if (!event.repeat && (playing || still.length > 0)) {
          playOrStop();
        }
        return;
      }
      if (action === "tourBack" || action === "tourForward") {
        stepTour(action === "tourBack");
        return;
      }
      const can = {
        previous: canGoPrevious(history),
        next: canGoNext(history),
        first: canGoFirst,
        last: canGoLast,
      }[action];
      if (!can) {
        return;
      }
      stepHistory(action);
    };
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `stepHistory`
    // and `playOrStop` are made afresh every render from exactly these four —
    // the game read in says where "first" is; listening again whenever one of
    // those changes is listening to them.
  }, [history, playing, read, keys]);

  /*
    Whether a takeback can be asked for, and when it cannot, why not.

    Four things have to hold, and the order they are asked in is the order they
    are worth saying: the game must be on, the move to unmake must be this
    player's own and still the last one, the board must be showing the game
    rather than a position back down the line, and there must be an allowance
    left. A game taken up from another one has a floor as well — the moves it
    was handed cannot be unmade by people who did not play them. And the
    opponent must not be in the middle of taking back themselves: whoever
    began going back has the game until their move — see the object's
    `takingBack`.
  */
  const takeback: { can: boolean; why: string } = (() => {
    const phase = friend.phase;
    if (phase.kind !== "playing" || phase.over !== null) {
      return { can: false, why: "" };
    }
    if (phase.takingBack !== null && phase.takingBack.by !== phase.you) {
      return {
        can: false,
        why: `${phase.opponent} is taking moves back; wait for their move`,
      };
    }
    const left = phase.takebacksLeft?.[phase.you] ?? 0;
    // Whose move it is in the game, which is the head of the line — not the
    // position being looked at, which may be anywhere in it. Your own move is
    // the last one, or the one before the reply to it: a takeback unmakes the
    // reply too, as the object does — see its `takeBack`.
    const toMove = history.entries[0].fen.split(" ")[1];
    const answered = toMove === phase.you;
    const played = history.entries.length - 1;
    if (played < (answered ? 2 : 1)) {
      return { can: false, why: "You have not moved yet" };
    }
    if (played - (answered ? 2 : 1) < (phase.terms.priorMoves ?? 0)) {
      return {
        can: false,
        why: "The game was taken up from here; these moves came with it",
      };
    }
    if (history.current !== 0) {
      return {
        can: false,
        why: "Go back to the latest position to take a move back",
      };
    }
    if (left <= 0) {
      return { can: false, why: "No takebacks left" };
    }
    return {
      can: true,
      why: answered
        ? `Take back your last move and the reply to it (${left} left)`
        : `Take your last move back (${left} left)`,
    };
  })();

  /*
    And whether the last takeback can be undone: nothing at all — no button —
    unless this player is taking back, which they are from their first
    takeback until their next move. The first is never undone, so that going
    back always costs one: the button is there from it, but greyed, saying
    so — which is the moment it is worth saying. Pressed from the game's
    latest position, as a takeback is, the board showing what it puts back
    onto.
  */
  const undoTakeback: { can: boolean; why: string } | null = (() => {
    const phase = friend.phase;
    if (phase.kind !== "playing" || phase.over !== null || phase.takingBack?.by !== phase.you) {
      return null;
    }
    if (phase.takingBack.count < 2) {
      return { can: false, why: "The first takeback cannot be undone — going back costs at least one" };
    }
    if (history.current !== 0) {
      return { can: false, why: "Go back to the latest position to undo the takeback" };
    }
    /* What the press puts back: the moves the newest line taken back has
       beyond the game — the last takeback's. */
    const line = phase.abandoned[phase.abandoned.length - 1] ?? [];
    const back = line.length - (history.entries.length - 1);
    const more = phase.takingBack.count > 2 ? ` (${phase.takingBack.count - 1} takebacks to undo)` : "";
    return {
      can: true,
      why: `${back === 2 ? "Put back your move and the reply to it" : "Put your move back"}, and have the takeback again${more}`,
    };
  })();

  /*
    The live game's keys, on whichever tab is open, while a game is on: each
    does what its button on the Live tab does, and only when that button
    would — a takeback the game has none left of, or a draw already on the
    table, is a key that does nothing. Not held down: a key that repeats
    would offer a draw thirty times, or take back every move there is. And
    not for a field being typed in, where Backspace and Delete are the
    field's, nor under a dialog.
  */
  const liveKeys = useRef({ friend, takeback, undoTakeback });
  liveKeys.current = { friend, takeback, undoTakeback };
  const liveGameOn = friend.phase.kind === "playing" && friend.phase.over === null;

  /*
    Resign asking, after a first press of either of its buttons or of its
    key: one question, shown on both buttons, and answered by a second press
    of either, or by the key that says yes (Shift+Y). See `askedTwice`. Held in a ref as well as in
    state, so that the key's second press, coming before the first one's
    render, still finds the question asked.
  */
  const [resignAsking, setResignAsking] = useState(false);
  const resignAsked = useRef(false);
  const askResign = useCallback((asking: boolean) => {
    resignAsked.current = asking;
    setResignAsking(asking);
  }, []);
  /* No game, no question: one left standing would be there for the next. */
  if (!liveGameOn && resignAsking) {
    resignAsked.current = false;
    setResignAsking(false);
  }
  /*
    Taken back by anything else done meanwhile: another key — not Shift, Ctrl
    and the rest on their own, which is how Shift+R itself starts — or a press
    of the pointer anywhere but on a Resign button. The buttons take it back
    themselves when the pointer leaves them; this is for the question the key
    asked, with the pointer somewhere else.
  */
  useEffect(() => {
    if (!resignAsking) {
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      const action = actionFor(keys, event);
      if (["Shift", "Control", "Alt", "Meta"].includes(event.key) || action === "resign" || action === "confirmResign") {
        return;
      }
      askResign(false);
    };
    const onPointer = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest(".live-control-resign") !== null) {
        return;
      }
      askResign(false);
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointer, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPointer, true);
    };
  }, [resignAsking, keys, askResign]);
  useEffect(() => {
    if (!liveGameOn) {
      return;
    }
    const listen = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.repeat) {
        return;
      }
      const action = actionFor(keys, event);
      if (action === null || !isLiveAction(action)) {
        return;
      }
      if (document.querySelector("dialog[open]") !== null || keyboardIsOn(event.target)) {
        return;
      }
      const { friend: game, takeback: back, undoTakeback: undo } = liveKeys.current;
      const phase = game.phase;
      if (phase.kind !== "playing" || phase.over !== null) {
        return;
      }
      /* A draw's answers, only while the opponent's offer stands: at any other time the key is nobody's. */
      if (action === "acceptDraw" || action === "declineDraw") {
        if (phase.drawOffered !== null && phase.drawOffered !== phase.you) {
          event.preventDefault();
          game.answerDraw(action === "acceptDraw");
        }
        return;
      }
      event.preventDefault();
      if (action === "resign") {
        /* Asked first, as its buttons are; answered by its own key, not by
           this one again. */
        askResign(true);
      } else if (action === "confirmResign") {
        /* Yes — to a question that was asked, and at no other time. */
        if (resignAsked.current) {
          askResign(false);
          game.resign();
        }
      } else if (action === "offerDraw") {
        if (phase.drawOffered === null) {
          game.offerDraw();
        }
      } else if (action === "takeback") {
        if (phase.terms.takebacks > 0 && back.can) {
          game.takeBack();
        }
      } else if (undo?.can === true) {
        game.undoTakeBack();
      }
    };
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, [liveGameOn, keys, askResign]);

  /*
    The page's own keys: full screen and boards only, on and off. At any time, whatever is on
    the board — it is the way back to the panel without the pointer — but not
    in a field being typed in, nor under a dialog, nor held down.
  */
  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.repeat) {
        return;
      }
      const action = actionFor(keys, event);
      if (action === null || !isViewAction(action)) {
        return;
      }
      if (document.querySelector("dialog[open]") !== null || keyboardIsOn(event.target)) {
        return;
      }
      event.preventDefault();
      if (action === "fullScreen") {
        /* A key is enough for the browser to grant it, as a click is. */
        if (fullScreenAvailable()) {
          toggleFullScreen();
        }
        return;
      }
      /* As `toggleBoardsOnly`, written out: a state setter is the one thing an effect may hold without listing it. */
      setBoardsOnly((was) => {
        setBoardsOnlyMode(!was);
        return !was;
      });
    };
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, [keys]);

  /*
    Which army is at which end of the board as it stands. The names follow the
    board rather than the players, so turning it round moves them with it.
  */
  const nearSide: Color = side === "black" ? "b" : "w";
  const farSide: Color = nearSide === "w" ? "b" : "w";
  /*
    Whether the opponent is on the line, for the dot before "In play": as the
    Live tab's light has it — not known while this end's own line is down,
    since the far end is only ever knowable through it.
  */
  const opponentLight = friend.link.mine ? friend.link.theirs : null;
  const opponentLightSaid =
    opponentLight === null
      ? "Whether your opponent is connected cannot be known while you are not"
      : opponentLight
        ? "Your opponent is connected"
        : "Your opponent is not connected";

  /*
    A finished game remembers itself, once, at the moment it finishes — while
    everything a PGN needs is still to hand.
  */
  const recorded = useRef<string | null>(null);
  useEffect(() => {
    const phase = friend.phase;
    if (
      phase.kind !== "playing" ||
      phase.over === null ||
      recorded.current === phase.gameId
    ) {
      return;
    }
    recorded.current = phase.gameId;
    setPlayed({
      players: {
        white: phase.you === "w" ? friend.name : phase.opponent,
        black: phase.you === "b" ? friend.name : phase.opponent,
        site: window.location.host,
      },
      ending: {
        result: phase.over.result,
        how: describeEnding(phase.over.reason),
      },
      entries: history.entries,
    });
  }, [friend.phase, friend.name, history.entries]);

  /*
    And, finished, it becomes a game read in, as a library game is: a record,
    read and stepped through, and a move of the reader's own on it is theirs —
    a line tried, the game unsaved, to be stashed under a name of their own.
    With moves taken back in it, a game with variations: the line played and
    each line taken back, as the PGN it is written out as has them — so the
    list of lines offers them, Play walks every one of them, and exporting or
    sharing writes them. Not before it is over: while it is being played the
    board stays on the line being played, the one place a move can be made
    from.
  */
  const branched = useRef<string | null>(null);
  useEffect(() => {
    const phase = friend.phase;
    if (
      phase.kind !== "playing" ||
      phase.over === null ||
      branched.current === phase.gameId
    ) {
      return;
    }
    branched.current = phase.gameId;
    const players = {
      white: phase.you === "w" ? friend.name : phase.opponent,
      black: phase.you === "b" ? friend.name : phase.opponent,
    };
    const written = toPgn(history, null, { ...players, site: window.location.host }, {
      result: phase.over.result,
      how: describeEnding(phase.over.reason),
    });
    if (written === null) {
      return;
    }
    const pgn = phase.abandoned.length === 0 ? written : withTakenBack(written, phase.abandoned);
    setRead({ players, result: phase.over.result, lines: gameLines(pgn, history), pgn });
    /* The game as it ended is what was handed over: nothing of the reader's
       on it yet. */
    handed.current = lineOf(history);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per game, when
    // it ends; `withTakenBack` reads the line it is handed and nothing else.
  }, [friend.phase, friend.name, history]);

  /*
    Sitting down at a game turns the board round to the side being played.

    A challenge counts, not only a game under way: somebody who asked to play
    Black is going to play Black, and looking at their own challenge from over
    the White pieces is looking at it from the wrong chair. Where the side is
    still the opponent's to pick there is no chair to take yet, and the board is
    left as it is until somebody answers and the game says which way round it
    goes.

    Where the side is still the opponent's to pick, the board is set to Black by
    convention. Somebody has to be at the bottom of it and there is nothing yet
    to say who; Black is the guess that costs least, since the challenger who
    minded which side they were on would have said so. If the answer turns out
    to be the other way, the game says so on acceptance and the board turns
    then.

    Once per game, and then once more when the game settles what a challenge
    left open: the challenge and the game it becomes are one seat, so the board
    is not spun under a reader who is already at it, but a guess is not allowed
    to outlive the answer to it.
  */
  const seated = useRef<{ seat: string; settled: boolean } | null>(null);
  useEffect(() => {
    const phase = friend.phase;
    if (phase.kind !== "playing" && phase.kind !== "waiting") {
      return;
    }
    const settled = phase.kind === "playing";
    const seatSide = phase.you === OPPONENT_CHOOSES ? "b" : phase.you;
    /*
      By the seat and not by the game. One browser can hold both ends of one
      board — two tabs, two tokens, one game id — and going from one of them to
      the other is sitting down in the opposite chair. Keyed by the game, that
      move was taken for staying where one was, and the board stayed round the
      wrong way while the panel said whose side it was.
    */
    const chair = friend.showingSeat ?? phase.gameId;
    const at = seated.current;
    if (at !== null && at.seat === chair && (at.settled || !settled)) {
      return;
    }
    seated.current = { seat: chair, settled };
    turnBoard(seatSide === "b" ? "black" : "white");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `turnBoard` is
    // made once and never changes; the phase is what this watches.
  }, [friend.phase]);

  // On the document root rather than a wrapper: the frame colour has to reach
  // the whole viewport, and this component only owns part of it.
  useEffect(() => {
    document.documentElement.dataset.theme = settings.board.theme;
    // Read only from inside the dark theme's own block, so publishing it under
    // the light theme is inert rather than something to guard against.
    document.documentElement.style.setProperty(
      "--dark-theme-fg",
      settings.board.darkThemeTextColor,
    );
  }, [settings.board.theme, settings.board.darkThemeTextColor]);

  // A FEN is unparseable for most of the time it takes to type one, so the
  // board keeps showing the last position that did parse rather than blanking.
  const lastValid = useRef(position);
  if (position !== null) {
    lastValid.current = position;
  }
  const shown = position ?? lastValid.current;
  /*
    Whose move it is, as the flowers by the names say it: in a game being
    played, the game's — its last position's — wherever the board is being
    looked at, since that is who is being waited on. Anywhere else, the
    position on the board's.
  */
  const turnNow = steppedBack ? turnOf(history.entries[0].fen) : (shown?.turn() ?? null);
  /*
    Nothing can be played from what is showing: an earlier position of a game
    still going on, or a challenge with no game in it yet. Said with a lock
    before each name, between it and its flower: see `PlayerName`. Not a game
    that is over, which is shown as any game read in is.
  */
  const turnLocked = steppedBack || friend.phase.kind === "waiting";
  /*
    Which of a game's lines is on the board, and the whole way it goes, said
    the same way over a board with names and over one without — in the middle
    of the names' row, and filling the row that stands in for it, up to how the
    line comes out. See `LinePath`.
  */
  /* Each side's moves in it tinted as its men are drawn: White's from the
     palette of whichever end White sits at, Black's from the other's. */
  const moveTints = {
    w: moveTint(settings.attacks.rays.colors[settingsSide("w", side)].king),
    b: moveTint(settings.attacks.rays.colors[settingsSide("b", side)].king),
  };
  /* And the pieces drawn in its moves, each side's in the colour its men are,
     lightened as White's are on the board — lightened for Black too, so a dark
     army's pieces are read on a dark page. */
  const lightened = (hex: string) =>
    `color-mix(in srgb, ${hex}, white ${Math.round(Math.min(Math.max(settings.pieces.tint.lightenWhite, 0), 1) * 100)}%)`;
  const movePieces = {
    w: lightened(settings.attacks.rays.colors[settingsSide("w", side)].king),
    b: lightened(settings.attacks.rays.colors[settingsSide("b", side)].king),
  };
  const branchLabel = (between: boolean) =>
    branch !== null ? (
      <LinePath
        line={branch.line}
        number={branch.number}
        of={branch.of}
        between={between}
        tints={moveTints}
        at={history.entries.length - 1 - history.current}
        marks={{
          check: settings.attacks.checkAndCheckmate.checkColor,
          mate: settings.attacks.checkAndCheckmate.checkmateColor,
        }}
        pieces={movePieces}
        onPick={jumpToPly}
      />
    ) : null;
  /*
    And how the line on a board without names comes out: the file's word for
    it, while the board holds one of the file's lines, and otherwise the
    board's own, for a line the reader has played to a mate or a stalemate.
  */
  const unnamedResult =
    readGame !== null ? readResult : shown === null ? null : resultOnBoard(shown);

  /* Whether there are lines before the one on the board for "Remove lines
     before current" to let go of, and after it for "Remove lines after". */
  const canRemoveLines = !editor && friend.phase.kind !== "playing" && readGame !== null && onLine >= 0;
  const canRemoveBefore = canRemoveLines && onLine > 0;
  const canRemoveAfter = canRemoveLines && readGame !== null && onLine < readGame.lines.length - 1;

  /*
    What the boards do while the editor is open: a piece dragged goes anywhere,
    or off the board; a press on a square with something chosen in the palette
    puts it there, or takes away what is there. The board editor's own rules —
    a king is never taken off or covered, a pawn never stands on the first or
    last rank — are `boardEditor.ts`'s, and a change they forbid is not made.
  */
  const editedFen = shown?.fen() ?? TWO_KINGS;
  const editing =
    !editor
      ? undefined
      : {
          onShift: (from: Square, to: Square | null) => editTo(shift(editedFen, from, to), to),
          onPlace: (square: Square) => {
            if (tool !== null) {
              editTo(place(editedFen, square, tool === "erase" ? null : tool));
            }
          },
          placing: tool !== null,
          onLetGo: () => setTool(null),
        };

  /* Undo and Redo from the keyboard as well, by the keys every editor uses for
     them — except where a field has the keyboard, which has its own. */
  useEffect(() => {
    if (!editor) {
      return;
    }
    const keys = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) {
        return;
      }
      if (keyboardIsOn(event.target) || document.querySelector("dialog[open]") !== null) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) {
        event.preventDefault();
        undoEdit();
      } else if (key === "y" || (key === "z" && event.shiftKey)) {
        event.preventDefault();
        redoEdit();
      }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });

  /* The editor closes when a game arrives on the board — read in, taken from
     the library or the stash, or begun with a friend: what is on the board is
     no longer a position being set up. */
  useEffect(() => {
    if (editor && (history.entries.length > 1 || friend.phase.kind === "playing" || friend.phase.kind === "waiting")) {
      setEditor(false);
      setTool(null);
    }
  }, [editor, history, friend.phase.kind]);

  /* A question about a promotion goes with the position it was asked in: the
     board moving on — a step, a game arriving — takes it away for good. */
  useEffect(() => {
    if (promoting !== null && shown?.fen() !== promoting.fen) {
      setPromoting(null);
    }
  }, [shown, promoting]);

  /** Moves come back from the board as squares; the position that follows is
   *  a new FEN, so editing by hand and playing by hand feed the same state. */
  function handleMove(from: Square, to: Square, dragged = false, promotion?: PromotionPiece, board = 0) {
    if (shown === null) {
      return;
    }
    /*
      A pawn reaching the last rank waits to be told what it becomes. The move
      is played once that is answered — and flown, dragged or not: while the
      question was open the pawn went back to its square, and it is from there
      that the reader sees it go.
    */
    if (promotion === undefined && isPromotion(shown, from, to)) {
      setPromoting({ from, to, color: shown.turn(), fen: shown.fen(), board });
      return;
    }
    /*
      Noted for the flight below, which skips a move the hand has already made:
      a dragged piece crossed the board under the pointer and is put down where
      it was let go, so playing the journey again would be showing it twice.
    */
    if (dragged) {
      draggedTo.current = to;
    }
    const next = applyMove(shown, from, to, promotion);
    if (next === null) {
      return;
    }
    /*
      In a game with somebody else the move is offered, not made. It reaches the
      board when the object says it happened — which is the same moment the
      opponent hears about it, and the only account either of them acts on.

      Not once it is over: a game that has ended is a record, as a library
      game is, and a move made on it is the reader's own — trying another way
      it could have gone — played here as on any game read in. See `branched`.
    */
    if (friend.phase.kind === "playing" && friend.phase.over === null) {
      // Only from the position the game is actually at: a move worked out from
      // an earlier one would be sent for a ply that has already been played.
      // And only while there is a line to send it down — a move handed to a
      // dead socket goes nowhere and is undone by the next thing the object
      // says, which looks to the player like the board eating their move.
      if (history.current !== 0 || !friend.link.mine) {
        return;
      }
      friend.move(history.entries.length - 1, next.san);
      return;
    }
    /*
      A move of the reader's own leaves a game read in behind, whatever move it
      is: the board is theirs from here, without the game's names, its lines or
      its result. Even a move the file has too, and even one that goes on to
      finish one of its lines — the game's names coming back at a mate the
      reader played by hand said the board was that game again, when it was the
      reader's own line all along.
    */
    if (treeMode && playInTree(next.fen, next.san)) {
      return;
    }
    setRead(null);
    playPosition(next.fen, next.san);
  }

  /**
   * A move played in the Lab's branched mode, into the tree the board holds:
   * the game read in, or — where the board holds none — the line on it, from
   * its first position to its last, which becomes the tree's main line.
   *
   * A move the tree already makes from here is followed rather than added: on
   * along the line the board is on, if that is the way it goes, and otherwise
   * along the first line that does. Any other is a new branch, put after the
   * ones already leaving this position, and the board is taken onto it. Either
   * way the game stays one game: its names, where it has them, stay over the
   * board, and the whole tree is what exporting it writes.
   *
   * False where the board is somewhere the tree does not go, which it should
   * never be, and the move is then played as it would be out of the mode.
   */
  /**
   * A tree of moves written out as a game: a game read in keeps the tags it
   * came with, and its result; a tree begun here has its tags written from its
   * main line, as a line of its own would be exported, and the result they say.
   */
  function gameOfTree(
    tree: MoveTree,
    lines: TreeLine[],
    from: { pgn: string; result: string | null } | null
  ): { pgn: string; result: string | null } {
    const tags =
      from === null
        ? (toPgn({ entries: lines[0].entries, current: 0 }, stashName, null, null) ?? "")
            .split("\n")
            .filter((row) => row.startsWith("["))
            .join("\n")
        : (from.pgn.match(/\[\s*\w+\s+"(?:[^"\\]|\\.)*"\s*\]/g) ?? []).join("\n");
    const said = /\[\s*Result\s+"([^"]*)"\s*\]/.exec(tags)?.[1] ?? "*";
    return {
      pgn: `${tags}\n\n${writeMovetext(tree)} ${said}\n`,
      result: from === null ? (said === "*" ? null : said) : from.result,
    };
  }

  /**
   * Lets go of every line played before the one on the board — in the order
   * the lines are played, the order Play walks them — and keeps that line and
   * every line after it, each as the game had it. The line on the board is
   * the game's main line after it, and the board stays where it stands.
   */
  function removeLinesBefore() {
    if (readGame === null || onLine <= 0 || friend.phase.kind === "playing") {
      return;
    }
    removeLines((tree) => withoutLinesBefore(tree, readGame.lines, onLine));
  }

  /**
   * And the other way: lets go of every line played after the one on the
   * board, and keeps that line and every line before it. The line on the
   * board is the game's last after it, and the board stays where it stands.
   */
  function removeLinesAfter() {
    if (readGame === null || onLine < 0 || onLine >= readGame.lines.length - 1 || friend.phase.kind === "playing") {
      return;
    }
    removeLines((tree) => withoutLinesAfter(tree, readGame.lines, onLine));
  }

  /** The game read in, cut by `cut`, put back on the board as a game changed here. */
  function removeLines(cut: (tree: MoveTree) => void) {
    if (readGame === null) {
      return;
    }
    const tree = readTree(readGame.pgn);
    if (tree === null) {
      return;
    }
    cut(tree);
    const lines = linesOf(tree);
    const { pgn, result } = gameOfTree(tree, lines, readGame.recorded === true ? null : readGame);
    setPlaying(false);
    setRead({ ...readGame, lines, pgn, result, changed: true });
  }

  function playInTree(fen: string, move: string): boolean {
    const depth = history.entries.length - 1 - history.current;
    const path = here.moves.slice(0, depth);
    const tree: MoveTree | null = readGame !== null ? readTree(readGame.pgn) : lineTree(history.entries);
    const played = tree === null ? null : playInto(tree, path, move, fen);
    if (tree === null || played === null) {
      return false;
    }
    const lines = linesOf(tree);
    const wanted = [...path, move];
    const staying = onLine >= 0 && here.moves[depth] === move;
    const index = staying
      ? onLine
      : lines.findIndex((line) => wanted.every((step, at) => line.moves[at] === step));
    if (index < 0) {
      return false;
    }
    const recorded = readGame === null || readGame.recorded === true;
    const { pgn, result } = gameOfTree(tree, lines, recorded ? null : readGame);
    setRead({
      players: readGame?.players ?? { white: UNNAMED.white, black: UNNAMED.black },
      result,
      lines,
      pgn,
      recorded,
      changed: readGame?.changed === true || played.grown,
    });
    const line = lines[index];
    setHistory({ entries: line.entries, current: line.moves.length - wanted.length });
    showPosition(fen);
    return true;
  }

  /*
    Who may move on the boards, and when none may — said once, for both
    boards, which take moves by the same rules.

    Stepping back through a game is reading it. Playing on from an earlier
    position would be starting a different game, and the one being played is
    not this browser's to fork.

    A challenge is frozen outright: there is no game to move in until somebody
    answers it, and a board that took moves would be offering to play against
    nobody. Stepping away is what hands the position back to the reader.
  */
  const going = friend.phase.kind === "playing" && friend.phase.over === null;
  const playable = going && friend.phase.kind === "playing" ? friend.phase.you : null;
  /* A game that is over is neither: anybody may move on it, as on any game
     read in. */
  const frozen =
    friend.phase.kind === "waiting" ||
    (going && (history.current !== 0 || !friend.link.mine));

  /*
    What the game on the board is called, over it all in the page's header,
    and whether it holds anything unsaved — the asterisk after it, which is
    the same answer the question about stashing it gets: see `unsaved`.

    A game with a friend goes by its two players, and is never unsaved while
    it is being played: the game itself keeps it. Over, it is a record, and
    unsaved as a library game is, once a move of the reader's own is on it. A board with moves of the reader's own on it that
    nothing names is Untitled; one that is a position and nothing else, set
    up or typed in, has no title at all.
  */
  /*
    The page's regions, where they are computed rather than left to the
    stylesheet — which they are unless the address asks for `?layout=css`:
    see `usePageLayout`.
  */
  const menBars = editor ? 1 : (settings.pieces.showCaptured ? 1 : 0) + (settings.pieces.showAvailable ? 1 : 0);
  /* The least room the panel's tabs need, as measured: see `usePanelLeast`. */
  const [panelMeasured, setPanelMeasured] = useState<PanelMeasuredPx | null>(null);
  /*
    Moved on when a tab arrives that was not there to be measured: the GIF
    tab's code, fetched apart from the page, which until then is a line
    saying it is loading. Once, soon after the page opens, and before it is
    likely to have been looked at.
  */
  const [tabsArrived, setTabsArrived] = useState(0);
  useEffect(() => {
    let live = true;
    void loadGifPanel()
      .then(() => {
        if (live) {
          setTabsArrived((count) => count + 1);
        }
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  /* A bar's width in ems of its own text: see `Metrics.bar`. The editor's
     palette a little wider than the men in a bar, these being taken hold of
     rather than counted. */
  const barEms = editor ? 2.3 : DEFAULT_METRICS.bar;
  const { laid, rooms: panelRooms, least: panelLeast } = usePageLayout(
    layoutMode,
    scrolling,
    twoBoard ? 2 : 1,
    menBars,
    { bar: barEms, params },
    panelMeasured,
    !boardsOnly
  );
  const { tabbed, drawn } = usePanelLeast(panelRooms, tabsArrived, (measured) =>
    setPanelMeasured((was) =>
      was !== null && was.table === measured.table && JSON.stringify(was.checks) === JSON.stringify(measured.checks) ? was : measured
    )
  );
  /* Whether a tab is drawn to be measured, in a pass that measures it: not every pass draws every tab — see `TALL_SHARE`. */
  const drawnToMeasure = (id: PanelTab) => drawn(`panel-${id}`);
  /* A tab drawn only to be measured, in that pass: out of the flow, unseen, and out of reach. */
  const measuredOnly = (id: PanelTab) =>
    drawnToMeasure(id) && tab !== id ? { className: " tab-panel-measure", inert: true, "aria-hidden": true as const } : { className: "" };
  const px = (value: number) => `${value}px`;
  const laidVars: Record<string, string> =
    laid === null
      ? {}
      : {
          "--lay-height": px(laid.height),
          "--lay-width": px(laid.width),
          "--lay-header-x": px(laid.header.x),
          "--lay-header-y": px(laid.header.y),
          "--lay-header-w": px(laid.header.w),
          "--lay-header-h": px(laid.header.h),
          "--lay-group-x": px(laid.group.x),
          "--lay-group-y": px(laid.group.y),
          "--lay-group-w": px(laid.group.w),
          "--lay-group-h": px(laid.group.h),
          "--lay-top-h": px(laid.top.h),
          "--lay-bottom-h": px(laid.bottom.h),
          /* The rows over and under the boards, at the panel's own size of text: see `Layout.rowEm`. */
          "--lay-row-em": px(laid.rowEm),
          /* The panel's text against the page's: see `--set-scale` in the stylesheet. */
          "--lay-settings-scale": String(laid.settingsEm / laid.em),
          /* And that size itself, for the header's text: see `--header-rem` in the stylesheet. */
          "--lay-settings-em": px(laid.settingsEm),
          /* And the panel's own, set smaller than that where it has to be to fit: see `Layout.panelScale`. */
          "--lay-panel-scale": String((laid.settingsEm * laid.panelScale) / laid.em),
          "--lay-side": px(laid.boards[0].w),
          /* A bar of men, to the boards' scale: its text, and its width in that. See `Metrics.barEmPerBoard`. */
          "--lay-bar-em": px(laid.barEm),
          "--men-bar-width": px(barEms * laid.barEm),
          /* The boards alone, without the bars: in a row, as far as the last one's right edge; in a column, one board's width. */
          "--lay-boards-w": px(Math.max(...laid.boards.map((board) => board.x + board.w)) - laid.group.x),
          "--lay-boards-h": px(laid.bottom.y - laid.boards[0].y),
          "--lay-panel-x": px(laid.panel.x),
          "--lay-panel-y": px(laid.panel.y),
          "--lay-panel-w": px(laid.panel.w),
          "--lay-panel-h": px(laid.panel.h),
          /* Every gap the layout left, by name: `pageTop` as `--lay-gap-page-top`, and so on. See `Gaps`. */
          ...Object.fromEntries(
            Object.entries(laid.gaps).map(([name, size]) => [`--lay-gap-${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`, px(size)])
          ),
        };

  const isUnsaved =
    friend.phase.kind === "waiting" || (friend.phase.kind === "playing" && friend.phase.over === null) ? false : unsaved();
  /* A game being played says which one, by its number as it is read out — the
     one the other player was given, and the one the Live tab's list goes by —
     two spaces after the names, so it reads as said about them rather than
     part of the second. Spaces that do not break, which the page would
     otherwise fold into one. */
  const boardTitle =
    named !== null && (friend.phase.kind === "playing" || friend.phase.kind === "waiting")
      ? `${named.names.w} \u2013 ${named.names.b}\u00a0\u00a0(${spellGameId(friend.phase.gameId)})`
      : (title ?? (isUnsaved ? "Untitled" : null));

  return (
    <main
      className={[
        "app",
        atAGame ? "app-playing" : "",
        /* The rows over and under a board without names: see `.app-near-row`. */
        !atAGame ? "app-near-row" : "",
        /* Two boards take the width the panel had, so the panel goes under
           them and the page grows a scroller. The shape of the page is
           decided here, in one class, rather than in each part of it. */
        twoBoard ? "app-two-up" : "",
        /* Nothing but the boards: the panel hidden, though kept — its tabs,
           what is typed in them and where they were scrolled to, all there
           when it is back. See `boardsOnly.ts`. */
        boardsOnly ? "app-boards-only" : "",
        /* Whatever moves by itself holds still while frames are being made:
           see `.app-exporting`. */
        exporting ? "app-exporting" : "",
        /* The regions computed and placed: see `usePageLayout`. */
        laid !== null ? `app-computed app-flow-${laid.flow} app-panel-${laid.panelPlace}` : "",
        /* Or it fits the window, and nothing in it may lengthen the page: see `.app-fits`. */
        laid !== null && !laid.scrolls ? "app-fits" : "",
      ]
        .filter((name) => name !== "")
        .join(" ")}
      style={
        {
          /* How many bars of men stand beside the board. Published here, at
             the top, because two things need it: the board pane and the
             names inside it, for the width the bars take, and the page
             itself, for how wide it can usefully be — see `.app`. The
             editor's palette stands in for the bars, one bar wide, whichever
             of them are up — and a bar a little wider than the men in it,
             these being taken hold of rather than counted. */
          "--men-bars": String(menBars),
          ...(editor ? { "--men-bar-width": "2.3rem" } : {}),
          ...laidVars,
        } as CSSProperties
      }
    >
      {/* Each computed region outlined and named, in the layout's debug mode:
          what was computed, to be seen apart from what is laid out in it. */}
      {laid !== null && layoutMode === "debug" && (
        <div className="layout-debug" aria-hidden="true">
          {regionsOf(laid).map(({ name, box }) => (
            <div key={name} style={{ left: px(box.x), top: px(box.y), width: px(box.w), height: px(box.h) }}>
              <span>{name}</span>
            </div>
          ))}
        </div>
      )}
      {/* Where too little of the panel would show above the window's foot, or
          before its right edge, to be of use: that much left blank, and an
          arrow on it to say where the tabs are — and, taken hold of, to
          scroll to them. */}
      {laid !== null && laid.stub !== null && (
        <button
          type="button"
          className={`layout-stub${laid.scrollAxis === "across" ? " layout-stub-across" : ""}`}
          style={{ left: px(laid.stub.x), top: px(laid.stub.y), width: px(laid.stub.w), height: px(laid.stub.h) }}
          title={laid.scrollAxis === "across" ? "The tabs are to the right" : "The tabs are below"}
          aria-label={laid.scrollAxis === "across" ? "Scroll across to the tabs" : "Scroll down to the tabs"}
          onClick={() =>
            window.scrollTo({
              ...(laid.scrollAxis === "across" ? { left: document.documentElement.scrollWidth } : { top: document.documentElement.scrollHeight }),
              behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
            })
          }
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={laid.scrollAxis === "across" ? "M9 5l7 7-7 7" : "M5 9l7 7 7-7"} />
          </svg>
        </button>
      )}
      <header className="app-header">
        <h1>
          {/* The app's own queen, in the title's own colour. Hidden from a
              screen reader: it is livery rather than a word, and read out it
              would make the page announce itself as "black chess queen Chess
              Visualizer". */}
          <PieceGlyph set={glyphs} type="q" color="b" side="me" className="title-piece" />
          Chess Visualizer
        </h1>
        {/* The game on the board, by name, and an asterisk while it holds
            anything unsaved: see `boardTitle`. */}
        {boardTitle !== null && (
          <p className="header-game" title={boardTitle}>
            <span className="header-game-name">{boardTitle}</span>
            {isUnsaved && (
              <span
                className="header-game-unsaved"
                title="Unsaved: this game holds moves or lines that are not stashed, and would be lost if another game took its place. Stash game, or Stash game as …, keeps them."
              >
                *
              </span>
            )}
          </p>
        )}
        {/* New tabs throughout: the stash and the game on the board are held
            in memory alone, and navigating away would take them with it. */}
        {/* Full screen, on and off, before boards only: the page asking for
            the screen, where the browser lets it — see `fullScreen.ts`. */}
        {fullScreenAvailable() && (
          <button
            type="button"
            role="switch"
            aria-checked={fullScreen}
            className="header-link full-screen-toggle"
            title={`The page on the whole screen, with no browser round it — Esc gives it back too (${describeCombo(keys.fullScreen)})`}
            aria-keyshortcuts={ariaCombo(keys.fullScreen)}
            onClick={toggleFullScreen}
          >
            <span className="header-switch" aria-hidden="true" />
            Full screen
          </button>
        )}
        {/* Boards only, on and off: by the links, as a thing about the page
            rather than the game; and by its key, which is the way back to the
            panel without the pointer. */}
        <button
          type="button"
          role="switch"
          aria-checked={boardsOnly}
          className="header-link boards-only-toggle"
          title={`Nothing but the boards — the panel hidden, the boards as large as the window lets them be (${describeCombo(keys.boardsOnly)})`}
          aria-keyshortcuts={ariaCombo(keys.boardsOnly)}
          onClick={toggleBoardsOnly}
        >
          <span className="header-switch" aria-hidden="true" />
          Boards only
        </button>
        <a
          className="header-link sponsor-link"
          href="https://github.com/sponsors/ivan-veselovsky"
          target="_blank"
          rel="noreferrer"
        >
          <SponsorIcon />
          Sponsor this project
        </a>
        <a
          className="header-link source-link"
          href="https://github.com/ivan-veselovsky/chess-visualizer/"
          target="_blank"
          rel="noreferrer"
        >
          <GitHubIcon />
          Source on GitHub
        </a>
      </header>

      <div className="app-body">
        {/* Left: the board and the bars of men beside it, as tall as the
            window allows. How many bars are up is published on the page
            itself, above: see `--men-bars`. */}
        <section className="board-pane" inert={exporting}>
          {shown !== null && (
            <div className="board-and-players">
              {/*
                Where the board stands, for a board that is nobody's game — one
                of the reader's own, or a game whose file names nobody: which
                of its lines is up, how that comes out, and how far along it
                the board is.

                Over the board and in the same places along the row as they are
                in a game, so the reader looks in one place for each either
                way. Always there on a board without names, empty or not, so
                that the board does not change size at the first move; see
                `.board-counter`.
              */}
              {!atAGame && (
                <p className={`player-name board-counter${branch !== null && !editor ? " board-counter-line" : ""}${editor ? " board-editor-counter" : ""}`}>
                  {editor ? (
                    /*
                      In the editor, the row is the editor's, end to end: the
                      far side's flower at the far end of the board's edge, as
                      a name's is in a game — the near side's is under the
                      board — and which way round the board is, by it; whether
                      a game could reach the position, in the middle; and the
                      way out of the editor on the far side, as the button
                      after the FEN field is: here only for a position a game
                      could reach, since leaving on any other puts the starting
                      position back and throws the work away. The position
                      being built has no line, result or count to show.
                    */
                    <span className="player-result board-editor-row">
                      <span className="board-editor-far">
                        <EditorTurn color={farSide} turn={turnOf(editedFen)} onTurn={() => editTo(withTurn(editedFen))} />
                        <ToggleField
                          id="editor-flip-board"
                          label="Black at bottom"
                          checked={side === "black"}
                          onChange={(flipped) => turnBoard(flipped ? "black" : "white")}
                        />
                      </span>
                      <EditorSignal problems={boardEditorProblems(editedFen)} warnings={boardEditorWarnings(editedFen)} />
                      <button
                        type="button"
                        className="reset-button board-editor-done"
                        disabled={boardEditorProblems(editedFen).length > 0}
                        title={
                          boardEditorProblems(editedFen).length > 0
                            ? "No game could reach this position yet: see the red cross."
                            : "Finish setting up, and start from this position"
                        }
                        onClick={closeEditor}
                      >
                        Done editing
                      </button>
                    </span>
                  ) : (
                    <>
                      {/* Where a name would be, as there is none: the far
                          side's flower, as a name has, so whose move it is
                          shows on any board; then which line of the game is
                          up, from where the first file begins, and as far
                          along the row as how it comes out. */}
                      <span className="player-who">
                        <Flower color={farSide} open={shown?.turn() === farSide} turn={shown?.turn() ?? null} />
                        {branchLabel(false)}
                      </span>
                      <span className="player-result">
                        {unnamedResult !== null && <span className="player-score">{scoreOf(unnamedResult)}</span>}
                      </span>
                      <span className="player-position">{counted}</span>
                    </>
                  )}
                </p>
              )}
              {/* Whoever is at the far end of the board as it now stands. */}
              {atAGame && (
                <PlayerName
                  name={named?.names[farSide] ?? ""}
                  color={farSide}
                  mine={named?.mine === farSide}
                  toMove={atAGame && turnNow === farSide}
                  turn={atAGame ? turnNow : null}
                  locked={atAGame && turnLocked}
                  lined={named !== null && friend.phase.kind !== "waiting" && branch !== null}
                  result={
                    named === null ? null : friend.phase.kind === "playing" && friend.phase.over === null ? (
                      /*
                        A game with a friend being played: its moves as any
                        game's are, from the name on, and by the counter that
                        it is still going on. Over, it is shown as a game read
                        in is, below.
                      */
                      <>
                        {branchLabel(false)}
                        {branch !== null && (
                          <span className="branch-sep" aria-hidden="true">
                            ·
                          </span>
                        )}
                        <span className="player-in-play">
                          <span
                            className={`player-live${opponentLight === null ? " player-live-unknown" : opponentLight ? "" : " player-live-down"}`}
                            role="img"
                            title={opponentLightSaid}
                            aria-label={opponentLightSaid}
                          />
                          In play
                        </span>
                      </>
                    ) : (
                      /*
                        A game read in — or a game with a friend that is over,
                        which is one now: see `branched`: the line on the
                        board, from the name on, and how it comes out, by the
                        counter. In the row of
                        names rather than on a row of its own: a line over the
                        names was taken from the height of the board.
                      */
                      <>
                        {branchLabel(false)}
                        {branch !== null && readResult !== null && (
                          <span className="branch-sep" aria-hidden="true">
                            ·
                          </span>
                        )}
                        {readResult !== null && (
                          <span className="player-score">{scoreOf(readResult)}</span>
                        )}
                      </>
                    )
                  }
                  position={named === null ? null : counted}
                />
              )}
              <div className="board-with-bars">
                {/* The boards, which in two board mode are two. Held in a box
                    of their own so the air between them is theirs and not the
                    thinner gap the bars stand off by. */}
                <div className="boards">
                <Board
                position={shown}
                colors={settings.board.squares}
              hedge={settings.board.hedging}
                pieceTint={settings.pieces.tint}
                glyphs={glyphs}
                attacks={settings.attacks}
                fadeTimeMs={fitted(settings.pieces.fadeTimeMs)}
                steadyFadeMs={steady(settings.pieces.fadeTimeMs)}
                onMove={handleMove}
                flight={flight}
                onFlightLanded={land}
                showing={during?.board ?? null}
                flying={during?.flying ?? []}
                grid={settings.board.grid}
                playable={playable}
                frozen={frozen}
                onPickUp={() => setInHand("left")}
                pickedUpElsewhere={inHand === "right"}
                editing={editing}
                lastMove={lastMove}
                lastMoveMark={settings.board.lastMove}
                orientation={side}
              />
                {/*
                  And the same position again, drawn from another preset: the
                  classic board, drawn on the left of the main one — see
                  `.app-two-up .boards`.

                  Everything about the picture is the other preset's; everything
                  about the position is this one's, down to the move in the air,
                  so the two boards are one board seen twice rather than two
                  boards that agree. It faces the same way for the same reason:
                  which way round the board is turned is where the reader is
                  sitting, and they are sitting in one place.

                  Moves are played on it as on the main one, by the same rules —
                  a piece is dragged or clicked on either board, since the
                  reader's eye may be on either. What a board holds while a
                  move is being made is its own: the piece picked up, and where
                  it may go, show on that board alone — and picking one up on
                  either board lets go of one picked out on the other, since the
                  reader has one hand. A piece dragged off
                  one board goes back to it rather than onto the other, the
                  pointer being that board's until it is let go. The move, once
                  made, is the game's, and both boards play it.

                  No `onFlightLanded`: the main board reports the landing, and
                  two boards reporting one landing would say it twice.
                */}
                {twoBoard && (
                  <Board
                    position={shown}
                    colors={rightSettings.board.squares}
                    hedge={rightSettings.board.hedging}
                    pieceTint={rightSettings.pieces.tint}
                    glyphs={rightGlyphs}
                    attacks={rightSettings.attacks}
                    fadeTimeMs={fitted(rightSettings.pieces.fadeTimeMs)}
                    steadyFadeMs={steady(rightSettings.pieces.fadeTimeMs)}
                    flight={flight}
                    showing={during?.board ?? null}
                    flying={during?.flying ?? []}
                    grid={rightSettings.board.grid}
                    onMove={(from, to, dragged) => handleMove(from, to, dragged, undefined, 1)}
                    playable={playable}
                    frozen={frozen}
                    onPickUp={() => setInHand("right")}
                    pickedUpElsewhere={inHand === "left"}
                    editing={editing}
                    lastMove={lastMove}
                    lastMoveMark={rightSettings.board.lastMove}
                    orientation={side}
                  />
                )}
                </div>
                {/* The editor's palette, in the bars' place while it is open. */}
                {editor && (
                  <BoardEditorPalette
                    orientation={side}
                    tool={tool}
                    onTool={setTool}
                    onDrop={(chosen, square) =>
                      editTo(place(editedFen, square, chosen === "erase" ? null : chosen))
                    }
                    onClear={() => editTo(TWO_KINGS)}
                    onUndo={editorPast.length > 0 ? undoEdit : null}
                    onRedo={editorFuture.length > 0 ? redoEdit : null}
                    onFlip={() => editTo(flipped(editedFen))}
                    style={pieceVars(settings.pieces.tint, settings.attacks)}
                    glyphs={glyphs}
                  />
                )}
                {!editor && settings.pieces.showCaptured && (
                  <CapturedBar
                    captures={captures}
                    orientation={side}
                    pieceTint={settings.pieces.tint}
                    glyphs={glyphs}
                    attacks={settings.attacks}
                  />
                )}
                {/* And the men still standing, immediately outside the men who
                    are not — so the board, what it has lost, and what it has
                    left read outwards in that order. */}
                {!editor && settings.pieces.showAvailable && (
                  <AvailableBar
                    position={shown}
                    orientation={side}
                    pieceTint={settings.pieces.tint}
                    glyphs={glyphs}
                    attacks={settings.attacks}
                  />
                )}
              </div>
              {/* On a board without names, the near side's flower, under the
                  board where a name would be: see the row over it. In the
                  editor, one that is pressed to give the move away. */}
              {!atAGame && (
                <p className={`player-name board-near${editor ? " board-editor-near" : ""}`}>
                  <span className="player-who">
                    {editor ? (
                      <EditorTurn color={nearSide} turn={turnOf(editedFen)} onTurn={() => editTo(withTurn(editedFen))} />
                    ) : (
                      <Flower color={nearSide} open={shown?.turn() === nearSide} turn={shown?.turn() ?? null} />
                    )}
                  </span>
                </p>
              )}
              {/* And whoever is at this end. */}
              {atAGame && (
                <PlayerName
                  name={named?.names[nearSide] ?? ""}
                  color={nearSide}
                  mine={named?.mine === nearSide}
                  /* The live game's controls, after the name at this end
                     whoever it is: the row under the boards is where they
                     are always to be found. See `LiveControls`. */
                  controls={
                    friend.phase.kind === "playing" && friend.phase.over === null ? (
                      <LiveControls
                        phase={friend.phase}
                        keys={keys}
                        takeback={takeback}
                        undoTakeback={undoTakeback}
                        onTakeBack={friend.takeBack}
                        onUndoTakeBack={friend.undoTakeBack}
                        onOfferDraw={friend.offerDraw}
                        onAnswerDraw={friend.answerDraw}
                        onResign={friend.resign}
                        resignAsking={resignAsking}
                        onResignAsking={askResign}
                      />
                    ) : boardsOnly && friend.phase.kind === "playing" && friend.notice?.from === "opponent" ? (
                      /* And once it is over, what the opponent did to end
                         it — "Alice has resigned." — where the controls
                         were, with no panel to say it in. In the title's
                         colour, as the Live tab says it; let go of by a
                         click, as there. */
                      <span className="player-controls">
                        <span
                          className="live-question-text from-opponent player-news"
                          role="status"
                          onClick={friend.dismissNotice}
                        >
                          {friend.notice.text}
                        </span>
                      </span>
                    ) : null
                  }
                  toMove={atAGame && turnNow === nearSide}
                  turn={atAGame ? turnNow : null}
                  locked={atAGame && turnLocked}
                />
              )}
            </div>
          )}
        </section>

        {/* Right: everything else, stacked, in the order it is reached for. */}
        <div className="side-column">
          {/* Strip and panel are one thing, so they are wrapped as one: as
              separate children of the column the flex gap would put a space
              between the selected tab and what it opens. */}
          <div
            className="tabbed"
            ref={tabbed}
            /* What the tabs were measured to need, for whoever checks that
               they were given it: see `usePanelLeast`. */
            data-least-below={panelLeast?.below}
            data-least-right={panelLeast === null ? undefined : (panelLeast.right ?? "none")}
            /* And how the panels the layout chose were measured this session: see `MOST_CHECKS`. */
            data-checks={JSON.stringify(checkStats)}
            /* And what the layout made of it: the share of its size the
               panel's text is set at, and whether the tabs scroll at that. */
            data-panel-scale={laid?.panelScale}
            data-panel-scrolls={laid === null ? undefined : String(laid.panelScrolls)}
          >
          {/*
            One column, six tabs. The panel was a single column of everything
            at once, which made the setting being looked for a question of how
            far down it was, and pushed the game's own controls off the screen
            whenever the settings were open.
          */}
          <TabBar
            tabs={TABS}
            active={tab}
            label="Game and settings"
            onSelect={setTab}
            inert={exporting}
          />

          {/*
            Hidden rather than unmounted: this panel holds half-typed FENs and a
            move list scrolled to where the reader left it, and a glance at the
            settings should not throw either away.
          */}
          <div
            {...measuredOnly("game")}
            className={`tab-panel tab-panel-flush${measuredOnly("game").className}`}
            role="tabpanel"
            id="panel-game"
            aria-labelledby="tab-game"
            hidden={tab !== "game" && !drawnToMeasure("game")}
          >
            {/* Which way round the board is, and the way back to the start: the
                two that set a board up rather than move through one. */}
            <div className="board-controls">
              <ToggleField
                id="flip-board"
                label="Black at bottom"
                checked={side === "black"}
                onChange={(flipped) => turnBoard(flipped ? "black" : "white")}
              />
              <button
                type="button"
                className="reset-button controls-end"
                disabled={editor}
                onClick={() => setPosition(DEFAULT_POSITION)}
              >
                Reset to initial position
              </button>
            </div>

            <SectionRule name="Moves and position" />

            {/* Stepping through the line, letting it play itself, and jumping
                anywhere in it — a row apiece, in that order: the two ways of
                going one position at a time stand together, and the list of
                every position stands under both. */}
            <div className="move-nav">
              <div className="board-controls step-buttons">
                <button
                  type="button"
                  className="reset-button step-button step-button-end"
                  title={`First position (${describeCombo(keys.first)})`}
                  aria-label="First position"
                  aria-keyshortcuts={ariaCombo(keys.first)}
                  disabled={!canGoFirst}
                  onClick={() => stepHistory("first")}
                >
                  <StepIcon direction="first" />
                </button>
                <button
                  type="button"
                  className="reset-button step-button"
                  aria-label="Previous position"
                  aria-keyshortcuts={ariaCombo(keys.previous)}
                  disabled={!canGoPrevious(history)}
                  title={`Previous position (${describeCombo(keys.previous)})`}
                  onClick={() => stepHistory("previous")}
                >
                  <StepIcon direction="previous" />
                </button>
                <button
                  type="button"
                  className="reset-button step-button"
                  title={`Next position (${describeCombo(keys.next)})`}
                  aria-label="Next position"
                  aria-keyshortcuts={ariaCombo(keys.next)}
                  disabled={!canGoNext(history)}
                  onClick={() => stepHistory("next")}
                >
                  <StepIcon direction="next" />
                </button>
                <button
                  type="button"
                  className="reset-button step-button step-button-end"
                  title={`Last position (${describeCombo(keys.last)})`}
                  aria-label="Last position"
                  aria-keyshortcuts={ariaCombo(keys.last)}
                  disabled={!canGoLast}
                  onClick={() => stepHistory("last")}
                >
                  <StepIcon direction="last" />
                </button>
                {/* The keys the four buttons answer to, and the two that walk
                    every line, which have no button of their own. */}
                <InfoButton label="Keys for stepping through a game">
                  <dl className="info-keys">
                    <dt>
                      {describeCombo(keys.previous)} / {describeCombo(keys.next)}
                    </dt>
                    <dd>The previous or the next position, along the line on the board.</dd>
                    <dt>
                      {describeCombo(keys.first)} / {describeCombo(keys.last)}
                    </dt>
                    <dd>The first position, or the last — of the first line and of the last, in a game with variations.</dd>
                    <dt>
                      {describeCombo(keys.tourBack)} / {describeCombo(keys.tourForward)}
                    </dt>
                    <dd>
                      Every line of a game with variations, a move at a time, as Play walks them: on to the end of a
                      line, back to where the next one leaves it, and on along that.
                    </dd>
                    <dt>{describeCombo(keys.play)}</dt>
                    <dd>Play, or stop.</dd>
                  </dl>
                  The keys work whichever tab is open, as long as no field has the keyboard. Any of them can be
                  changed on the Keys tab.
                </InfoButton>
              </div>
              <div className="board-controls play-row">
                <button
                  type="button"
                  className="reset-button play-button"
                  title={
                    playing
                      ? `Hold the game where it stands (${describeCombo(keys.play)})`
                      : `Play the game through, a position at a time — from wherever it stands (${describeCombo(keys.play)})`
                  }
                  aria-pressed={playing}
                  aria-keyshortcuts={ariaCombo(keys.play)}
                  /* Nothing ahead of it is nothing to play: at the last
                     position the button has no work to do, and saying so is
                     better than starting the game again from the top under a
                     word that promises to carry on. */
                  /* Whatever the navigation can do, this can do: playing a
                     game through is the same walk taken at a pace, and while a
                     game with somebody else is on it is reading rather than
                     playing — which is exactly what stepping through it is. */
                  disabled={(!playing && still.length === 0) || editor}
                  onClick={playOrStop}
                >
                  <PlayIcon playing={playing} />
                  {playing ? "Pause / Stop" : "Play / Resume"}
                </button>
              </div>
              <div className="board-controls lines-row">
                <MovesSelect
                  entries={history.entries}
                  current={history.current}
                  disabled={editor}
                  onSelect={(index) => {
                    setPlaying(false);
                    showHistory(goToPosition(history, index));
                  }}
                />
                {/* Which line of a game with variations is on the board, to
                    choose one by hand: the walk plays them all, and this is how
                    to stop at one and study it. There whatever is on the board,
                    so the row does not change shape as games come and go: with
                    one line — no variations, or Keep variations off — that line
                    is its one choice, and it has nothing to choose between. */}
                <LineSelect
                  lines={boardLines}
                  value={boardLine}
                  disabled={editor || readGame === null || readGame.lines.length < 2}
                  hint="Which line of the game's variations is on the board, each written out in full from the first position. The board stays where it is if the new line passes through it, and otherwise goes back to where the two lines part. Shift+→ and Shift+← walk every line a move at a time, as Play does: on to the end of a line, back to where the next one leaves it, and on along that. With one line — a game without variations, or Keep variations off — it is the only choice."
                  onChange={(target) => {
                    if (readGame === null || readGame.lines[target] === undefined || target === onLine) {
                      return;
                    }
                    const depth = Math.min(
                      history.entries.length - 1 - history.current,
                      sharedMoves(readGame.lines[onLine], readGame.lines[target])
                    );
                    setPlaying(false);
                    switchLine(target, depth);
                  }}
                />
              </div>
              {/*
                Second, what is kept: whether moves made on the board keep what
                they branch away from — switched off, every line but the way
                from the first position to the board's goes; see
                `clearOtherLines` — and, at the far end, the lines either side
                of the one on the board let go of; see `removeLinesBefore` and
                `removeLinesAfter`.
              */}
              <div className="board-controls lines-keep-row">
              <ToggleField
                id="keep-variations"
                label="Keep variations"
                checked={treeMode}
                disabled={editor}
                hint="Keeps every line played here. A move made from an earlier position starts a variation rather than replacing the moves that followed it, and every line can be chosen, played and exported as one game with variations — for recording a task's answer to each defence, say. Switched off, only the moves from the start to the position on the board are kept."
                onChange={(on) => {
                  setTreeMode(on);
                  if (!on) {
                    clearOtherLines();
                  }
                }}
              />
                <span className="field-label lines-remove">
                  <button type="button" className="reset-button" disabled={!canRemoveBefore} onClick={removeLinesBefore}>
                    Remove lines before current
                  </button>
                  <button type="button" className="reset-button" disabled={!canRemoveAfter} onClick={removeLinesAfter}>
                    Remove lines after current
                  </button>
                  <InfoButton label="Remove lines">
                    <p className="info-para">
                      <strong>Remove lines before current</strong> takes away every line that comes before the one
                      on the board, in the order the lines are played — the order Play and Shift+→ walk them. The
                      line on the board stays, with every line after it, and becomes the first line of the game.
                    </p>
                    <p className="info-para">
                      <strong>Remove lines after current</strong> takes away every line that comes after it, and
                      keeps it with every line before it: it becomes the last line of the game.
                    </p>
                  </InfoButton>
                </span>
              </div>
            </div>

            {/* Second row: what a whole game can be done with. */}
            {/* Open while a game with somebody else is on, as everything on
                this tab is: a position put on the board steps away from the
                game, which stays in the list to be gone back to — as one that
                is over does. */}
            <FenField
              value={fen}
              error={error}
              onChange={enterPosition}
              after={
                <button
                  type="button"
                  className="reset-button editor-button"
                  /* Done, like the one over the board, only on a position a
                     game could reach: leaving on any other would throw the
                     work away for the starting position. */
                  disabled={editor && boardEditorProblems(editedFen).length > 0}
                  title={
                    !editor
                      ? "Set up a position piece by piece"
                      : boardEditorProblems(editedFen).length > 0
                        ? "No game could reach this position yet: see the red cross."
                        : "Finish setting up, and start from this position"
                  }
                  onClick={!editor ? openEditor : closeEditor}
                >
                  {/* Whichever it says, as wide as the longer of the two, both
                      held in the same place unseen: the field beside it keeps
                      its width as the editor opens and closes. */}
                  <span className="editor-button-label">{!editor ? "Position editor" : "Done editing"}</span>
                  <span className="editor-button-room" aria-hidden="true">
                    Position editor
                  </span>
                  <span className="editor-button-room" aria-hidden="true">
                    Done editing
                  </span>
                </button>
              }
            />
            <SectionRule name="Import / export" />

            {/* The two that move a game in and out of PGN, and the link to it. */}
            <div className="board-controls">
              <span className="field-label">
                <button
                  type="button"
                  className="reset-button"
                  disabled={editor}
                  onClick={() => setPgnOpen(true)}
                >
                  Import game (PGN)
                </button>
                <InfoButton label="PGN">
                  <PgnHelp />
                </InfoButton>
              </span>
              <button
                type="button"
                className="reset-button"
                onClick={() => setPgnExportOpen(true)}
              >
                Export game (PGN)
              </button>
              <div className="controls-end share-actions">
                <ToggleField
                  id="share-autoplay"
                  label="With autoplay"
                  disabled={editor}
                  hint="The link sets the game playing from its first position, at whatever pace the reader's own settings say."
                  checked={settings.lab.shareGameWithAutoplay}
                  onChange={(shareGameWithAutoplay) =>
                    setSettings({
                      ...settings,
                      lab: { ...settings.lab, shareGameWithAutoplay },
                    })
                  }
                />
                <CopyButton
                  label="Share game"
                  icon={<ShareIcon />}
                  title={
                    (settings.lab.shareGameWithAutoplay
                      ? "Copy a link that plays this game through from its first position"
                      : "Copy a link that opens this game at its first position") +
                    (side === "black" ? ", Black at the bottom as here" : "")
                  }
                  text={() => {
                    const pgn = sharablePgn();
                    return pgn === null
                      ? null
                      : gameLink(pgn, settings.lab.shareGameWithAutoplay, side === "black");
                  }}
                />
                <InfoButton label="Share game">
                  <p className="info-para">
                    Copies a link that opens this game, with every line it holds: with{" "}
                    <strong>Keep variations</strong> on, all of its lines; with it off, the one line there
                    is. It opens at the first position and plays itself through if{" "}
                    <strong>With autoplay</strong> is ticked, with Black at the bottom if the board is
                    turned that way here.
                  </p>
                  <p className="info-para">
                    The game travels in the link as its PGN, in base64: the <code>gameBase64</code>{" "}
                    parameter. It is the URL-safe variant, <em>base64url</em> (RFC 4648 §5), without
                    padding: <code>-</code> and <code>_</code> stand for <code>+</code> and{" "}
                    <code>/</code>, and the closing <code>=</code> or <code>==</code> is left off. So{" "}
                    <code>base64 -d</code> will not take it as it is;{" "}
                    <code>scripts/link-to-pgn.py</code>, in the project's source on GitHub, reads the
                    PGN out of a whole link.
                  </p>
                </InfoButton>
              </div>
            </div>

            <SectionRule name="Stash" />

            {/* Putting a game aside, and taking one back. */}
            <div className="board-controls">
              <button
                type="button"
                className="reset-button"
                disabled={stashName === null || editor}
                title={
                  stashName === null
                    ? title !== null
                      ? "Not stashed under a name of its own yet: Stash game as \u2026 keeps it, under a new name"
                      : "Stash game as \u2026 first, to give the game a name"
                    : `Put this game back under \u201c${stashName}\u201d`
                }
                onClick={() => {
                  if (stashName !== null) {
                    stashHere(stashName);
                  }
                }}
              >
                Stash game
              </button>
              <button
                type="button"
                className="reset-button"
                title="Put this game aside under a name"
                disabled={editor}
                onClick={() => setStashDialogOpen(true)}
              >
                Stash game as {"\u2026"}
              </button>
              {/* The list, and the export of everything in it, as one at the
                  row's far end: see `.stash-pick`. */}
              <div className="stash-pick">
              {/* The reader's own games and the library's, in one list:
                  either taken up, the reader is asked first whether to stash
                  what the board holds, where it holds anything unsaved. */}
              <StashedGames
                stash={stash}
                library={GAME_LIBRARY}
                value={stashName}
                libraryValue={libraryGame}
                locked={editor ? "Not while the board is being set up" : null}
                /* Read afresh as the list is opened, so a game another tab put
                   aside a moment ago is in it. */
                onOpen={freshStash}
                onSelect={(name) => askToStashThen(() => loadStashedGame(name))}
                onSelectLibrary={(game) => askToStashThen(() => loadLibraryGame(game))}
              />
              {/* Everything kept, as one PGN file: see `allStashedPgn`. Read
                  afresh first, so another tab's games go with it. */}
              <button
                type="button"
                className="reset-button"
                title="Every stashed game as one PGN, to copy"
                onClick={() => {
                  freshStash();
                  setExportWithLibrary(false);
                  setExportAllOpen(true);
                }}
              >
                Export all stashed
              </button>
              </div>
            </div>

            {/*
              The paces Play plays at: the wait before the first move and the
              one between moves, then the two a game with variations adds — the
              way back to a fork, and the hold at the end of each line. At the
              foot of the tab rather than beside the button: set once and
              seldom touched again, they took the panel's best room from what
              is worked with every move. See `.play-timing`.
            */}
            <SectionRule name="Playback timing" />
            <div className="play-timing">
              <div className="play-timing-grid">
                <NumberField
                  id="play-initial-delay"
                  disabled={editor}
                  inline
                  narrow
                  allowZero
                  label="Initial delay"
                  suffix="seconds"
                  step={0.1}
                  value={initialDelay}
                  hint={
                    "How long the game waits after Play before its first move, wherever in the game it starts. " +
                    "Time to get the board into view — when recording in two board mode, this button is below the boards. " +
                    "Nought starts at once."
                  }
                  onChange={(playInitialDelaySec) =>
                    setSettings({
                      ...settings,
                      lab: { ...settings.lab, playInitialDelaySec },
                    })
                  }
                />
                <NumberField
                  id="play-period"
                  disabled={editor}
                  inline
                  narrow
                  label="Period per position"
                  suffix="seconds"
                  step={0.5}
                  value={period}
                  hint={
                    "How long each position is left on the board while the game plays."
                  }
                  onChange={(playPeriodPerPositionSec) =>
                    setSettings({
                      ...settings,
                      lab: { ...settings.lab, playPeriodPerPositionSec },
                    })
                  }
                />
                <NumberField
                  id="play-back-step"
                  disabled={editor}
                  inline
                  narrow
                  allowZero
                  label="Back step period"
                  suffix="seconds"
                  step={0.05}
                  value={backStep}
                  hint="In a game with variations, how long each position stands on the way back to the fork the next line leaves from. Nobody is reading them, so it can be short."
                  onChange={(playBackStepSec) =>
                    setSettings({
                      ...settings,
                      lab: { ...settings.lab, playBackStepSec },
                    })
                  }
                />
                <NumberField
                  id="play-back-speedup"
                  disabled={editor}
                  inline
                  narrow
                  label="Back step speedup factor"
                  suffix="×"
                  step={0.05}
                  value={settings.lab.playBackStepSpeedup}
                  hint="How much faster a piece goes back on those steps than it moves forward: the move time is divided by this, and the move speed multiplied by it. 1 plays them at the pace of the moves. Stepping back by hand is not affected."
                  onChange={(playBackStepSpeedup) =>
                    setSettings({
                      ...settings,
                      lab: { ...settings.lab, playBackStepSpeedup },
                    })
                  }
                />
                <NumberField
                  id="play-line-end"
                  disabled={editor}
                  inline
                  narrow
                  allowZero
                  label="Hold at the end of a line"
                  suffix="seconds"
                  step={0.5}
                  value={lineEndHold}
                  hint="How long the last position of each line of a game with variations stands before the game goes back for the next — the mate the line was played to show. An animated GIF holds its very last position this long before it starts again, whatever the game."
                  onChange={(playLineEndHoldSec) =>
                    setSettings({
                      ...settings,
                      lab: { ...settings.lab, playLineEndHoldSec },
                    })
                  }
                />
              </div>
            </div>

          </div>

          <div
            {...measuredOnly("match")}
            className={`tab-panel${measuredOnly("match").className}`}
            role="tabpanel"
            id="panel-match"
            aria-labelledby="tab-match"
            hidden={tab !== "match" && !drawnToMeasure("match")}
          >
                {/* Offering a game, and taking one up. */}
              <div className="board-controls match-actions">
                {/*
                  Neither of these is barred by a game already being played. A
                  browser holds as many seats as it likes and shows one of them;
                  a game begun or taken up while another is on the board joins
                  the list rather than pushing that one off it, and is there to
                  be gone to when its turn comes.
                */}
                <button
                  type="button"
                  className="reset-button"
                  title={
                    aside
                      ? "Offer another game; it joins the list below"
                      : undefined
                  }
                  onClick={() => {
                    setWasShowing(friend.showingSeat);
                    friend.start();
                  }}
                >
                  Send a challenge {"\u2026"}
                </button>
                <button
                  type="button"
                  className="reset-button"
                  title={
                    aside
                      ? "Take up another game; it joins the list below"
                      : "Enter the id somebody read out to you"
                  }
                  onClick={() => setJoining(true)}
                >
                  Accept a challenge {"\u2026"}
                </button>
              </div>

              {/* Under the two things this tab does, and above everything that
                  changes with the game being shown. It is about the view rather
                  than about any one game, so it keeps its place whether a game
                  is on the board, a list is open under it, or neither: a switch
                  that moves about is a switch that has to be looked for. */}
              <div className="board-controls match-view">
                <ToggleField
                  id="flip-board-match"
                  label="Black at bottom"
                  checked={side === "black"}
                  onChange={(flipped) => turnBoard(flipped ? "black" : "white")}
                />
              </div>

              {/*
                Older than the game it is in, and nothing it does will work until
                it is reloaded. Said where every other thing about the game is
                said, and shown whether or not a game is on — the page is what is
                out of date, not the game.
              */}
              {friend.outdated && (
                <aside className="invite-panel invite-alert" role="alert">
                  <p className="invite-heading">This page is out of date</p>
                  <p className="invite-note">
                    It was opened before the version now running, and the two no
                    longer understand each other. Reloading picks up the new one.
                  </p>
                  <div className="pgn-dialog-actions">
                    <button
                      type="button"
                      className="reset-button"
                      onClick={() => window.location.reload()}
                    >
                      Reload
                    </button>
                  </div>
                </aside>
              )}

              <GameDetails
                anyGames={friend.games.length > 0}
                phase={friend.phase}
                link={friend.link}
                myName={friend.name}
                /* The line on the board is the game's line while one is being
                   played, so this is what the object holds, counted here. */
                movesPlayed={Math.max(history.entries.length - 1, 0)}
                canTakeBack={takeback.can}
                takebackReason={takeback.why}
                onTakeBack={friend.takeBack}
                undoTakeBack={undoTakeback}
                onUndoTakeBack={friend.undoTakeBack}
                onLeave={friend.leave}
                onResign={friend.resign}
                resignAsking={resignAsking}
                onResignAsking={askResign}
                keys={keys}
                onOfferDraw={friend.offerDraw}
                onAnswerDraw={friend.answerDraw}
                notice={friend.notice}
                onDismissNotice={friend.dismissNotice}
              />


            {asideTrouble !== null && (
              <aside className="invite-panel invite-alert" role="alert">
                <p className="invite-note">{asideTrouble}</p>
                <div className="pgn-dialog-actions">
                  <button
                    type="button"
                    className="reset-button"
                    onClick={() => setAsideTrouble(null)}
                  >
                    Close
                  </button>
                </div>
              </aside>
            )}

            {/*
              The other games, under the one being shown, and always there when
              there are any: it stood behind a button for a while, and a list
              one has to ask for is a list one forgets is holding anything.
            */}
            {friend.games.length > 0 && (
              <section className="invite-panel games-panel" aria-label="Your games">
                <p className="invite-heading">Your games</p>
                <div className="games-scroll">
                  <SavedGames
                    games={friend.games}
                    standings={friend.standings}
                    showingSeat={friend.showingSeat}
                    chosen={ticked}
                    asked={friend.asked}
                    onOpen={(seat) => {
                      setTicked(new Set());
                      friend.rejoin(seat);
                    }}
                    onChoose={(seat, on) =>
                      setTicked((was) => {
                        const next = new Set(was);
                        if (on) {
                          next.add(seat);
                        } else {
                          next.delete(seat);
                        }
                        return next;
                      })
                    }
                  />
                </div>
                {!friend.reachedThem && (
                  <p className="invite-note">
                    The server could not be reached. Games that were being
                    played are marked in red and shown as they were last seen;
                    everything else here is settled and cannot have changed.
                  </p>
                )}
                <div className="board-controls games-actions">
                  {/* The two answers to "what now" about this list, at one
                      width and held together: see `.button-pair`. */}
                  {/*
                    Steps away from the game and leaves it in the list. Nothing
                    is given up: the seat, the token and the row stay, and the
                    board goes back to being a board — a position to look at, a
                    game to load from the library, a line to play out.

                    At the other end of the row from the two that act on the
                    list: this one is about the game in front of the reader, and
                    a button that puts something down should not sit against the
                    one that throws things away.
                  */}
                  <button
                    type="button"
                    className="reset-button games-step-away"
                    disabled={friend.phase.kind === "idle"}
                    title={
                      friend.phase.kind === "idle"
                        ? "No game is being shown"
                        : "Stop showing this game. It stays in the list."
                    }
                    onClick={() => {
                      setTicked(new Set());
                      putBoardDown();
                    }}
                  >
                    <ExitIcon />
                    Step away
                  </button>
                  <div className="button-pair games-pair">
                  <button
                    type="button"
                    className="reset-button"
                    disabled={ticked.size === 0}
                    title={
                      ticked.size === 0
                        ? "Tick the games to forget"
                        : "Forget them in this browser; they stay on the server"
                    }
                    onClick={async () => {
                      const going = [...ticked];
                      /*
                        Whether the board is about to be showing a game this
                        browser no longer holds. It goes with the seat: a line
                        left standing there is a game nobody can play on, in a
                        panel that no longer names it — and the next game to
                        start would ask whether to stash it, which is asking
                        whether to keep something already given up.
                      */
                      const showing =
                        friend.showingSeat !== null &&
                        going.includes(friend.showingSeat);
                      setTicked(new Set());
                      await friend.forgetSelected(going);
                      if (showing) {
                        setPosition(DEFAULT_POSITION);
                      }
                    }}
                  >
                    <ForgetIcon />
                    Forget selected
                  </button>
                  <button
                    type="button"
                    className="reset-button"
                    disabled={friend.reading}
                    title="Ask every game how it stands now"
                    onClick={() => void friend.readGames()}
                  >
                    <RefreshIcon />
                    {friend.reading ? "Refreshing …" : "Refresh"}
                  </button>
                  </div>
                </div>
              </section>
            )}

          </div>

          {(tab === "balance" || drawnToMeasure("balance")) && (
            <div
              {...measuredOnly("balance")}
              className={`tab-panel${measuredOnly("balance").className}`}
              role="tabpanel"
              id="panel-balance"
              aria-labelledby="tab-balance"
            >
              {/*
                Out here rather than in the settings panel: how much of each
                side's marks to draw is part of reading the board, not of setting
                it up, and is reached for as often as the board is flipped. What
                the marks are made of — their colours, their full opacity, the
                heatmap's strength — stays in the settings, and these two say what
                fraction of it to show.
              */}
              <div className="intensity-row">
                <IntensityChooser
                  id="ray-intensity"
                  label="Attack rays"
                  on={settings.attacks.rays.show}
                  onOn={(show) =>
                    setSettings({
                      ...settings,
                      attacks: {
                        ...settings.attacks,
                        rays: { ...settings.attacks.rays, show },
                      },
                    })
                  }
                  value={settings.attacks.rays.intensity}
                  colorAt={rayFieldColor}
                  full={rayFull}
                  /* The two switches that stand between the choosers, level
                     with the readings they answer for: a side turned off here
                     is left out of both pictures. */
                  aside={{
                    top: <SideSwitch side="Opponent" of={sideShown("Opponent")} />,
                    bottom: <SideSwitch side="Mine" of={sideShown("Mine")} />,
                  }}
                  onChange={(rayIntensity) => setIntensity({ rays: rayIntensity })}
                />
                {/* Level with the two squares, which now sit on the middle of
                    the panel — as this does, the holder being full height. */}
                <div className="intensity-link-holder">
                  <div className="intensity-link-middle">
                    <button
                      type="button"
                      className="intensity-link"
                      aria-pressed={settings.attacks.raysAndHeatmapIntensityLinked}
                      title={
                        settings.attacks.raysAndHeatmapIntensityLinked
                          ? "Rays and heatmap move together. Press to part them."
                          : "Rays and heatmap move separately. Press to hold them equal, at the rays' setting."
                      }
                      onClick={() =>
                        linkIntensity(!settings.attacks.raysAndHeatmapIntensityLinked)
                      }
                    >
                      <LinkIcon closed={settings.attacks.raysAndHeatmapIntensityLinked} />
                    </button>
                  </div>
                </div>
                <IntensityChooser
                  id="heatmap-intensity"
                  label="Heatmap"
                  on={settings.attacks.heatmap.show}
                  onOn={(show) =>
                    setSettings({
                      ...settings,
                      attacks: {
                        ...settings.attacks,
                        heatmap: { ...settings.attacks.heatmap, show },
                      },
                    })
                  }
                  value={settings.attacks.heatmap.intensity}
                  colorAt={heatFieldColor}
                  full={heatFull}
                  onChange={(intensity) => setIntensity({ heatmap: intensity })}
                />
              </div>
            </div>
          )}

          {(tab === "gif" || drawnToMeasure("gif")) && (
            <div
              {...measuredOnly("gif")}
              className={`tab-panel${measuredOnly("gif").className}`}
              role="tabpanel"
              id="panel-gif"
              aria-labelledby="tab-gif"
            >
              <ErrorBoundary what="this tab">
              <Suspense fallback={<p className="invite-note">Loading…</p>}>
              <GifExportPanel
                driver={gifDriver}
                initialDelayMs={settings.lab.playInitialDelaySec * 1000}
                periodMs={Math.max(settings.lab.playPeriodPerPositionSec, 0.1) * 1000}
                backStepMs={settings.lab.playBackStepSec * 1000}
                lineEndHoldMs={settings.lab.playLineEndHoldSec * 1000}
                players={named === null ? null : { white: named.names.w, black: named.names.b }}
                keptAs={stashName}
                gameName={ownName}
                twoBoards={twoBoard}
                positions={history.entries.length}
                branches={readGame === null ? 1 : readGame.lines.length}
                look={gifLook}
                game={readGame !== null ? readGame.pgn : `${here.initialFEN} ${here.moves.join(" ")}`}
                at={`${onLine} ${history.current}`}
                onExporting={(on) => {
                  exportingRef.current = on;
                  setExporting(on);
                }}
              />
              </Suspense>
              </ErrorBoundary>
            </div>
          )}

          {/* The settings group open — or every one of them, in a pass that
              measures them. The open one keeps its key whichever group it is,
              so changing tabs does not draw the panel afresh. */}
          {SETTINGS_TABS.filter((group) => group === tab || drawnToMeasure(group)).map((group) => (
            <div
              key={group === tab ? "settings" : `measure-${group}`}
              {...measuredOnly(group)}
              /* The rays are the longest of the settings groups and open with a
                 row of their own rather than with a name, so they keep the thin
                 top the named panels have: the height is worth more there than
                 the margin is. */
              className={`tab-panel${group === "rays" ? " tab-panel-tight" : ""}${measuredOnly(group).className}`}
              role="tabpanel"
              id={`panel-${group}`}
              aria-labelledby={`tab-${group}`}
            >
              <SettingsPanel
                group={group}
                settings={settings}
                onChange={setSettings}
                presetName={presets.target}
                onBring={presets.bring}
                askBeforeDiscard={askBeforeDiscard}
                onAskBeforeDiscard={(on) => {
                  setAskBeforeDiscard(on);
                  setAsking(on);
                }}
                /* Read afresh as the tab is drawn, so the count is this
                   browser's rather than this tab's. */
                stashed={stash.length}
                onForgetStashes={forgetStashes}
                twoBoard={twoBoard}
                onTwoBoard={(on) => {
                  setTwoBoard(on);
                  setTwoBoardMode(on);
                }}
                allowScrolling={layoutMode === "css" ? null : scrolling}
                onAllowScrolling={(on) => {
                  setScrolling(on);
                  setAllowScrolling(on);
                }}
                onLayoutParams={() => setParamsOpen(true)}
                rightPreset={rightNamed}
                rightPresetChoices={rightChoices}
                keyBindings={keys}
                onKeyBindings={changeKeys}
                onRightPreset={(name) => {
                  setRightPreset(name);
                  setTwoBoardPreset(name);
                }}
                presets={
                  <section className="preset-panel" aria-label="Settings presets">
                    <p className="invite-heading">Settings presets</p>
                    {/* The list is what scrolls, not the tab: see
                        `.presets-scroll`, which is the games list's rule said
                        again for this one. */}
                    <div className="presets-scroll">
                    <PresetList
                      rows={presets.rows}
                      target={presets.target}
                      dirty={presets.dirty}
                      chosen={tickedPresets}
                      onOpen={(name) => {
                        setTickedPresets(new Set());
                        presets.choose(name);
                      }}
                      onChoose={(name, on) =>
                        setTickedPresets((was) => {
                          const next = new Set(was);
                          if (on) {
                            next.add(name);
                          } else {
                            next.delete(name);
                          }
                          return next;
                        })
                      }
                    />
                    </div>
                    <div className="board-controls preset-actions">
                      <div className="button-pair preset-pair">
                      <button
                        type="button"
                        className="reset-button"
                        disabled={tickedPresets.size === 0}
                        title={
                          tickedPresets.size === 0
                            ? "Tick the presets to remove"
                            : "Remove the ticked presets"
                        }
                        onClick={() => {
                          presets.remove([...tickedPresets]);
                          setTickedPresets(new Set());
                        }}
                      >
                        <ForgetIcon />
                        Remove selected
                      </button>
                      <button
                        type="button"
                        className="reset-button"
                        title="Save the settings on the board under a name of your own"
                        onClick={() => setNamingPreset(true)}
                      >
                        Save as …
                      </button>
                      </div>
                    </div>
                  </section>
                }
              />
            </div>
          ))}
          </div>
        </div>
      </div>

      <JoinDialog
        open={joining}
        onJoin={async (gameId) => {
          setJoining(false);
          if (!aside) {
            friend.goTo(gameId);
            return;
          }
          /* Looked at on a line of its own, so the game on the board keeps
             the one it has. */
          const looked = await friend.lookAside(gameId);
          if (looked === null) {
            setAsideTrouble(
              "That challenge could not be opened. It may have been answered, taken back, or the number may be wrong."
            );
            return;
          }
          setConsidering(looked);
        }}
        onClose={() => setJoining(false)}
      />

      <ChallengeDialog
        open={friend.phase.kind === "challenging"}
        name={friend.name}
        // What is on the board, in case the game is to be taken up from it
        // rather than started: the whole line, not merely the position, so
        // that the moves already played stay part of the game.
        board={lineOf(history)}
        /*
          A challenge takes the board, whatever was on it. Offering a game means
          handing somebody its link, and the link is on the panel of the game
          being shown — arranged quietly in the background, a challenge would
          have been made that nobody could send. What it replaces is not lost:
          the game that was showing is in the list, a click away.
        */
        onSubmit={friend.challenge}
        onName={friend.remember}
        // Only a dismissal abandons the challenge. A <dialog> fires `close`
        // whenever it closes, including when it closes because the game was
        // created — and calling off the game at that moment would throw away
        // the invite that had just been made.
        onClose={() => {
          if (friend.phase.kind !== "challenging") {
            return;
          }
          /* Only a dismissal gets here while the phase is still `challenging`:
             a challenge that was sent has already moved on. So this is somebody
             thinking better of it, and what they were looking at before comes
             back. */
          friend.leave();
          if (wasShowing !== null) {
            friend.rejoin(wasShowing);
          }
        }}
      />

      {/*
        One box for two questions that want the same answer: "give these
        settings a name", asked because the reader pressed Save as, and asked
        because they are about to be replaced by something else. The second is
        the one that can be turned off.
      */}
      <SaveAsDialog
        open={namingPreset || presets.pending !== null}
        confirming={presets.pending !== null}
        trouble={(name) =>
          nameTrouble(name, presets.mine, presets.unreadable)
        }
        askAgain={askBeforeDiscard}
        onAskAgain={(on) => {
          setAskBeforeDiscard(on);
          setAsking(on);
        }}
        onSave={(name) => {
          presets.saveAs(name, presets.pending);
          setNamingPreset(false);
        }}
        onDiscard={() => {
          presets.discard();
          setNamingPreset(false);
        }}
        onClose={() => {
          presets.keep();
          setNamingPreset(false);
        }}
      />

      <InviteDialog
        phase={
          considering === null
            ? friend.phase
            : { kind: "invited", ...considering }
        }
        name={friend.name}
        onName={friend.remember}
        onAnswer={async (accept, name, color) => {
          if (considering !== null) {
            const looked = considering;
            setConsidering(null);
            await friend.answerAside(looked, accept, name, color);
            return;
          }
          /* Taking a challenge up puts the reader in a game, and the panel that
             says whose move it is — and what may be done about it — is the one
             they now want in front of them. A challenge reached by its link
             opens on whatever tab the page starts on, which is not that one. */
          if (accept) {
            setTab("match");
          }
          friend.answer(accept, name, color);
        }}
        onClose={() => {
          if (considering !== null) {
            setConsidering(null);
            return;
          }
          if (friend.phase.kind === "invited") {
            friend.leave();
          }
        }}
      />

      <LayoutParamsDialog
        open={paramsOpen}
        params={params}
        onChange={(next) => {
          setParams(next);
          setLayoutParams(next);
        }}
        onClose={() => setParamsOpen(false)}
      />

      <PgnDialog
        open={pgnOpen}
        onSubmit={importPgn}
        onClose={() => setPgnOpen(false)}
      />

      {/* Asked before the board changes, not after: the game is waiting to go
          up, and what is on the board now is still there to be kept. Either
          answer starts the game. */}
      {/* Asked before something takes the place of an unsaved game on the
          board — the editor opening, a game taken from the list: either answer
          goes on with it. See `askToStashThen`. */}
      <StashDialog
        open={stashingFirst}
        taken={stash.map((game) => game.name)}
        initialName={suggestedName()}
        prompt="Stash current game?"
        submitLabel="Stash"
        dismissLabel="Don't stash"
        onSubmit={(name) => {
          const refused = putAside(name);
          if (refused !== undefined) {
            return refused;
          }
        }}
        onClose={goOnAfterStashing}
      />
      <StashDialog
        open={waitingToStart !== null}
        taken={stash.map((game) => game.name)}
        initialName={suggestedName()}
        /* What is actually at stake, which is never the game about to go up —
           that one is on the server and in the list. It is what is on the board
           now: a line somebody made here, which nothing else has a copy of. */
        prompt={
          "The board holds a position you made here, and it is about to be " +
          "replaced. Would you like to stash it first?"
        }
        submitLabel="Stash"
        dismissLabel="Discard"
        onSubmit={(name) => {
          const refused = putAside(name);
          if (refused !== undefined) {
            return refused;
          }
          if (waitingToStart !== null) {
            putUp(waitingToStart);
          }
          setWaitingToStart(null);
        }}
        onClose={() => {
          if (waitingToStart !== null) {
            putUp(waitingToStart);
          }
          setWaitingToStart(null);
        }}
      />

      <StashDialog
        open={stashDialogOpen}
        taken={stash.map((game) => game.name)}
        /* A game with a friend names itself: both players, the day, and the id
           it was played under. Whatever it is already called wins, since that
           is a name somebody chose. */
        initialName={
          stashName ??
          (friend.phase.kind === "playing"
            ? friendlyGameName(
                friend.phase.you === "w" ? friend.name : friend.phase.opponent,
                friend.phase.you === "b" ? friend.name : friend.phase.opponent,
                friend.phase.gameId
              )
            : suggestedName())
        }
        onSubmit={stashHere}
        onClose={() => setStashDialogOpen(false)}
      />

      <PgnExportDialog
        open={pgnExportOpen}
        // Only written when it is about to be shown.
        pgn={pgnExportOpen ? sharablePgn() : null}
        onClose={() => setPgnExportOpen(false)}
      />
      <PgnExportDialog
        open={exportAllOpen}
        heading="All stashed games as PGN"
        emptyText="Nothing is stashed yet."
        // Only written when it is about to be shown.
        pgn={exportAllOpen ? allStashedPgn(exportWithLibrary) : null}
        onClose={() => setExportAllOpen(false)}
      >
        <ToggleField
          id="export-with-library"
          label="Include library games"
          checked={exportWithLibrary}
          onChange={setExportWithLibrary}
        />
      </PgnExportDialog>
      {/* What a pawn reaching the last rank becomes; see `handleMove`. Only
          while the board still holds the position it was asked about. */}
      {promoting !== null && shown !== null && shown.fen() === promoting.fen && (
        <PromotionChooser
          color={promoting.color}
          square={() =>
            document
              .querySelectorAll(".board-holder > svg")
              [promoting.board]?.querySelector(`.square-layer [data-square="${promoting.to}"]`)
              ?.getBoundingClientRect() ?? null
          }
          /* White promotes on the eighth rank, at the top when White is at the
             bottom; Black on the first. */
          at={(promoting.color === "w") === (side === "white") ? "top" : "bottom"}
          onChoose={(piece) => {
            const asked = promoting;
            setPromoting(null);
            handleMove(asked.from, asked.to, false, piece);
          }}
          onCancel={() => setPromoting(null)}
          glyphs={promoting.board === 1 ? rightGlyphs : glyphs}
        />
      )}
    </main>
  );
}
