import { test } from "node:test";
import assert from "node:assert/strict";
import { beginProposal, mapOffset, mergeProposal, updateProposal, writerOffset } from "./proposal-merge.ts";

const base = `# Events proposal

Send three engineers. Total €900.

| Event | Cost |
| --- | --- |
| Helsinki | €300 |
| London | €600 |

Next step: get approval.
`;
const revision = base.replace("three", "two").replace("900", "300").replace("| London | €600 |\n", "");

test("typing before and during the stream survives a budget and table revision", () => {
  let draft = beginProposal(base);
  draft.text = draft.text.replace("Events", "Team events");
  for (const chunk of revision.split(/(?<=\s)/)) {
    draft = updateProposal(draft, (draft.stream ?? "") + chunk, false);
    assert.ok(draft.text.includes("Next step:"));
    if (chunk.trim() === "Event") {
      assert.match(draft.text, /Total €300/);
      draft.text = draft.text.replace("Helsinki", "Helsinki, Finland");
    }
  }
  draft = updateProposal(draft, revision, true);
  assert.equal(draft.text, revision.replace("Events", "Team events").replace("Helsinki", "Helsinki, Finland"));
  assert.equal(draft.alternative, undefined);
});

test("incompatible replacements retain the local wording and the complete alternative", () => {
  let draft = beginProposal(base);
  draft.text = base.replace("three", "four");
  draft = updateProposal(draft, revision, true);
  assert.equal(draft.text, revision.replace("two", "four"));
  assert.equal(draft.alternative, revision);
});

test("concurrent insertions are deduplicated or flagged for review", () => {
  const local = "Hello new world";
  assert.deepEqual(mergeProposal("Hello world", local, local), { text: local, conflict: false });
  assert.deepEqual(mergeProposal("Hello world", local, "Hello big world"), { text: local, conflict: true });
});

test("stopping after a live update rolls back only the agent's edits", () => {
  const partial = updateProposal(beginProposal(base), revision.slice(0, revision.indexOf("Next")), false);
  assert.notEqual(partial.text, base);
  partial.text += "My notes";
  assert.equal(updateProposal(partial, base, true).text, base + "My notes");
});

test("caret offsets respect emoji and an unvisited suffix", () => {
  assert.equal(writerOffset("🌎 Hello", "Team 🌎 Hello world"), "Team 🌎 Hello".length);
  assert.equal(mapOffset("🌎 Hello world", "Team 🌎 Hello world", 4), 9);
});

test("conflicting changes to a formatted amount never combine digits", () => {
  const local = "Budget: €1,200";
  const result = mergeProposal("Budget: €1,000", local, "Budget: €2,500");
  assert.deepEqual(result, { text: local, conflict: true });
});

test("a conflicting heading rewrite preserves the user's Markdown", () => {
  const result = mergeProposal("# Hello", "## Hello", "New paragraph");
  assert.deepEqual(result, { text: "## Hello", conflict: true });
});
