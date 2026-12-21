import { Editor, Extension } from "@tiptap/core";
import { TableKit, Table, renderTableToMarkdown } from "@tiptap/extension-table";
import { Markdown } from "@tiptap/markdown";
import { Plugin, PluginKey, Selection, TextSelection } from "@tiptap/pm/state";
import { ReplaceStep } from "@tiptap/pm/transform";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import StarterKit from "@tiptap/starter-kit";
import { mapOffset } from "@/lib/proposal/merge";
import styles from "./proposal-editor.module.css";
import { proposalPositions } from "./proposal-position";

const extensions = [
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

function caret(pos: number, actor: "user" | "ai") {
  return Decoration.widget(pos, () => {
    const span = document.createElement("span");
    span.className = styles.caret;
    span.dataset.writer = actor;
    span.dataset.label = actor === "ai" ? "AI" : "You";
    span.setAttribute("aria-hidden", "true");
    return span;
  }, { key: actor, side: -1, ignoreSelection: true });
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
            caret(state.selection.head, "user"), caret(pos, "ai"),
          ]);
        },
      },
    })];
  },
});

export function createEditor(element: HTMLElement) {
  return new Editor({
    element,
    extensions: [...extensions, collaboration],
    editorProps: {
      attributes: {
        role: "textbox", "aria-multiline": "true", "aria-label": "Proposal text",
        class: styles.editor,
        spellcheck: "true",
      },
    },
  });
}

export function syncEditor(editor: Editor, previous: string, text: string, ai: number | null) {
  const { doc, selection, tr } = editor.state;
  if (text !== previous) {
    const json = editor.markdown!.parse(text);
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
      const precise = step.apply(doc).doc?.eq(next);
      if (precise) tr.step(step);
      else tr.replaceWith(0, doc.content.size, next.content);
      const remap = (pos: number) => {
        if (precise && (pos < start || pos > end.a + overlap)) return tr.doc.resolve(tr.mapping.map(pos));
        const original = proposalPositions(doc, previous).toMarkdownOffset(pos);
        return tr.doc.resolve(proposalPositions(tr.doc, text).toEditorPosition(mapOffset(previous, text, original)));
      };
      tr.setSelection(previous
        ? TextSelection.between(remap(selection.anchor), remap(selection.head))
        : Selection.atStart(tr.doc));
    }
  }
  const pos = ai === null ? null : proposalPositions(tr.doc, text).toEditorPosition(ai);
  if (!tr.docChanged && writer.getState(editor.state) === pos) return;
  // Remote transactions should never steal focus or become local undo steps.
  editor.view.dispatch(tr.setMeta(writer, pos).setMeta("preventUpdate", true).setMeta("addToHistory", false));
}
