import { z } from "zod";

export const fonts = {
  Manrope: '"Manrope Variable", sans-serif',
  Serif: "Georgia, serif",
  Mono: "var(--mono)",
  Arial: "Arial, sans-serif",
};
const id = z.string().min(1).max(64);
const percent = z.number().min(0).max(100);
const width = percent.min(1);
const box = z.object({ x: percent, y: percent, width });
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const font = z.enum(["Manrope", "Serif", "Mono", "Arial"]);
const size = z.number().min(1).max(12);
const text = z.string().max(500);
const art = z.number().int().min(0).max(3);
const notes = z.string().max(1500);
const imageSchema = z.object({
  kind: z.literal("image"),
  id,
  asset: z.string().uuid(),
  box,
  height: width,
  fit: z.enum(["contain", "cover"]),
});
const textElement = z.object({
  kind: z.literal("text"),
  id,
  role: z.enum(["title", "label", "body", "text"]),
  text,
  font,
  size: size.nullable(),
  color,
  box: box.nullable(),
});
const shape = z.object({
  kind: z.literal("shape"),
  id,
  box,
  height: width,
  color,
});
const drawable = z.union([textElement, shape]);
const elementSchema = z
  .union([textElement.extend({ height: width.optional() }), shape, imageSchema])
  .refine(
    (e) =>
      !e.box ||
      (e.box.x + e.box.width <= 100.000001 &&
        e.box.y + (e.height ?? 1) <= 100.000001),
  );
function unique(items: { id: string }[]) {
  return new Set(items.map((i) => i.id)).size === items.length;
}
const part = z.enum(["artwork", "folio"]);
const frame = box
  .extend({ height: width })
  .refine((r) => r.x + r.width <= 100.000001 && r.y + r.height <= 100.000001);
const slideSchema = z.object({
  id,
  notes,
  art,
  artwork: frame.optional(),
  folio: frame.optional(),
  elements: z.array(elementSchema).max(32).refine(unique),
});
export const deckSchema = z.object({
  name: z.string().max(70),
  slides: z.array(slideSchema).min(1).max(20).refine(unique),
});
export type Deck = z.infer<typeof deckSchema>;
export type Slide = Deck["slides"][number];
export type SlideElement = Slide["elements"][number];
export const templateSchema = z.object({
  name: z.string().max(70),
  slides: z
    .array(
      z.object({
        title: z.string().max(60),
        label: z.string().max(24),
        body: z.string().max(160),
        notes,
        art,
      }),
    )
    .min(1)
    .max(20),
});
export function fromTemplate(data: z.infer<typeof templateSchema>): Deck {
  return {
    name: data.name,
    slides: data.slides.map((s, i) => ({
      id: "slide-" + (i + 1),
      notes: s.notes,
      art: s.art,
      elements: (["label", "title", "body"] as const).map((role) => ({
        id: role,
        kind: "text" as const,
        role,
        text: s[role],
        box: null,
        size: null,
        font: role === "label" ? ("Mono" as const) : ("Manrope" as const),
        color: { label: "#3159fb", title: "#111936", body: "#535d75" }[role],
      })),
    })),
  };
}
export function restore(value: unknown) {
  const { deck, index } = z
    .object({
      deck: z.union([deckSchema, templateSchema.transform(fromTemplate)]),
      index: z.number().int().nonnegative(),
    })
    .parse(value);
  return { deck, index: Math.min(index, deck.slides.length - 1) };
}
export function titleOf(slide: Slide) {
  const title = slide.elements.find(
    (e) => e.kind === "text" && e.role === "title",
  );
  return (title?.kind === "text" && title.text) || "Untitled slide";
}
export const blank = (): Slide => ({
  ...fromTemplate({
    name: "",
    slides: [
      {
        title: "New slide",
        body: "Add a supporting idea",
        notes: "",
        label: "Key idea",
        art: 1,
      },
    ],
  }).slides[0],
  id: crypto.randomUUID(),
});

const target = { slideId: id, elementId: id };
export const agentEditSchema = z.union([
  z.object({ type: z.literal("text"), ...target, text }),
  z.object({ type: z.literal("font"), ...target, font }),
  z.object({ type: z.literal("size"), ...target, size: size.nullable() }),
  z.object({ type: z.literal("color"), ...target, color }),
  z.object({
    type: z.literal("templatePart"),
    slideId: id,
    part,
    frame: frame.nullable(),
  }),
  z.object({ type: z.literal("transform"), ...target, box, height: width }),
  z.object({
    type: z.literal("fit"),
    ...target,
    fit: z.enum(["cover", "contain"]),
  }),
  z.object({ type: z.literal("layer"), ...target, front: z.boolean() }),
  z.object({ type: z.literal("place"), ...target, box }),
  z.object({ type: z.literal("remove"), ...target }),
  z.object({ type: z.literal("add"), slideId: id, element: drawable }),
  z.object({ type: z.literal("notes"), slideId: id, notes }),
  z.object({ type: z.literal("art"), slideId: id, art }),
]);
const editSchema = z.union([
  agentEditSchema,
  z.object({ type: z.literal("upload"), slideId: id, element: imageSchema }),
]);
export type Edit = z.infer<typeof editSchema>;
export function applyEdits(deck: Deck, commands: Edit[]): Deck {
  const slides = deck.slides.slice();
  for (const command of commands) {
    const c = editSchema.parse(command);
    const index = slides.findIndex((s) => s.id === c.slideId);
    const slide = slides[index];
    if (!slide) throw Error("Unknown slide");
    const elements = slide.elements.slice();
    slides[index] = { ...slide, elements };
    if (c.type === "templatePart") {
      slides[index][c.part] = c.frame ?? undefined;
      continue;
    }
    if (c.type === "notes") {
      slides[index].notes = c.notes;
      continue;
    }
    if (c.type === "art") {
      slides[index].art = c.art;
      continue;
    }
    if (c.type === "add" || c.type === "upload") {
      elements.push(c.element);
      continue;
    }
    const i = elements.findIndex((e) => e.id === c.elementId);
    const e = elements[i];
    if (!e) throw Error("Unknown element");
    if (c.type === "remove") {
      elements.splice(i, 1);
      continue;
    }
    if (c.type === "transform") {
      elements[i] = { ...e, box: c.box, height: c.height };
      continue;
    }
    if (c.type === "fit") {
      if (e.kind !== "image") throw Error("Expected image");
      elements[i] = { ...e, fit: c.fit };
      continue;
    }
    if (c.type === "layer") {
      elements.splice(i, 1);
      if (c.front) elements.push(e);
      else elements.unshift(e);
      continue;
    }
    if (c.type === "place") {
      elements[i] = { ...e, box: c.box };
      continue;
    }
    if (c.type === "color") {
      if (e.kind === "image") throw Error("Images have no fill");
      elements[i] = { ...e, color: c.color };
      continue;
    }
    if (e.kind !== "text") throw Error("Expected a text element");
    switch (c.type) {
      case "font":
        elements[i] = { ...e, font: c.font };
        break;
      case "text":
        elements[i] = { ...e, text: c.text };
        break;
      case "size":
        elements[i] = { ...e, size: c.size };
        break;
    }
  }
  const next = { ...deck, slides };
  deckSchema.parse(next);
  return next;
}
export type Navigation =
  { type: "next" | "previous" } | { type: "go"; slideId: string };
export function navigate(slides: Slide[], index: number, c: Navigation) {
  if (c.type === "go") {
    const target = slides.findIndex((s) => s.id === c.slideId);
    if (target < 0) throw Error("Unknown slide");
    return target;
  }
  return Math.max(
    0,
    Math.min(slides.length - 1, index + (c.type === "next" ? 1 : -1)),
  );
}
export const sample: Deck = fromTemplate({
  name: "The Future of Work",
  slides: [
    [
      "The Future of Work",
      "How AI is reshaping the way we work, collaborate, and create.",
      "Start by asking the audience how many of them used AI at work this week. Pause for a show of hands before introducing the topic.",
      "Research brief",
    ],
    [
      "A shifting landscape",
      "From routine tasks to creative work, AI is changing where teams spend their time.",
      "Ask which task they would most like to hand off.",
      "Context",
    ],
    [
      "AI as a collaborator",
      "Draft a proposal. Test an assumption. Explore an unexpected direction.",
      "Walk through an example of brainstorming with AI and reviewing its ideas.",
      "Opportunity",
    ],
    [
      "The human advantage",
      "Judgment, empathy, and accountability still belong to people.",
      "Describe a decision that requires understanding a client's needs.",
      "People",
    ],
    [
      "Redesigning teamwork",
      "Agree on what to automate, what to review, and who makes the final call.",
      "Ask how the team would review an AI-written brief.",
      "Strategy",
    ],
    [
      "Start with one task",
      "Choose a small experiment and compare quality and time saved.",
      "Close with an invitation to share one experiment next week.",
      "Next steps",
    ],
  ].map(([title, body, notes, label], i) => ({
    title,
    body,
    notes,
    label,
    art: i % 3,
  })),
});
