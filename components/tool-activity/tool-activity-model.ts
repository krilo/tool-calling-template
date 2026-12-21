import type { CopilotMessage, ScoutRun } from "@/lib/agents/planner";

export type ToolPart = Extract<
  CopilotMessage["parts"][number],
  { type: "tool-scoutEvents" | "tool-writeProposal" }
>;

export type SearchStepModel = {
  run: ScoutRun;
  status: "active" | "stopped" | "failed" | "empty" | "done";
  label: string;
};

export type Activity = {
  label: string;
  status: "running" | "stopped" | "done" | "failed";
  error?: string;
  steps?: SearchStepModel[];
  markdown?: string;
};

export function getActivity(part: ToolPart, active: boolean): Activity {
  const title = part.type === "tool-scoutEvents" ? "Event search" : "Proposal";
  if (part.state === "output-error") {
    return { status: "failed", label: `${title} failed`, error: part.errorText };
  }

  if (!part.output) {
    return active
      ? { status: "running", label: `Starting ${title.toLowerCase()}…` }
      : { status: "stopped", label: `${title} stopped` };
  }

  if (part.type === "tool-scoutEvents") {
    return getSearchActivity(part.output.searches, active);
  }

  const { status, markdown, error } = part.output;
  switch (status) {
    case "failed":
      return { status, label: "Proposal failed", error, markdown };
    case "writing":
      return active
        ? { status: "running", label: "Drafting proposal…", markdown }
        : { status: "stopped", label: "Proposal stopped", markdown };
    case "done":
      return { status, label: "Proposal ready", markdown };
  }
}

function getSearchActivity(searches: ScoutRun[], active: boolean): Activity {
  const steps = searches.map((run) => getSearchStep(run, active));
  if (steps.some((step) => step.status === "stopped")) {
    return { steps, status: "stopped", label: "Event search stopped" };
  }

  const total = steps.length;
  const failed = steps.filter((step) => step.status === "failed").length;
  if (failed > 0 && failed === total) {
    return { steps, status: "failed", label: "Event search failed" };
  }

  const running = steps.filter((step) => step.status === "active").length;
  const progress = running
    ? `Searching for events · ${total - running}/${total}`
    : "Event search complete";

  return {
    steps,
    status: running ? "running" : "done",
    label: failed ? `${progress} · ${failed} failed` : progress,
  };
}

function getSearchStep(run: ScoutRun, active: boolean): SearchStepModel {
  const { status, events } = run;
  switch (status) {
    case "searching":
      return active
        ? { run, status: "active", label: "Searching…" }
        : { run, status: "stopped", label: "Stopped" };
    case "failed":
      return { run, status, label: "Failed" };
    case "empty":
      return { run, status, label: "No matches" };
    case "done":
      return {
        run,
        status,
        label: `${events.length} ${events.length === 1 ? "event" : "events"}`,
      };
  }
}
