// @/components/chat.tsx
"use client";

import dynamic from "next/dynamic";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  FileText,
  PanelRightOpen,
  Square,
  X,
} from "lucide-react";
import { Fragment, useLayoutEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Shell } from "@intentface/ui/shell";
import { Composer, type ComposerSubmitData } from "@intentface/ui/composer";
import { Message } from "@intentface/ui/message";
import { Thread, useThread } from "@intentface/ui/thread";
import { ProposalEditor } from "./proposal-editor";
import { useProposal } from "./use-proposal";
import { EventResults } from "./event-results";
import { ToolActivity } from "./tool-activity";
import type { CopilotMessage } from "@/lib/agents/planner";
import { MAX_PROPOSAL_EVENTS, type ScoutPick } from "@/lib/events";
import type { MockMode } from "@/lib/config";

const BackgroundShader = dynamic(() =>
  import("./background-shader").then((module) => module.BackgroundShader),
);

const introTitle = "Search and find Tech & AI Events";
const introLetters = Array.from(introTitle.matchAll(/\S+/g), (match) => (
  <Fragment key={match.index}>
    {match.index > 0 && " "}
    <span className="inline-block">
      {Array.from(match[0], (letter, i) => (
        <span
          key={i}
          className="chat-title-letter inline-block"
          style={{ transitionDelay: `calc(var(--intro-delay) + ${(match.index + i) * 8}ms)` }}
        >
          {letter}
        </span>
      ))}
    </span>
  </Fragment>
));

const chatColumn =
  "mx-auto w-[calc(100%-2*var(--chat-gutter))] max-w-screen-md";

function useChatViewport() {
  const shell = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    const root = shell.current;
    if (!viewport || !root) return;

    // iOS can pan the viewport as well as shrink it when the keyboard opens.
    // Pan the full shell (including the shader), but shrink only its panels.
    const sync = () => {
      if (viewport.scale !== 1) return;
      root.style.top = `${viewport.offsetTop}px`;
      root.style.setProperty("--chat-height", `${viewport.height}px`);
    };
    sync();
    viewport.addEventListener("resize", sync);
    viewport.addEventListener("scroll", sync);
    return () => {
      viewport.removeEventListener("resize", sync);
      viewport.removeEventListener("scroll", sync);
    };
  }, []);

  return shell;
}

function ScrollToLatest() {
  const { isAtBottom, scrollToBottom } = useThread();

  return (
    <button
      type="button"
      inert={isAtBottom}
      aria-label="Scroll to latest"
      onClick={() => scrollToBottom()}
      className="composer-popover absolute bottom-full left-1/2 mb-3 grid size-8 -translate-x-1/2 place-items-center rounded-full bg-white text-stone-600 shadow-md ring-1 ring-black/10 hover:text-app-deep-blue"
    >
      <ArrowDown size={16} aria-hidden />
    </button>
  );
}

function SelectionCount({ count }: { count: number }) {
  // Keep the last count painted while the inert toolbar fades out.
  const [lastCount, setLastCount] = useState(count);
  if (count > 0 && count !== lastCount) setLastCount(count);

  return (
    <span role="status" className="mr-auto text-stone-700">
      {lastCount} of {MAX_PROPOSAL_EVENTS} selected
    </span>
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
  const shell = useChatViewport();
  // useChat keeps the conversation and streams the answers in.
  // CopilotMessage makes every part of a message fully typed.
  const {
    messages,
    sendMessage,
    status,
    stop,
    error,
    experimental_queuedMessages: queue,
    experimental_removeQueuedMessage: removeQueued,
  } = useChat<CopilotMessage>({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
    // Cards are selectable while the search summary is still streaming.
    experimental_queue: true,
    onFinish({ isAbort, isError, finishReason }) {
      if (isAbort || isError || finishReason === "interrupted") {
        for (const message of queue) removeQueued(message.id);
      }
    },
  });

  const busy = status === "submitted" || status === "streaming";
  const backgroundPhase = busy
    ? "thinking"
    : !error && messages.at(-1)?.role === "assistant"
      ? "results-ready"
      : "landing";
  const draft = useProposal(messages, busy);
  const { proposal, document } = draft;
  const [proposalOpen, setProposalOpen] = useState(false);
  const sidebarToggle = useRef<HTMLButtonElement>(null);

  function closeProposal() {
    setProposalOpen(false);
    sidebarToggle.current?.focus();
  }

  const [selected, setSelected] = useState<ScoutPick[]>([]);
  const queuedDraft = queue[0];
  const writing = busy && messages.at(-1)?.parts.some(
    (part) => part.type === "tool-writeProposal",
  );

  function toggleEvent(event: ScoutPick) {
    setSelected((current) => {
      if (current.some((item) => item.slug === event.slug)) {
        return current.filter((item) => item.slug !== event.slug);
      }
      return current.length < MAX_PROPOSAL_EVENTS
        ? [...current, event]
        : current;
    });
  }

  function submitSelection() {
    if (writing || queuedDraft || !selected.length) return;
    const text = [
      "Please draft a proposal for these events.",
      ...selected.map(
        (event) => `• ${event.title} (${event.start.slice(0, 10)})`,
      ),
    ].join("\n");
    const selectedSlugs = selected.map((event) => event.slug);
    draft.begin();
    void sendMessage({ text }, { body: { document, selectedSlugs } });
    setSelected([]);
  }

  function handleSubmit(data: ComposerSubmitData) {
    if (busy || data.kind !== "message" || !data.text.trim()) return;
    draft.begin();
    void sendMessage({ text: data.text }, { body: { document } });
  }

  return (
    <Shell.Root
      ref={shell}
      open={proposalOpen}
      onOpenChange={setProposalOpen}
      data-mock-mode={mockMode || undefined}
      className="group/shell fixed inset-x-0 top-0 flex h-full overflow-hidden bg-stone-100 [--chat-gutter:1rem] sm:[--chat-gutter:1.5rem]"
    >
      <Shell.Viewport className="chat-viewport relative isolate h-full min-w-0 flex-1">
        <BackgroundShader phase={backgroundPhase} />
        <Thread.Root
          autoScroll="follow"
          className="group/thread chat-panel relative isolate w-full overflow-hidden [--thread-inset-top:var(--chat-gutter)] [--thread-composer-gap:1.5rem]"
        >
          <h1
            aria-hidden={messages.length > 0}
            className="chat-title pointer-events-none absolute inset-0 grid place-items-center px-[var(--chat-gutter)] text-balance text-center text-xl font-medium tracking-tight text-stone-900 sm:text-3xl"
          >
            <span className="sr-only">{introTitle}</span>
            <span aria-hidden>{introLetters}</span>
          </h1>
          <Thread.Viewport className="chat-scroll h-full w-full overflow-x-hidden overflow-y-auto [container-type:inline-size] [overflow-anchor:auto]">
            <Thread.Content
              role="log"
              aria-label="Conversation"
              className={`${chatColumn} chat-stack min-h-full pb-[var(--thread-inset-bottom)] pt-[var(--thread-inset-top)]`}
            >
              {groupTurns(messages).map((turn) => (
                <Message.Turn
                  key={turn[0].id}
                  className="chat-stack last:min-h-[var(--thread-turn-min-height)]"
                >
                  {turn.map((message) => (
                    <Message.Root
                      key={message.id}
                      role={message.role}
                      aria-label={message.role}
                      className={
                        message.role === "user"
                          ? "max-w-[75%] self-end rounded-3xl bg-white px-4 py-2"
                          : "chat-stack w-full empty:hidden"
                      }
                    >
                      {message.parts.map((part, index) => {
                        switch (part.type) {
                          case "text":
                            return message.role === "assistant" ? (
                              <div key={index} className="chat-stack chat-markdown empty:hidden">
                                <Markdown remarkPlugins={[remarkGfm]} skipHtml>
                                  {part.text}
                                </Markdown>
                              </div>
                            ) : (
                              <Message.Text
                                key={index}
                                className="whitespace-pre-wrap [overflow-wrap:anywhere]"
                              >
                                {part.text}
                              </Message.Text>
                            );
                          case "tool-scoutEvents":
                            return (
                              <Fragment key={part.toolCallId}>
                                <ToolActivity
                                  part={part}
                                  active={busy && message === messages.at(-1)}
                                />
                                {part.output && (
                                  <EventResults
                                    searches={part.output.searches}
                                    selected={selected}
                                    onToggle={toggleEvent}
                                  />
                                )}
                              </Fragment>
                            );
                          case "tool-writeProposal":
                            if (part !== proposal) {
                              return (
                                <ToolActivity
                                  key={part.toolCallId}
                                  part={part}
                                  active={busy && message === messages.at(-1)}
                                />
                              );
                            }
                            return (
                              <Shell.Trigger
                                key={part.toolCallId}
                                className="flex w-full items-center gap-3 rounded-2xl bg-white p-4 text-left text-sm font-medium text-stone-900 shadow-sm ring-1 ring-black/5 transition-colors hover:bg-stone-200 focus-visible:bg-stone-200"
                              >
                                <FileText
                                  size={18}
                                  aria-hidden
                                  className="shrink-0 text-app-deep-blue"
                                />
                                {proposalOpen
                                  ? "Hide proposal"
                                  : "Open proposal"}
                                <ArrowUpRight
                                  size={18}
                                  aria-hidden
                                  className="ml-auto shrink-0"
                                />
                              </Shell.Trigger>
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

          <Thread.Composer
            className={`${chatColumn} absolute inset-x-0 bottom-0 pb-[calc(var(--chat-gutter)+env(safe-area-inset-bottom))]`}
          >
            <ScrollToLatest />
            <div className="proposal-actions relative z-10">
              <div className="composer-popover min-h-0" inert={!selected.length && !queuedDraft}>
                <div className="mb-3 flex flex-wrap items-baseline gap-3 rounded-2xl bg-white p-2 pl-4 text-sm shadow-sm">
                  {queuedDraft ? (
                    <>
                      <span role="status" className="mr-auto">
                        Draft queued until this reply finishes
                      </span>
                      <button
                        type="button"
                        className="px-4 py-2 hover:underline"
                        onClick={() => removeQueued(queuedDraft.id)}
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <SelectionCount count={selected.length} />
                      <button
                        type="button"
                        onClick={() => setSelected([])}
                        className="py-2 text-stone-600 hover:underline"
                      >
                        Clear
                      </button>
                      <button
                        type="button"
                        disabled={writing}
                        onClick={submitSelection}
                        className="rounded-full bg-stone-900 px-4 py-2 font-medium text-white hover:bg-stone-800 disabled:bg-stone-200 disabled:text-stone-600"
                      >
                        Draft proposal
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
            <Composer.Root onSubmit={handleSubmit} isSubmitting={busy}>
              <Composer.Container className="relative z-20 flex cursor-text items-end gap-3 rounded-[28px] bg-white py-2 pl-5 pr-2 text-stone-900 shadow-md ring-1 ring-inset ring-black/5 focus-within:ring-app-deep-blue">
                <Composer.Textarea
                  aria-label="Message"
                  className="max-h-40 min-w-0 flex-1 overflow-y-auto py-2 leading-6 [&_[data-composer-editor]]:w-full [&_[data-composer-editor]]:outline-none"
                >
                  <Composer.Placeholder
                    placeholder="Say something..."
                    className="text-app-gray"
                  />
                </Composer.Textarea>
                <Composer.Actions>
                  <Composer.Submit
                    isGenerating={busy}
                    onStop={stop}
                    aria-label={busy ? "Stop response" : "Send message"}
                    className={`grid size-10 place-items-center rounded-full text-stone-950 ${
                      busy ? "bg-app-orange" : "composer-send bg-transparent"
                    }`}
                  >
                    {busy ? (
                      <Square size={14} fill="currentColor" />
                    ) : (
                      <ArrowUp size={20} />
                    )}
                  </Composer.Submit>
                </Composer.Actions>
              </Composer.Container>
            </Composer.Root>
          </Thread.Composer>
        </Thread.Root>
      </Shell.Viewport>

      {messages.length > 0 && (
        <button
          ref={sidebarToggle}
          type="button"
          aria-label={proposalOpen ? "Close proposal" : "Open sidebar"}
          aria-expanded={proposalOpen}
          onClick={() => setProposalOpen(!proposalOpen)}
          onKeyDown={(event) => {
            if (event.key === "Escape" && proposalOpen) closeProposal();
          }}
          className="sidebar-toggle absolute right-3 top-4 z-30 grid size-9 place-items-center rounded-full text-stone-600 hover:bg-stone-200 hover:text-stone-900"
        >
          {proposalOpen ? (
            <X size={18} aria-hidden />
          ) : (
            <PanelRightOpen size={18} aria-hidden className="opacity-60" />
          )}
        </button>
      )}

      {messages.length > 0 && (
        <Shell.Sidebar
          side="right"
          inert={!proposalOpen}
          role="complementary"
          aria-label="Proposal"
          onKeyDown={(event) => {
            if (event.key === "Escape") closeProposal();
          }}
          className="chat-panel proposal-sidebar relative flex w-full shrink-0 flex-col bg-inherit text-stone-900"
        >
          <Shell.Grip
            aria-label="Resize proposal"
            className="absolute inset-y-0 right-full z-10 mr-1 hidden w-3 cursor-col-resize touch-none select-none items-center justify-center after:h-10 after:w-1 after:rounded-full after:bg-stone-400 hover:after:bg-stone-700 focus-visible:after:bg-stone-700 data-[resizing]:after:bg-stone-700 md:flex"
          />
          <ProposalEditor draft={draft} open={proposalOpen} />
        </Shell.Sidebar>
      )}
    </Shell.Root>
  );
}
