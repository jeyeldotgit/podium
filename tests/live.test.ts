import { test } from "node:test";
import assert from "node:assert/strict";
import { sample } from "../src/lib/deck";
import { audienceFrame } from "../src/lib/live";

test("audience receives only current slide visuals, never presenter data", () => {
  const slide = {
    ...sample.slides[0],
    notes: "Secret notes",
    cue: "Secret suggestion",
  };
  const frame = audienceFrame(slide, 0, false);
  assert.deepEqual(frame.slide?.elements, slide.elements);
  assert.ok(
    frame.slide && !("notes" in frame.slide) && !("cue" in frame.slide),
  );
  assert.equal(slide.notes, "Secret notes");
  assert.equal(audienceFrame(slide, 0, true).slide, null);
});
