import { Move } from "lucide-react";
import { useRef, useState, type PointerEvent } from "react";
import { fonts, type Slide, type SlideElement, type Edit } from "@/lib/deck";
import { handles, transform, type Handle, type Rect } from "@/lib/geometry";
import { LocalImage } from "./images";

type TemplatePart = {
  id: string;
  kind: "artwork" | "folio";
  box: Rect;
  height: number;
};
type Props = {
  slide: Slide;
  index: number;
  edit?: (...commands: Edit[]) => void;
  select?: (id: string) => void;
  active?: string;
  highlight?: string | null;
  snap?: boolean;
};
type Gesture = {
  pointer: number;
  id: string;
  handle: Handle;
  x: number;
  y: number;
  bounds: DOMRect;
  layout: Map<string, Rect>;
  result?: ReturnType<typeof transform>;
};
function measure(canvas: HTMLElement, bounds: DOMRect) {
  const layout = new Map<string, Rect>();
  for (const node of canvas.querySelectorAll<HTMLElement>("[data-element]")) {
    const r = node.getBoundingClientRect();
    const width = Math.min(100, Math.max(1, (r.width * 100) / bounds.width));
    const height = Math.min(100, Math.max(1, (r.height * 100) / bounds.height));
    layout.set(node.dataset.element!, {
      width,
      height,
      x: Math.max(
        0,
        Math.min(100 - width, ((r.left - bounds.left) * 100) / bounds.width),
      ),
      y: Math.max(
        0,
        Math.min(100 - height, ((r.top - bounds.top) * 100) / bounds.height),
      ),
    });
  }
  return layout;
}
function textSize(e: SlideElement | TemplatePart, g?: Gesture | null) {
  const base =
    e.kind === "text"
      ? (e.size ??
        (e.role === "title"
          ? e.text.length > 40
            ? 4.5
            : e.text.length > 22
              ? 5.7
              : 7.55
          : e.role === "label"
            ? 1.46
            : e.text.length > 105
              ? 1.95
              : 2.35))
      : 0;
  if (!g?.result || g.id !== e.id || g.handle === "move" || !base) return base;
  const start = g.layout.get(e.id)!;
  const end = g.result.rect;
  const factor =
    g.handle.length === 2
      ? Math.min(end.width / start.width, end.height / start.height)
      : g.handle === "s" || g.handle === "n"
        ? end.height / start.height
        : 1;
  return Math.max(1, Math.min(12, Math.round(base * factor * 100) / 100));
}
export function Canvas({
  slide,
  index,
  edit,
  select,
  active,
  highlight,
  snap = true,
}: Props) {
  const artwork = slide.artwork ?? { x: 45, y: 0, width: 55, height: 100 };
  const folio = slide.folio ?? { x: 7, y: 89.5, width: 5, height: 3.5 };
  const parts: TemplatePart[] = [
    { id: "@folio", kind: "folio", box: folio, height: folio.height },
  ];
  if (slide.art !== 3)
    parts.push({
      id: "@artwork",
      kind: "artwork",
      box: artwork,
      height: artwork.height,
    });
  const gesture = useRef<Gesture | null>(null);
  const [preview, setPreview] = useState<Gesture | null>(null);
  function begin(event: PointerEvent<HTMLDivElement>) {
    if (!edit || event.button !== 0 || !event.isPrimary) return;
    const target = event.target as HTMLElement;
    const id = target.closest<HTMLElement>("[data-element]")?.dataset.element;
    if (!id) return;
    const handle = (target.closest<HTMLElement>("[data-handle]")?.dataset
      .handle || "move") as Handle;
    if (target.tagName === "TEXTAREA" && event.shiftKey) return;
    const canvas = event.currentTarget;
    const bounds = canvas.getBoundingClientRect();
    gesture.current = {
      pointer: event.pointerId,
      id,
      handle,
      x: event.clientX,
      y: event.clientY,
      bounds,
      layout: measure(canvas, bounds),
    };
    select?.(id);
    if (target.tagName !== "TEXTAREA") event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || event.pointerId !== g.pointer) return;
    const dx = event.clientX - g.x,
      dy = event.clientY - g.y;
    if (!g.result && Math.hypot(dx, dy) < 3) return;
    const tx = 100 / g.bounds.width,
      ty = 100 / g.bounds.height;
    const others = Array.from(g.layout)
      .filter(([id]) => id !== g.id)
      .map(([, r]) => r);
    const threshold = snap && !event.altKey ? 5 : 0;
    g.result = transform(
      g.layout.get(g.id)!,
      g.handle,
      dx * tx,
      dy * ty,
      others,
      { x: tx * threshold, y: ty * threshold },
    );
    setPreview({ ...g });
  }
  function finish(event: PointerEvent<HTMLDivElement>, commit: boolean) {
    const g = gesture.current;
    if (!g || event.pointerId !== g.pointer) return;
    gesture.current = null;
    setPreview(null);
    if (!commit || !g.result || !edit) return;
    const part = parts.find((p) => p.id === g.id);
    if (part) {
      edit({
        type: "templatePart",
        slideId: slide.id,
        part: part.kind,
        frame: g.result.rect,
      });
      return;
    }
    const commands: Edit[] = [];
    for (const e of slide.elements) {
      if (e.id !== g.id && e.box) continue;
      const { height, ...box } =
        e.id === g.id ? g.result.rect : g.layout.get(e.id)!;
      if (e.id === g.id && e.kind === "text" && textSize(e, g) !== textSize(e))
        commands.push({
          type: "size",
          slideId: slide.id,
          elementId: e.id,
          size: textSize(e, g),
        });
      commands.push({
        type: "transform",
        slideId: slide.id,
        elementId: e.id,
        box,
        height,
      });
    }
    edit(...commands);
  }
  function render(e: SlideElement | TemplatePart) {
    const rect =
      preview?.id === e.id ? preview.result?.rect : preview?.layout.get(e.id);
    const box = rect ?? e.box;
    const height = rect?.height ?? e.height;
    const selected = active === e.id;
    const role =
      e.kind === "text"
        ? {
            title: "headline",
            body: "bodycopy",
            label: "label",
            text: "free-text",
          }[e.role]
        : e.kind;
    const size = textSize(e, preview);
    return (
      <div
        key={e.id}
        data-element={e.id}
        className={
          role +
          (selected ? " active-element" : "") +
          (highlight === e.id ? " live-highlight" : "")
        }
        style={{
          zIndex:
            e.kind === "artwork"
              ? 0
              : e.kind === "folio"
                ? 33
                : slide.elements.findIndex((item) => item.id === e.id) + 1,
          ...(box
            ? {
                position: "absolute",
                left: box.x + "%",
                top: box.y + "%",
                width: box.width + "%",
                margin: 0,
                height: height ? height + "%" : undefined,
              }
            : {}),
          ...(e.kind === "shape"
            ? { backgroundColor: e.color }
            : e.kind === "text"
              ? {
                  color: e.color,
                  fontFamily: fonts[e.font],
                  fontSize: size + "cqw",
                }
              : {}),
        }}
      >
        {e.kind === "artwork" ? (
          <div
            className="wave"
            style={{ backgroundImage: "url(/wave" + slide.art + ".png)" }}
          />
        ) : e.kind === "folio" ? (
          <span
            style={{
              fontSize:
                Math.min((height ?? 3.5) * 0.417, (box?.width ?? 5) * 0.6) +
                "cqw",
            }}
          >
            {String(index + 1).padStart(2, "0")}
          </span>
        ) : e.kind === "image" ? (
          <LocalImage element={e} />
        ) : e.kind === "text" ? (
          edit ? (
            <textarea
              aria-label={"Slide " + e.role}
              value={e.text}
              maxLength={500}
              onFocus={() => select?.(e.id)}
              onChange={(event) =>
                edit({
                  type: "text",
                  slideId: slide.id,
                  elementId: e.id,
                  text: event.target.value,
                })
              }
            />
          ) : (
            <span className="slide-text">{e.text}</span>
          )
        ) : null}
        {selected && edit && (
          <>
            <button
              data-handle="move"
              className="move-element"
              title="Move element"
              style={{ transform: box && box.y < 10 ? "none" : undefined }}
            >
              <Move />
            </button>
            {handles.map((h) => (
              <button
                key={h}
                className="resize"
                title={"Resize " + h}
                data-handle={h}
                style={{
                  left: h.includes("w") ? 0 : h.includes("e") ? "100%" : "50%",
                  top: h.includes("n") ? 0 : h.includes("s") ? "100%" : "50%",
                  cursor: h + "-resize",
                }}
              />
            ))}
          </>
        )}
      </div>
    );
  }
  return (
    <div
      className="canvas"
      onPointerDown={begin}
      onPointerMove={move}
      onPointerUp={(e) => finish(e, true)}
      onLostPointerCapture={(e) => finish(e, false)}
      onPointerCancel={(e) => finish(e, false)}
    >
      {parts.map(render)}
      {!preview && (
        <div
          className="copy"
          style={{ zIndex: slide.elements.findIndex((e) => !e.box) + 1 }}
        >
          {slide.elements.filter((e) => !e.box).map(render)}
        </div>
      )}
      {slide.elements.filter((e) => preview || e.box).map(render)}

      {preview?.result?.vertical !== undefined && (
        <div
          className="snap vertical"
          style={{ left: preview.result.vertical + "%" }}
        />
      )}
      {preview?.result?.horizontal !== undefined && (
        <div
          className="snap horizontal"
          style={{ top: preview.result.horizontal + "%" }}
        />
      )}
    </div>
  );
}
