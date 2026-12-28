// The command line: what parse() makes of argv, and what it refuses.
import assert from "node:assert/strict";
import { test } from "node:test";
import { parse, UsageError } from "../src/cli.mjs";

const refuses = (argv, pattern) => assert.throws(() => parse(argv), (error) => error instanceof UsageError && pattern.test(error.message), argv.join(" "));

test("a URL alone shoots takes", () => {
  assert.deepEqual(parse(["https://example.com"]), { command: "takes", words: ["https://example.com"], flags: {} });
});

test("flags are read into their own kinds", () => {
  const { command, flags } = parse(["plan.json", "--styles", "studio, void:2", "--size=1440x900", "--jobs", "3", "--hide", ".cookie,#chat", "--stills", "--dark", "--port", "0"]);
  assert.equal(command, "takes");
  assert.deepEqual(flags, { styles: ["studio", "void:2"], size: { w: 1440, h: 900 }, jobs: 3, hide: [".cookie", "#chat"], stills: true, dark: true, port: 0 });
});

test("--takes is another name for --styles", () => {
  assert.deepEqual(parse(["x.json", "--takes", "noir"]).flags, { styles: ["noir"] });
});

test("commands take their own words and flags", () => {
  assert.deepEqual(parse(["pick", "void:2", "--fine", "--out", "dir"]), { command: "pick", words: ["void:2"], flags: { fine: true, out: "dir" } });
  assert.deepEqual(parse(["shoot", "film.json", "--draft", "--scenes", "1,3"]), { command: "shoot", words: ["film.json"], flags: { draft: true, scenes: [1, 3] } });
  assert.deepEqual(parse(["open"]), { command: "open", words: [], flags: {} });
  assert.deepEqual(parse(["open", "out", "--no-open"]), { command: "open", words: ["out"], flags: { "no-open": true } });
  assert.equal(parse(["styles"]).command, "styles");
  assert.equal(parse(["doctor"]).command, "doctor");
  assert.equal(parse(["plan", "https://example.com", "--select", "#hero"]).flags.select, "#hero");
});

test("help and version win over everything else", () => {
  for (const argv of [["--help"], ["-h"], ["help"], ["pick", "--help"], ["https://example.com", "-h"]]) assert.equal(parse(argv).command, "help");
  for (const argv of [["--version"], ["-v"], ["-V"]]) assert.equal(parse(argv).command, "version");
});

test("after -- everything is a word", () => {
  assert.deepEqual(parse(["shoot", "--", "--odd-name.json"]).words, ["--odd-name.json"]);
});

test("unknown flags are refused, with the near one named", () => {
  refuses(["x.json", "--stils"], /Unknown flag --stils\. Did you mean --stills\?/);
  refuses(["x.json", "--frobnicate"], /^Unknown flag --frobnicate\.$/);
  refuses(["x.json", "-s"], /Unknown flag -s/);
  refuses(["x.json", "--length", "5"], /Unknown flag --length/);
});

test("bad values are refused", () => {
  refuses(["x.json", "--jobs", "0"], /--jobs takes a whole number from 1 to 16/);
  refuses(["x.json", "--jobs", "two"], /--jobs takes a whole number/);
  refuses(["x.json", "--seeds", "1.5"], /--seeds/);
  refuses(["x.json", "--size", "1280"], /--size takes a width and a height/);
  refuses(["x.json", "--size", "10x10"], /--size/);
  refuses(["x.json", "--styles", "studio,nope"], /no such style "nope"/);
  refuses(["x.json", "--styles", "studio:0"], /not a take/);
  refuses(["x.json", "--styles", "studio:two"], /not a take/);
  refuses(["x.json", "--port", "80"], /--port/);
  refuses(["x.json", "--out"], /--out needs a value/);
  refuses(["x.json", "--out", "--stills"], /--out needs a value/);
  refuses(["x.json", "--hide", " , "], /--hide needs a value/);
  refuses(["x.json", "--stills=yes"], /--stills takes no value/);
  refuses(["shoot", "f.json", "--scenes", "1,x"], /--scenes/);
  refuses(["pick", "nope"], /no such style "nope"/);
  refuses(["pick", "studio,void"], /One take at a time/);
});

test("flags that cannot go together, or with the command, are refused", () => {
  refuses(["x.json", "--dark", "--light"], /--dark and --light cannot both be given/);
  refuses(["shoot", "f.json", "--draft", "--fine"], /--draft and --fine/);
  refuses(["x.json", "--serve", "--no-serve"], /--serve and --no-serve/);
  refuses(["x.json", "--no-serve", "--port", "4000"], /--port and --no-serve/);
  refuses(["plan", "https://example.com", "--fine"], /--fine does not go with "cineshot plan"/);
  refuses(["x.json", "--fine"], /--fine does not go with shooting takes/);
  refuses(["doctor", "--stills"], /does not go with/);
});

test("too few or too many words are refused with the usage", () => {
  refuses([], /Nothing to film/);
  refuses(["pick"], /Usage: cineshot pick <take>/);
  refuses(["shoot"], /Usage: cineshot shoot/);
  refuses(["x.json", "y.json"], /Did not expect "y\.json"/);
  refuses(["styles", "extra"], /Did not expect "extra"/);
});
