import { setTimeout as pause } from "node:timers/promises";
import { generateText, Output, streamText } from "ai";
import { z } from "zod";
import { getMockMode, today } from "../config";
import { describeEvent, type EventItem } from "../events";
import { writerModel } from "../models";
import { loadSkill } from "../skills";
import { mockEdits, runMockWriter } from "../mock/writer";
import { revisionFrames, type WriterFrame } from "../proposal-edits";

export const WRITER_SKILL = "event-proposal";

export type WriterInput = {
  events: EventItem[];
  notes: string;
  document: string;
  abortSignal?: AbortSignal;
  explicitSelection?: boolean;
};

async function writerPrompt(input: WriterInput) {
  const skill = await loadSkill(WRITER_SKILL);
  return {
    model: writerModel(),
    abortSignal: input.abortSignal,
    instructions: `You write event proposals for a company's People & Culture lead to send to her CEO.
Today is ${today()}. Follow this house format for new content:

${skill.instructions}`,
    prompt: `Events (facts from the event database):
${input.events.map((event) => `- ${describeEvent(event)} | url: ${event.url}\n  ${event.summary ?? ""}`).join("\n")}

What the People & Culture lead asked for:
${input.notes}`,
  };
}

async function planRevision(input: WriterInput) {
  if (getMockMode()) return mockEdits(input);
  const options = await writerPrompt(input);
  const { output } = await generateText({
    ...options,
    output: Output.object({
      schema: z.object({
        edits: z.array(z.object({
          line: z.number().int().positive(),
          find: z.string().min(1),
          replacement: z.string(),
        })),
      }),
    }),
    instructions: `${options.instructions}

Revise only what was requested, including directly dependent facts such as totals.
Leave all other wording, formatting, and manual edits untouched. Return only targeted edits.
Each edit uses the original line number and the smallest exact, unique substring of that line
as find (exclude the line number). Include context if needed for uniqueness. Edits must not overlap.
Use an empty replacement to delete a match or a whole line. To insert, include the anchor in
the replacement along with the new text. Use newlines for new rows or paragraphs.
Never return the entire proposal. If nothing needs changing return an empty edits array.`,
    prompt: `${options.prompt}

Current proposal (line number followed by a tab):
${input.document.split("\n").map((line, i) => `${i + 1}\t${line}`).join("\n")}`,
  });
  return output.edits;
}

export async function* runWriter(input: WriterInput): AsyncGenerator<WriterFrame> {
  if (input.document.trim()) {
    const edits = await planRevision(input);
    for (const frame of revisionFrames(input.document, edits)) {
      yield frame;
      // Give the editor time to show each target before applying the edit.
      await pause(240, undefined, { signal: input.abortSignal });
    }
    return;
  }

  if (getMockMode()) {
    for await (const markdown of runMockWriter(input)) yield { markdown };
    return;
  }
  const options = await writerPrompt(input);
  const result = streamText({
    ...options,
    instructions: `${options.instructions}

Answer with the complete proposal in Markdown and nothing else: no greeting, no comments, no code fence.`,
  });
  let markdown = "";
  for await (const chunk of result.textStream) {
    markdown += chunk;
    yield { markdown };
  }
}
