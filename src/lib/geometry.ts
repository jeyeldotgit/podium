export type Rect = { x: number; y: number; width: number; height: number };
export const handles = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;
export type Handle = (typeof handles)[number] | "move";
const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));
function axis(
  start: number,
  length: number,
  delta: number,
  low: boolean,
  high: boolean,
  move: boolean,
  targets: number[],
  threshold: number,
) {
  if (!low && !high && !move) return { start, length };
  const end = start + length;
  const min = move ? -start : low ? -start : Math.min(0, 2 - length);
  const max = move ? 100 - end : low ? Math.max(0, length - 2) : 100 - end;
  const anchors = move ? [start, start + length / 2, end] : [low ? start : end];
  let offset = clamp(delta, min, max);
  let guide: number | undefined;
  let distance = threshold;
  for (const anchor of anchors)
    for (const target of targets) {
      const d = target - anchor;
      if (d >= min && d <= max && Math.abs(d - delta) < distance) {
        offset = d;
        guide = target;
        distance = Math.abs(d - delta);
      }
    }
  return {
    start: start + (low || move ? offset : 0),
    length: length + (high ? offset : low ? -offset : 0),
    guide,
  };
}
export function transform(
  rect: Rect,
  handle: Handle,
  dx: number,
  dy: number,
  others: Rect[],
  tolerance: { x: number; y: number },
) {
  const move = handle === "move";
  const x = axis(
    rect.x,
    rect.width,
    dx,
    !move && handle.includes("w"),
    !move && handle.includes("e"),
    move,
    [
      0,
      50,
      100,
      ...others.flatMap((r) => [r.x, r.x + r.width / 2, r.x + r.width]),
    ],
    tolerance.x,
  );
  const y = axis(
    rect.y,
    rect.height,
    dy,
    !move && handle.includes("n"),
    !move && handle.includes("s"),
    move,
    [
      0,
      50,
      100,
      ...others.flatMap((r) => [r.y, r.y + r.height / 2, r.y + r.height]),
    ],
    tolerance.y,
  );
  return {
    rect: { x: x.start, y: y.start, width: x.length, height: y.length },
    vertical: x.guide,
    horizontal: y.guide,
  };
}
