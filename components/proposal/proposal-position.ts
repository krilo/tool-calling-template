import type { Node as Doc } from "@tiptap/pm/model";
import { diffChars } from "diff";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";
import { visit } from "unist-util-visit";

// One entry per UTF-16 code unit. Only text leaves participate, so URLs,
// list markers and table delimiters cannot masquerade as visible content.
function markdownText(markdown: string) {
  const tree = fromMarkdown(markdown, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] });
  const offsets: number[] = [];
  let text = "";
  visit(tree, node => {
    if (node.type !== "text" && node.type !== "inlineCode" && node.type !== "code") return;
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start === undefined || end === undefined) return;
    const raw = markdown.slice(start, end);
    const content = node.type === "text" ? raw : node.value;
    // A fenced block's info string can repeat its first line of code.
    const body = node.type === "code" && /^ {0,3}(`{3,}|~{3,})/.test(raw)
      ? raw.indexOf("\n") + 1 : 0;
    const offset = start + Math.max(body, raw.indexOf(content, body));
    for (let i = 0; i < content.length; i++) offsets.push(offset + i);
    text += content;
  });
  return { text, offsets };
}

function buildPositions(doc: Doc, markdown: string) {
  const source = markdownText(markdown);
  const positions: number[] = [];
  doc.descendants((node, pos) => {
    if (node.isText) {
      for (let i = 0; i < node.nodeSize; i++) positions.push(pos + i);
    }
  });

  // Reconcile escapes, entities and whitespace normalized by the editor.
  const pairs: { offset: number; pos: number }[] = [];
  let a = 0;
  let b = 0;
  for (const { value, added, removed } of diffChars(source.text, doc.textContent)) {
    if (!added && !removed) {
      for (let i = 0; i < value.length; i++) {
        pairs.push({ offset: source.offsets[a + i], pos: positions[b + i] });
      }
    }
    if (!added) a += value.length;
    if (!removed) b += value.length;
  }

  return {
    toMarkdownOffset(pos: number) {
      const exact = pairs.find(pair => pair.pos === pos);
      if (exact) return exact.offset;
      const previous = pairs.findLast(pair => pair.pos < pos);
      return previous ? previous.offset + 1 : pairs[0]?.offset ?? 0;
    },
    toEditorPosition(offset: number) {
      const exact = pairs.find(pair => pair.offset === offset);
      if (exact) return exact.pos;
      const previous = pairs.findLast(pair => pair.offset < offset);
      // A targeted line edit belongs to the next block, past any leading syntax.
      if (!previous || markdown[offset - 1] === "\n") {
        const next = pairs.find(pair => pair.offset >= offset);
        if (next) return next.pos;
      }
      return previous ? previous.pos + 1 : 1;
    },
  };
}

const cache = new WeakMap<Doc, { markdown: string; positions: ReturnType<typeof buildPositions> }>();

export function proposalPositions(doc: Doc, markdown: string) {
  const cached = cache.get(doc);
  if (cached?.markdown === markdown) return cached.positions;
  const positions = buildPositions(doc, markdown);
  cache.set(doc, { markdown, positions });
  return positions;
}
