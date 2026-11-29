import { createContext, lazy, Suspense, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import NumberField from "./NumberField";
import { DEFAULT_LAYOUT_PARAMS, MIN_SQUARE_PX, MIN_TEXT_PX, type LayoutParams } from "./layout";

interface LayoutParamsDialogProps {
  open: boolean;
  params: LayoutParams;
  onChange: (params: LayoutParams) => void;
  onClose: () => void;
}

/** KaTeX, fetched the first time a formula is drawn: see `Tex`. */
const Tex = lazy(() => import("./Tex"));

/**
 * Whether the dialog has been opened yet. Until it has, no formula is drawn
 * and KaTeX is not fetched: the dialog is on the page, closed, from the
 * start, and most readers never open it.
 */
const MathShown = createContext(false);

/**
 * A piece of math, written in TeX: in the line of text, or, `display`, set off
 * on its own line. Until KaTeX has come, its source is held in its place,
 * unseen, so that the text round it moves little when the formula is drawn.
 */
function M({ tex, display = false }: { tex: string; display?: boolean }) {
  const shown = useContext(MathShown);
  const pending = <span className="tex-pending">{tex}</span>;
  if (!shown) {
    return pending;
  }
  return (
    <Suspense fallback={pending}>
      <Tex source={tex} display={display} />
    </Suspense>
  );
}

/** The factors under m's line, each a cost the boards pay for: see `LayoutParams`. */
const COST_FACTORS = [
  "(1 + k_s\\,\\sigma(s))",
  "\\left(1 + k_v \\dfrac{s_v}{s_0}\\right)",
  "\\left(1 + k_h \\dfrac{s_h}{s_0}\\right)",
  "\\left(1 + k_{pv} \\dfrac{p_v}{p_0}\\right)",
  "\\left(1 + k_{ph} \\dfrac{p_h}{p_0}\\right)",
  "(1 + k_{\\mathrm{stack}}\\,\\sigma(\\mathrm{stack}))",
  "\\left(1 + k_q \\left(\\dfrac{f_0^2}{f^2} - 1\\right)\\right)",
];

/** m, in TeX: one fraction, its costs under the line all on one line. */
const WHOLE_RULE = `m = \\dfrac{B \\cdot e(G)}{${COST_FACTORS.join(" \\cdot ")}}`;

/** The parameters one by one: which it is, its label, and what it does. */
interface Field {
  name: keyof LayoutParams;
  /** With its symbol as the rule above writes it, in TeX: see `M`. */
  label: ReactNode;
  hint: string;
  step: number;
  /** What the number is in, after it, where it is not a bare number. */
  suffix?: string;
  /** Whether 0 is a value it may have: for every cost — free — but not for a size of text. */
  allowZero?: boolean;
}

/** The costs: each how much larger the boards have to be to pay for what it counts. */
const COSTS: Field[] = [
  {
    name: "scroll",
    label: <>Scrolling at all (<M tex="k_s" />)</>,
    hint: "How much larger the boards have to be, as an area, for a page that scrolls at all to be taken over one that fits: 0.4 is 40% larger. Tabs scrolling inside the panel count as scrolling too.",
    step: 0.05,
  },
  {
    name: "down",
    label: <>Scrolling down (<M tex="k_v" />)</>,
    hint: "The cost of scrolling down a whole window's height. With 1, scrolling half a window down needs boards 1.5 times the area, on top of the cost of scrolling at all.",
    step: 0.05,
  },
  {
    name: "across",
    label: <>Scrolling across (<M tex="k_h" />)</>,
    hint: "The cost of scrolling across a whole window's width. Higher than scrolling down by default: a mouse's wheel scrolls across only with Shift held.",
    step: 0.05,
  },
  {
    name: "panelDown",
    label: <>Tabs scrolling down inside the panel (<M tex="k_{pv}" />)</>,
    hint: "With scrolling off: the cost of the tabs scrolling down a whole panel's height inside it. With 2, tabs half a panel taller than it needs boards twice the area, on top of the cost of scrolling at all. It grows without end as the panel shrinks to nothing, so the boards never take the whole window.",
    step: 0.05,
  },
  {
    name: "panelAcross",
    label: <>Tabs scrolling across inside the panel (<M tex="k_{ph}" />)</>,
    hint: "With scrolling off: the cost of the tabs scrolling across a whole panel's width inside it, where the panel is narrower than its tabs can be without cutting anything.",
    step: 0.05,
  },
  {
    name: "stack",
    label: <>Two boards one over the other (<M tex="k_{\mathrm{stack}}" />)</>,
    hint: "How much larger, as an area, two boards one over the other have to be than side by side. The two are read against each other most easily side by side.",
    step: 0.05,
  },
  {
    name: "text",
    label: <>Panel text set smaller (<M tex="k_q" />)</>,
    hint: "The cost of the panel's text set smaller than its own size, as the text's area goes. With 0.35, text at nine tenths of its size needs boards 1.08 times the area; from 17 px down to 13, 1.25 times. It only keeps the text from shrinking: the text is never set larger than its own size. Against the costs of the tabs scrolling: where the panel is short of room, the text is set smaller or the tabs scroll, whichever costs less, and lowering this one shrinks the text sooner.",
    step: 0.1,
  },
];

/** The page's text: not a cost, a size — what everything the layout fits is set in. */
const BASE_TEXT: Field = {
  name: "baseText",
  label: "Base text size",
  hint: `The page's text at a 1400 × 950 window, and with it the panel's own size, f₀, and the rows over and under the boards. Elsewhere in proportion to the square root of the window's area — the panel's and the rows' more slowly on a larger window — and never under ${MIN_TEXT_PX} px. Larger text takes more room: the costs below then decide what gives way for it.`,
  step: 1,
  suffix: "px",
};

/** And how hard E's floor is: a steepness, not a cost. */
const STEEPNESS: Field = {
  name: "steepness",
  label: <>Steepness under E's floor (<M tex="k_E" />)</>,
  hint: "Not a cost: a layout that keeps E pays nothing for it. This says how fast a layout loses its worth as its boards fall short of E's floor: at 5, a layout 10% short counts about half, 20% short a quarter. Higher holds E more strictly; lower lets the page trade a little of the boards' floor for something else, such as panel text that stays readable. The page still prefers whichever layout comes nearest to E.",
  step: 0.5,
};

/**
 * What the layout is weighed by — see `LayoutParams` — each to be set, with
 * the rule they go into written out above them, the layouts it is weighed
 * over, and what every layout keeps whatever they are under them: a number
 * on its own says nothing about what it does.
 *
 * The costs apart from E's steepness, which is not one: the costs say how
 * much a thing is worth avoiding, and the steepness how hard a floor is.
 *
 * Changed as they are typed, the page laid out again behind the dialog, so
 * what each does is seen as it is set. Kept in this browser: see
 * `layoutParams`.
 */
export default function LayoutParamsDialog({ open, params, onChange, onClose }: LayoutParamsDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (element === null) {
      return;
    }
    if (open && !element.open) {
      element.showModal();
    } else if (!open && element.open) {
      element.close();
    }
  }, [open]);

  /* Opened once, the formulas drawn from then on: see `MathShown`. */
  const [shown, setShown] = useState(open);
  useEffect(() => {
    if (open) {
      setShown(true);
    }
  }, [open]);

  const asDefault = [BASE_TEXT, ...COSTS, STEEPNESS].every(({ name }) => params[name] === DEFAULT_LAYOUT_PARAMS[name]);
  const field = ({ name, label, hint, step, suffix, allowZero = true }: Field) => (
    <NumberField
      key={name}
      id={`layout-param-${name}`}
      label={label}
      hint={hint}
      inline
      narrow
      allowZero={allowZero}
      suffix={suffix}
      step={step}
      value={params[name]}
      onChange={(value) => onChange({ ...params, [name]: value })}
    />
  );

  return (
    <MathShown.Provider value={shown}>
      <dialog ref={dialog} className="pgn-dialog layout-params-dialog" aria-labelledby="layout-params-title" onClose={onClose}>
        <div className="pgn-dialog-header">
          <h2 id="layout-params-title" className="layout-params-title">
            Advanced layout parameters
          </h2>
          <button type="button" className="dialog-close" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>

        {/* The size of the text first: the one of these whose effect is seen at a glance, and what all the rest weigh. */}
        <h3 className="layout-params-subtitle">Text</h3>
        <div className="layout-params-fields">{field(BASE_TEXT)}</div>

        <h3 className="layout-params-subtitle">How a layout is chosen</h3>
        <p className="invite-note">The page tries every way of laying itself out:</p>
        <ul className="layout-terms">
          <li>two boards side by side, or one over the other;</li>
          <li>the panel of tabs beside the boards, or under them;</li>
          <li>where scrolling is allowed, the panel running on past the bottom or the right edge of the window;</li>
          <li>at every size of the boards, the panel given the room its tabs need at its text&rsquo;s size;</li>
          <li>
            and where scrolling is not allowed, the boards at every size, and held at E&rsquo;s floor, the panel given
            the rest;
          </li>
          <li>
            and in each, the panel&rsquo;s text at every size from {MIN_TEXT_PX}&nbsp;px up to its own: the largest its
            tabs fit at, or, where scrolling is not allowed, a larger one and the tabs scrolling inside it, whichever is
            worth more.
          </li>
        </ul>
        <p className="invite-note">It takes the one with the largest</p>
        {/*
          The rule whole, as one fraction, on one line however narrow the
          dialog: set smaller where it is wider than the box, rather than
          broken — see `.layout-formula-line`.
        */}
        <div className="layout-formula layout-formula-whole">
          <div className="layout-formula-line">
            <M display tex={WHOLE_RULE} />
          </div>
        </div>
        <ul className="layout-terms">
          <li>
            <M tex="B" />: the area of the boards.
          </li>
          <li>
            <M tex="s_0" />: the area of the window.
          </li>
          <li>
            <M tex="s_v" />, <M tex="s_h" />: the area of the page past the bottom of the window, and past its right edge.
            So <M tex="s_v/s_0" /> is how far the page scrolls down, in window heights, and <M tex="s_h/s_0" /> how far it
            scrolls across, in window widths.
          </li>
          <li>
            <M tex="\sigma(s)" />: 1 when anything scrolls, the page or the tabs inside the panel; 0 when nothing does.{" "}
            <M tex="\sigma(\mathrm{stack})" />: 1 when two boards stand one over the other.
          </li>
          <li>
            <M tex="p_v" />, <M tex="p_h" />, <M tex="p_0" />: the same for the panel, where its tabs scroll inside it: the
            part of them past its bottom and past its right edge, and the panel&rsquo;s own area. So <M tex="p_v/p_0" /> is
            how far the tabs scroll down, in panel heights.
          </li>
          <li>
            <M tex="f" />, <M tex="f_0" />: the size the panel&rsquo;s text is set at, and its own size — the page&rsquo;s
            text size. <M tex={`${MIN_TEXT_PX}\\,\\mathrm{px} \\le f \\le f_0`} />, so the last factor under the line is 1
            at the text&rsquo;s own size and only grows as it is set smaller.
          </li>
          <li>
            <M tex="e(G)" />: E&rsquo;s floor, below.
          </li>
        </ul>

        <h3 className="layout-params-subtitle">Costs</h3>
        <p className="invite-note">
          Each is how much larger the boards have to be to pay for what it counts. At 0 the thing costs nothing.
        </p>
        <div className="layout-params-fields">{COSTS.map(field)}</div>

        <h3 className="layout-params-subtitle">How strictly E is held</h3>
        <div className="layout-formula">
          <M
            display
            tex="e(G) = \begin{cases} 1, & G \ge F, \\ 1 + \tanh\left(k_E\,\dfrac{G - F}{F}\right), & G < F. \end{cases}"
          />
        </div>
        <ul className="layout-terms">
          <li>
            <M tex="G" />: the area of the boards with their bars of men and the names or moves over and under them, as the
            eye takes them in.
          </li>
          <li>
            <M tex="F" />: E&rsquo;s floor, <M tex="\tfrac{1}{2}\,a^2" />, where <M tex="a" /> is the shorter side of the
            window under the header.
          </li>
        </ul>
        <div className="layout-params-fields">{field(STEEPNESS)}</div>

        <h3 className="layout-params-subtitle">What every layout keeps</h3>
        <ul className="layout-terms">
          <li>
            <b>A.</b> With scrolling off, the page never scrolls. Where the panel has too little room, its text is set
            smaller, down to {MIN_TEXT_PX}&nbsp;px, or its tabs scroll inside it, or both: whichever costs less above.
          </li>
          <li>
            <b>B.</b> With scrolling on, no tab scrolls inside the panel, other than the lists that always do: the panel
            has the room its tabs need at the size their text is set at.
          </li>
          <li>
            <b>C.</b> Nothing runs out of its box: a tab either fits or scrolls.
          </li>
          <li>
            <b>D.</b> No tab runs out sideways at the width it is given.
          </li>
          <li>
            <b>E.</b> Squares of at least {MIN_SQUARE_PX}&nbsp;px. E&rsquo;s floor itself is weighed rather than kept: see above.
          </li>
          <li>
            <b>F.</b> The page scrolls one way at most: down, or across.
          </li>
        </ul>

        <p className="invite-note">Kept in this browser rather than in the settings.</p>
        <div className="pgn-dialog-actions">
          <button type="button" className="reset-button" disabled={asDefault} onClick={() => onChange({ ...DEFAULT_LAYOUT_PARAMS })}>
            Reset to defaults
          </button>
          <button type="button" className="reset-button" onClick={onClose}>
            Close
          </button>
        </div>
      </dialog>
    </MathShown.Provider>
  );
}
