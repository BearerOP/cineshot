// The markdown files in the repository's docs/ folder, turned into pages when the site is built.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Marked, type Tokens } from "marked";
import { accentHtml } from "./accent.mjs";
import { BASE_PATH } from "./site";

// The order of the sidebar. A file not named here comes after these, by name.
const ORDER = ["quick-start", "styles", "plan-format", "github-workflow", "how-it-works", "limits"];
// DOCS_DIR points the build at another folder of markdown.
const DIR = [process.env.DOCS_DIR, join(process.cwd(), "..", "docs"), join(process.cwd(), "docs")].find((d) => d && existsSync(d)) ?? null;

// What each page is about, for search results. A page not named here shows its own first paragraph.
const SUMMARIES: Record<string, string> = {
  "quick-start": "Run npx cineshot with a URL, look at the drafts, choose a take and shoot it again at 1920 × 1080. What you need, and every command.",
  styles: "The six CineShot styles: studio, void, gallery, noir, blueprint and drafting. What each stage and camera does, how seeds vary a take, and light or dark pages.",
  "plan-format": "The plan is the JSON that says what happens on the page and what the camera looks at. Every field, target, action and beat, with a worked example.",
  "github-workflow": "Film a page on a GitHub Actions runner in your own account. How to add the CineShot workflow, run it, find the films, and how long it takes.",
  "how-it-works": "How CineShot films a web page frame by frame: a fake clock, a low camera with depth of field, live and still pages, and the automatic plan.",
  limits: "What CineShot cannot film, what it does badly and what has not been tested, with measured times on a laptop and on a runner with no GPU.",
};

// "github-workflow" -> "GitHub workflow": the title of a file that has no heading of its own.
const NAMES: Record<string, string> = { github: "GitHub", url: "URL", cli: "CLI", api: "API", ffmpeg: "ffmpeg" };
const titleOf = (slug: string) => slug.split(/[-_]/).map((w, i) => NAMES[w] ?? (i ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");

export type Heading = { depth: number; id: string; text: string };
export type Doc = { slug: string; title: string; html: string; summary: string; headings: Heading[]; empty: boolean };

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const idOf = (text: string) => text.toLowerCase().replace(/<[^>]+>/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");

export function slugs(): string[] {
  if (!DIR) return ORDER;
  const found = readdirSync(DIR).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3));
  const rank = (s: string) => (ORDER.includes(s) ? ORDER.indexOf(s) : ORDER.length);
  return found.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

const cache = new Map<string, Doc>();
export function doc(slug: string): Doc | null {
  if (cache.has(slug)) return cache.get(slug)!;
  const file = DIR && join(DIR, `${slug}.md`);
  if (!file || !existsSync(file)) return null;
  let source = readFileSync(file, "utf8");

  // The first heading is the page's title, shown by the page, not by the markdown.
  let title = titleOf(slug);
  const first = source.match(/^\s*#\s+(.+?)\s*$/m);
  if (first && source.trimStart().startsWith(first[0].trim())) {
    if (first[1].toLowerCase() !== slug.toLowerCase()) title = first[1];
    source = source.replace(first[0], "");
  }

  const headings: Heading[] = [];
  const seen = new Map<string, number>();
  const marked = new Marked({ gfm: true });
  marked.use({
    renderer: {
      heading({ tokens, depth }: Tokens.Heading) {
        const inner = this.parser.parseInline(tokens);
        let id = idOf(inner) || "section";
        const n = seen.get(id) ?? 0;
        seen.set(id, n + 1);
        if (n) id = `${id}-${n}`;
        if (depth === 2 || depth === 3) headings.push({ depth, id, text: inner.replace(/<[^>]+>/g, "") });
        return `<h${depth} id="${id}"><a class="anchor" href="#${id}">${accentHtml(inner)}</a></h${depth}>\n`;
      },
      // A code block carries its language and a copy button; copy.tsx gives the button its work.
      code({ text, lang }: Tokens.Code) {
        const name = (lang ?? "").split(/\s+/)[0];
        return `<figure class="code" data-lang="${escape(name)}"><figcaption><span>${escape(name || "text")}</span><button type="button" class="copy" data-copy aria-label="Copy code">Copy</button></figcaption><pre tabindex="0"><code>${escape(text)}</code></pre></figure>\n`;
      },
      table(token: Tokens.Table) {
        const cell = (c: Tokens.TableCell, tag: string) => `<${tag}${c.align ? ` style="text-align:${c.align}"` : ""}>${this.parser.parseInline(c.tokens)}</${tag}>`;
        const head = `<tr>${token.header.map((c) => cell(c, "th")).join("")}</tr>`;
        const body = token.rows.map((r) => `<tr>${r.map((c) => cell(c, "td")).join("")}</tr>`).join("");
        return `<div class="scroll-x" tabindex="0" role="region" aria-label="Table"><table><thead>${head}</thead><tbody>${body}</tbody></table></div>\n`;
      },
      // A link to another doc ("styles.md", "./styles.md#void") goes to its page; one that leaves the site opens apart.
      link({ href, title: tip, tokens }: Tokens.Link) {
        const inner = this.parser.parseInline(tokens);
        const local = href.match(/^(?:\.\/)?([\w-]+)\.md(#.*)?$/);
        const to = local ? `${BASE_PATH}/docs/${local[1]}/${local[2] ?? ""}` : href;
        const out = /^https?:/.test(to) ? ' target="_blank" rel="noreferrer"' : "";
        return `<a href="${escape(to)}"${tip ? ` title="${escape(tip)}"` : ""}${out}>${inner}</a>`;
      },
    },
  });
  const html = marked.parse(source, { async: false }) as string;
  const lead = html.match(/<p>(.*?)<\/p>/s)?.[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ") ?? "";
  const made = { slug, title, html, summary: SUMMARIES[slug] ?? lead.slice(0, 155), headings, empty: !html.trim() };
  cache.set(slug, made);
  return made;
}

export const docs = () => slugs().map((s) => doc(s)).filter((d): d is Doc => !!d);
