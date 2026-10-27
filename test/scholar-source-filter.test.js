const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
require("../core/citation.js");
const citation = globalThis.PaperPilotCore.citation;

const source = fs.readFileSync(path.join(__dirname, "..", "content", "scholar.js"), "utf8");
const scholarCss = fs.readFileSync(path.join(__dirname, "..", "content", "scholar.css"), "utf8");
const journalCss = fs.readFileSync(path.join(__dirname, "..", "content", "journal.css"), "utf8");
const popupHtml = fs.readFileSync(path.join(__dirname, "..", "popup", "popup.html"), "utf8");
const popupJs = fs.readFileSync(path.join(__dirname, "..", "popup", "popup.js"), "utf8");

function extractFunction(name, text = source) {
  const start = text.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `${name} must be defined`);
  const bodyStart = text.indexOf("{", start);
  let depth = 0;
  for (let index = bodyStart; index < text.length; index += 1) {
    if (text[index] === "{") depth += 1;
    if (text[index] === "}") depth -= 1;
    if (depth === 0) return text.slice(start, index + 1);
  }
  throw new Error(`Unable to extract ${name}`);
}

test("Scholar persisted state preserves sortType without legacy source-filter sidebar state", () => {
  const loadDef = extractFunction("loadPersistedState");
  const saveDef = extractFunction("savePersistedState");
  const store = new Map();
  const context = vm.createContext({
    state: { currentSortType: "citations" },
    getStorageKey: () => "paperpilot-pro:scholar:v1|test",
    localStorage: {
      getItem: key => store.get(key) || null,
      setItem: (key, val) => store.set(key, val)
    },
    Date
  });
  vm.runInContext(`${loadDef}; ${saveDef}; savePersistedState(); state.currentSortType = 'default'; loadPersistedState();`, context);

  assert.equal(context.state.currentSortType, "citations");
  assert.equal(source.includes("ensureSourceFilterState"), false);
});

test("P0 regressions: Scholar BibTeX uses core citation builder, CSS defines toast/JCR/theme rules, and Popup handles copied_markdown & DOI", () => {
  assert.ok(
    source.includes("citation.buildBibtexEntries"),
    "Scholar 1-click BibTeX must delegate to PaperPilotCore.citation.buildBibtexEntries"
  );
  const bib = citation.buildBibtexEntries([{
    title: "R&D of 100% Co_2 Reduction",
    authors: ["Ada Lovelace"],
    journal: "Nature & Science",
    year: null,
    url: "https://scholar.google.com/scholar?q=test"
  }]);
  assert.ok(!bib.includes("year={null}"), "BibTeX output must not contain year={null}");
  assert.ok(bib.includes("\\&") && bib.includes("\\%") && bib.includes("\\_"), "BibTeX output must escape LaTeX special characters");

  for (const selector of [
    '[data-pp-theme="violet"]',
    '[data-pp-theme="cyan"]',
    '[data-pp-theme="amber"]',
    ".pp-scholar-badge-jcr-1",
    ".pp-scholar-badge-jcr-2",
    ".pp-scholar-badge-jcr-3",
    ".pp-scholar-badge-jcr-4",
    ".pp-scholar-toast",
    ".pp-scholar-toast.pp-show"
  ]) {
    assert.ok(scholarCss.includes(selector), `scholar.css must include ${selector}`);
  }
  assert.ok(journalCss.includes(".pp-jc-toast") && journalCss.includes(".pp-jc-toast.pp-show"), "journal.css must style .pp-jc-toast");

  assert.ok(
    popupHtml.includes('<option value="copied_markdown">'),
    "popup.html record status editor must include copied_markdown option"
  );
  assert.ok(
    popupJs.includes("mutateRecord(item, { status: 'copied_markdown' }"),
    "Popup MD copy action must record copied_markdown status"
  );
  assert.ok(
    popupJs.includes("mutateRecord(item, { status: 'copied_doi' }"),
    "Popup DOI copy action must record copied_doi status"
  );
  assert.ok(
    !popupJs.includes("item.doi && (configJournalCopyDoiBtn"),
    "Popup library DOI button must not be gated by journal float card setting"
  );
});
