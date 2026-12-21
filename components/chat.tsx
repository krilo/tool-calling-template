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
import styles from "./chat.module.css";
import { ProposalEditor } from "./proposal/proposal-editor";
import { useProposal } from "./proposal/use-proposal";
import { EventResults } from "./event-results";
import { ToolActivity } from "./tool-activity";
import type { CopilotMessage } from "@/lib/agents/planner";
import { MAX_PROPOSAL_EVENTS, type ScoutPick } from "@/lib/events";
import type { MockMode } from "@/lib/config";

const BackgroundShader = dynamic(() =>
  import("./background-shader").then((module) => module.BackgroundShader),
);

const popover = `${styles.popover} [&[inert]]:invisible [&[inert]]:opacity-0 [&[inert]]:[translate:0_10px]`;

const introTitle = "Search and find Tech & AI Events";
const introLetters = Array.from(introTitle.matchAll(/\S+/g), (match) => (
  <Fragment key={match.index}>
    {match.index > 0 && " "}
    <span className="inline-block">
      {Array.from(match[0], (letter, i) => (
        <span
          key={i}
          className={`${styles.letter} inline-block motion-safe:transition-[opacity,transform] motion-safe:duration-150 motion-safe:ease-out
            motion-safe:group-aria-[hidden=true]/title:opacity-0 motion-safe:group-aria-[hidden=true]/title:[transform:translateY(-10px)]`}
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

    // Keep the full-height shader under the keyboard's translucent toolbar.
    // Only the panels should end at the visible viewport's bottom edge.
    const sync = () => {
      if (viewport.scale !== 1) return;
      root.style.setProperty("--chat-height", `${viewport.height}px`);
      if (viewport.pageTop > 0 && root.querySelector("[data-composer-editor]:focus")) {
        window.scrollTo({ top: 0, behavior: "instant" });
      }
      // WebKit can pan independently of the document, even at scrollY = 0.
      root.style.top = `${viewport.offsetTop}px`;
    };
    sync();
    window.addEventListener("scroll", sync);
    viewport.addEventListener("resize", sync);
    viewport.addEventListener("scroll", sync);
    return () => {
      window.removeEventListener("scroll", sync);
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
      className={`${popover} absolute bottom-full left-1/2 mb-3 grid size-8 -translate-x-1/2 place-items-center rounded-full bg-white text-stone-600 shadow-md ring-1 ring-black/10 hover:text-app-deep-blue`}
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
  const latest = messages.at(-1);
  // The stream can start with metadata or an empty text part.
  const thinking = busy && latest && (
    latest.role === "user" ||
    !latest.parts.some((part) =>
      part.type === "tool-scoutEvents" ||
      part.type === "tool-writeProposal" ||
      (part.type === "text" && part.text.trim().length > 0)
    )
  );
  const backgroundPhase = busy
    ? "thinking"
    : !error && messages.at(-1)?.role === "assistant"
      ? "results-ready"
      : "landing";
  const draft = useProposal(messages, busy);
  const { proposal, document } = draft;
  const [proposalOpen, setProposalOpen] = useState(false);
  const proposalTrigger = useRef<HTMLButtonElement>(null);

  function closeProposal() {
    setProposalOpen(false);
    proposalTrigger.current?.focus();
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
      className="motion-safe:[--sidebar-duration:180ms] fixed inset-x-0 top-0 flex h-full overflow-hidden bg-stone-100 [--chat-gutter:1rem] sm:[--chat-gutter:1.5rem]"
    >
      <Shell.Viewport className="relative isolate h-full min-w-0 flex-1 compact:data-[state=expanded]:invisible
        motion-safe:data-[state=expanded]:[transition:visibility_0s_var(--sidebar-duration)]">
        <BackgroundShader phase={backgroundPhase} />
        <Thread.Root
          autoScroll="follow"
          className="group/thread h-[var(--chat-height,100dvh)] relative isolate w-full overflow-hidden [--thread-inset-top:var(--chat-gutter)] [--thread-composer-gap:1.5rem]"
        >
          <h1
            aria-hidden={messages.length > 0}
            className={`${styles.title} group/title pointer-events-none absolute inset-0 grid place-items-center px-[var(--chat-gutter)] text-balance text-center text-xl font-medium tracking-[-0.035em] text-stone-900 sm:text-3xl
              motion-reduce:aria-[hidden=true]:hidden motion-safe:[--intro-delay:1s] motion-safe:aria-[hidden=true]:[--intro-delay:0ms]`}
          >
            <span className="sr-only">{introTitle}</span>
            <span aria-hidden>{introLetters}</span>
          </h1>
          <Thread.Viewport className={`${styles.scroll} h-full w-full overflow-x-hidden overflow-y-auto [container-type:inline-size] [overflow-anchor:auto]`}>
            <Thread.Content
              role="log"
              aria-label="Conversation"
              className={`${chatColumn} flex flex-col gap-6 min-h-full pb-[var(--thread-inset-bottom)] pt-[var(--thread-inset-top)]`}
            >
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
                          ? "max-w-[75%] self-end rounded-3xl bg-[color-mix(in_srgb,var(--app-blue)_73%,black)] px-4 py-2 text-white"
                          : "flex flex-col gap-6 w-full empty:hidden"
                      }
                    >
                      {message.parts.map((part, index) => {
                        switch (part.type) {
                          case "text":
                            return message.role === "assistant" ? (
                              <div key={index} className={`${styles.markdown} flex flex-col gap-6 [overflow-wrap:anywhere] empty:hidden`}>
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
                                ref={proposalTrigger}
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
                  {thinking && turn.at(-1) === latest && <ToolActivity thinking />}
                </Message.Turn>
              ))}
              {error && <p role="alert">Error: {error.message}</p>}
            </Thread.Content>
          </Thread.Viewport>

          <Thread.Composer
            className={`${chatColumn} absolute inset-x-0 bottom-0 pb-[max(var(--chat-gutter),env(safe-area-inset-bottom))]`}
          >
            <ScrollToLatest />
            {/* Only the spacer resizes so the bottom-aligned toolbar keeps its height. */}
            <div
              className={`${styles.actions} relative z-10 grid grid-rows-[1fr] content-end items-end has-[>[inert]]:grid-rows-[0fr]
                motion-safe:transition-[grid-template-rows] motion-safe:duration-[120ms] motion-safe:ease-[cubic-bezier(0.2,0.8,0.2,1)]`}
            >
              <div className={`${popover} min-h-0`} inert={!selected.length && !queuedDraft}>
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
              <Composer.Container
                onPointerUpCapture={(event) => {
                  // Focus before the native tap can scroll the page to the old caret position.
                  if (event.pointerType !== "touch" || !event.isPrimary) return;
                  if ((event.target as Element).closest("button")) return;
                  const editor = event.currentTarget.querySelector<HTMLElement>("[data-composer-editor]");
                  editor?.focus({ preventScroll: true });
                }}
                className="relative z-20 flex cursor-text items-end gap-3 rounded-[28px] bg-white py-2 pl-5 pr-2 text-stone-900 shadow-md ring-1 ring-inset ring-black/5 focus-within:ring-app-deep-blue"
              >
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
                      busy ? "bg-app-orange" : "group/send bg-transparent"
                    }`}
                  >
                    {busy ? (
                      <Square size={14} fill="currentColor" />
                    ) : (
                      <ArrowUp
                        size={20}
                        className="group-disabled/send:opacity-30 motion-safe:group-[:enabled:hover]/send:[translate:0_-2px] motion-safe:[transition:opacity_160ms_ease,translate_220ms_cubic-bezier(0.22,1,0.36,1)]"
                      />
                    )}
                  </Composer.Submit>
                </Composer.Actions>
              </Composer.Container>
            </Composer.Root>
          </Thread.Composer>
        </Thread.Root>
      </Shell.Viewport>

      {proposalOpen && (
        <button
          type="button"
          aria-label="Close proposal"
          onClick={closeProposal}
          onKeyDown={(event) => {
            if (event.key === "Escape") closeProposal();
          }}
          className="absolute right-3 top-4 z-30 grid size-9 place-items-center rounded-full text-stone-600 hover:bg-stone-200 hover:text-stone-900"
        >
          <X size={18} aria-hidden />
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
          className={`${styles.sidebar} absolute inset-0 z-20 flex h-[var(--chat-height,100dvh)] w-full shrink-0 flex-col bg-inherit text-stone-900 data-[state=collapsed]:invisible
            compact:data-[state=collapsed]:translate-x-full
            sidebar:relative sidebar:inset-auto sidebar:z-auto sidebar:min-w-80 sidebar:max-w-[calc(100vw-24rem)] sidebar:w-[var(--proposal-width)] sidebar:border-l sidebar:border-black/[0.06]
            sidebar:[--proposal-width:clamp(20rem,var(--shell-sidebar-width,45vw),100vw_-_24rem)] sidebar:data-[state=collapsed]:mr-[calc(-1*var(--proposal-width))]`}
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
