// @/components/chat.tsx
"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { ArrowDown, ArrowUp, FileText, PanelRightOpen, Square, X } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { Shell } from "@intentface/ui/shell";
import { Composer, type ComposerSubmitData } from "@intentface/ui/composer";
import { Message } from "@intentface/ui/message";
import { Thread, useThread } from "@intentface/ui/thread";
import { EventResults } from "./event-results";
import { ToolActivity } from "./tool-activity";
import type { CopilotMessage } from "@/lib/agents/planner";
import { MAX_PROPOSAL_EVENTS, type ScoutPick } from "@/lib/events";
import type { MockMode } from "@/lib/config";

const chatColumn = "mx-auto w-[calc(100%-2*var(--chat-gutter))] max-w-screen-md";

function ScrollToLatest() {
  const { isAtBottom, scrollToBottom } = useThread();

  if (isAtBottom) return null;

  return (
    <button
      type="button"
      aria-label="Scroll to latest"
      onClick={() => scrollToBottom()}
      className="absolute bottom-full left-1/2 mb-3 grid size-8 -translate-x-1/2 place-items-center rounded-full bg-white text-stone-600 shadow-md ring-1 ring-black/10 hover:text-stone-900"
    >
      <ArrowDown size={16} aria-hidden />
    </button>
  );
}

function groupTurns(messages: CopilotMessage[]) {
  const turns: CopilotMessage[][] = [];
  for (const message of messages) {
    const current = turns.at(-1);
    if (!current || message.role === "user") turns.push([message]);
    else current.push(message);
  }
  return turns;
}

export function Chat({ mockMode }: { mockMode: MockMode }) {
  // The proposal document. Henna can type in it, and so can the Writer.
  const [document, setDocument] = useState("");

  // useChat keeps the conversation and streams the answers in.
  // CopilotMessage makes every part of a message fully typed.
  const { messages, sendMessage, status, stop, error } =
    useChat<CopilotMessage>({
      transport: new DefaultChatTransport({ api: "/api/chat" }),
    });

  // Keep the last complete document available during a revision or a failed run.
  const proposals = messages
    .flatMap((message) => message.parts)
    .filter((part) => part.type === "tool-writeProposal");
  const proposal = proposals.findLast(
    (part) => part.output?.status === "done" && part.output.markdown.trim(),
  );
  const [proposalOpen, setProposalOpen] = useState(false);
  const openButton = useRef<HTMLButtonElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!proposalOpen) return;
    const frame = requestAnimationFrame(() => editor.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [proposalOpen]);

  const [appliedId, setAppliedId] = useState<string>();
  if (proposal?.output && proposal.toolCallId !== appliedId) {
    setAppliedId(proposal.toolCallId);
    setDocument(proposal.output.markdown);
  }

  function closeProposal() {
    setProposalOpen(false);
    requestAnimationFrame(() => openButton.current?.focus());
  }

  const busy = status === "submitted" || status === "streaming";

  const [selected, setSelected] = useState<ScoutPick[]>([]);

  function toggleEvent(event: ScoutPick) {
    setSelected((current) => {
      if (current.some((item) => item.slug === event.slug)) {
        return current.filter((item) => item.slug !== event.slug);
      }
      return current.length < MAX_PROPOSAL_EVENTS ? [...current, event] : current;
    });
  }

  function submitSelection() {
    if (busy || !selected.length) return;
    const text = [
      "Please draft a proposal for these events.",
      ...selected.map((event) => `• ${event.title} (${event.start.slice(0, 10)})`),
    ].join("\n");
    const selectedSlugs = selected.map((event) => event.slug);
    void sendMessage({ text }, { body: { document, selectedSlugs } });
    setSelected([]);
  }

  function handleSubmit(data: ComposerSubmitData) {
    if (busy || data.kind !== "message" || !data.text.trim()) return;
    void sendMessage({ text: data.text }, { body: { document } });
  }

  return (
    <Shell.Root
      open={proposalOpen}
      onOpenChange={setProposalOpen}
      data-mock-mode={mockMode || undefined}
      className="group/shell relative flex h-dvh w-full overflow-hidden bg-stone-100"
    >
      <Shell.Viewport className="chat-viewport h-full min-w-0 flex-1">
        <Thread.Root
          autoScroll="follow"
          className="group/thread relative h-full w-full overflow-hidden [--chat-gutter:1rem] sm:[--chat-gutter:1.5rem] [--thread-inset-top:var(--chat-gutter)] [--thread-composer-gap:1.5rem]"
        >
          <Thread.Viewport className="h-full w-full overflow-x-hidden overflow-y-auto [overflow-anchor:auto]">
            <Thread.Content
              role="log"
              aria-label="Conversation"
              className={`${chatColumn} flex min-h-full flex-col gap-6 pb-[var(--thread-inset-bottom)] pt-[var(--thread-inset-top)]`}
            >
              {messages.length === 0 && (
                <p>Ask for tech and AI events to send people to.</p>
              )}
              {groupTurns(messages).map((turn) => (
                <Message.Turn
                  key={turn[0].id}
                  className="flex flex-col gap-6 last:min-h-[var(--thread-turn-min-height)]"
                >
                  {turn.map((message) => (
                    <Message.Root
                      key={message.id}
                      role={message.role}
                      aria-label={message.role}
                      className={
                        message.role === "user"
                          ? "max-w-[75%] self-end rounded-3xl bg-stone-200 px-4 py-2"
                          : "flex w-full flex-col gap-3"
                      }
                    >
                      {message.parts.map((part, index) => {
                        switch (part.type) {
                          case "text":
                            return (
                              <Message.Text
                                key={index}
                                className="whitespace-pre-wrap [overflow-wrap:anywhere]"
                              >
                                {part.text}
                              </Message.Text>
                            );
                          case "tool-scoutEvents":
                          case "tool-writeProposal":
                            if (part === proposal) {
                              return (
                                <Shell.Trigger
                                  key={part.toolCallId}
                                  ref={openButton}
                                  className="flex items-center gap-3 self-start rounded-2xl bg-white px-4 py-3 text-sm font-medium text-stone-900 shadow-sm ring-1 ring-black/5 hover:ring-black/20"
                                >
                                  <FileText size={18} aria-hidden />
                                  {proposalOpen ? "Hide proposal" : "Open proposal"}
                                  <PanelRightOpen size={16} aria-hidden className="text-stone-500" />
                                </Shell.Trigger>
                              );
                            }
                            return (
                              <Fragment key={part.toolCallId}>
                                <ToolActivity
                                  part={part}
                                  active={busy && message === messages.at(-1)}
                                />
                                {part.type === "tool-scoutEvents" && part.output && (
                                  <EventResults
                                    searches={part.output.searches}
                                    selected={selected}
                                    onToggle={toggleEvent}
                                  />
                                )}
                              </Fragment>
                            );
                          default:
                            return null;
                        }
                      })}
                    </Message.Root>
                  ))}
                </Message.Turn>
              ))}
              {error && <p role="alert">Error: {error.message}</p>}
            </Thread.Content>
          </Thread.Viewport>

          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-[var(--thread-inset-top)] bg-gradient-to-b from-stone-100 to-stone-100/0 motion-safe:transition-opacity group-data-[at-top]/thread:opacity-0"
          />
          <Thread.Composer
            className={`${chatColumn} absolute inset-x-0 bottom-0 bg-stone-100 pb-[calc(var(--chat-gutter)+env(safe-area-inset-bottom))]`}
          >
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-full h-12 bg-gradient-to-t from-stone-100 to-stone-100/0 motion-safe:transition-opacity group-data-[at-bottom]/thread:opacity-0"
            />
            <ScrollToLatest />
            {selected.length > 0 && (
              <div className="mb-2 flex flex-wrap items-center gap-3 rounded-2xl bg-white p-2 pl-4 text-sm shadow-sm ring-1 ring-black/5">
                <span role="status" className="mr-auto text-stone-700">
                  {selected.length} of {MAX_PROPOSAL_EVENTS} selected
                </span>
                <button
                  type="button"
                  onClick={() => setSelected([])}
                  className="py-2 text-stone-600 hover:underline"
                >
                  Clear
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={submitSelection}
                  className="rounded-full bg-stone-900 px-4 py-2 font-medium text-white disabled:bg-stone-400"
                >
                  Draft proposal
                </button>
              </div>
            )}
            <Composer.Root onSubmit={handleSubmit} isSubmitting={busy}>
              <Composer.Container className="flex cursor-text items-end gap-3 rounded-[28px] bg-white py-2 pl-5 pr-2 text-stone-900 shadow-md ring-1 ring-inset ring-black/5">
                <Composer.Textarea
                  aria-label="Message"
                  className="max-h-40 min-w-0 flex-1 overflow-y-auto py-2 leading-6 [&_[data-composer-editor]]:w-full [&_[data-composer-editor]]:outline-none"
                >
                  <Composer.Placeholder placeholder="Say something..." className="text-stone-500" />
                </Composer.Textarea>
                <Composer.Actions>
                  <Composer.Submit
                    isGenerating={busy}
                    onStop={stop}
                    aria-label={busy ? "Stop response" : "Send message"}
                    className="grid size-10 place-items-center rounded-full bg-stone-900 text-white disabled:bg-stone-200 disabled:text-stone-500"
                  >
                    {busy ? <Square size={14} fill="currentColor" /> : <ArrowUp size={20} />}
                  </Composer.Submit>
                </Composer.Actions>
              </Composer.Container>
            </Composer.Root>
          </Thread.Composer>
        </Thread.Root>
      </Shell.Viewport>

      {proposal && (
        <Shell.Sidebar
          side="right"
          inert={!proposalOpen}
          role="complementary"
          aria-label="Proposal"
          onKeyDown={(event) => {
            if (event.key === "Escape") closeProposal();
          }}
          className="proposal-sidebar relative flex h-full w-full shrink-0 flex-col bg-inherit text-stone-900"
        >
          <Shell.Grip
            aria-label="Resize proposal"
            className="absolute inset-y-0 left-0 z-10 hidden w-3 -translate-x-1/2 cursor-col-resize touch-none select-none items-center justify-center after:h-10 after:w-1 after:rounded-full after:bg-stone-400 hover:after:bg-stone-700 focus-visible:after:bg-stone-700 data-[resizing]:after:bg-stone-700 md:flex"
          />
          <button
            type="button"
            aria-label="Close proposal"
            onClick={closeProposal}
            className="absolute right-3 top-4 grid size-9 place-items-center rounded-full text-stone-600 hover:bg-stone-200 hover:text-stone-900"
          >
            <X size={18} aria-hidden />
          </button>
          <textarea
            ref={editor}
            aria-label="Proposal text"
            className="min-h-0 flex-1 resize-none bg-transparent p-5 pr-14 leading-7 focus:outline-none"
            value={document}
            onChange={(event) => setDocument(event.target.value)}
          />
        </Shell.Sidebar>
      )}
    </Shell.Root>
  );
}
