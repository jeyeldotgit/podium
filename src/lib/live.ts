import type { Slide } from "./deck";

export type AudienceFrame = {
  type: "podium:frame";
  index: number;
  slide: Omit<Slide, "notes"> | null;
};

export function audienceFrame(
  slide: Slide,
  index: number,
  blank: boolean,
): AudienceFrame {
  const { id, art, elements, artwork, folio } = slide;
  return {
    type: "podium:frame",
    index,
    slide: blank ? null : { id, art, elements, artwork, folio },
  };
}
export function openAudience() {
  return window.open("/audience", "_blank", "popup,width=1152,height=648");
}
