import { useCallback, useState } from "react";
import type { CopilotMessage } from "@/lib/agents/planner";
import { beginProposal, mergeProposal, updateProposal, writerOffset } from "@/lib/proposal-merge";

export function useProposal(messages: CopilotMessage[], busy: boolean) {
  const calls = messages.flatMap((message) => message.parts)
    .filter((part) => part.type === "tool-writeProposal");
  const proposal = calls.findLast(
    (part) => part.output?.status === "done" && part.output.markdown.trim(),
  );
  const latest = calls.at(-1);
  const output = latest?.output;
  const [draft, setDraft] = useState(() => beginProposal(""));
  const [completed, setCompleted] = useState<string>();
  const edit = useCallback((previous: string, text: string) => {
    setDraft((current) => {
      // Input methods can finish composing after a remote update arrived.
      const merged = mergeProposal(previous, text, current.text);
      return {
        ...current,
        text: merged.text,
        alternative: merged.conflict ? current.text : current.alternative,
      };
    });
  }, [setDraft]);

  // Only a completed first draft unlocks the editor. Later runs can be
  // observed live, even when the sidebar is closed.
  if (proposal?.output && proposal.toolCallId !== completed) {
    setCompleted(proposal.toolCallId);
    setDraft(updateProposal(draft, proposal.output.markdown, true));
  } else if (completed && busy && latest && messages.at(-1)?.parts.includes(latest) && output?.status === "writing") {
    if (draft.stream !== output.markdown) {
      setDraft(updateProposal(draft, output.markdown, false));
    }
  } else if (draft.stream !== undefined) {
    // Cancelled or failed. Revert only the Writer's partial changes.
    setDraft(updateProposal(draft, draft.base, true));
  }

  return {
    proposal,
    document: draft.text,
    alternative: draft.alternative,
    caret: draft.stream === undefined ? null : writerOffset(draft.stream, draft.text),
    begin: () => setDraft({ ...beginProposal(draft.text), alternative: draft.alternative }),
    edit,
    dismiss: () => setDraft((current) => ({ ...current, alternative: undefined })),
  };
}
