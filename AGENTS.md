# AGENTS.md

Notes for AI coding assistants (and humans) working in this repo. For the project description
itself, see [README.md](README.md).

## What this is

A fully static [Eleventy](https://www.11ty.dev/) site in three variants (DE, DE in einfache
Sprache, EN), served via GitHub Pages. No backend, no build step beyond Eleventy + Sass, no
client-side JavaScript at all.

## Commands

```bash
npm ci             # install dependencies (not npm install, see package-lock.json)
npm start          # dev server with live reload
npm run build      # production build into _site/
npm test           # build + WCAG 2.2 AA tests in Firefox (tests/a11y.spec.js)
npm audit
```

First run of the tests on a machine: `npx playwright install firefox`.

The Node version is pinned in [.nvmrc](.nvmrc) and `package.json#engines` (currently 26+). Both
must stay in sync, as must `node-version` in `.github/workflows/main.yml` and the install
instructions in the README.

Before any commit that touches templates/data/config/styles: `npm test` must pass, and the
build must produce all expected pages under `_site/` (currently 30 files: DE, einfache-Sprache and
EN pages, `sitemap.xml`, `treffen.ics`, redirect pages, `app.css`).

If an edit to a Sass partial (`_src/assets/css/_*.scss`) doesn't show up in
`_site/assets/css/app.css` on an incremental rebuild, `touch _src/assets/css/app.scss` and build
again — the Sass plugin has been seen to skip recompiling when only a partial changed.

## Structure worth knowing

- `_src/*.md` = German content, `_src/en/*.md` = English content. These are independent files,
  not an automated translation. The FAQ is the exception: see `faq.json` below.
- `_src/einfach/*.md` = German in einfache Sprache (written to DIN 8581-1), served under
  `/einfach/` with the **same slugs as German**. It covers the content pages only: legal pages
  (Datenschutz, Impressum) deliberately have no einfache-Sprache version, and its footer links
  to the standard German ones. A content change in German usually needs the same change here,
  rewritten in einfache Sprache (short sentences, one statement each, terms like Konsens or
  Safer Space explained on first use, "du" throughout, no abbreviations like "ggf.").
  - The switcher gets its target from the files present in `_src/einfach/`: a page without a
    file there links to `/einfach/` instead. Nothing else to register.
  - Its nav and footer links live in `_src/einfach/einfach.11tydata.json`, under one `einfach`
    key — not as `navigation`/`legallinks`, which the data cascade would merge into the global
    arrays.
  - These pages emit no `hreflang` links (they are German too) and no Event JSON-LD (the
    standard German homepage already does).
- `_src/_data/slugTranslations.json` maps German slugs to English ones (e.g. `konzept` →
  `concept`). This one file drives two things at once:
  - the language switcher in the header (`translateUrl` filter in `.eleventy.js`)
  - the auto-generated redirects for old, renamed EN URLs (`_src/redirects.11ty.js`)

  **New page with a translated slug → add an entry here**, or the language switcher will point
  nowhere.
- `_src/_data/navigation.json` / `_src/en/en.11tydata.json` (the `navigation` field) and
  `_src/_data/legallinks.json` / the same file (`legallinks` field) maintain header and footer
  navigation separately per language. A new page in the main nav needs entries in all three
  variants (see einfache Sprache above). The admin's FAQ link dialog reads these files and
  `_src/einfach/einfach.11tydata.json` too (`SITE_PAGE_PATHS`/`sitePages` in whip-admin): moving
  one or renaming its keys needs the same change there.
- `_src/_data/faq.json` holds the whole FAQ, in all three variants: `overviewTitle`, then
  `groups`, each with a `title` and its `questions`. A question has two anchor ids, `id` (DE
  and einfache Sprache share it, so deep links work the same in both) and `enId`, and per
  variant (`de`, `einfach`, `en`) a short `label` for the "Auf einen Blick" overview, the
  `question` and the `answer` (Markdown). The three `faq.md` pages hold little more than the
  `{% faqOverview %}` and `{% faqBody %}` shortcodes, rendered by `lib/faq.js`.
  - The admin backend edits this file and commits it like `meetings.json` — keep its shape
    stable. It rewrites the whole file (fixed key order, text trimmed) and is stricter than the
    build (length limits: `LIMITS` in whip-admin's `src/lib/faq.ts`).
  - An id is `""` until its language has a question, then fixed for good, even when the question
    is reworded, so links keep working. The admin makes it from the question; by hand, do the
    same: lowercase `a-z0-9` and hyphens (ä→ae, ö→oe, ü→ue, ß→ss), unique per language, and none
    of the ids the page already has (`faq-overview`, `main`, `logo`).
  - A variant with label, question and answer all empty is left out of that page and its
    overview (e.g. a question not yet translated); half-filled is an error.
  - Answers may contain only the raw HTML the admin's editor makes: `<br/>`,
    `<span lang="en">` (or `"de"`), `<div class="callout">`. Subheadings are `###`, below them
    `####` (the question is the `<h2>`; the admin's editor writes them so, the build doesn't
    check it). Meeting times go in as placeholders — `{start}`, `{end}`, `{newcomerStart}`,
    `{newcomerLead}` — filled in from `lib/time.js`.
  - `validateFaq` in `lib/faq.js` checks the rest of that when each build starts (watch mode too)
    and stops the build with a list of problems, so a bad save never goes live. whip-admin
    repeats these checks in `src/lib/faq.ts`: change both together.
- `site.name` from `_src/_data/site.json` is the site-wide title suffix (`<title>`, `og:title`,
  `twitter:title` all render as `{{ title }} | {{ site.name }}` in `header.njk`). There is no
  separate `site.title` — don't reference one.
- `_src/_data/meetings.json` is the single source of truth for meeting dates. It feeds both the
  meeting list on the homepage (`start-de.njk`/`start-en.njk`/`start-einfach.njk`) and the iCal feed
  (`_src/feed.11ty.js`, served as `/treffen.ics`). A meeting without a `topic` needs the empty
  string `""`, not `null` — the templates check for falsy values. The homepage runs the list
  through the `upcoming` filter (`.eleventy.js`), so past dates disappear on the next build; a
  daily `schedule` trigger in `.github/workflows/main.yml` makes sure that build happens. The
  iCal feed keeps all entries.
- `_src/_data/meetingRules.json` is read by the admin backend (separate repo `whip-admin`), not by
  the site: it holds the regular schedule ("1st Friday = Stammtisch, 2nd Tuesday = Play-WHIP")
  the backend uses to suggest upcoming meetings. `weekday` is an English lowercase day name,
  `week` the n-th occurrence in the month, `suggestMonths` how many months ahead the backend
  suggests (default 3, at most 24). The admin also commits `meetings.json` changes to
  this repo as "WHIP Backend <backend@whip-leipzig.de>" — keep the file's shape (array of
  `{type, date, topic}`) stable, since the admin validates and rewrites it.

## Legal pages (privacy policy, imprint, accessibility statement) — handle with care

`_src/datenschutz.md` and `_src/en/privacy.md` (likewise `impressum.md`/`en/imprint.md`) are
fully independent files, not a translation generated from one source. These have already drifted
apart in practice once (the two language versions named different hosting providers). **Any
factual change** (host, data controller, address, legal basis) must be carried over to **both**
language versions. When unsure what's actually current (e.g. the real hosting provider), treat
the deployment workflow (`.github/workflows/main.yml`) as the source of truth rather than
guessing.

The accessibility statement (`_src/barrierefreiheit.md` / `_src/en/accessibility.md`) follows the
same rule. It claims full WCAG 2.2 AA conformance (backed by `tests/a11y.spec.js`) as a
**voluntary** commitment (the site is, in the maintainers' assessment, outside the BFSG's scope —
don't reword that into a legal obligation) and names the date of the last review. A change that
touches accessibility (markup, colours, focus, new content types) means either keeping that claim
true or listing the gap there, and a fresh review means updating the date — in both languages. Like
the other legal pages it has no einfache-Sprache version.

## Accessibility tests

`tests/a11y.spec.js` runs against the built `_site/` (served by the dependency-free
`tests/serve.js`) and takes its page list from `_site/sitemap.xml`, so a new page is tested without
registering it anywhere. Per page: axe with the WCAG 2.2 AA tags plus best practices (light and dark
mode), and the checks axe can't make — focus ring ≥ 3:1 on every Tab stop, no overflow at 320px or
under WCAG text-spacing overrides, skip link first, no `a[role="button"]`, and 24px target spacing
in the FAQ overview. CI runs them before upload, so a failure blocks the deploy (the daily scheduled
run included). One exception: a push that changes nothing but `_src/_data/meetings.json` since the
last successful run (a meetings save in the admin) skips them, so new dates go live fast; the daily
run tests that state too. That relies on topics being one line of at most whip-admin's `TOPIC_MAX`
characters. Widening this to other files means first checking that their content can't break a
check. Each check was confirmed to fail on a deliberately broken build — if a test is red, fix the
site, don't loosen the test. Not covered automatically: whether foreign-language phrases carry
`lang` (e.g. `<span lang="en">`) — check that by hand.

## Content Security Policy

The CSP is a `<meta http-equiv="Content-Security-Policy">` tag in
`_src/_includes/templates/header.njk` (GitHub Pages doesn't let you set custom HTTP headers).
`script-src` is just `'self'` — there is deliberately no inline `<script>` and no inline event
handler attribute (`onload="..."`, `onclick="..."`, etc.) anywhere in the templates.

That's not a style preference: a hash or nonce in `script-src` only covers `<script>` elements,
never inline event-handler attributes on other tags, and inline-script hashing via a `<meta>`
CSP has turned out to be unreliable across browsers in practice (it broke CSS loading in
production once already — Safari refused to run a `<script>` block whose hash matched the CSP
directive exactly). The site currently ships **no client-side JavaScript at all**. If you add
any, put it in an external, same-origin file under `_src/assets/js/` (with a passthrough-copy
entry in `.eleventy.js`) and reference it with `<script src="...">`, so `'self'` covers it
unconditionally — don't reach for an inline `<script>` or a hash to make it work.

## Fonts

Fonts are self-hosted as WOFF2 files under `_src/assets/fonts/` (see
`_src/assets/css/_fonts.scss`), not embedded as base64 in the CSS — that would needlessly bloat
`app.css`. Add new fonts as files plus a passthrough-copy entry in `.eleventy.js`, not inline.
`_src/_includes/templates/header.njk` preloads the heading font and uses `font-display: optional`
rather than `swap`, so a slow font fetch never causes a layout shift after text has already
rendered in the fallback font — it either shows up in time or the fallback stays for that visit.

## SEO

`_src/_data/site.json` holds the canonical base URL (`site.url`) and site name (`site.name`) —
the single source of truth used to build canonical links, hreflang links, Open Graph/Twitter
tags and the Organization JSON-LD, all in `_src/_includes/templates/header.njk`.

- **Meta description**: add a `description` field to a page's front matter (see any `.md` file
  for examples). `header.njk` falls back to a site-wide default if it's missing — but a missing
  per-page description means that page shares wording with every other page that also has none,
  which defeats the point. Write one for every new content page, in both languages.
- **hreflang / canonical**: computed automatically from `page.url` via the same
  `translateUrl` filter the language switcher uses, so a page with a translated slug only needs
  its `slugTranslations.json` entry (see above) — nothing else to wire up.
- **`og-image.png`**: a rasterized version of `logo.svg` on the brand-dark background, used for
  `og:image`/`twitter:image`. It's a generated asset, not hand-drawn — regenerate it (e.g. by
  screenshotting the SVG on that background at 1200×1200) if the logo ever changes, rather than
  hand-editing the PNG.
- **Event JSON-LD**: `start-de.njk`/`start-en.njk` emit `schema.org/Event` markup for every upcoming
  entry in `meetings.json`, built by the `eventsJsonLd` shortcode in `.eleventy.js`. `location`
  intentionally only ever contains the city ("Leipzig"), never a street address — the exact venue is
  deliberately not published anywhere on this site (see the FAQ in
  [faq.json](_src/_data/faq.json) on the vetting process for new attendees) — don't let
  structured data become the one place that leaks it.

## Meeting times: Europe/Berlin, not the build machine's clock

`meetings.json` gives times implicitly as Europe/Berlin wall-clock time: `MEETING_START`,
`MEETING_END` and `NEWCOMER_LEAD_MINUTES` in [lib/time.js](lib/time.js) are the only place
they're set. `.eleventy.js` formats them per language as the `meetingTimes` global data, which
the homepage dates and the FAQ text (the `{start}` etc. placeholders in `faq.json`) use — write
every time in content through it.

`berlinIsoDateTime(date, time)` in the same file converts a time to a proper ISO 8601 string
with the correct, DST-aware UTC offset (`+02:00` in summer, `+01:00` in winter) — both
`feed.11ty.js` (the `/treffen.ics` calendar feed) and the `eventsJsonLd` shortcode in
`.eleventy.js` use it. Don't hardcode an offset, and don't reintroduce
`cal.timezone({name: 'Europe/Berlin', ...})` in `feed.11ty.js` even though it looks like the
"proper" way to declare the calendar's zone: this project tried that with `timezones-ical-library`
before, and it silently produced wrong event times, because ical-generator resolves a named
timezone using the **build machine's own local clock** (`Date.prototype.getHours()` etc.), not an
actual Europe/Berlin conversion. That happened to look correct when built on a machine that was
itself set to Europe/Berlin and wrong on GitHub Actions (UTC) — exactly the kind of bug that
passes locally and breaks in CI. Handing ical-generator exact instants (what
`berlinIsoDateTime` returns; the feed then writes them in UTC with a `Z`) sidesteps the whole
problem and is also what the ical-generator README itself recommends. If you need to verify
this again, rebuild with `TZ=UTC npx eleventy` and `TZ=America/New_York npx eleventy` and diff
`_site/treffen.ics` — apart from `DTSTAMP`, it must not change.

## What's deliberately missing

No cookie banner, no tracking, no JS framework, no forms — the privacy policy explicitly
describes the site this way. Suggestions that would change that (analytics, a contact form with
a backend, a client-side framework) are a deliberate break from the current approach and should
be discussed first, not just added.
