import sharp from "sharp";
for (let variant = 0; variant < 3; variant++) {
  const paths = [];
  for (let i = 0; i <= 155; i++) {
    const t = i / 155;
    const points = [];
    for (let j = 0; j <= 190; j++) {
      const u = j / 190;
      const x = 700 * u + 115 * Math.sin(t * 4 + u * 5) - 50 + 80 * t;
      const y =
        340 +
        145 * Math.sin(6 * u + t * 3.7 + variant * 1.7) +
        125 * Math.cos(4 * u - t * 3) +
        185 * t -
        180 * u;
      points.push(x.toFixed(1) + "," + y.toFixed(1));
    }
    paths.push(points);
  }
  const line = (p, c, w) =>
    '<polyline fill="none" stroke="' +
    c +
    '" stroke-width="' +
    w +
    '" points="' +
    p.join(" ") +
    '"/>';
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="675">' +
    paths.map((p) => line(p, "#244cff", 1.45)).join("") +
    paths[0]
      .map((_, i) =>
        line(
          paths.map((p) => p[i]),
          "#365cff",
          0.63,
        ),
      )
      .join("") +
    "</svg>";
  await sharp(Buffer.from(svg), { density: 288 })
    .resize(1800)
    .png({ palette: true })
    .toFile("public/wave" + variant + ".png");
}
