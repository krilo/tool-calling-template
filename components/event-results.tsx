import type { ScoutRun } from "@/lib/agents/planner";
import { MAX_PROPOSAL_EVENTS, type ScoutPick } from "@/lib/events";
import { EventCard } from "./event-card";

export function EventResults({
  searches,
  selected,
  onToggle,
}: {
  searches: ScoutRun[];
  selected: ScoutPick[];
  onToggle: (event: ScoutPick) => void;
}) {
  // Each stream update contains the full snapshot. Keep the first reason
  // in search order when multiple searches recommend the same event.
  const events = new Map<string, ScoutPick>();
  for (const search of searches) {
    for (const event of search.events) {
      if (!events.has(event.slug)) events.set(event.slug, event);
    }
  }

  if (!events.size) return null;

  return (
    <ul aria-label="Suggested events" className="space-y-3">
      {Array.from(events.values(), (event) => (
        <li key={event.slug}>
          <EventCard
            event={event}
            selected={selected.some((item) => item.slug === event.slug)}
            atLimit={selected.length >= MAX_PROPOSAL_EVENTS}
            onToggle={onToggle}
          />
        </li>
      ))}
    </ul>
  );
}
