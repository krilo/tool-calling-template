"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Bold, Download, Heading2, Italic, List, ListOrdered, Strikethrough } from "lucide-react";
import type { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { createEditor, position, syncEditor } from "./proposal-editor-core";
import type { useProposal } from "./use-proposal";

type Props = {
  draft: ReturnType<typeof useProposal>;
  open: boolean;
};

function Formatting({ editor }: { editor: Editor }) {
  const commands = [
    { label: "Heading", Icon: Heading2, mark: "heading", run: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
    { label: "Bold", Icon: Bold, mark: "bold", run: () => editor.chain().focus().toggleBold().run() },
    { label: "Italic", Icon: Italic, mark: "italic", run: () => editor.chain().focus().toggleItalic().run() },
    { label: "Strikethrough", Icon: Strikethrough, mark: "strike", run: () => editor.chain().focus().toggleStrike().run() },
    { label: "Bullet list", Icon: List, mark: "bulletList", run: () => editor.chain().focus().toggleBulletList().run() },
    { label: "Numbered list", Icon: ListOrdered, mark: "orderedList", run: () => editor.chain().focus().toggleOrderedList().run() },
  ];
  return (
    <div role="group" aria-label="Formatting" className="flex items-center gap-0.5">
      {commands.map(({ label, Icon, mark, run }) => (
        <button
          key={mark}
          type="button"
          title={label}
          aria-label={label}
          aria-pressed={editor.isActive(mark)}
          onMouseDown={(event) => event.preventDefault()}
          onClick={run}
          className="grid size-8 place-items-center rounded-lg text-stone-600 hover:bg-stone-200 aria-pressed:bg-stone-200 aria-pressed:text-stone-950"
        >
          <Icon size={16} aria-hidden />
        </button>
      ))}
    </div>
  );
}

export function ProposalEditor({ draft, open }: Props) {
  const [source /*, setSource */] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const [editor, setEditor] = useState<Editor>();
  const rendered = useRef("");
  const cursor = useRef<number | null>(0);
  const [composition, setComposition] = useState(0);
  const [, refresh] = useState(0);
  const { document: text, caret, edit } = draft;

  useLayoutEffect(() => {
    const instance = createEditor(host.current!, source);
    rendered.current = "";
    setEditor(instance);
    return () => instance.destroy();
  }, [source]);

  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const update = () => {
      const previous = rendered.current;
      rendered.current = source ? editor.state.doc.textContent : editor.getMarkdown();
      edit(previous, rendered.current);
    };
    const redraw = () => refresh((n) => n + 1);
    editor.on("update", update);
    editor.on("selectionUpdate", redraw);
    return () => {
      editor.off("update", update);
      editor.off("selectionUpdate", redraw);
    };
  }, [editor, edit, source]);

  useLayoutEffect(() => {
    if (editor && !editor.isDestroyed && !editor.view.composing) {
      syncEditor(editor, source, rendered.current, text, caret);
      rendered.current = text;
      // Follow edits initiated from chat without pulling a typing user away
      // from their own selection. The table may also scroll horizontally.
      if (open && caret !== null && !editor.isFocused) {
        const marker = editor.view.dom.querySelector('[data-label="AI"]');
        marker?.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    }
  }, [editor, text, caret, source, composition, open]);

  useLayoutEffect(() => {
    if (!open || !editor || editor.isDestroyed) return;
    const frame = requestAnimationFrame(() => {
      if (cursor.current !== null) {
        const { doc, tr } = editor.state;
        const pos = position(doc, rendered.current, cursor.current);
        editor.view.dispatch(tr.setSelection(TextSelection.near(doc.resolve(pos))).scrollIntoView());
        cursor.current = null;
      }
      editor.view.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open, editor]);

  function downloadProposal() {
    const file = new Blob([text], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "Proposal.md";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* Visual/Markdown switching is temporarily disabled.
  function switchMode(next: boolean) {
    if (source === next || !editor) return;
    cursor.current = position(editor.state.doc, text, editor.state.selection.head, true);
    setSource(next);
  }
  */

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pl-5 pr-14 pt-4">
        {/* <div role="tablist" aria-label="Proposal view" className="flex rounded-xl bg-stone-200/80 p-1">
          {["Visual", "Markdown"].map((label, index) => (
            <button
              key={label}
              type="button"
              role="tab"
              aria-selected={source === Boolean(index)}
              aria-controls="proposal-panel"
              onClick={() => switchMode(Boolean(index))}
              onKeyDown={(event) => {
                if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                  event.preventDefault();
                  switchMode(!source);
                }
              }}
              className="rounded-lg px-3 py-1 text-sm font-medium text-stone-600 aria-selected:bg-white aria-selected:text-stone-950 aria-selected:shadow-sm"
            >
              {label}
            </button>
          ))}
        </div> */}
        {!source && editor && !editor.isDestroyed && <Formatting editor={editor} />}
      </div>
      {caret !== null && (
        <div role="status" className="flex items-center gap-2 px-5 pt-3 text-xs text-violet-700">
          <span className="size-2 rounded-full bg-violet-600 motion-safe:animate-pulse" />
          AI is editing
        </div>
      )}
      {draft.alternative && (
        <div className="mx-5 mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
          Your edits were kept where changes overlapped.
          <details>
            <summary className="cursor-pointer font-medium">Review AI draft</summary>
            <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words text-xs">{draft.alternative}</pre>
          </details>
          <button type="button" className="mt-1 underline" onClick={draft.dismiss}>Dismiss</button>
        </div>
      )}
      <div ref={host} onCompositionEnd={() => setComposition((n) => n + 1)}
        id="proposal-panel" role="region" aria-label={source ? "Markdown" : "Visual"}
        className="min-h-0 flex-1 overflow-y-auto px-7 pb-12 pt-7" />
      <div className="shrink-0 px-5 pt-3 pb-[calc(var(--chat-gutter)+env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={downloadProposal}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-stone-900 px-4 text-sm font-medium text-white hover:bg-stone-800"
        >
          <Download size={16} aria-hidden />
          Download Proposal.md
        </button>
      </div>
    </>
  );
}
