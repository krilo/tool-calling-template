"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, RotateCcw } from "lucide-react";
import { EventCard } from "@/components/event-card";
import samples from "@/lib/mock/events.json";

const groups = [
  {
    title: "Selection",
    cards: [
      { sample: 7, image: "og", selected: false, atLimit: false },
      { sample: 6, image: "og", selected: true, atLimit: false },
      { sample: 8, image: "og", selected: false, atLimit: true },
    ],
  },
  {
    title: "Artwork",
    cards: [
      { sample: 4, image: "og", selected: false, atLimit: false },
      { sample: 0, image: "logo", selected: false, atLimit: false },
      { sample: 3, image: "none", selected: false, atLimit: false },
    ],
  },
] as const;

const artworkLabels = { og: "Cover", logo: "Logo only", none: "No image" };

export default function CardsPage() {
  const [logosOnly, setLogosOnly] = useState(true);
  const [slug, setSlug] = useState("");
  const [changes, setChanges] = useState<Record<number, boolean>>({});
  const override = samples.find((event) => event.slug === slug);

  return (
    <main className="min-h-screen bg-stone-100 text-stone-900">
      <div className="mx-auto max-w-[68rem] px-5 py-10 sm:px-8 sm:py-14">
        <Link href="/" className="inline-flex items-center gap-2 text-sm text-stone-600 hover:text-black">
          <ArrowLeft size={16} /> Event Copilot
        </Link>
        <header className="mt-6 flex flex-wrap items-center justify-between gap-5">
          <h1 className="text-4xl font-medium tracking-tight sm:text-5xl">Event cards</h1>
          <div className="flex w-full flex-wrap items-center gap-3 text-sm sm:w-auto">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={logosOnly}
                onChange={(e) => setLogosOnly(e.target.checked)}
                className="size-4 accent-stone-900"
              />
              Logos only
            </label>
            <select
              aria-label="Sample event for all cards"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="h-10 min-w-0 flex-1 truncate rounded-full border border-stone-300 bg-white px-4 sm:w-64"
            >
              <option value="">Mixed events</option>
              {samples.map((event) => (
                <option key={event.slug} value={event.slug}>{event.title}</option>
              ))}
            </select>
            <button
              onClick={() => { setSlug(""); setChanges({}); setLogosOnly(true); }}
              className="flex h-10 items-center gap-2 rounded-full bg-stone-900 px-4 text-white hover:bg-stone-700"
            >
              <RotateCcw size={15} /> Reset
            </button>
          </div>
        </header>
        {groups.map(({ title, cards }) => (
          <section key={title} className="mt-10 border-t border-stone-300 pt-5">
            <h2 className="mb-5 text-2xl font-medium tracking-tight">{title}</h2>
            <div className="grid grid-cols-1 justify-items-center gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {cards.map(({ sample, image, selected, atLimit }) => {
                const artwork = logosOnly ? "logo" : image;
                const event = override ?? samples[sample];
                const checked = changes[sample] ?? selected;
                const state = atLimit ? "Limit reached" : checked ? "Selected" : "Default";
                return (
                  <figure key={sample} className="w-full min-w-0 max-w-80">
                    <figcaption className="mb-3 text-sm text-stone-600">
                      {title === "Selection" ? state : artworkLabels[artwork]}
                    </figcaption>
                    <div className="aspect-[3/5] w-full">
                      <EventCard
                        key={`${event.slug}-${artwork}`}
                        event={{ ...event, why: event.summary ?? event.topics.join(" · ") }}
                        initialImageType={artwork}
                        selected={checked}
                        atLimit={atLimit}
                        onToggle={() => setChanges((prev) => ({ ...prev, [sample]: !checked }))}
                      />
                    </div>
                  </figure>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
