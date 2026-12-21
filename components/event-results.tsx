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

  // Extend into the gutters, bounded by the chat pane when the editor opens.
  return (
    <div
      className="event-carousel relative [--edge:1rem] [margin-inline:max(-12rem,50%_-_50cqw)]
        [--inset:max(var(--edge),(100cqw_-_20rem)/2)]
        [@container(min-width:37rem)]:[--inset:max(var(--edge),(100cqw_-_41rem)/2)]
        [@container(min-width:55rem)]:[--inset:var(--edge)]"
    >
      {/* eslint-disable-next-line @next/next/no-css-tags -- Keep experimental scroll markers outside Turbopack. */}
      <link rel="stylesheet" href="/event-pagination.css" precedence="carousel" />
      <ul
        aria-label="Suggested events"
        tabIndex={0}
        className="event-track grid auto-cols-[100%] grid-flow-col gap-4 overflow-x-auto overscroll-x-contain snap-x snap-mandatory px-[var(--inset)] py-1 motion-safe:scroll-smooth
          [justify-content:safe_center] [scroll-padding-inline:var(--inset)] [scrollbar-width:thin]
          [@container(min-width:37rem)]:auto-cols-[calc((100%-1rem)/2)]
          [@container(min-width:55rem)]:auto-cols-[calc((100%-2rem)/3)]"
      >
        {Array.from(events.values(), (event) => (
          <li key={event.slug} className="aspect-[3/5] min-h-0 w-full min-w-0 snap-start" data-page-label={`Show ${event.title}`}>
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
