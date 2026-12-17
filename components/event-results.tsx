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
    <div className="event-carousel">
      <ul aria-label="Suggested events" tabIndex={0} className="event-track">
        {Array.from(events.values(), (event) => (
          <li key={event.slug} className="aspect-[3/5] w-full" data-page-label={`Show ${event.title}`}>
            <EventCard
              event={event}
              selected={selected.some((item) => item.slug === event.slug)}
              atLimit={selected.length >= MAX_PROPOSAL_EVENTS}
              onToggle={onToggle}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
