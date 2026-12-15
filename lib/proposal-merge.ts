import { diffArrays } from "diff";

type Edit = { from: number; to: number; text: string };

// Keep amounts, dates and Markdown delimiters atomic. Combining edits to
// separate digits of the same budget could produce a value nobody proposed.
function tokens(text: string) {
  return text.match(/\p{Sc}?\d+(?:[.,:/-]\d+|[ \u00a0\u202f]\d{3}\b)*%?|[\p{L}\p{M}\p{N}_]+|^#{1,6}[ \t]+|#+|\*+|`+|~+|[ \t]+|\r?\n|[\s\S]/gmu) ?? [];
}

function changes(source: string, target: string) {
  return diffArrays(tokens(source), tokens(target))
    .map(({ added, removed, value }) => ({ added, removed, value: value.join("") }));
}

// All ranges use UTF-16 offsets in the common source, like DOM selections.
function edits(source: string, target: string): Edit[] {
  const result: Edit[] = [];
  let pos = 0;
  for (const part of changes(source, target)) {
    if (part.added || part.removed) {
      let edit = result.at(-1);
      if (!edit || edit.to !== pos) {
        edit = { from: pos, to: pos, text: "" };
        result.push(edit);
      }
      if (part.added) edit.text += part.value;
      else edit.to += part.value.length;
    }
    if (!part.added) pos += part.value.length;
  }
  return result;
}

export function mapOffset(source: string, target: string, offset: number) {
  let shift = 0;
  for (const { from, to, text } of edits(source, target)) {
    if (offset < from) break;
    if (offset < to) return from + shift + Math.min(offset - from, text.length);
    shift += text.length - (to - from);
  }
  return offset + shift;
}

export function mergeProposal(base: string, local: string, writer: string) {
  if (base === local || local === writer) return { text: writer, conflict: false };
  if (base === writer) return { text: local, conflict: false };

  const mine = edits(base, local);
  const merged = [...mine];
  let conflict = false;
  for (const incoming of edits(base, writer)) {
    const overlap = mine.find(({ from, to }) =>
      (from < incoming.to && incoming.from < to) ||
      (from === to && incoming.from === from && incoming.to === to),
    );
    if (!overlap) merged.push(incoming);
    else if (overlap.from !== incoming.from || overlap.to !== incoming.to || overlap.text !== incoming.text) {
      conflict = true;
    }
  }

  let pos = 0;
  let text = "";
  for (const edit of merged.sort((a, b) => a.from - b.from || a.to - b.to)) {
    text += base.slice(pos, edit.from) + edit.text;
    pos = edit.to;
  }
  return { text: text + base.slice(pos), conflict };
}

// The Writer streams a prefix of a replacement document. Only commit through
// matching context on a complete line. The unstreamed suffix isn't a deletion.
export function previewProposal(base: string, stream: string) {
  const prefix = stream.slice(0, stream.lastIndexOf("\n") + 1);
  if (!prefix || base.startsWith(prefix)) return base;
  let before = 0;
  let after = 0;
  let preview = base;
  for (const part of changes(base, prefix)) {
    if (!part.added) before += part.value.length;
    if (!part.removed) after += part.value.length;
    if (part.added || part.removed) continue;
    // Repeated delimiters and trailing newlines alone are unreliable anchors.
    const match = part.value.trimEnd();
    if (match.trimStart().length < 6) continue;
    const tail = part.value.length - match.length;
    const baseEnd = base.indexOf("\n", before - tail);
    const streamEnd = prefix.indexOf("\n", after - tail);
    if (baseEnd < 0 || streamEnd < 0) continue;
    preview = prefix.slice(0, streamEnd + 1) + base.slice(baseEnd + 1);
  }
  return preview;
}

// Map the streaming frontier with left affinity: text yet to be visited
// belongs after the Writer's caret, including the rest of the current word.
export function writerOffset(stream: string, text: string) {
  if (text.startsWith(stream)) return stream.length;
  const last = edits(stream, text).at(-1);
  if (!last || last.to < stream.length) return text.length;
  const start = text.length - last.text.length;
  const pending = stream.slice(last.from);
  return start + (last.text.startsWith(pending) ? pending.length : 0);
}

export type ProposalState = {
  text: string;
  // Snapshot at submit, before the Planner even starts the Writer.
  base: string;
  preview: string;
  stream?: string;
  conflict?: boolean;
  alternative?: string;
};

export function beginProposal(text: string): ProposalState {
  return { text, base: text, preview: text };
}

export function updateProposal(state: ProposalState, stream: string, done: boolean): ProposalState {
  const preview = done ? stream : previewProposal(state.base, stream);
  const merged = mergeProposal(state.preview, state.text, preview);
  const conflict = state.conflict || merged.conflict;
  if (done) {
    return { ...beginProposal(merged.text), alternative: conflict ? stream : state.alternative };
  }
  return { ...state, text: merged.text, preview, stream, conflict };
}
