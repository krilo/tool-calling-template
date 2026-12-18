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
import { useEffect, useState } from "react";
import type { CopilotMessage, ScoutRun } from "@/lib/agents/planner";

type ToolPart = Extract<
  CopilotMessage["parts"][number],
  { type: "tool-scoutEvents" | "tool-writeProposal" }
>;

type ActivitySummary = {
  label: string;
  status: "running" | "stopped" | "done" | "failed";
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

  if (error) return { label: `${title} failed`, status: "failed", error };

  if (!part.output) {
    return {
      label: active ? `Starting ${title.toLowerCase()}…` : `${title} stopped`,
      status: active ? "running" : "stopped",
    };
  }

  if (isSearch) return getSearchSummary(part.output.searches, active);

  if (part.output.status === "writing") {
    return {
      label: active ? "Drafting proposal…" : "Proposal stopped",
      status: active ? "running" : "stopped",
    };
  }

  return { label: "Proposal ready", status: "done" };
}

function getSearchSummary(
  searches: ScoutRun[],
  active: boolean,
): ActivitySummary {
  const finished = searches.filter((run) => run.status !== "searching").length;
  const running = finished < searches.length;

  if (running && !active) {
    return { label: "Event search stopped", status: "stopped" };
  }

  const failed = searches.filter((run) => run.status === "failed").length;
  const progress = running
    ? `Searching for events · ${finished}/${searches.length}`
    : "Event search complete";

  return {
    label: failed ? `${progress} · ${failed} failed` : progress,
    status: running ? "running" : "done",
  };
}

export function ToolActivity({
  part,
  active,
}: {
  part: ToolPart;
  active: boolean;
}) {
  const { label, status, error } = getActivitySummary(part, active);
  const running = status === "running";

  return (
    <Reasoning.Root
      isStreaming={running}
      defaultOpen={false}
      className="text-sm text-stone-600 [overflow-wrap:anywhere]"
    >
      <ActivityLabel label={label} status={status} />
      <Reasoning.Content className={panelClass}>
        {error && <p role="alert">{error}</p>}
        {part.type === "tool-scoutEvents" && part.output && (
          <Steps.Root className="space-y-1 pt-1">
            {part.output.searches.map((run, index) => (
              <SearchStep key={index} run={run} active={running} />
            ))}
          </Steps.Root>
        )}
        {part.type === "tool-writeProposal" && part.output?.markdown && (
          <p className="whitespace-pre-wrap pt-2 leading-6 text-stone-900">
            {part.output.markdown}
          </p>
        )}
      </Reasoning.Content>
    </Reasoning.Root>
  );
}

function AnimatedLabel({ label, suffix = "" }: { label: string; suffix?: string }) {
  const [{ current, previous }, setLabels] = useState<{
    current: string;
    previous?: string;
  }>({ current: label });

  if (label !== current) {
    setLabels({ current: label, previous: current });
  }

  const lastIndex = Math.max(previous?.length ?? 0, current.length + suffix.length) - 1;

  return (
    <span className="relative block overflow-hidden">
      <span className="sr-only">{label + suffix}</span>
      {[previous, current].map((text) => {
        if (!text) return null;
        const exiting = text === previous;
        const letters = Array.from(exiting ? text : text + suffix);
        const animation = exiting
          ? "animate-out fade-out slide-out-to-top-[10px]"
          : "animate-in fade-in slide-in-from-bottom-[10px]";

        return (
          <span
            key={text}
            aria-hidden
            className={
              exiting
                ? "absolute inset-0 truncate motion-reduce:hidden"
                : "block truncate"
            }
          >
            {letters.map((letter, index) => (
              <span
                key={index}
                className={`inline-block whitespace-pre ${
                  previous
                    ? `${animation} duration-150 ease-out fill-mode-both motion-reduce:animate-none`
                    : ""
                }`}
                style={{ animationDelay: `${index * 8}ms` }}
                onAnimationEnd={
                  previous && index === lastIndex
                    ? () => setLabels({ current })
                    : undefined
                }
              >
                {letter}
              </span>
            ))}
          </span>
        );
      })}
    </span>
  );
}

const activityIcons = {
  running: LoaderCircle,
  stopped: Minus,
  done: Check,
  failed: CircleAlert,
};

function ActivityLabel({ label, status }: ActivitySummary) {
  const { duration, isStreaming } = useReasoning();
  const Icon = activityIcons[status];
  const [delayedLabel, setDelayedLabel] = useState<string | null>(null);

  useEffect(() => {
    if (!isStreaming) return;

    let timer = window.setTimeout(() => {
      setDelayedLabel(label);
      timer = window.setTimeout(() => setDelayedLabel(null), 2_000);
    }, 8_000);

    return () => {
      window.clearTimeout(timer);
      setDelayedLabel(null);
    };
  }, [isStreaming, label]);

  return (
    <Reasoning.Trigger className={triggerClass}>
      <Icon
        aria-hidden
        size={16}
        className={isStreaming ? "shrink-0 motion-safe:animate-spin" : "shrink-0"}
      />
      <span className="min-w-0 flex-1">
        <AnimatedLabel
          label={isStreaming && delayedLabel === label ? "It is taking a moment" : label}
          suffix={!isStreaming && duration !== undefined ? ` · ${duration}s` : ""}
        />
      </span>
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
        <span className="w-20 shrink-0 text-right text-xs">
          <AnimatedLabel label={label} />
        </span>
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
