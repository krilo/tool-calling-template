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
import type { ScoutRun } from "@/lib/agents/planner";
import { AnimatedLabel } from "./animated-label";
import {
  getActivity,
  type Activity,
  type SearchStepModel,
  type ToolPart,
} from "./tool-activity-model";

const triggerClass =
  "flex w-full items-center gap-2 py-1 text-left hover:text-stone-950 [&[aria-expanded=true]>svg:last-child]:rotate-180";
const panelClass =
  "h-[var(--panel-height)] overflow-hidden transition-[height] duration-200 data-[starting-style]:h-0 data-[ending-style]:h-0 motion-reduce:transition-none";

type ToolActivityProps =
  | { thinking: true }
  | { thinking?: false; part: ToolPart; active: boolean };

export function ToolActivity(props: ToolActivityProps) {
  const { label, status, error, steps, markdown }: Activity = props.thinking
    ? { label: "Thinking…", status: "running" }
    : getActivity(props.part, props.active);

  return (
    <Reasoning.Root
      isStreaming={status === "running"}
      defaultOpen={false}
      className="text-sm text-stone-600 [overflow-wrap:anywhere]"
    >
      <ActivityLabel label={label} status={status} thinking={props.thinking} />
      {!props.thinking && (
        <Reasoning.Content className={panelClass}>
          {error && <p role="alert">{error}</p>}
          {steps && (
            <Steps.Root className="space-y-1 pt-1">
              {steps.map((step, index) => (
                <SearchStep key={index} {...step} />
              ))}
            </Steps.Root>
          )}
          {markdown && (
            <p className="whitespace-pre-wrap pt-2 leading-6 text-stone-900">
              {markdown}
            </p>
          )}
        </Reasoning.Content>
      )}
    </Reasoning.Root>
  );
}

const activityIcons = {
  running: LoaderCircle,
  stopped: Minus,
  done: Check,
  failed: CircleAlert,
};

function useDelayedLabel(label: string, running: boolean) {
  const [delayedLabel, setDelayedLabel] = useState<string | null>(null);

  useEffect(() => {
    if (!running) return;

    const show = window.setTimeout(() => setDelayedLabel(label), 8_000);
    const hide = window.setTimeout(() => setDelayedLabel(null), 10_000);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
      setDelayedLabel(null);
    };
  }, [running, label]);

  return running && delayedLabel === label ? "It is taking a moment" : label;
}

function ActivityLabel({
  label,
  status,
  thinking,
}: Pick<Activity, "label" | "status"> & { thinking?: boolean }) {
  const { duration, isStreaming } = useReasoning();
  const Icon = activityIcons[status];
  const displayLabel = useDelayedLabel(label, isStreaming);

  const content = (
    <>
      <Icon
        aria-hidden
        size={16}
        className={isStreaming ? "shrink-0 motion-safe:animate-spin" : "shrink-0"}
      />
      <span className="min-w-0 flex-1">
        <AnimatedLabel
          label={displayLabel}
          suffix={!isStreaming && duration !== undefined ? ` · ${duration}s` : ""}
        />
      </span>
    </>
  );

  if (thinking) {
    return <div role="status" className="flex items-center gap-2 py-1">{content}</div>;
  }

  return (
    <Reasoning.Trigger className={triggerClass}>
      {content}
      <ChevronDown
        aria-hidden
        className="size-4 shrink-0 transition-transform"
      />
    </Reasoning.Trigger>
  );
}

const stepIcons = {
  active: LoaderCircle,
  stopped: Minus,
  failed: CircleAlert,
  empty: Minus,
  done: Check,
};

function SearchStep({ run, status, label }: SearchStepModel) {
  const Icon = stepIcons[status];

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
