import { test } from "node:test";
import assert from "node:assert/strict";
import { beginProposal, mapOffset, mergeProposal, updateProposal } from "./proposal-merge.ts";

import { revisionFrames } from "./proposal-edits.ts";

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
  const frames = revisionFrames(base, [
    { line: 3, find: "three", replacement: "two" },
    { line: 3, find: "€900", replacement: "€300" },
    { line: 8, find: "| London | €600 |", replacement: "" },
  ]);
  for (const frame of frames) {
    draft = updateProposal(draft, frame.markdown, frame.caret);
    assert.ok(draft.text.includes("Next step:"));
    if (frame.markdown.includes("€300.")) {
      draft.text = draft.text.replace("Helsinki |", "Helsinki, Finland |");
    }
  }
  assert.equal(draft.preview, revision);
  draft = updateProposal(draft, revision);
  assert.equal(draft.text, revision.replace("Events", "Team events").replace("Helsinki", "Helsinki, Finland"));
  assert.equal(draft.alternative, undefined);
});

test("incompatible replacements retain the local wording and the complete alternative", () => {
  let draft = beginProposal(base);
  draft.text = base.replace("three", "four");
  draft = updateProposal(draft, revision);
  assert.equal(draft.text, revision.replace("two", "four"));
  assert.equal(draft.alternative, revision);
});

test("concurrent insertions are deduplicated or flagged for review", () => {
  const local = "Hello new world";
  assert.deepEqual(mergeProposal("Hello world", local, local), { text: local, conflict: false });
  assert.deepEqual(mergeProposal("Hello world", local, "Hello big world"), { text: local, conflict: true });
});

test("stopping after a live update rolls back only the agent's edits", () => {
  const partial = updateProposal(beginProposal(base), base.replace("three", "two"), 26);
  assert.notEqual(partial.text, base);
  partial.text += "My notes";
  assert.equal(updateProposal(partial, base).text, base + "My notes");
});

test("the caret jumps to a late edit and accounts for earlier insertions and local typing", () => {
  const frames = [...revisionFrames(base, [
    { line: 10, find: "approval", replacement: "feedback" },
    { line: 7, find: "Helsinki", replacement: "Helsinki, Finland" },
  ])];
  assert.equal(frames[0].caret, base.indexOf(" | €300"));
  const target = frames[2];
  assert.equal(target.caret, target.markdown.indexOf("approval"));
  const local = "🌎 " + target.markdown;
  assert.equal(mapOffset(target.markdown, local, target.caret), local.indexOf("approval"));
  assert.equal(frames[3].caret, frames[3].markdown.indexOf("feedback") + "feedback".length);
});

test("rejects ambiguous, missing, or overlapping edits before exposing any changes", () => {
  for (const find of ["|", "missing", "Helsinki |"]) {
    const frames = revisionFrames(base, [
      { line: 7, find: "Helsinki", replacement: "Stockholm" },
      { line: 7, find, replacement: "other" },
    ]);
    assert.throws(() => frames.next());
  }
});

test("unchanged lines are skipped, including repeated amounts on other lines", () => {
  const frames = [...revisionFrames(base, [
    { line: 1, find: "Events", replacement: "Events" },
    { line: 8, find: "€600", replacement: "€600" },
    { line: 10, find: "approval", replacement: "feedback" },
  ])];
  assert.equal(frames.length, 2);
  assert.equal(frames[0].caret, base.indexOf("approval"));
  assert.equal(frames[1].markdown, base.replace("approval", "feedback"));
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
