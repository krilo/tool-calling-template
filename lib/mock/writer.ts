// @/lib/mock/writer.ts
import type { ProposalEdit } from "../proposal-edits";
import type { WriterInput } from "../agents/writer";
import type { EventItem } from "../events";
import { sleep } from "./sleep";

// MOCK WRITER
// Builds a proposal in the house format from the chosen events, without an
// LLM, and streams it out a few words at a time like the real Writer does.

const COUNTRY: Record<string, string> = {
  FI: "Finland", SE: "Sweden", NO: "Norway", DK: "Denmark", DE: "Germany",
  GB: "United Kingdom", ES: "Spain", NL: "Netherlands", AT: "Austria",
};

function costPerPerson(event: EventItem): number {
  const ticket = event.price === "free" ? 0 : event.type === "conference" || event.type === "summit" ? 600 : 150;
  const nordic = ["SE", "NO", "DK", "IS", "EE", "LV", "LT"].includes(event.country ?? "");
  const travel = event.city === "Helsinki" ? 0 : event.country === "FI" ? 100 : nordic ? 250 : 400;
  const days = event.end
    ? Math.max(1, Math.round((Date.parse(event.end) - Date.parse(event.start)) / 86_400_000) + 1)
    : 1;
  // Rounded to the nearest €50, as the house format asks
  const hotel = event.city === "Helsinki" ? 0 : 160 * days;
  return Math.round((ticket + travel + hotel) / 50) * 50;
}

function buildProposal(chosen: EventItem[]): string {
  const people = 2;
  const rows = chosen.map((event) => {
    const where = [event.city, COUNTRY[event.country ?? ""] ?? event.country].filter(Boolean).join(", ");
    const cost = costPerPerson(event) * people;
    const tbc = event.price === "free" ? "" : ", ticket TBC";
    return { event, where, cost, line: `| [${event.title}](${event.url}) | ${event.start.slice(0, 10)} | ${where} | ${people} engineers | €${cost.toLocaleString("en")} est.${tbc} |` };
  });
  const total = rows.reduce((sum, row) => sum + row.cost, 0);

  return `# Events proposal: ${chosen[0].start.slice(0, 4)}

**Recommendation:** Send ${people} engineers to each of ${rows.length} event${rows.length === 1 ? "" : "s"}, for an estimated total of €${total.toLocaleString("en")}.

| Event | When | Where | Who goes | Est. cost |
| --- | --- | --- | --- | --- |
${rows.map((row) => row.line).join("\n")}
| **Total** | | | | **€${total.toLocaleString("en")} est.** |

**Why these**

${rows.map((row) => `- **${row.event.title}:** ${row.event.type} for ${row.event.audiences.slice(0, 2).join(" and ") || "engineers"}, covering ${row.event.topics.slice(0, 2).join(" and ")}.`).join("\n")}

**Next step:** Approve the budget so we can register while tickets are available.
`;
}

export async function* runMockWriter(input: WriterInput): AsyncGenerator<string> {
  const proposal = buildProposal(input.events);

  // Split into words (keeping the spaces) and send three at a time
  const words = proposal.split(/(?<=\s)/);
  await sleep(600, input.abortSignal);
  for (let i = 0; i < words.length; i += 3) {
    await sleep(40, input.abortSignal);
    yield words.slice(0, i + 3).join("");
  }
}

// Scripted edits exercise the same target validation and caret path as the model.
export function mockEdits(input: WriterInput): ProposalEdit[] {
  const lines = input.document.split("\n");
  const edits: ProposalEdit[] = [];
  function replace(index: number, find: string, replacement: string) {
    if (find && find !== replacement) edits.push({ line: index + 1, find, replacement });
  }

  const notes = input.notes.trim();
  const literal = notes.match(/(?:replace|change) ["“](.+?)["”] (?:with|to) ["“](.+?)["”]/i);
  if (literal) {
    const matches = lines.flatMap((line, i) => line.includes(literal[1]) ? [i] : []);
    if (matches.length !== 1) throw new Error("Please specify a unique phrase to replace.");
    replace(matches[0], literal[1], literal[2]);
    return edits;
  }

  const field = notes.match(/\b(title|heading|next step|recommendation)\s+(?:to|as)\s+(.+)/i);
  if (field) {
    const prefix = /title|heading/i.test(field[1]) ? "# "
      : /next step/i.test(field[1]) ? "**Next step:** " : "**Recommendation:** ";
    const index = lines.findIndex((line) => line.startsWith(prefix));
    if (index >= 0) replace(index, lines[index], prefix + field[2].replace(/^["“]|["”]$/g, ""));
    return edits;
  }

  const rows = lines.flatMap((line, i) => line.startsWith("| [") ? [i] : []);
  const summary = lines.findIndex((line) => line.startsWith("**Recommendation:"));
  const total = lines.findIndex((line) => line.startsWith("| **Total**"));
  if (!rows.length || total < 0 || summary < 0) return edits;

  if (input.explicitSelection) {
    const selected = buildProposal(input.events).split("\n");
    const updated = selected.filter((line) => line.startsWith("| ["));
    const reasons = lines.flatMap((line, i) => line.startsWith("- **") ? [i] : []);
    const updatedReasons = selected.filter((line) => line.startsWith("- **"));
    for (const [indices, values] of [[rows, updated], [reasons, updatedReasons]] as const) {
      indices.forEach((index, i) => replace(index, lines[index],
        i === indices.length - 1 ? values.slice(i).join("\n") : values[i] ?? ""));
    }
    replace(summary, lines[summary], selected.find((line) => line.startsWith("**Recommendation:"))!);
    replace(total, lines[total], selected.find((line) => line.startsWith("| **Total**"))!);
    return edits;
  }

  if (rows.length < 2) return edits;
  const named = rows.find((i) => {
    const title = lines[i].match(/^\| \[(.+?)\]\(/)?.[1];
    return title && notes.toLowerCase().includes(title.replace(/ \d{4}$/, "").toLowerCase());
  });
  const lowerBudget = /cheaper|(?:reduce|lower|cut|trim|decrease).*(?:budget|cost|total|spend)/i.test(notes);
  const removeEvent = /drop|remove/i.test(notes) && (named !== undefined || /last event/i.test(notes));
  if (!lowerBudget && !removeEvent) return edits;
  const last = removeEvent && named !== undefined ? named : rows.at(-1)!;
  const title = lines[last].match(/^\| \[(.+?)\]\(/)?.[1];
  const costs = rows.filter((i) => i !== last).map((i) => Number(lines[i].match(/€([\d,]+)/)?.[1].replaceAll(",", "")));
  if (!title || !costs.every(Number.isFinite)) return edits;
  const amount = "€" + costs.reduce((a, b) => a + b, 0).toLocaleString("en");
  const count = rows.length - 1;
  replace(summary, lines[summary].match(/\d+ events?/)?.[0] ?? "", count + (count === 1 ? " event" : " events"));
  replace(summary, lines[summary].match(/€[\d,]+/)?.[0] ?? "", amount);
  replace(last, lines[last], "");
  replace(total, lines[total].match(/€[\d,]+/)?.[0] ?? "", amount);
  const reason = lines.findIndex((line) => line.startsWith("- **" + title + ":"));
  if (reason >= 0) replace(reason, lines[reason], "");
  return edits;
}
