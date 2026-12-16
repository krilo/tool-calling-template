// The model addresses the original, numbered draft. Resolve every target
// before applying anything so an invalid plan can't leave a partial revision.
export type ProposalEdit = { line: number; find: string; replacement: string };
export type WriterFrame = { markdown: string; caret?: number };

export function* revisionFrames(document: string, edits: ProposalEdit[]): Generator<WriterFrame> {
  const lines = document.split("\n");
  const starts: number[] = [];
  let offset = 0;
  for (const line of lines) {
    starts.push(offset);
    offset += line.length + 1;
  }

  const ranges = edits.map(({ line, find, replacement }) => {
    const source = lines[line - 1];
    const index = source?.indexOf(find);
    if (!find || source === undefined || index < 0 || index !== source.lastIndexOf(find)) {
      throw new Error(`The proposed change doesn't uniquely match line ${line}. No changes applied.`);
    }
    const from = starts[line - 1] + index;
    const removeLine = !replacement && find === source && line < lines.length;
    return { from, to: from + find.length + Number(removeLine), replacement };
  }).sort((a, b) => a.from - b.from);

  let end = 0;
  let result = "";
  for (const { from, to, replacement } of ranges) {
    if (from < end) throw new Error("Overlapping proposal edits. No changes applied.");
    result += document.slice(end, from) + replacement;
    end = to;
  }
  if (!(result + document.slice(end)).trim()) throw new Error("The revision would erase the proposal.");

  let markdown = document;
  let shift = 0;
  for (const { from, to, replacement } of ranges) {
    const original = document.slice(from, to);
    if (original === replacement) continue;
    // Ignore any context the model included to disambiguate a match.
    let prefix = 0;
    while (prefix < original.length && original[prefix] === replacement[prefix]) prefix++;
    let suffix = 0;
    while (suffix < Math.min(original.length, replacement.length) - prefix &&
      original.at(-1 - suffix) === replacement.at(-1 - suffix)) suffix++;

    const start = from + shift;
    yield { markdown, caret: start + prefix };
    markdown = markdown.slice(0, start) + replacement + markdown.slice(to + shift);
    shift += replacement.length - original.length;
    yield { markdown, caret: start + replacement.length - suffix };
  }
}
