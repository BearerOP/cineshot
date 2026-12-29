// Every heading has one word in the serif: its last word of four letters or more, or its longest when all are short.
// `Code` in a heading is left alone.
const WORD = /[\p{L}\p{N}][\p{L}\p{N}’'-]*/gu;

/** Where that word is: from, to. Null when there is nothing but code.
 * @param {string} text @returns {[number, number] | null} */
export function accent(text) {
  const words = [...text.matchAll(WORD)].map((m) => /** @type {[number, number]} */ ([m.index, m.index + m[0].length]));
  const size = (/** @type {[number, number]} */ w) => w[1] - w[0];
  return words.findLast((w) => size(w) >= 4) ?? words.sort((a, b) => size(b) - size(a))[0] ?? null;
}

/** The same for a heading that is already HTML, from the markdown.
 * @param {string} html */
export function accentHtml(html) {
  // Tags, code and entities become blanks of the same length, so the places still match.
  const at = accent(html.replace(/<code>.*?<\/code>|<[^>]+>|&[#\w]+;/g, (s) => " ".repeat(s.length)));
  return at ? `${html.slice(0, at[0])}<em class="serif">${html.slice(at[0], at[1])}</em>${html.slice(at[1])}` : html;
}
