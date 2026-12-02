const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
require("../core/citation.js");
require("../core/metadata.js");
require("../core/site-profiles.js");
const citation = globalThis.PaperPilotCore.citation;
const siteProfiles = globalThis.PaperPilotCore.siteProfiles;

const source = fs.readFileSync(path.join(__dirname, "..", "content", "scholar.js"), "utf8");
const journalSource = fs.readFileSync(path.join(__dirname, "..", "content", "journal.js"), "utf8");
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

test("Publisher adaptation: extended site profiles, proxy TLD normalization, metadataSelectors consumption, and SPA lifecycle hooks", () => {
  // 1. Proxy host normalization across international academic TLDs
  assert.equal(
    siteProfiles.normalizeProxyHost("www-jstage-jst-go-jp.vpn.univ.edu.cn"),
    "www.jstage.jst.go.jp"
  );
  assert.equal(
    siteProfiles.normalizeProxyHost("www-degruyter-com-s.webvpn.univ.edu.cn"),
    "www.degruyter.com"
  );
  assert.equal(
    siteProfiles.normalizeProxyHost("mitpress-de.ezproxy. library.edu".replace(/\s+/g, "")),
    "mitpress.de"
  );
  assert.equal(
    siteProfiles.normalizeProxyHost("my-journal-com.university.edu"),
    "my-journal-com.university.edu"
  );
  assert.equal(
    siteProfiles.normalizeProxyHost("status.proxy.com"),
    "status.proxy.com"
  );
  assert.equal(
    siteProfiles.normalizeProxyHost("not-a-journal-com.proxy.example.com"),
    "not-a-journal-com.proxy.example.com"
  );
  assert.equal(
    siteProfiles.normalizeProxyHost("www-nature-com.proxy.library.university.edu"),
    "www.nature.com"
  );

  // 2. Extended conference & publisher routes
  const springerChapter = siteProfiles.resolve("https://link.springer.com/chapter/10.1007/978-3-031-12345-6_1");
  assert.equal(springerChapter.id, "springer");
  assert.equal(springerChapter.pdfCandidates[0].url, "https://link.springer.com/content/pdf/10.1007/978-3-031-12345-6_1.pdf");

  const springerOpen = siteProfiles.resolve("https://NanoscaleResLett.springeropen.com/articles/10.1186/s11671-024-03999-w");
  assert.equal(springerOpen.id, "biomedcentral");
  assert.equal(springerOpen.pdfCandidates[0].url, "https://nanoscalereslett.springeropen.com/counter/pdf/10.1186/s11671-024-03999-w.pdf");

  const neuripsModern = siteProfiles.resolve("https://proceedings.neurips.cc/paper_files/paper/2024/hash/abc123-Abstract-Datasets_and_Benchmarks.html");
  assert.equal(neuripsModern.id, "neurips");
  assert.equal(
    neuripsModern.pdfCandidates[0].url,
    "https://proceedings.neurips.cc/paper_files/paper/2024/file/abc123-Paper-Datasets_and_Benchmarks.pdf"
  );

  const cellAbstract = siteProfiles.resolve("https://www.cell.com/joule/abstract/S2542-4351(24)00123-4");
  assert.equal(cellAbstract.id, "cell");
  assert.equal(cellAbstract.pdfCandidates[0].url, "https://www.cell.com/action/showPdf?pii=S2542-4351(24)00123-4");
  assert.equal(cellAbstract.pdfCandidates.some(item => /\/joule\/pdf\//.test(item.url)), false);

  const europePmc = siteProfiles.resolve("https://europepmc.org/article/PMC/PMC9999999");
  assert.equal(europePmc.id, "europepmc");
  assert.equal(europePmc.pdfCandidates[0].url, "https://europepmc.org/article/PMC/PMC9999999?pdf=render");
  const europePmcArticles = siteProfiles.resolve("https://europepmc.org/articles/PMC9999999");
  assert.equal(europePmcArticles.pdfCandidates[0].url, "https://europepmc.org/articles/PMC9999999?pdf=render");
  const arxivWww = siteProfiles.resolve("https://www.arxiv.org/abs/2601.01234");
  assert.equal(arxivWww.id, "arxiv");
  assert.equal(arxivWww.pdfCandidates[0].url, "https://www.arxiv.org/pdf/2601.01234");

  const osfPreprint = siteProfiles.resolve("https://osf.io/preprints/socarxiv/abc12");
  assert.equal(osfPreprint.id, "osf");
  assert.equal(osfPreprint.pdfCandidates[0].url, "https://osf.io/abc12/download");

  const jmlrPaper = siteProfiles.resolve("https://www.jmlr.org/papers/v25/23-0123.html");
  assert.equal(jmlrPaper.id, "jmlr");
  assert.equal(jmlrPaper.pdfCandidates[0].url, "https://www.jmlr.org/papers/volume25/23-0123/23-0123.pdf");

  // Non-Literatum repositories must not emit bogus /doi/pdf/{doi} candidates
  const zenodoWithDoi = siteProfiles.resolve("https://zenodo.org/doi/10.5281/zenodo.123456");
  assert.equal(zenodoWithDoi.id, "zenodo");
  assert.equal(zenodoWithDoi.pdfCandidates.length, 0);

  // 3. journal.js consumes siteProfile.metadataSelectors, cleans author footnotes, and hooks Navigation API
  assert.ok(journalSource.includes("extractProfileSelectorValues(siteProfile"), "journal.js must consume siteProfile.metadataSelectors");
  assert.ok(journalSource.includes("cleanAuthorName("), "journal.js must sanitize author names and footnote markers");
  assert.ok(journalSource.includes('window.navigation?.addEventListener?.("navigate"'), "journal.js must hook Navigation API for SPA transitions");

  const cleanAuthorDef = extractFunction("cleanAuthorName", journalSource);
  const ctx = vm.createContext({});
  vm.runInContext(cleanAuthorDef, ctx);
  assert.equal(ctx.cleanAuthorName("Ada Lovelace 1, 2*†"), "Ada Lovelace");
  assert.equal(ctx.cleanAuthorName("Alan Turing https://orcid.org/0000-0000-0000-0000 ¹"), "Alan Turing");
});
