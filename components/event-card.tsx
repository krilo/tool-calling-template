import { useState } from "react";
import type { ScoutPick } from "@/lib/events";
import { cn } from "@/lib/utils";
import { Badge } from "./ui/badge";
import { Card } from "./ui/card";

function eventDates({ start, end, allDay, timezone }: ScoutPick) {
  // Date-only values should stay on their original calendar day.
  const dates = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeZone: allDay ? "UTC" : timezone || "UTC",
  });
  return end
    ? dates.formatRange(new Date(start), new Date(end))
    : dates.format(new Date(start));
}

export function EventCard({
  event,
  selected,
  atLimit,
  onToggle,
}: {
  event: ScoutPick;
  selected: boolean;
  atLimit: boolean;
  onToggle: (event: ScoutPick) => void;
}) {
  const [imageType, setImageType] = useState<"og" | "logo" | "none">("og");
  const cover = `/api/event-cover/${encodeURIComponent(event.slug)}`;
  const location = [event.city, event.country].filter(Boolean).join(", ");
  const tags = new Set(
    [event.type, event.mode, event.price].filter((tag) => tag && tag !== "unknown"),
  );

  return (
    <Card
      data-image-type={imageType}
      className={cn(
        "flex h-full flex-col gap-3 border-stone-200 bg-white p-4 text-stone-900 shadow-sm [overflow-wrap:anywhere]",
        selected && "border-stone-900 ring-1 ring-stone-900",
      )}
    >
      {imageType !== "none" && (
        <a
          href={event.url || event.page}
          target="_blank"
          rel="noreferrer"
          aria-label={`Visit ${event.title}`}
          className={imageType === "og"
            ? "-mx-4 -mt-4 block aspect-[1200/630] overflow-hidden rounded-t-[11px] bg-stone-100"
            : "block size-12 overflow-hidden rounded-lg"}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- The local endpoint already serves a cached image or an empty response. */}
          <img
            key={imageType}
            src={imageType === "og" ? cover : `${cover}?type=logo`}
            alt=""
            loading="lazy"
            className="size-full object-contain"
            onError={() => setImageType(imageType === "og" ? "logo" : "none")}
          />
        </a>
      )}
      <div>
        <a
          href={event.url || event.page}
          target="_blank"
          rel="noreferrer"
          className="flex items-start justify-between gap-3 rounded-sm font-semibold underline-offset-4 hover:underline"
        >
          {event.title}
          <span aria-hidden className="text-stone-500">↗</span>
        </a>
        <p className="mt-1 text-sm text-stone-600">
          {eventDates(event)}
          {location && event.mode !== "online" && ` · ${location}`}
        </p>
      </div>
      <p className="text-sm leading-6 text-stone-700">{event.why}</p>
      <div className="mt-auto flex flex-wrap items-center gap-1.5">
        {Array.from(tags, (tag) => (
          <Badge
            key={tag}
            variant="secondary"
            className="bg-stone-100 px-2 font-medium text-stone-600"
          >
            {tag[0].toUpperCase() + tag.slice(1).replaceAll("_", " ")}
          </Badge>
        ))}
        <label className="mt-1 flex w-full cursor-pointer items-center gap-2 py-1 text-sm font-medium has-[:disabled]:cursor-not-allowed has-[:disabled]:text-stone-400">
          <input
            type="checkbox"
            aria-label={`Select ${event.title}`}
            checked={selected}
            disabled={atLimit && !selected}
            onChange={() => onToggle(event)}
            className="size-4 accent-stone-900"
          />
          {selected ? "Selected" : "Select"}
        </label>
      </div>
    </Card>
  );
}
