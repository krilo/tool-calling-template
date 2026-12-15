// @/components/chat.tsx
"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { ArrowDown, ArrowUp, Square } from "lucide-react";
import { useState } from "react";
import { Shell } from "@intentface/ui/shell";
import { Composer, type ComposerSubmitData } from "@intentface/ui/composer";
import { Message } from "@intentface/ui/message";
import { Thread, useThread } from "@intentface/ui/thread";
import type { CopilotMessage } from "@/lib/agents/planner";
import type { MockMode } from "@/lib/config";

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

  // When the Writer produces text, put it in the document.
  // This overwrites whatever Henna typed in the meantime. A real problem,
  // left for you: what should happen when both of them edit?
  const writerOutput = messages
    .flatMap((message) => message.parts)
    .findLast((part) => part.type === "tool-writeProposal")?.output?.markdown;

  const [appliedOutput, setAppliedOutput] = useState<string>();
  if (writerOutput && writerOutput !== appliedOutput) {
    setAppliedOutput(writerOutput);
    setDocument(writerOutput);
  }

  const busy = status === "submitted" || status === "streaming";

  function handleSubmit(data: ComposerSubmitData) {
    if (busy || data.kind !== "message" || !data.text.trim()) return;
    void sendMessage({ text: data.text }, { body: { document } });
  }

  return (
    <Shell.Root
      defaultOpen
      data-mock-mode={mockMode || undefined}
      className="group/shell relative flex h-dvh w-full overflow-hidden bg-stone-100"
    >
      <Shell.Viewport className="h-full min-w-0 flex-1">
        <Thread.Root
          autoScroll="follow"
          className="relative h-full w-full overflow-hidden [--thread-inset-top:1rem] [--thread-composer-gap:2rem]"
        >
          {/*<div role="status">
            Chat · {status}
            {mockMode && ` · MOCK=${mockMode}`}
          </div>*/}
          <Thread.Viewport className="h-full w-full overflow-x-hidden overflow-y-auto [overflow-anchor:auto]">
            <Thread.Content
              role="log"
              aria-label="Conversation"
              className="mx-auto flex min-h-full w-full max-w-md flex-col gap-4 px-3 pb-[var(--thread-inset-bottom)] pt-[var(--thread-inset-top)] sm:px-0"
            >
              {messages.length === 0 && (
                <p>Ask for tech and AI events to send people to.</p>
              )}
              {groupTurns(messages).map((turn) => (
                <Message.Turn
                  key={turn[0].id}
                  className="flex flex-col gap-4 last:min-h-[var(--thread-turn-min-height)]"
                >
                  {turn.map((message) => (
                    <Message.Root
                      key={message.id}
                      role={message.role}
                      aria-label={message.role}
                      className={
                        message.role === "user"
                          ? "max-w-[75%] self-end rounded-3xl bg-stone-200 px-4 py-2.5"
                          : "max-w-full self-start"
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
                            return (
                              <details key={index}>
                                <summary className="cursor-pointer">
                                  {part.type === "tool-scoutEvents" ? "Event search" : "Proposal"} details
                                </summary>
                                <pre className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                                  {JSON.stringify(part, null, 2)}
                                </pre>
                              </details>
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

          <Thread.Composer className="absolute inset-x-0 bottom-0 mx-auto w-full max-w-md bg-gradient-to-t from-stone-100 via-stone-100 to-transparent px-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-0">
            <ScrollToLatest />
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

      {/* Right: the proposal */}
      {/*<div className="flex min-h-0 flex-col gap-2">
        <b>Proposal</b>
        <Textarea
          className="min-h-0 flex-1 resize-none"
          value={document}
          placeholder="The proposal will appear here. You can edit it."
          onChange={(event) => setDocument(event.target.value)}
        />
      </div>*/}
    </Shell.Root>
  );
}
