import { Editor, Extension, Node } from "@tiptap/core";
import { TableKit, Table, renderTableToMarkdown } from "@tiptap/extension-table";
import { Markdown } from "@tiptap/markdown";
import { history, redo, undo } from "@tiptap/pm/history";
import { keymap } from "@tiptap/pm/keymap";
import type { Node as Doc } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import { ReplaceStep } from "@tiptap/pm/transform";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import StarterKit from "@tiptap/starter-kit";
import styles from "./proposal-editor.module.css";
import { mapOffset } from "@/lib/proposal/merge";

// A single preformatted text block keeps Markdown literal, including blank
// lines and trailing spaces. Both modes use the same selection/caret logic.
const sourceExtensions = [
  Node.create({ name: "doc", topNode: true, content: "source" }),
  Node.create({ name: "text", group: "inline" }),
  Node.create({
    name: "source", content: "text*", code: true, marks: "",
    renderHTML: () => ["pre", 0],
    addKeyboardShortcuts() {
      return { Enter: () => this.editor.commands.newlineInCode() };
    },
    addProseMirrorPlugins() {
      return [history(), keymap({ "Mod-z": undo, "Mod-Shift-z": redo, "Mod-y": redo })];
    },
  }),
];

const richExtensions = [
  StarterKit.configure({ trailingNode: false, link: { openOnClick: false, autolink: false } }),
  TableKit.configure({ table: false }),
  Table.extend({
    // Don't turn every cell into an edit when a longer value pads its column.
    renderMarkdown(node, helpers) {
      return renderTableToMarkdown(node, helpers).trim().split("\n")
        .map((row, i) => i === 1 ? row.replace(/-{3,}/g, "---") : row.replace(/ +\|/g, " |"))
        .join("\n");
    },
  }).configure({ renderWrapper: true }),
  Markdown,
];

const writer = new PluginKey<number | null>("writer");

function caret(pos: number, label: string) {
  return Decoration.widget(pos, () => {
    const span = document.createElement("span");
    span.className = styles.caret;
    span.dataset.label = label;
    span.setAttribute("aria-hidden", "true");
    return span;
  }, { key: label, side: -1, ignoreSelection: true });
}

const collaboration = Extension.create({
  name: "proposalCarets",
  addProseMirrorPlugins() {
    return [new Plugin({
      key: writer,
      state: {
        init: () => null,
        apply(tr, previous: number | null) {
          const next = tr.getMeta(writer);
          if (next !== undefined) return next;
          return previous === null ? null : tr.mapping.map(previous);
        },
      },
      props: {
        decorations(state) {
          const pos = writer.getState(state);
          if (pos == null) return null;
          return DecorationSet.create(state.doc, [
            caret(state.selection.head, "You"), caret(pos, "AI"),
          ]);
        },
      },
    })];
  },
});

const editorClasses =
  "min-h-full whitespace-pre-wrap leading-[1.7] caret-sky-700 [outline:none] [overflow-wrap:anywhere] [&_pre]:whitespace-pre-wrap [&_pre]:text-[0.875rem]";

export function createEditor(element: HTMLElement, source: boolean) {
  return new Editor({
    element,
    extensions: [...(source ? sourceExtensions : richExtensions), collaboration],
    editorProps: {
      attributes: {
        role: "textbox", "aria-multiline": "true", "aria-label": "Proposal text",
        class: source ? editorClasses : `${editorClasses} ${styles.visual}`,
        spellcheck: String(!source),
      },
      handlePaste(view, event) {
        if (!source || !event.clipboardData) return false;
        view.dispatch(view.state.tr.insertText(event.clipboardData.getData("text/plain")));
        return true;
      },
    },
  });
}

// Rendered Markdown has invisible syntax (links, table pipes, emphasis).
// Anchor visible text runs in order to translate between the two coordinate systems.
export function position(doc: Doc, markdown: string, offset: number, toSource = false) {
  let index = 0;
  let previous = 1;
  let result: number | undefined;
  doc.descendants((node, pos) => {
    if (result !== undefined) return false;
    if (!node.isText || !node.text) return;
    const start = markdown.indexOf(node.text, index);
    if (start < 0) return;
    const end = start + node.text.length;
    if (toSource && offset <= pos + node.text.length) {
      result = start + Math.max(0, offset - pos);
    } else if (!toSource && offset <= end) {
      // An edit at a line boundary (e.g. deleting a row) belongs to the
      // following visible text, even when Markdown delimiters precede it.
      const atLineStart = offset === 0 || markdown[offset - 1] === "\n";
      result = offset < start && index > 0 && !atLineStart
        ? previous : pos + Math.max(0, offset - start);
    }
    previous = pos + node.text.length;
    index = end;
  });
  return result ?? (toSource ? index : previous);
}

export function syncEditor(editor: Editor, source: boolean, previous: string, text: string, ai: number | null) {
  const { doc, selection, tr } = editor.state;
  if (text !== previous) {
    const json = source
      ? { type: "doc", content: [{ type: "source", content: text ? [{ type: "text", text }] : [] }] }
      : editor.markdown!.parse(text);
    const next = json.content?.length
      ? editor.schema.nodeFromJSON(json)
      : editor.schema.topNodeType.createAndFill()!;
    const start = doc.content.findDiffStart(next.content);
    const end = doc.content.findDiffEnd(next.content);
    if (start !== null && end) {
      const overlap = Math.max(0, start - Math.min(end.a, end.b));
      // A fitted paste can split isolating table cells when a change spans
      // several blocks. Apply the exact parsed slice instead.
      const slice = next.slice(start, end.b + overlap, true);
      const step = new ReplaceStep(start, end.a + overlap, slice);
      if (step.apply(doc).doc?.eq(next)) tr.step(step);
      else tr.replaceWith(0, doc.content.size, next.content);
      const remap = (pos: number) => {
        if (pos < start || pos > end.a + overlap) return tr.doc.resolve(tr.mapping.map(pos));
        const original = position(doc, previous, pos, true);
        return tr.doc.resolve(position(tr.doc, text, mapOffset(previous, text, original)));
      };
      tr.setSelection(TextSelection.between(remap(selection.anchor), remap(selection.head)));
    }
  }
  const pos = ai === null ? null : position(tr.doc, text, ai);
  if (!tr.docChanged && writer.getState(editor.state) === pos) return;
  // Remote transactions should never steal focus or become local undo steps.
  editor.view.dispatch(tr.setMeta(writer, pos).setMeta("preventUpdate", true).setMeta("addToHistory", false));
}
