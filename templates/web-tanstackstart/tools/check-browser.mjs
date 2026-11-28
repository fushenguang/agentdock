// Run against a running development or production Web.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const url = new URL(process.argv[2] ?? "http://127.0.0.1:3000/en/settings");
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  channel: process.env.CHROME_PATH ? undefined : "chrome",
});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(15_000);
  const home = await page.goto(new URL("/", url).href);
  assert.equal(home?.status(), 200, "home SSR response");
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 720 });
    const response = await page.goto(url.href);
    assert.equal(response?.status(), 200, "secondary page SSR response");
    const body = page.locator("[data-page-body]");
    await body.waitFor();
    const result = await body.evaluate((container) => {
      const marker = document.createElement("div");
      marker.style.height = "150vh";
      container.append(marker);
      const root = document.scrollingElement;
      const nav = document.querySelector("nav");
      if (!root || !nav) throw new Error("Missing document scroll root or bottom navigation");
      window.scrollTo(0, root.scrollHeight);
      const nested = [...document.querySelectorAll("body *")].filter(
        (el) =>
          !el.closest("textarea, [contenteditable=true], .cm-editor, .monaco-editor") &&
          /^(auto|scroll)$/.test(getComputedStyle(el).overflowY) &&
          el.scrollHeight > el.clientHeight + 1,
      );
      return {
        scrolls: root.scrollHeight > innerHeight && root.scrollTop > 0,
        nested: nested.map((el) => el.tagName),
        navPosition: getComputedStyle(nav).position,
        lastContentVisible:
          marker.getBoundingClientRect().bottom <= nav.getBoundingClientRect().top + 1,
      };
    });
    assert.deepEqual(result, {
      scrolls: true,
      nested: [],
      navPosition: "fixed",
      lastContentVisible: true,
    });
  }
  console.log(
    "Home SSR, viewport scrolling and bottom navigation passed at phone and desktop widths.",
  );
} finally {
  await browser.close();
}
