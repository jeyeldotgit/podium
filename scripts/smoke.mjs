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
  await page.screenshot({ path: "/tmp/studio.png" });
  await page.pdf({ path: "/tmp/podium.pdf", preferCSSPageSize: true });
  await page.locator("input[type=file]").setInputFiles("/tmp/podium.pdf");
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
