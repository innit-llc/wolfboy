/**
 * THE SCAN LEAVES OUT ONLY THE FILES THIS RUN WRITES, BY THEIR PATH, DECIDED BEFORE THE SCAN (0.1.4 FIX8 item C).
 *
 * `scan . --out .` writes its files into the tree it scans, and until 0.1.4 the next scan read them as the project's code.
 * FIX6 and FIX7 recognised the program's earlier output by what it holds, and a third non-author check showed why that
 * cannot stand: a scanned tree is untrusted, and a findings-shaped JSON planted in it made the scan leave ANY other file
 * of the tree unread, shown under a false reason. Nothing inside the tree decides what is left unread. Left out are only
 * the paths this run writes, which index.ts names before the scan from the command line alone: the `--out` and `--sarif`
 * files and the fixed-name files written beside `--out` in this run (the orientation sheet's three files where the sheet
 * is on, the quick scan's text where the run writes it). Each is a row of `excluded_by_walker` with the reason
 * `generated-file`, counted in `stats.files_skipped`, never handed to a rule; the screens count those rows as this scan's
 * own output (progress.ts). Everything else is read as 0.1.3 read it, an earlier scan's payloads, plan and SARIF
 * included: reading too much is visible, leaving a file out is not (a proposal in the record names a way to leave those
 * out that no file of the tree can steer).
 */
import { dirname, resolve } from "node:path";
import type { WalkedTree } from "./orientation-inputs.js";
import { shownText, type WalkExclusion } from "./walk.js";

/** What a file left out is: always a path this run writes. */
export type OwnOutputKind = "this-run";

/** How many example paths a row of `excluded_by_walker` carries for this reason (walk.ts, the walker's own rows). */
const EXAMPLES = 3;

/**
 * The walk with the program's own output taken out of `files` (and `sizes`, kept parallel), each counted in `skipped` and
 * in a `generated-file` row of `excluded` for its folder; `byPath` the files this run writes, left out by their path.
 * A file of the program's that the walker already refused as too large (a findings document over the size limit, which
 * is never read either way) moves from its `size-limit` row to the `generated-file` one where the row names it among its
 * examples, so that the screen says what it is; one the row does not name stays counted as too large, which is also true.
 */
export function leaveOutOwnOutputs<W extends WalkedTree>(targetRoot: string, walked: W, byPath: readonly string[]): { walked: W; left: { file: string; kind: OwnOutputKind }[] } {
  const root = resolve(targetRoot);
  const abs = (rel: string): string => resolve(root, rel);
  const thisRun = new Set(byPath.map((p) => resolve(p)));
  const kindOf = (rel: string): OwnOutputKind | null => (thisRun.has(abs(rel)) ? "this-run" : null);
  const tooLarge: { row: WalkExclusion; example: string; kind: OwnOutputKind }[] = [];
  for (const row of walked.excluded) {
    if (row.reason !== "size-limit") continue;
    for (const example of row.examples) {
      const k = kindOf(example);
      if (k !== null) tooLarge.push({ row, example, kind: k });
    }
  }
  const left: { file: string; kind: OwnOutputKind }[] = [];
  const files: string[] = [];
  const sizes: number[] = [];
  walked.files.forEach((rel, i) => {
    const kind = kindOf(rel);
    if (kind === null) {
      files.push(rel);
      if (walked.sizes !== undefined) sizes.push(walked.sizes[i] as number);
    } else left.push({ file: rel, kind });
  });
  if (left.length === 0 && tooLarge.length === 0) return { walked, left };
  // Rows of their own, after the walker's: a folder's lock files keep their row, so the screens that call those dependency
  // lock files (progress.ts `foldersNotReadOf`) never count the program's output among them.
  const moved = new Map<WalkExclusion, WalkExclusion>();
  for (const { row, example } of tooLarge) {
    const was = moved.get(row) ?? { ...row, examples: [...row.examples] };
    was.files = (was.files ?? 0) - 1;
    was.examples = was.examples.filter((x) => x !== example);
    moved.set(row, was);
  }
  const excluded: WalkExclusion[] = walked.excluded.map((e) => moved.get(e) ?? e).filter((e) => e.files !== 0);
  const rows = new Map<string, WalkExclusion>();
  for (const { file } of [...tooLarge.map((t) => ({ file: t.example })), ...left]) {
    const folder = dirname(file);
    const dir = shownText(folder === "." ? "" : folder);
    let row = rows.get(dir);
    if (row === undefined) {
      row = { reason: "generated-file", dir, files: 0, examples: [] };
      rows.set(dir, row);
      excluded.push(row);
    }
    row.files = (row.files ?? 0) + 1;
    if (row.examples.length < EXAMPLES) row.examples.push(shownText(file));
  }
  for (const t of tooLarge) left.push({ file: t.example, kind: t.kind });
  return { walked: { ...walked, files, ...(walked.sizes === undefined ? {} : { sizes }), skipped: walked.skipped + left.length - tooLarge.length, excluded }, left };
}
