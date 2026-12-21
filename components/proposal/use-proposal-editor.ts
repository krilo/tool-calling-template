import { useLayoutEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { createEditor, syncEditor } from "./proposal-editor-core";

export type ProposalDraft = {
  document: string;
  caret: number | null;
  alternative?: string;
  edit: (previous: string, text: string) => void;
  dismiss: () => void;
};

export function useProposalEditor({ document: text, caret, edit }: ProposalDraft, open: boolean) {
  const host = useRef<HTMLDivElement>(null);
  const rendered = useRef("");
  const [editor, setEditor] = useState<Editor>();

  useLayoutEffect(() => {
    const instance = createEditor(host.current!);
    rendered.current = "";
    instance.on("update", () => {
      const previous = rendered.current;
      rendered.current = instance.getMarkdown();
      edit(previous, rendered.current);
    });
    setEditor(instance);
    return () => instance.destroy();
  }, [edit]);

  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed) return;
    function synchronize(instance: Editor) {
      syncEditor(instance, rendered.current, text, caret);
      rendered.current = text;
      if (open && caret !== null && !instance.isFocused) {
        instance.view.dom.querySelector('[data-writer="ai"]')
          ?.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    }

    if (!editor.view.composing) {
      synchronize(editor);
      return;
    }
    // Let ProseMirror flush the final composition transaction before applying a preview.
    const element = editor.view.dom;
    let frame: number;
    const resume = () => { frame = requestAnimationFrame(() => synchronize(editor)); };
    element.addEventListener("compositionend", resume, { once: true });
    return () => {
      element.removeEventListener("compositionend", resume);
      cancelAnimationFrame(frame);
    };
  }, [editor, text, caret, open]);

  useLayoutEffect(() => {
    if (!open || !editor || editor.isDestroyed) return;
    const frame = requestAnimationFrame(() => editor.view.focus());
    return () => cancelAnimationFrame(frame);
  }, [open, editor]);

  return { host, editor };
}
