// The FAQ in all three variants comes from _src/_data/faq.json, which the admin backend (repo
// whip-admin) edits too. validateFaq runs when the build starts and stops it on anything the
// pages can't render safely; faqBody and faqOverviewHtml turn the data into the page.
// whip-admin repeats these checks in src/lib/faq.ts (tags, placeholders, anchors): change both
// together, or the admin saves what the build refuses.

export const VARIANTS = ["de", "einfach", "en"];

// Placeholders an answer may contain, e.g. "{start}", filled in from lib/time.js.
export const TOKENS = ["start", "end", "newcomerStart", "newcomerLead"];

// Raw HTML an answer may contain: what the admin's editor toolbar produces, nothing else.
const ALLOWED_TAG = /^<(?:br ?\/?|span lang="(?:de|en)"|\/span|div class="callout"|\/div)>$/;
const TAG = /<[/!?A-Za-z][^>]*>?/g; // also comments and <?…, which would swallow the page
const TOKEN = /\{(\w+)\}/g;
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Ids the FAQ pages already have: the overview, and main/logo from the layout (base.njk, header.njk).
const RESERVED_IDS = ["faq-overview", "main", "logo"];

export const escapeHtml = (str) =>
  str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const isText = (value) => typeof value === "string";
const isShown = (version) => version.question.trim() !== "";
const idOf = (question, variant) => (variant === "en" ? question.enId : question.id);

function answerProblems(answer) {
  const problems = [];
  for (const [tag] of answer.matchAll(TAG)) {
    if (!ALLOWED_TAG.test(tag)) problems.push(`HTML not allowed: ${tag}`);
  }
  for (const [, name] of answer.matchAll(TOKEN)) {
    if (!TOKENS.includes(name)) problems.push(`unknown placeholder {${name}}`);
  }
  const count = (re) => (answer.match(re) || []).length;
  if (count(/<span /g) !== count(/<\/span>/g)) problems.push("unclosed <span>");
  if (count(/<div /g) !== count(/<\/div>/g)) problems.push("unclosed <div>");
  return problems;
}

/** Throws one error listing every problem, or returns the data unchanged. */
export function validateFaq(faq) {
  const problems = [];
  const ids = { de: new Set(RESERVED_IDS), en: new Set(RESERVED_IDS) };

  for (const variant of VARIANTS) {
    if (!isText(faq?.overviewTitle?.[variant]) || !faq.overviewTitle[variant].trim()) {
      problems.push(`overviewTitle.${variant} is missing`);
    }
  }
  if (!Array.isArray(faq?.groups)) problems.push("groups must be a list");

  (Array.isArray(faq?.groups) ? faq.groups : []).forEach((group, g) => {
    const where = `group ${g + 1}`;
    if (!Array.isArray(group?.questions)) {
      problems.push(`${where}: questions must be a list`);
      return;
    }
    group.questions.forEach((question, q) => {
      const at = `${where}, question ${q + 1}`;
      // An id is born with the first text in its language (the admin makes it from the question)
      // and never changes after that; until then it's "".
      for (const [key, variants] of [["id", ["de", "einfach"]], ["enId", ["en"]]]) {
        const id = question?.[key];
        const lang = variants[0];
        const needed = variants.some((variant) => isText(question?.[variant]?.question) && isShown(question[variant]));
        if (id === "" && !needed) continue;
        if (!isText(id) || !ID.test(id)) problems.push(`${at}: ${key} "${id}" is not a valid anchor`);
        else if (ids[lang].has(id)) problems.push(`${at}: ${key} "${id}" is used twice`);
        else ids[lang].add(id);
      }
      for (const variant of VARIANTS) {
        const version = question?.[variant];
        const fields = ["label", "question", "answer"];
        if (!fields.every((field) => isText(version?.[field]))) {
          problems.push(`${at} (${variant}): needs label, question and answer as text`);
          continue;
        }
        const filled = fields.filter((field) => version[field].trim() !== "");
        if (filled.length !== 0 && filled.length !== fields.length) {
          problems.push(`${at} (${variant}): label, question and answer are all filled in or all empty`);
        }
        if (/[\r\n]/.test(version.label + version.question)) {
          problems.push(`${at} (${variant}): label and question are one line each`);
        }
        for (const problem of answerProblems(version.answer)) problems.push(`${at} (${variant}): ${problem}`);
      }
    });
    for (const variant of VARIANTS) {
      const title = group.title?.[variant];
      const shown = group.questions.some((question) => question?.[variant] && isShown(question[variant]));
      if (!isText(title) || (shown && !title.trim())) problems.push(`${where}: title.${variant} is missing`);
    }
  });

  if (problems.length) throw new Error(`_src/_data/faq.json is invalid:\n  ${problems.join("\n  ")}`);
  return faq;
}

// Groups with only the questions shown in this variant; groups left empty are dropped.
function shownGroups(faq, variant) {
  return faq.groups
    .map((group) => ({ title: group.title[variant], questions: group.questions.filter((q) => isShown(q[variant])) }))
    .filter((group) => group.questions.length);
}

/** The grouped table of contents atop the FAQ ("Auf einen Blick"). */
export function faqOverviewHtml(faq, variant) {
  const groups = shownGroups(faq, variant).map((group) => {
    const links = group.questions
      .map((q) => `<li><a href="#${idOf(q, variant)}">${escapeHtml(q[variant].label)}</a></li>`)
      .join("");
    return `<div><h3>${escapeHtml(group.title)}</h3><ul>${links}</ul></div>`;
  });
  return `<section class="faq-overview" aria-labelledby="faq-overview">\n` +
    `<h2 id="faq-overview">${escapeHtml(faq.overviewTitle[variant])}</h2>\n` +
    `<div class="faq-overview-groups">${groups.join("")}</div>\n</section>`;
}

/**
 * The questions and answers as Markdown, for the page's Markdown to render. `times` holds the
 * reader-facing meeting times for this variant (`meetingTimes.de` or `.en` from .eleventy.js).
 */
export function faqBody(faq, variant, times) {
  return shownGroups(faq, variant)
    .flatMap((group) => group.questions)
    .map((q) => {
      const answer = q[variant].answer.trim().replace(TOKEN, (_, name) => String(times[name]));
      return `<h2 id="${idOf(q, variant)}">${escapeHtml(q[variant].question.trim())}</h2>\n\n${answer}\n`;
    })
    .join("\n");
}
