/**
 * The layout's parameters the tests are laid out by: their own, written out
 * whole, rather than the app's defaults (`DEFAULT_LAYOUT_PARAMS`).
 *
 * The app's defaults are a choice made by eye, and changed as the page is
 * looked at — the base text went 16, 20, 18, 17 in a day, k_q from 2 to 0.4 and 0.35.
 * A test that read them would say something different after each, and a
 * change of taste would show up as tests failing, or worse, as tests passing
 * for other reasons than they were written for. So the tests say what they
 * are laid out by, and a default is changed without touching them.
 *
 * These are the ones the tab strip's "ResizeObserver loop" showed at — base
 * 18, k_q 2 — kept so that the test of it (see `layout.mjs`) still has the
 * case it was written for. Every parameter named, none taken from the app:
 * one added to the app later is caught by the unit test that the two have the
 * same names, rather than coming in at its default unseen.
 */
export const TEST_LAYOUT_PARAMS = Object.freeze({
  scroll: 0.35,
  down: 1,
  across: 2,
  panelDown: 2,
  panelAcross: 4,
  stack: 0.8,
  text: 2,
  steepness: 5,
  baseText: 18,
});

/**
 * A layout's input with the test's parameters under it: whatever the input
 * asks for of its own laid over them, as `metricsOf` lays it over the app's.
 * For whatever reads parameters off an input — `layout`, `panelRooms`,
 * `panelLeastOf`, `regionsOf`'s layout.
 */
export function underTestParams(input) {
  return { ...input, metrics: { ...input.metrics, params: { ...TEST_LAYOUT_PARAMS, ...input.metrics?.params } } };
}

/**
 * The page in a browser laid out by the test's parameters: put where the app
 * keeps the reader's (see `layoutParams` in `usePageLayout`), before any of
 * its own scripts run, on every page opened in `target` — a browser context,
 * or a page. Only where nothing is kept there yet: a test that sets its own,
 * and reloads to have them read, keeps them — and is to lay them over these
 * (`{ ...TEST_LAYOUT_PARAMS, ...its own }`), the app otherwise filling what
 * it leaves out from its defaults.
 */
export async function laidOutForTests(target) {
  await target.addInitScript((params) => {
    try {
      if (window.localStorage.getItem("cv.layout-params") === null) {
        window.localStorage.setItem("cv.layout-params", JSON.stringify(params));
      }
    } catch {
      /* A page with no storage is laid out by the app's defaults, and its test says so by failing. */
    }
  }, TEST_LAYOUT_PARAMS);
}

/**
 * A browser whose every page is laid out by the test's parameters: its
 * `newContext` and `newPage` wrapped to see to it, so that no test has to
 * remember to.
 */
export function withTestLayout(browser) {
  const newContext = browser.newContext.bind(browser);
  const newPage = browser.newPage.bind(browser);
  browser.newContext = async (options) => {
    const context = await newContext(options);
    await laidOutForTests(context);
    return context;
  };
  browser.newPage = async (options) => {
    const page = await newPage(options);
    await laidOutForTests(page);
    return page;
  };
  return browser;
}

/**
 * What the layout says, read off the page: the sizes it hands the page
 * (`--lay-*`), its classes, the panel's scale and scrolling, the tab strip's
 * compacting, where the boards, the panel and the tab strip stand — and the
 * window, so that a size coming late to the page is told from the page
 * coming late to its size. Defined in the page by `watchLayout`.
 */
const LAYOUT_SAID = `() => {
  const app = document.querySelector(".app");
  const tabbed = document.querySelector(".tabbed");
  const strip = document.querySelector(".tab-bar");
  const at = (selector) => {
    const box = document.querySelector(selector)?.getBoundingClientRect();
    return box === undefined ? "-" : [box.left, box.top, box.width, box.height].map((n) => n.toFixed(2)).join(",");
  };
  return JSON.stringify({
    window: window.innerWidth + "x" + window.innerHeight,
    lay: app === null ? "" : [...app.style].filter((name) => name.startsWith("--lay-")).map((name) => name + ":" + app.style.getPropertyValue(name)).join(" "),
    app: app?.className ?? "",
    root: document.documentElement.className,
    scale: tabbed?.dataset.panelScale,
    scrolls: tabbed?.dataset.panelScrolls,
    compact: strip?.hasAttribute("data-compact"),
    boards: at(".boards"),
    panel: at(".tabbed"),
    strip: at(".tab-bar"),
  });
}`;

/**
 * A gap between two frames longer than this is the page busy rather than
 * quiet: see `settledThenStill`. Over what a slow frame takes — WebKit drew a
 * 2560-wide page in 95 to 115ms now and then, settled and changing nothing,
 * and at 100 every such frame began the quiet over, so that it never came —
 * and well under the freezes this is for, half a second to a second and a half.
 */
const BUSY_MS = 250;

/**
 * Watches what the layout says (see `LAYOUT_SAID`) every frame: first until
 * it has said the same for `quiet` ms — settled — giving up after `within`;
 * then, settled, for `watch` ms more. Returns `{ settledAfter, moved }`:
 * when, in ms from the call, it last changed before it settled (null where
 * it never did), and every change while watched after, `{ t, now }`.
 *
 * The watchdog over the layout's loops: a page laid out once for its window
 * and then again, and again, with nothing asked of it — a ResizeObserver
 * answering its own change, a scrollbar coming and going, two layouts a pixel
 * apart taking turns — is a page that never settles, or moves once it has.
 * Settling itself may take a few changes: the window's size coming to the
 * page, the panel's tabs measured once it has stood still a moment (see
 * `usePanelLeast`) and its text put right by what they say. How long that
 * takes is the browser's — WebKit's, here, over a second after a quick drag —
 * so it is waited for rather than timed; what may not happen is a change
 * after. A loop turning over faster than `quiet` never settles, and one
 * slower, up to `quiet + watch`, moves while watched.
 *
 * Watched every frame, since a loop can turn over faster than anything waited
 * for between looks would see. And quiet only while frames come: WebKit, after
 * a quick drag, drew none for a second and a half, working out the sizes the
 * window had passed through — said nothing new all that while, and then
 * moved. A page not drawing is busy, not settled (see `BUSY_MS`).
 */
export function settledThenStill(page, { quiet = 1000, within = 5000, watch = 2000 } = {}) {
  return page.evaluate(
    ([said, quiet, within, watch, BUSY_MS]) =>
      new Promise((done) => {
        const read = new Function(`return (${said})()`);
        const from = performance.now();
        let was = read();
        let changed = 0;
        let settledAt = null;
        let last = 0;
        const moved = [];
        const frame = () => {
          const t = performance.now() - from;
          /* A page drawing no frame for a while is busy, not quiet: still settling, whatever it says meanwhile. */
          const busy = t - last > BUSY_MS;
          last = t;
          const now = read();
          if (now !== was || (busy && settledAt === null)) {
            if (settledAt === null) {
              changed = t;
            } else {
              moved.push({ t: Math.round(t), now });
            }
            was = now;
          }
          if (settledAt === null && t - changed >= quiet) {
            settledAt = t;
          }
          if (settledAt === null && t > within) {
            done({ settledAfter: null, moved: [{ t: Math.round(t), now, note: "never settled" }] });
          } else if (settledAt !== null && t - settledAt >= watch) {
            done({ settledAfter: Math.round(changed), moved });
          } else {
            requestAnimationFrame(frame);
          }
        };
        requestAnimationFrame(frame);
      }),
    [LAYOUT_SAID, quiet, within, watch, BUSY_MS]
  );
}

/**
 * What of the layout moves while the page is left alone for `ms`, watched
 * every frame: each change `{ t, now }`, when in ms from the call and what
 * the layout then said (see `LAYOUT_SAID`). Empty for a page that has
 * settled. For a page known to be laid out already — the window's size
 * waited for — where `settledThenStill` would wait again.
 */
export function stillFor(page, ms) {
  return page.evaluate(
    ([said, ms]) =>
      new Promise((done) => {
        const read = new Function(`return (${said})()`);
        const from = performance.now();
        let was = read();
        const changes = [];
        const frame = () => {
          const now = read();
          if (now !== was) {
            changes.push({ t: Math.round(performance.now() - from), now });
            was = now;
          }
          if (performance.now() - from < ms) {
            requestAnimationFrame(frame);
          } else {
            done(changes);
          }
        };
        requestAnimationFrame(frame);
      }),
    [LAYOUT_SAID, ms]
  );
}
