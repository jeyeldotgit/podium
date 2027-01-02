import { test } from "node:test";
import assert from "node:assert/strict";
import { applyEdits, navigate, restore, sample } from "../src/lib/deck";
test("legacy storage migrates without losing slide content or selection", () => {
  const slide = {
    label: "Research",
    title: "First",
    body: "Summary",
    notes: "Notes",
    art: 2,
  };
  const frame = restore({
    index: 1,
    deck: { name: "My deck", slides: [slide, slide] },
  });
  assert.equal(frame.index, 1);
  const [a, b] = frame.deck.slides;
  assert.notEqual(a.id, b.id);
  assert.equal(a.notes, slide.notes);
  assert.equal(a.art, slide.art);
  assert.deepEqual(
    a.elements.map((e) => e.kind === "text" && e.text),
    [slide.label, slide.title, slide.body],
  );
  assert.deepEqual(restore(JSON.parse(JSON.stringify(frame))), frame);
});
test("commands are atomic and scoped to a specific slide and element", () => {
  const slideId = sample.slides[1].id;
  const title = sample.slides[1].elements[1];
  assert.equal(title.kind, "text");
  const target = { slideId, elementId: "title" };
  const edit = { ...target, type: "font" as const, font: "Serif" as const };
  const next = applyEdits(sample, [
    edit,
    { ...target, type: "color", color: "#abcdef" },
  ]);
  assert.equal(next.slides[0], sample.slides[0]);
  assert.equal(next.slides[1].elements[1].kind, "text");
  assert.equal(next.slides[1].elements[1].color, "#abcdef");
  assert.throws(() =>
    applyEdits(sample, [edit, { ...edit, elementId: "missing" }]),
  );
  assert.throws(() =>
    applyEdits(sample, [{ type: "add", slideId, element: title }]),
  );
  assert.throws(() =>
    applyEdits(sample, [
      { ...target, type: "place", box: { x: 80, y: 10, width: 30 } },
    ]),
  );
  assert.equal(title.color, "#111936");
});
test("presentation commands target stable IDs and respect slide boundaries", () => {
  const { slides } = sample;
  assert.equal(navigate(slides, 0, { type: "previous" }), 0);
  assert.equal(navigate(slides, 0, { type: "next" }), 1);
  assert.equal(navigate(slides, 5, { type: "next" }), 5);
  assert.equal(navigate(slides, 0, { type: "go", slideId: slides[3].id }), 3);
  assert.throws(() => navigate(slides, 0, { type: "go", slideId: "missing" }));
});

import { transform, handles } from "../src/lib/geometry";
test("snap to centers and nearby edges or bypass guides", () => {
  const start = { x: 10, y: 20, width: 20, height: 20 };
  const others = [{ x: 70, y: 65, width: 10, height: 10 }];
  const snap = transform(start, "move", 29.7, 24.8, others, { x: 1, y: 1 });
  assert.equal(snap.vertical, 50);
  assert.equal(snap.horizontal, 65);
  assert.equal(snap.rect.x, 40);
  assert.equal(snap.rect.y, 45);
  const free = transform(start, "move", 29.7, 24.8, others, { x: 0, y: 0 });
  assert.equal(free.vertical, undefined);
  assert.equal(free.rect.x, 39.7);
  const resize = transform(start, "se", 39.8, 25.1, others, { x: 1, y: 1 });
  assert.equal(resize.rect.width, 60);
  assert.equal(resize.rect.height, 45);
});
test("all eight handles and move stay within the slide", () => {
  for (const h of [...handles, "move"] as const)
    for (const delta of [-125, 125]) {
      const { rect: r } = transform(
        { x: 25, y: 25, width: 30, height: 20 },
        h,
        delta,
        delta,
        [],
        { x: 1, y: 1 },
      );
      assert.ok(r.x >= 0 && r.y >= 0 && r.width >= 2 && r.height >= 2);
      assert.ok(r.x + r.width <= 100 && r.y + r.height <= 100);
    }
});
