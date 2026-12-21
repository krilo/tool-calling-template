import { useState } from "react";
import type { ScoutPick } from "@/lib/events";
import { cn } from "@/lib/utils";
import { ArrowUpRight } from "lucide-react";
import styles from "./event-card.module.css";
import { Card } from "./ui/card";

const heroLayer = "absolute inset-x-0 top-0 h-1/2 w-full";

function eventDates({ start, end, allDay, timezone }: ScoutPick) {
  // Date-only values should stay on their original calendar day.
  const dates = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeZone: allDay ? "UTC" : timezone || "UTC",
  });
  return end
    ? dates.formatRange(new Date(start), new Date(end)).replace(/\s*–\s*/g, " – ")
    : dates.format(new Date(start));
}

export function EventCard({
  event,
  selected,
  atLimit,
  onToggle,
  initialImageType = "logo",
}: {
  event: ScoutPick;
  selected: boolean;
  atLimit: boolean;
  onToggle: (event: ScoutPick) => void;
  initialImageType?: "og" | "logo" | "none";
}) {
  const [imageType, setImageType] = useState(initialImageType);
  const cover = `/api/event-cover/${encodeURIComponent(event.slug)}`;
  const location = [event.city, event.country].filter(Boolean).join(", ");
  const artwork = imageType === "og" ? cover : `${cover}?type=logo`;
  const href = event.url || event.page;
  // dev.events generates text banners with the event title near the edges.
  const textBanner = /^https?:\/\/(www\.)?dev\.events\//i.test(href);

  return (
    <Card
      data-image-type={imageType}
      className="relative isolate flex h-full flex-col overflow-hidden rounded-[8px] border-0 bg-slate-700 text-white shadow-sm [overflow-wrap:anywhere]"
    >
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        {imageType !== "none" && (
          // eslint-disable-next-line @next/next/no-img-element -- Reuse the same cached image for the frost and hero.
          <img className="absolute -inset-[12%] size-[124%] max-w-none blur-[64px] saturate-150" src={artwork} alt="" loading="lazy" />
        )}
        <div className={`${styles.frost} absolute inset-0 after:absolute after:inset-0 after:bg-[url('/event-grain.svg')] after:opacity-[0.04]`} />
      </div>
      <div className="h-[clamp(24%,100%_-_20.25rem,46%)] shrink-0">
        {imageType !== "none" && (
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            aria-label={`Visit ${event.title}`}
            className="flex h-full items-center justify-center focus-visible:outline-offset-[-4px]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- The local endpoint serves a cover or redirects to a logo. */}
            <img
              key={imageType}
              src={artwork}
              alt=""
              loading="lazy"
              className={
                imageType === "og"
                  ? cn(heroLayer, styles.hero, textBanner ? "bg-black object-contain" : "object-cover")
                  : "size-16 rounded-[8px] object-contain shadow-lg"
              }
              onError={() => setImageType(imageType === "og" ? "logo" : "none")}
            />
            {imageType === "og" && <span aria-hidden className={`${heroLayer} ${styles.mist} backdrop-blur-[7px]`} />}
          </a>
        )}
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-5 py-4 [scrollbar-width:thin]">
        <h3 className="mt-auto line-clamp-2 shrink-0 text-xl font-medium leading-tight tracking-tight">
          {event.title}
        </h3>
        <p className="text-sm text-white/85">
          {eventDates(event)}
          {location && event.mode !== "online" && ` · ${location}`}
        </p>
        <p className="line-clamp-4 shrink-0 text-[0.9375rem] leading-6 text-white/90">
          {event.why}
        </p>
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          aria-label={`Event website for ${event.title}`}
          className="inline-flex items-center gap-1 self-start text-sm underline-offset-4 hover:underline"
        >
          Event website
          <ArrowUpRight aria-hidden size={16} />
        </a>
      </div>
      <label
        className={cn(
          "mx-5 mb-5 flex min-h-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-sm font-medium has-[:disabled]:cursor-not-allowed has-[:focus-visible]:outline-white has-[:focus-visible]:outline has-[:focus-visible]:outline-offset-2",
          selected
            ? "bg-[#00C454] text-white"
            : "bg-white text-black hover:has-[:enabled]:text-neutral-600 has-[:disabled]:text-stone-400",
        )}
      >
        <input
          type="checkbox"
          aria-label={`Select ${event.title}`}
          checked={selected}
          disabled={atLimit && !selected}
          onChange={() => onToggle(event)}
          className="sr-only"
        />
        {selected ? "Selected" : "Select"}
      </label>
    </Card>
  );
}
