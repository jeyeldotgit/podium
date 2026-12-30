import type { Slide } from "@/lib/deck";

type Props = {
  slide: Slide;
  index: number;
  edit?: (change: Partial<Slide>) => void;
};
export function Canvas({ slide, index, edit }: Props) {
  function field(key: "label" | "title" | "body", limit: number) {
    return edit ? (
      <textarea
        aria-label={"Slide " + key}
        value={slide[key]}
        maxLength={limit}
        onChange={(e) => edit({ [key]: e.target.value.replace(/\n/g, " ") })}
      />
    ) : (
      slide[key]
    );
  }
  return (
    <div className="canvas">
      {slide.art !== 3 && (
        <div
          className="wave"
          style={{ backgroundImage: "url(/wave" + slide.art + ".png)" }}
        />
      )}
      <div className="copy">
        <div className="label">{field("label", 24)}</div>
        <div
          className="headline"
          style={{
            fontSize:
              (slide.title.length > 40
                ? 4.5
                : slide.title.length > 22
                  ? 5.7
                  : 7.55) + "cqw",
          }}
        >
          {field("title", 60)}
        </div>
        <div
          className="bodycopy"
          style={{ fontSize: (slide.body.length > 105 ? 1.95 : 2.35) + "cqw" }}
        >
          {field("body", 160)}
        </div>
      </div>
      <span className="folio">{String(index + 1).padStart(2, "0")}</span>
    </div>
  );
}
