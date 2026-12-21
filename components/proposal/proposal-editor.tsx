"use client";

import { useCallback, useSyncExternalStore } from "react";
import { Bold, Download, Heading2, Italic, List, ListOrdered, Strikethrough } from "lucide-react";
import type { Editor } from "@tiptap/core";
import { useProposalEditor, type ProposalDraft } from "./use-proposal-editor";

type Props = {
  draft: ProposalDraft;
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
  const subscribe = useCallback((notify: () => void) => {
    editor.on("transaction", notify);
    return () => { editor.off("transaction", notify); };
  }, [editor]);
  const active = useSyncExternalStore(subscribe, () =>
    commands.filter(({ mark }) => editor.isActive(mark)).map(({ mark }) => mark).join(" "),
  ).split(" ");

  return (
    <div role="group" aria-label="Formatting" className="flex items-center gap-0.5">
      {commands.map(({ label, Icon, mark, run }) => (
        <button
          key={mark}
          type="button"
          title={label}
          aria-label={label}
          aria-pressed={active.includes(mark)}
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
  const { host, editor } = useProposalEditor(draft, open);
  const { document: text, caret } = draft;

  function downloadProposal() {
    const file = new Blob([text], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "Proposal.md";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pl-5 pr-14 pt-4">
        {editor && !editor.isDestroyed && <Formatting editor={editor} />}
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
      <div ref={host}
        role="region" aria-label="Visual"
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
