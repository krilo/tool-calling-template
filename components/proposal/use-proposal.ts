import { useCallback, useReducer } from "react";
import type { CopilotMessage } from "@/lib/agents/planner";
import { initialProposal, mapOffset, proposalReducer } from "@/lib/proposal/merge";

export function useProposal(messages: CopilotMessage[], busy: boolean) {
  const [draft, dispatch] = useReducer(proposalReducer, initialProposal);
  const edit = useCallback((previous: string, text: string) => {
    dispatch({ type: "edit", previous, text });
  }, []);

  const proposal = messages.flatMap(message => message.parts)
    .filter(part => part.type === "tool-writeProposal")
    .findLast(part => part.output?.status === "done" && part.output.markdown.trim());
  const latest = busy && draft.completed
    ? messages.at(-1)?.parts.findLast(part => part.type === "tool-writeProposal")?.output
    : undefined;
  const { revision } = draft;

  // Consume each completed call once. Only revisions have streaming carets.
  if (proposal?.output && proposal.toolCallId !== draft.completed) {
    dispatch({ type: "complete", id: proposal.toolCallId, markdown: proposal.output.markdown });
  } else if (latest?.status === "writing" && latest.caret !== undefined) {
    if (revision?.preview !== latest.markdown || revision.caret !== latest.caret) {
      dispatch({ type: "preview", markdown: latest.markdown, caret: latest.caret });
    }
  } else if (revision) {
    dispatch({ type: "cancel" });
  }

  return {
    proposal,
    document: draft.text,
    alternative: draft.alternative,
    caret: revision ? mapOffset(revision.preview, draft.text, revision.caret) : null,
    begin: () => dispatch({ type: "begin" }),
    edit,
    dismiss: () => dispatch({ type: "dismiss" }),
  };
}
