/**
 * An arrow curling round and back to the left: the last move undone.
 *
 * The board editor's Undo, which it is — read at a glance as "undo", where
 * the arrow pulling away from a bar it used to be had to be worked out. And
 * the mirror of `UndoTakebackIcon`, the editor's Redo, so the two read as the
 * pair they are. Curved, not a triangle with a bar, so that it is not taken
 * for a step arrow: stepping back through a game changes nothing, and this
 * changes the game.
 */
export default function TakebackIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z" />
    </svg>
  );
}
