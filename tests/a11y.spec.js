// WCAG 2.2 AA checks for every page in the built sitemap. The accessibility statement
// (_src/barrierefreiheit.md, _src/en/accessibility.md) claims full conformance: these tests are
// what keeps that claim true. axe covers what it can; the checks below it cover the criteria
// axe can't judge on its own and that this site has failed before.
import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const sitemapPath = new URL("../_site/sitemap.xml", import.meta.url);
let sitemap;
try {
  sitemap = readFileSync(sitemapPath, "utf8");
} catch {
  throw new Error("_site/sitemap.xml not found: run `npm run build` first (or `npm test`).");
}
const paths = [...sitemap.matchAll(/<loc>https?:\/\/[^/<]+(\/[^<]*)<\/loc>/g)].map((m) => m[1]);

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

// Overrides from WCAG 1.4.12 (Text Spacing): content must survive these without loss.
const TEXT_SPACING_CSS = `
  * { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
  p { margin-bottom: 2em !important; }
`;

test("sitemap lists pages", () => {
  expect(paths.length).toBeGreaterThan(0);
});

for (const colorScheme of ["light", "dark"]) {
  test.describe(`${colorScheme} mode`, () => {
    test.use({ colorScheme });

    for (const path of paths) {
      test(`axe: ${path}`, async ({ page }) => {
        await page.goto(path);
        const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
        const summary = violations.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(" ")).join(", ")})`);
        expect(summary).toEqual([]);
      });

      // 1.4.11 Non-text Contrast + 2.4.7 Focus Visible: every element reached by Tab shows a
      // solid ring with at least 3:1 against the background behind it.
      test(`focus ring: ${path}`, async ({ page, browserName }) => {
        await page.goto(path);
        let reached = 0;
        const failures = [];
        for (let i = 0; i < 200; i++) {
          await page.keyboard.press("Tab");
          const info = await page.evaluate(focusRingInfo);
          if (!info) break; // back on <body> or at an element already checked: full circle
          reached++;
          if (info.style === "none" || info.width < 2 || info.contrast < 3) {
            failures.push(`${info.key}: ${info.style} ${info.width}px, contrast ${info.contrast.toFixed(2)}:1`);
          }
        }
        expect(reached, `no focusable elements reached on ${path} (${browserName})`).toBeGreaterThan(0);
        expect(failures).toEqual([]);
      });
    }
  });
}

for (const path of paths) {
  // 1.4.10 Reflow: no horizontal scrolling at 320 CSS px (= 1280px at 400% zoom).
  test(`reflow at 320px: ${path}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(path);
    expect(await page.evaluate(overflowingElements)).toEqual([]);
  });

  // 1.4.12 Text Spacing. Needs bypassCSP: the site's CSP rightly blocks injected styles.
  test.describe(() => {
    test.use({ bypassCSP: true });
    test(`text spacing: ${path}`, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 800 });
      await page.goto(path);
      await page.addStyleTag({ content: TEXT_SPACING_CSS });
      expect(await page.evaluate(overflowingElements)).toEqual([]);
    });
  });

  // 2.4.1 Bypass Blocks: the skip link is the first stop and leads to <main>.
  test(`skip link: ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.keyboard.press("Tab");
    const skip = page.locator(":focus");
    await expect(skip).toHaveClass(/skip-link/);
    await expect(skip).toBeVisible();
    await expect(skip).toHaveAttribute("href", "#main");
    await expect(page.locator("main#main")).toHaveCount(1);
  });

  // 4.1.2 Name, Role, Value: a link dressed up as role="button" is announced as a button but
  // ignores the space key. axe doesn't flag it; style a plain link instead (see .cta-link).
  test(`no links posing as buttons: ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('a[role="button"]')).toHaveCount(0);
  });
}

// 2.5.8 Target Size (Minimum): the FAQ overview is a dense list of small links, so their centres
// must stay at least 24px apart (the spacing exception), on narrow and wide screens.
for (const path of paths.filter((p) => p.endsWith("/faq.html"))) {
  for (const width of [320, 1280]) {
    test(`target spacing at ${width}px: ${path}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      const tooClose = await page.evaluate(() => {
        const rects = [...document.querySelectorAll(".faq-overview a")].map((a) => ({
          text: a.textContent.trim(),
          rect: a.getBoundingClientRect(),
        }));
        const centre = ({ rect }) => [rect.x + rect.width / 2, rect.y + rect.height / 2];
        const small = ({ rect }) => rect.width < 24 || rect.height < 24;
        const out = [];
        rects.forEach((a, i) => {
          if (!small(a)) return;
          rects.slice(i + 1).forEach((b) => {
            const [ax, ay] = centre(a);
            const [bx, by] = centre(b);
            const distance = Math.hypot(ax - bx, ay - by);
            if (distance < 24) out.push(`${a.text} ↔ ${b.text}: ${distance.toFixed(1)}px`);
          });
        });
        return out;
      });
      expect(tooClose).toEqual([]);
    });
  }
}

// --- Evaluated in the page -------------------------------------------------------------------

function overflowingElements() {
  const limit = document.documentElement.clientWidth + 1;
  if (document.documentElement.scrollWidth <= limit) return [];
  return [...document.querySelectorAll("body *")]
    .filter((el) => el.getBoundingClientRect().right > limit)
    .slice(0, 5)
    .map((el) => `<${el.tagName.toLowerCase()} class="${el.className}"> "${el.textContent.trim().slice(0, 30)}"`);
}

function focusRingInfo() {
  const el = document.activeElement;
  if (!el || el === document.body || el.dataset.a11yFocusChecked) return null;
  el.dataset.a11yFocusChecked = "true";

  const parse = (value) => {
    const [r, g, b, a = 1] = value.match(/[\d.]+/g).map(Number);
    return { r, g, b, a };
  };
  const luminance = ({ r, g, b }) => {
    const lin = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  };
  // The ring sits just outside the element (outline-offset), so it is seen against the nearest
  // opaque background of the element's ancestors.
  let background = null;
  for (let node = el.parentElement; node; node = node.parentElement) {
    const bg = parse(getComputedStyle(node).backgroundColor);
    if (bg.a === 1) {
      background = bg;
      break;
    }
  }
  background ??= parse(getComputedStyle(document.documentElement).colorScheme.includes("dark") ? "rgb(0,0,0)" : "rgb(255,255,255)");

  const cs = getComputedStyle(el);
  const ring = parse(cs.outlineColor);
  const [hi, lo] = [luminance(ring), luminance(background)].sort((x, y) => y - x);
  return {
    key: `<${el.tagName.toLowerCase()}> "${(el.textContent || el.getAttribute("href") || "").trim().replace(/\s+/g, " ").slice(0, 40)}"`,
    style: cs.outlineStyle,
    width: parseFloat(cs.outlineWidth),
    contrast: (hi + 0.05) / (lo + 0.05),
  };
}
