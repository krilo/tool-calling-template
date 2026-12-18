import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { get } from "node:https";
import { isIP } from "node:net";
import ipaddr from "ipaddr.js";
import { parse } from "node-html-parser";
import samples from "@/lib/mock/events.json";

const origin = "https://events.intentface.com";
const cache = { "Cache-Control": "public, max-age=3600, s-maxage=86400" };

// Only accept a slug from the browser. The catalog supplies the actual URL.
async function eventUrl(slug: string, signal: AbortSignal) {
  const sample = samples.find((event) => event.slug === slug);
  if (sample) return new URL(sample.url);
  const response = await fetch(`${origin}/api/events/${slug}`, {
    signal, redirect: "error", next: { revalidate: 3600 },
  });
  if (!response.ok) throw new Error("Unknown event");
  const event = await response.json();
  return new URL(event.url);
}

// Check and pin a public address for each hop, including CDN redirects.
async function read(url: URL, image: boolean, signal: AbortSignal, redirects = 3): Promise<{ url: URL; type: string; body: Buffer<ArrayBuffer> }> {
  if (url.protocol !== "https:" || url.port || url.username || url.password || isIP(url.hostname)) {
    throw new Error("Unsupported URL");
  }
  const { address } = await lookup(url.hostname, { family: 4 });
  if (ipaddr.parse(address).range() !== "unicast") throw new Error("Non-public address");

  const response = await new Promise<import("node:http").IncomingMessage>((resolve, reject) => {
    get(url, {
      signal, agent: false, family: 4,
      lookup: (_, __, done) => done(null, address, 4),
      headers: { Accept: image ? "image/*" : "text/html" },
    }, resolve).on("error", reject);
  });
  const { location, "content-type": contentType } = response.headers;
  const type = contentType?.split(";")[0].trim().toLowerCase() ?? "";
  if (response.statusCode !== 200) {
    response.destroy();
    if (location && redirects && [301, 302, 303, 307, 308].includes(response.statusCode ?? 0)) {
      return read(new URL(location, url), image, signal, redirects - 1);
    }
    throw new Error("Unavailable resource");
  }
  if (image ? !/^image\/(png|jpeg|webp|avif|gif)$/.test(type) : type !== "text/html") {
    response.destroy();
    throw new Error("Unsupported content");
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of response) {
    size += chunk.length;
    if (size > (image ? 5_000_000 : 512_000)) throw new Error("Resource too large");
    chunks.push(chunk);
    if (!image && chunk.includes("</head>")) break;
  }
  return { url, type, body: Buffer.concat(chunks) };
}

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{1,200}$/.test(slug)) return new Response(null, { status: 400 });
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(8000)]);
  try {
    const url = await eventUrl(slug, signal);
    if (new URL(request.url).searchParams.get("type") === "logo") {
      // Intentface currently keys its 96px logos by the first ten digits of the hostname hash.
      const domain = url.hostname.replace(/^www\./, "");
      const id = createHash("sha1").update(domain).digest("hex").slice(0, 10);
      return Response.redirect(`${origin}/logos/${id}.webp`);
    }

    const page = await read(url, false, signal);
    const src = parse(page.body.toString())
      .querySelector('meta[property="og:image"],meta[name="og:image"],meta[property="og:image:url"]')
      ?.getAttribute("content");
    if (src) {
      const image = await read(new URL(src, page.url), true, signal);
      return new Response(image.body, {
        headers: { ...cache, "Content-Type": image.type, "X-Content-Type-Options": "nosniff" },
      });
    }
  } catch {
    // A missing or unreachable cover should never block the card.
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "public, max-age=300" } });
}
