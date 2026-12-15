"use client";

import { Reasoning, useReasoning } from "@intentface/ui/reasoning";
import { Steps } from "@intentface/ui/steps";
import {
  Check,
  ChevronDown,
  CircleAlert,
  LoaderCircle,
  Minus,
} from "lucide-react";
import type { CopilotMessage, ScoutRun } from "@/lib/agents/planner";

type ToolPart = Extract<
  CopilotMessage["parts"][number],
  { type: "tool-scoutEvents" | "tool-writeProposal" }
>;

type ActivitySummary = {
  label: string;
  running: boolean;
  error?: string;
};

const triggerClass =
  "flex w-full items-center gap-2 py-1 text-left hover:text-stone-950 [&[aria-expanded=true]>svg:last-child]:rotate-180";
const panelClass =
  "h-[var(--panel-height)] overflow-hidden transition-[height] duration-200 data-[starting-style]:h-0 data-[ending-style]:h-0 motion-reduce:transition-none";

function getActivitySummary(part: ToolPart, active: boolean): ActivitySummary {
  const isSearch = part.type === "tool-scoutEvents";
  const title = isSearch ? "Event search" : "Proposal";
  const draftError = isSearch ? undefined : part.output?.error;
  const error = part.state === "output-error" ? part.errorText : draftError;

  if (error) return { label: `${title} failed`, running: false, error };

  if (!part.output) {
    return {
      label: active ? `Starting ${title.toLowerCase()}…` : `${title} stopped`,
      running: active,
    };
  }

  if (isSearch) return getSearchSummary(part.output.searches, active);

  if (part.output.status === "writing") {
    return {
      label: active ? "Drafting proposal…" : "Proposal stopped",
      running: active,
    };
  }

  return { label: "Proposal ready", running: false };
}

function getSearchSummary(
  searches: ScoutRun[],
  active: boolean,
): ActivitySummary {
  const finished = searches.filter((run) => run.status !== "searching").length;
  const running = finished < searches.length;

  if (running && !active) {
    return { label: "Event search stopped", running: false };
  }

  const failed = searches.filter((run) => run.status === "failed").length;
  const progress = running
    ? `Searching for events · ${finished}/${searches.length}`
    : "Event search complete";

  return {
    label: failed ? `${progress} · ${failed} failed` : progress,
    running,
  };
}

export function ToolActivity({
  part,
  active,
}: {
  part: ToolPart;
  active: boolean;
}) {
  const { label, running, error } = getActivitySummary(part, active);

  return (
    <Reasoning.Root
      isStreaming={running}
      defaultOpen={false}
      className="my-3 text-sm text-stone-600 [overflow-wrap:anywhere]"
    >
      <ActivityLabel label={label} />
      <Reasoning.Content className={panelClass}>
        {error && <p role="alert">{error}</p>}
        {part.type === "tool-scoutEvents" && part.output && (
          <Steps.Root className="space-y-1 py-1">
            {part.output.searches.map((run, index) => (
              <SearchStep key={index} run={run} active={running} />
            ))}
          </Steps.Root>
        )}
        {part.type === "tool-writeProposal" && part.output?.markdown && (
          <p className="whitespace-pre-wrap py-2 leading-6 text-stone-900">
            {part.output.markdown}
          </p>
        )}
      </Reasoning.Content>
    </Reasoning.Root>
  );
}

function ActivityLabel({ label }: { label: string }) {
  const { duration, isStreaming } = useReasoning();
  return (
    <Reasoning.Trigger className={triggerClass}>
      {isStreaming && (
        <LoaderCircle aria-hidden className="size-4 motion-safe:animate-spin" />
      )}
      {label}
      {!isStreaming && duration !== undefined && <span>· {duration}s</span>}
      <ChevronDown
        aria-hidden
        className="size-4 shrink-0 transition-transform"
      />
    </Reasoning.Trigger>
  );
}

function getStepStatus(run: ScoutRun, active: boolean) {
  const count = run.events.length;
  const resultIcon = count ? Check : Minus;

  switch (run.status) {
    case "searching":
      return active
        ? { status: "active", label: "Searching…", Icon: LoaderCircle }
        : { status: "stopped", label: "Stopped", Icon: resultIcon };
    case "failed":
      return { status: "failed", label: "Failed", Icon: CircleAlert };
    case "empty":
      return { status: "empty", label: "No matches", Icon: resultIcon };
    case "done":
      return {
        status: "done",
        label: `${count} ${count === 1 ? "event" : "events"}`,
        Icon: resultIcon,
      };
  }
}

function SearchStep({ run, active }: { run: ScoutRun; active: boolean }) {
  const { status, label, Icon } = getStepStatus(run, active);

  return (
    <Steps.Item status={status} defaultOpen={false}>
      <Steps.Trigger className={triggerClass}>
        <Steps.Icon className="shrink-0">
          <Icon
            aria-hidden
            size={15}
            className={status === "active" ? "motion-safe:animate-spin" : ""}
          />
        </Steps.Icon>
        <Steps.Label className="flex-1">{run.label}</Steps.Label>
        <span className="text-xs">{label}</span>
        <ChevronDown
          aria-hidden
          className="size-4 shrink-0 transition-transform"
        />
      </Steps.Trigger>
      <Steps.Panel className={panelClass}>
        <SearchDetails run={run} />
      </Steps.Panel>
    </Steps.Item>
  );
}

function SearchDetails({ run }: { run: ScoutRun }) {
  return (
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
  );
}
