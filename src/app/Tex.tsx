import { useMemo } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";

interface TexProps {
  /** The formula in TeX, as KaTeX reads it. */
  source: string;
  /** Set off on its own line, at full size, as `\[ … \]` is; otherwise in the line of text, as `$ … $` is. */
  display?: boolean;
}

/**
 * A formula written in TeX, drawn as TeX draws it: KaTeX's own layout and its
 * fonts, the same in every browser — and, alongside, MathML, for a screen
 * reader, which reads the formula rather than the boxes it is drawn with.
 *
 * Its own module, loaded only where a formula is first drawn (see
 * `LayoutParamsDialog`): KaTeX and its stylesheet are as large as much of the
 * rest of the app, and only the layout's parameters show any math. Its fonts
 * are fetched by the browser only as a formula on screen needs them.
 *
 * A source that does not parse throws — it is the app's own text, fixed where
 * it is written, rather than drawn red in front of the reader.
 */
export default function Tex({ source, display = false }: TexProps) {
  const html = useMemo(
    () => katex.renderToString(source, { displayMode: display, throwOnError: true, output: "htmlAndMathml" }),
    [source, display]
  );
  return <span className={display ? "tex tex-display" : "tex"} dangerouslySetInnerHTML={{ __html: html }} />;
}
