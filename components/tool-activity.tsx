"use client";

import { Reasoning, useReasoning } from "@intentface/ui/reasoning";
import { Steps } from "@intentface/ui/steps";
import { Check, ChevronDown, CircleAlert, LoaderCircle, Minus } from "lucide-react";
import type { CopilotMessage, ScoutRun } from "@/lib/agents/planner";

type ToolPart = Extract<
  CopilotMessage["parts"][number],
  { type: "tool-scoutEvents" | "tool-writeProposal" }
>;

const trigger =
  "flex w-full items-center gap-2 py-1 text-left hover:text-stone-950 [&[aria-expanded=true]>svg:last-child]:rotate-180";
const panel =
  "h-[var(--panel-height)] overflow-hidden transition-[height] duration-200 data-[starting-style]:h-0 data-[ending-style]:h-0 motion-reduce:transition-none";

function ActivityLabel({ label }: { label: string }) {
  const { duration, isStreaming } = useReasoning();
  return (
    <Reasoning.Trigger className={trigger}>
      {isStreaming && <LoaderCircle aria-hidden className="size-4 motion-safe:animate-spin" />}
      {label}
      {!isStreaming && duration !== undefined && <span>· {duration}s</span>}
      <ChevronDown aria-hidden className="size-4 shrink-0 transition-transform" />
    </Reasoning.Trigger>
  );
}

function SearchStep({ run, active }: { run: ScoutRun; active: boolean }) {
  const searching = run.status === "searching";
  const running = active && searching;
  const count = run.events.length;
  const outcomes = {
    searching: running ? "Searching…" : "Stopped",
    done: `${count} ${count === 1 ? "event" : "events"}`,
    empty: "No matches",
    failed: "Failed",
  };
  const Icon = running
    ? LoaderCircle
    : run.status === "failed"
      ? CircleAlert
      : count
        ? Check
        : Minus;

  return (
    <Steps.Item
      status={running ? "active" : searching ? "stopped" : run.status}
      defaultOpen={false}
    >
      <Steps.Trigger className={trigger}>
        <Steps.Icon className="shrink-0">
          <Icon aria-hidden size={15} className={running ? "motion-safe:animate-spin" : ""} />
        </Steps.Icon>
        <Steps.Label className="flex-1">{run.label}</Steps.Label>
        <span className="text-xs">{outcomes[run.status]}</span>
        <ChevronDown aria-hidden className="size-4 shrink-0 transition-transform" />
      </Steps.Trigger>
      <Steps.Panel className={panel}>
        <div className="ml-[7px] space-y-3 border-l border-stone-300 py-2 pl-4">
          <p>{run.brief}</p>
          {run.error && <p role="alert">{run.error}</p>}
          {run.events.map((event) => (
            <div key={event.slug}>
              <a
                href={event.url || event.page}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-stone-900 underline underline-offset-2"
              >
                {event.title}
              </a>
              <p>
                {event.start.slice(0, 10)} · {event.city || event.mode}
              </p>
              <p>{event.why}</p>
            </div>
          ))}
          {run.log.length > 0 && (
            <ol className="space-y-1 text-xs">
              {run.log.map((line, index) => (
                <li key={index}>{line}</li>
              ))}
            </ol>
          )}
        </div>
      </Steps.Panel>
    </Steps.Item>
  );
}

export function ToolActivity({ part, active }: { part: ToolPart; active: boolean }) {
  const searches = part.type === "tool-scoutEvents" ? part.output?.searches : undefined;
  const draft = part.type === "tool-writeProposal" ? part.output : undefined;
  const error = part.state === "output-error" ? part.errorText : draft?.error;
  const pending = searches
    ? searches.some((run) => run.status === "searching")
    : !draft || draft.status === "writing";
  const running = active && pending && !error;
  const title = part.type === "tool-scoutEvents" ? "Event search" : "Proposal";
  let label = title;
  if (error) label += " failed";
  else if (pending && !running) label += " stopped";
  else if (searches) {
    const finished = searches.filter((run) => run.status !== "searching").length;
    const failed = searches.filter((run) => run.status === "failed").length;
    label = running
      ? `Searching for events · ${finished}/${searches.length}`
      : "Event search complete";
    if (failed) label += ` · ${failed} failed`;
  } else if (draft) label = running ? "Drafting proposal…" : "Proposal ready";
  else label = `Starting ${title.toLowerCase()}…`;

  return (
    <Reasoning.Root
      isStreaming={running}
      defaultOpen
      className="my-3 text-sm text-stone-600 [overflow-wrap:anywhere]"
    >
      <ActivityLabel label={label} />
      <Reasoning.Content className={panel}>
        {error && <p role="alert">{error}</p>}
        {searches && (
          <Steps.Root className="space-y-1 py-1">
            {searches.map((run, index) => (
              <SearchStep key={index} run={run} active={running} />
            ))}
          </Steps.Root>
        )}
        {draft?.markdown && (
          <p className="whitespace-pre-wrap py-2 leading-6 text-stone-900">{draft.markdown}</p>
        )}
      </Reasoning.Content>
    </Reasoning.Root>
  );
}
