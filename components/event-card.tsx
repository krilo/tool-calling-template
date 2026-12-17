import { useState } from "react";
import type { ScoutPick } from "@/lib/events";
import { cn } from "@/lib/utils";
import { ArrowUpRight, Check, Plus } from "lucide-react";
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

  const artwork = imageType === "og" ? cover : `${cover}?type=logo`;
  const href = event.url || event.page;
  // dev.events generates text banners with the event title near the edges.
  const textBanner = /^https?:\/\/(www\.)?dev\.events\//i.test(href);

  return (
    <Card
      data-image-type={imageType}
      className={cn(
        "relative isolate flex h-full flex-col overflow-hidden rounded-3xl border-0 bg-slate-700 text-white shadow-sm [overflow-wrap:anywhere]",
        selected && "ring-2 ring-stone-900 ring-offset-2 ring-offset-stone-100",
      )}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        {imageType !== "none" && (
          // eslint-disable-next-line @next/next/no-img-element -- Reuse the same cached image for the frost and hero.
          <img className="event-art" src={artwork} alt="" loading="lazy" />
        )}
        <div className="event-frost" />
      </div>
      {imageType !== "none" && (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          aria-label={`Visit ${event.title}`}
          className="flex h-[clamp(34%,100%_-_18rem,46%)] shrink-0 items-center justify-center focus-visible:outline-offset-[-4px]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- The local endpoint serves a cover or redirects to a logo. */}
          <img
            key={imageType}
            src={artwork}
            alt=""
            loading="lazy"
            className={
              imageType === "og"
                ? cn("event-hero", textBanner ? "bg-black object-contain" : "object-cover")
                : "size-16 rounded-2xl object-contain shadow-lg ring-1 ring-white/20"
            }
            onError={() => setImageType(imageType === "og" ? "logo" : "none")}
          />
          {imageType === "og" && <span aria-hidden className="event-mist" />}
        </a>
      )}
      <div className="relative flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 py-4 [scrollbar-width:thin]">
        <div>
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className="flex items-start justify-between gap-2 rounded-sm text-xl font-medium leading-tight tracking-tight underline-offset-4 hover:underline"
          >
            {event.title}
            <ArrowUpRight aria-hidden className="mt-0.5 size-5 shrink-0" />
          </a>
          <p className="mt-1 text-sm text-white/85">
            {eventDates(event)}
            {location && event.mode !== "online" && ` · ${location}`}
          </p>
        </div>
        <p className="text-[0.9375rem] leading-6 text-white/90">{event.why}</p>
        <div className="mt-auto flex flex-wrap gap-1.5">
          {Array.from(tags, (tag) => (
            <span key={tag} className="rounded-full bg-white/15 px-2 py-1 text-xs">
              {tag[0].toUpperCase() + tag.slice(1).replaceAll("_", " ")}
            </span>
          ))}
        </div>
      </div>
      <label className="mx-5 mb-5 flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-white/15 text-sm font-medium ring-1 ring-inset ring-white/20 transition-colors hover:bg-white/25 has-[:checked]:bg-white has-[:checked]:text-stone-900 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 has-[:focus-visible]:outline has-[:focus-visible]:outline-offset-2">
        <input
          type="checkbox"
          aria-label={`Select ${event.title}`}
          checked={selected}
          disabled={atLimit && !selected}
          onChange={() => onToggle(event)}
          className="sr-only"
        />
        {selected ? <Check aria-hidden size={16} /> : <Plus aria-hidden size={16} />}
        {selected ? "Selected" : "Select"}
      </label>
    </Card>
  );
}
