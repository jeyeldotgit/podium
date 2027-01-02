import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  page.setDefaultTimeout(5000);
  page.on("pageerror", console.error);
  await page.goto(process.env.TEST_URL || "http://localhost:3100", {
    waitUntil: "networkidle",
  });
  await page.getByTitle("Saved in this browser").waitFor({ timeout: 15000 });
  await page.screenshot({ path: "/tmp/studio.png" });
  await page.getByLabel("Slide title").click();
  await page.getByLabel("Font family").selectOption("Serif");
  const font = (selector) =>
    page
      .locator(selector + " .headline")
      .first()
      .evaluate((el) => getComputedStyle(el).fontFamily);
  assert.match(await font(".paper"), /Georgia/);
  assert.match(await font(".thumb"), /Georgia/);
  assert.match(await font(".print"), /Georgia/);
  await page.screenshot({ path: "/tmp/podium-phase1.png" });
  const audienceReady = page.waitForEvent("popup");
  await page.getByTitle("Present", { exact: true }).click();
  const audience = await audienceReady;
  await audience
    .locator(".audience-view .headline")
    .waitFor({ timeout: 20000 });
  await page.locator(".live-status.online").waitFor();
  assert.match(await audience.locator(".headline").innerText(), /Future/);
  assert.equal(
    await audience
      .locator("button:visible, textarea, input, .live-notes")
      .count(),
    0,
  );
  assert.ok(
    !(await audience.locator("body").innerText()).includes("Start by asking"),
  );
  await page.screenshot({ path: "/tmp/podium-presenter.png" });
  await audience.screenshot({ path: "/tmp/podium-audience.png" });
  await page.route("**/api/assistant", async (route) => {
    const data = route.request().postDataJSON();
    assert.equal(data.mode, "Present");
    assert.match(data.messages[0].content,/20-second spoken script/);
    assert.equal(data.deck.slides.length, 1);
    await route.fulfill({ json: { answer: "Private cue for presenter only" } });
  });
  await page.getByText("Write script", { exact: true }).click();
  await page.getByText("Private cue for presenter only").waitFor();
  assert.ok(
    !(await audience.locator("body").innerText()).includes("Private cue"),
  );
  await page.unroute("**/api/assistant");
  await page.getByText("Blank screen", { exact: true }).click();
  await audience.locator(".canvas").waitFor({ state: "detached" });
  await page.getByText("Resume", { exact: true }).click();
  await audience.locator(".canvas").waitFor();
  await audience.reload();
  await audience.locator(".canvas").waitFor();
  await page.bringToFront();
  assert.match(await font(".stage"), /Georgia/);
  await page.getByTitle("Hide AI controls").click();
  await page.keyboard.press("ArrowRight");
  await page.getByTitle("Show AI controls").waitFor();
  assert.match(await font(".stage"), /Manrope/);
  await audience.getByText("A shifting landscape").waitFor();
  await audience.keyboard.press("ArrowLeft");
  await page.locator(".live-current").getByText("The Future of Work").waitFor();
  await audience.close();
  await page.getByText("Open audience", { exact: true }).waitFor();
  const reopened = page.waitForEvent("popup");
  await page.getByText("Open audience", { exact: true }).click();
  const other = await reopened;
  await other.locator(".canvas").waitFor();
  await page.bringToFront();
  const closed = other.waitForEvent("close");
  await page.keyboard.press("Escape");
  await closed;
  await page.getByTitle("Undo", { exact: true }).click();
  assert.match(await font(".paper"), /Manrope/);
  await page.route("**/api/assistant", async (route) => {
    const { deck } = route.request().postDataJSON();
    deck.slides[0].elements.find((e) => e.role === "title").font = "Serif";
    await route.fulfill({
      json: {
        answer:
          "I suggest a serif title for slide 1. The other slides stay the same.",
        proposal: deck,
        editing: true,
      },
    });
  });
  await page.getByText("Create", { exact: true }).click();
  await page
    .locator("aside textarea")
    .fill("Change the title font on slide 1.");
  await page.getByTitle("Send", { exact: true }).click();
  await page.getByText("Apply edits").waitFor();
  assert.match(await font(".proposal"), /Georgia/);
  assert.match(await font(".paper"), /Manrope/);
  await page.screenshot({ path: "/tmp/podium-proposal.png" });
  await page.getByText("Apply edits").click();
  assert.match(await font(".paper"), /Georgia/);
  await page.getByTitle("Undo", { exact: true }).click();
  await page.getByTitle("Add rectangle").click();
  await page.locator(".paper .shape").waitFor();
  const handle = page.getByTitle("Move element");
  const rect = await handle.boundingBox();
  await page.mouse.move(rect.x + 5, rect.y + 5);
  await page.mouse.down();
  await page.mouse.move(rect.x - 95, rect.y + 5, { steps: 4 });
  await page.mouse.up();
  assert.ok((await handle.boundingBox()).x < rect.x - 90);
  await page.getByTitle("Delete element").click();
  assert.equal(await page.locator(".paper .shape").count(), 0);
  const drag = async (locator, dx, dy) => {
    const b = await locator.boundingBox();
    const x = b.x + b.width / 2,
      y = b.y + b.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 6 });
    await page.mouse.up();
  };
  const title = page.locator(".paper .headline");
  const body = page.locator(".paper .bodycopy");
  const before = await title.boundingBox(),
    bodyBefore = await body.boundingBox();
  for (const name of ["folio", "artwork", "label"]) {
    const part = page.locator(".paper ." + name);
    const initial = await part.boundingBox();
    const offset = name === "artwork" ? -32 : 32;
    await drag(part, offset, 0);
    assert.ok(Math.abs((await part.boundingBox()).x - initial.x - offset) < 6);
    await page.getByTitle("Undo", { exact: true }).click();
  }
  await title.click();
  const se = await page.getByTitle("Resize se", { exact: true }).boundingBox();
  assert.ok(Math.abs(se.y + se.height / 2 - before.y - before.height) < 1);
  await drag(title, 55, 0);
  assert.ok((await title.boundingBox()).x > before.x + 45);
  assert.ok(Math.abs((await body.boundingBox()).y - bodyBefore.y) < 1);
  await drag(page.getByTitle("Resize se", { exact: true }), 35, 20);
  assert.ok((await title.boundingBox()).width > before.width + 30);
  await drag(body, 45, 18);
  assert.ok((await body.boundingBox()).x > bodyBefore.x + 40);
  await page.screenshot({ path: "/tmp/podium-resize.png" });
  for (let i = 0; i < 3; i++)
    await page.getByTitle("Undo", { exact: true }).click();
  await page.getByLabel("Upload image").setInputFiles("public/wave0.png");
  const image = page.locator(".paper img");
  await image.waitFor();
  await page.getByLabel("Image fit").selectOption("cover");
  await drag(page.getByTitle("Resize se", { exact: true }), -60, -50);
  const imageWidth = (await image.boundingBox()).width;
  await page.reload({ waitUntil: "networkidle" });
  await image.waitFor();
  assert.ok(Math.abs((await image.boundingBox()).width - imageWidth) < 1);
  await image.click();
  await page.getByTitle("Send to back").click();
  await page.getByTitle("Bring to front").click();
  const canvas = await page.locator(".paper .canvas").boundingBox();
  const photo = await image.boundingBox();
  await page.mouse.move(photo.x + 20, photo.y + 20);
  await page.mouse.down();
  await page.mouse.move(
    canvas.x + canvas.width / 2 - photo.width / 2 + 22,
    photo.y + 20,
    { steps: 4 },
  );
  await page.locator(".snap.vertical").waitFor();
  await page.screenshot({ path: "/tmp/podium-snapping.png" });
  await page.mouse.up();
  await page.getByTitle("Delete element").click();
  await page.pdf({ path: "/tmp/podium.pdf", preferCSSPageSize: true });
  await page.locator("aside input[type=file]").setInputFiles("/tmp/podium.pdf");
  await page.getByText("podium.pdf").waitFor();
  await page.getByTitle("Add slide").click();
  await page.getByLabel("Slide title").fill("Test slide");
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await page.getByLabel("Slide title").inputValue(), "Test slide");
  await page.getByTitle("Delete slide").click();
  await page.getByTitle("Undo", { exact: true }).click();
  assert.equal(await page.getByLabel("Slide title").inputValue(), "Test slide");
  await page.getByTitle("Present", { exact: true }).click();
  await page.keyboard.press("Escape");
  await page.getByText("Rehearse", { exact: true }).click();
  await page.getByText("Start rehearsal").click();
  await page.getByText("Finish").click();
  await page.locator(".report").waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTitle("Close assistant").click();
  await page.screenshot({ path: "/tmp/mobile.png" });
  await page.getByTitle("Open assistant").click();
  await page.getByText("Learn", { exact: true }).click();
  console.log("Passed");
} finally {
  await browser.close();
}
