// @/components/chat.tsx
"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { ArrowUp, Square } from "lucide-react";
import { useState } from "react";
import { Shell } from "@intentface/ui/shell";
import { Composer, type ComposerSubmitData } from "@intentface/ui/composer";
import { Message } from "@intentface/ui/message";
import { Thread } from "@intentface/ui/thread";
import type { CopilotMessage } from "@/lib/agents/planner";
import type { MockMode } from "@/lib/config";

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
      className="group/shell relative flex h-dvh w-full overflow-hidden bg-stone-100"
    >
      <Shell.Viewport className="w-full h-full">
        <Thread.Root
          autoScroll="bottom"
          className="mx-auto flex h-full w-full max-w-md flex-col"
        >
          {/*<div role="status">
            Chat · {status}
            {mockMode && ` · MOCK=${mockMode}`}
          </div>*/}
          <Thread.Viewport className="min-h-0 flex-1 overflow-y-auto">
            <Thread.Content
              role="log"
              aria-label="Conversation"
              className="flex w-full flex-col gap-4"
            >
              {messages.length === 0 && (
                <p>Ask for tech and AI events to send people to.</p>
              )}
              {messages.map((message) => (
                <Message.Root
                  key={message.id}
                  role={message.role}
                  className="max-w-full self-start data-[role=user]:max-w-[75%] data-[role=user]:self-end"
                >
                  <div>{message.role}</div>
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
                          <pre key={index} className="max-h-96 overflow-auto">
                            {JSON.stringify(part, null, 2)}
                          </pre>
                        );
                      default:
                        return null;
                    }
                  })}
                </Message.Root>
              ))}
              {error && <p role="alert">Error: {error.message}</p>}
            </Thread.Content>
          </Thread.Viewport>

          <Thread.Composer className="w-full shrink-0 px-3 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-0">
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
