import { accent } from "@/lib/accent.mjs";

/** A heading's text with one word in the serif: `word`, or the one lib/accent.mjs picks. */
export function Accent({ text, word }: { text: string; word?: string }) {
  const i = word ? text.indexOf(word) : -1;
  const at = word && i >= 0 ? [i, i + word.length] : accent(text);
  return at ? <>{text.slice(0, at[0])}<em className="serif">{text.slice(at[0], at[1])}</em>{text.slice(at[1])}</> : <>{text}</>;
}
