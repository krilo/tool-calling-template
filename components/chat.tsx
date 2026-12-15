// @/components/chat.tsx
"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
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
      className="group/shell relative flex h-lvh w-lvw overflow-hidden"
    >
      <Shell.Viewport className="w-full h-full">
        <Thread.Root autoScroll="bottom" className="flex h-full w-full flex-col">
          <div role="status">
            Chat · {status}
            {mockMode && ` · MOCK=${mockMode}`}
          </div>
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
                  className="max-w-full self-start data-[role=user]:self-end"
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

          <Thread.Composer className="w-full shrink-0">
            <Composer.Root onSubmit={handleSubmit} isSubmitting={busy}>
              <Composer.Container className="flex items-end gap-2">
                <Composer.Textarea
                  aria-label="Message"
                  className="max-h-32 min-w-0 flex-1 overflow-y-auto [&_[data-composer-editor]]:w-full"
                >
                  <Composer.Placeholder placeholder="Say something..." />
                </Composer.Textarea>
                <Composer.Actions>
                  <Composer.Submit isGenerating={busy} onStop={stop}>
                    {busy ? "Stop" : "Send"}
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
