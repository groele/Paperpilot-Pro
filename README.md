<div align="center">

# PaperPilot Pro

**面向学术搜索与期刊页面的文献发现增强引擎**  
*Academic search and publisher-page enhancement engine for DOI, PDF, BibTeX, journal metrics, and AI-assisted literature reading.*

![Type](https://img.shields.io/badge/type-Chrome%20Extension-blue?style=flat-square)
![Workflow](https://img.shields.io/badge/workflow-literature%20engine-green?style=flat-square)
![Architecture](https://img.shields.io/badge/architecture-browser--native-purple?style=flat-square)
![Version](https://img.shields.io/badge/version-4.0.10-6f42c1?style=flat-square)
![License](https://img.shields.io/badge/license-MIT-yellow?style=flat-square)

Part of **ResearchFlow Lab** — a local-first research productivity ecosystem for literature, manuscripts, data, and scientific visualization.

</div>

---

## 01. Overview

**PaperPilot Pro** enhances academic literature discovery directly inside the browser. It augments Google Scholar and publisher abstract pages with metadata extraction, DOI utilities, PDF link detection, journal metrics, BibTeX generation, reading notes, and optional AI summaries.

**PaperPilot Pro** 是一个面向科研文献检索和论文页面阅读的浏览器增强工具。它服务于“搜索论文 → 判断质量 → 找 PDF → 复制 DOI/BibTeX → 生成读书笔记 → 进入科研记录”的完整入口流程。

---

## 02. Why this project exists

Academic literature discovery is still highly fragmented. Researchers often jump between Google Scholar, publisher pages, journal ranking websites, PDF sources, citation managers, and AI tools. PaperPilot Pro reduces this friction by turning the browser page itself into a structured literature cockpit.

核心目标：

- Make Google Scholar result pages more sortable, deduplicated, and informative.
- Detect DOI, PDF links, citation formats, and journal metadata closer to the reading context.
- Reduce repetitive copying between publisher pages, Zotero, BibTeX, Markdown notes, and AI tools.
- Provide a literature-engine layer that can later connect with ResearchFlow records.

---

## 03. Key features

| Module | What it does | 中文说明 |
|---|---|---|
| Google Scholar Enhancement | Adds sorting, deduplication, and visual badges | 增强 Google Scholar 的排序、去重和标记能力 |
| Nature Index Highlight | Highlights Nature Index-related journal results | 对 Nature Index 相关期刊结果进行高亮 |
| Metadata Badges | Displays IF, partition, CCF, CSSCI, warning, citations, and PDF status where available | 展示影响因子、分区、CCF、CSSCI、预警、引用量和 PDF 状态 |
| DOI Tools | Resolves article identity from prioritized metadata and URL evidence | 按文章身份识别 DOI，排除参考文献与冲突匹配 |
| On-demand Page Activation | Uses a lightweight detector before loading the full journal runtime on long-tail academic sites | 通过轻量探测器按需激活长尾期刊与机构仓储页面 |
| Modular PDF Discovery | Detects PDF metadata, controls, viewers, JSON-LD, URL parameters, and open Shadow DOM | 识别 PDF 元标签、按钮、查看器、JSON-LD、URL 参数和开放 Shadow DOM |
| PDF Verification & Diagnostics | Uses bounded hedged HEAD/Range checks, reuses verified requests, and reports cache/verification status | 使用有界对冲式 HEAD/Range 校验、复用已验证请求并显示缓存与校验诊断 |
| BibTeX Export | Generates or copies BibTeX-style citation information | 生成或复制 BibTeX 引用 |
| Markdown Notes | Generates structured literature note templates | 生成结构化 Markdown 读书笔记 |
| AI Summary | Uses optional local/user-configured AI providers for literature summaries | 使用用户配置的 AI 模型进行文献总结 |
| Research Library | Records browsed literature history for later search and export | 记录浏览过的论文留痕（文过留痕），便于后续检索与导出 |
| Theme Controls | Supports light, dark, and system-aware appearance | 支持白天、夜间和跟随系统主题 |

---

## 04. Product philosophy

PaperPilot Pro follows four design principles:

1. **Page-native** — literature tools should appear where the paper is being viewed.
2. **Metadata-first** — DOI, title, journal, PDF, and citation data are the core workflow objects.
3. **Research-aware ranking** — journal identity, partitions, citations, and source type should be visible before saving.
4. **Composable** — results should flow into Zotero, Markdown, BibTeX, ResearchFlow, or manuscript notes.

---

## 05. Architecture

```text
PaperPilot Pro
├── Activation Layer
│   ├── known academic route matching
│   └── lightweight all-page detector → on-demand runtime injection
├── Core Layer
│   ├── shared library identity, record merging, indexed deduplication, and ranked search
│   ├── metadata and DOI normalization
│   ├── PDF discovery and response classification
│   ├── pluggable publisher adapters
│   ├── bounded TTL/LRU caches and single-flight coordination
│   └── citation, sanitization, messaging, and AI adapters
├── Runtime Layer
│   ├── Google Scholar enhancer
│   ├── SPA-aware publisher-page metacard
│   ├── adaptive hedged HEAD/Range PDF verification
│   └── browser download and filename management
└── Presentation Layer
    ├── current-page diagnostics
    ├── feature toggles and themes
    └── reading footprints and exports
```

---

## 06. Quick start

```bash
git clone https://github.com/groele/Paperpilot-Pro.git
cd Paperpilot-Pro
```

Then load the extension in Chrome:

1. Open `chrome://extensions/`.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select the folder containing `manifest.json`.
5. Open Google Scholar or a publisher abstract page.

---

## 07. Recommended workflow

```text
Search on Google Scholar → Sort / inspect badges
                         → Open publisher page
                         → Detect DOI / PDF / citation
                         → Generate BibTeX or Markdown note
                         → Save to Zotero or ResearchFlow
```

Typical use cases:

- Quickly screen literature from Scholar result pages.
- Identify high-value journal papers during broad topic searches.
- Extract DOI and citation data from publisher pages.
- Generate structured literature notes for later manuscript writing.

---

## 08. Project structure

```text
PaperPilot Pro
├── background/        # MV3 service worker, page activation, and download orchestration
├── content/           # lightweight detector plus Scholar/journal runtimes
├── core/              # reusable and independently tested modules
├── popup/             # settings, history, and current-page diagnostics
├── scripts/           # lint, E2E performance checks, and packaging
├── test/              # unit tests and academic repository fixtures
├── manifest.json
├── package.json
└── CHANGELOG.md
```

Key extension points are intentionally isolated: publisher URL rules are registered in
`core/site-profiles.js`, byte/header verification lives in `core/pdf-verifier.js`, generic
DOM discovery lives in `core/pdf-discovery.js`, and dynamic page injection lives in
`background/page-activation.js`. New publisher support should normally add one adapter and
one fixture-backed test without modifying the download state machine.

---

## 09. Roadmap

- [x] Pluggable publisher adapters and metadata-driven long-tail activation
- [x] Modular PDF discovery with bounded verification and diagnostics
- [ ] ResearchFlow record export
- [ ] Zotero import / export bridge
- [ ] Better deduplication across Scholar, arXiv, and publisher versions
- [ ] Configurable journal-metric providers
- [ ] Safer AI summary prompt templates

---

## 10. Privacy and data ownership

PaperPilot Pro is designed as a browser-side literature enhancement tool. Reading footprints, settings, and local metadata should remain in browser storage unless the user explicitly enables export, sync, or external AI services.

---

## 11. Related projects

- **ResearchFlow Companion** — research workflow operating system
- **ClipNote** — browser-native quick notes and Markdown capture
- **BetterScholar** — lightweight Google Scholar userscript
- **ManuGuide** — Microsoft Word manuscript formatting and style checker
- **Scientific Color Lab** — scientific color and visualization workspace

---

## 12. License

MIT License.

Developed by **Shikun Hou / groele**.


## Dashboard 学术分析与回归验证

在 **Dashboard Overview → 学术分析视角** 点击开启/关闭，与「全局配置」中的同名开关同步。
入口依赖「期刊详情元卡」；关闭会停止正在进行的分析。视角选择本身不会发送请求，点击生成后才向所配置 AI 服务发送标题与摘要。
支持极速速读、创新贡献、技术路线、局限批判、术语精讲和自定义视角。无摘要时禁用生成；结果仅用于辅助阅读，方法、定量数据与推断需回到原文核验。

- `npm run verify`：语法检查、Node 回归和路由/性能夹具检查。
- `npm run test:browser`：真实 Chromium + MV3 扩展回归，使用隔离配置和本地 SSE 测试服务，不使用个人 API Key。
- 浏览器烟测需要环境中已有 Playwright 及带扩展支持的 Chromium。可通过 `PP_PLAYWRIGHT_MODULE` 指向现有 Playwright 模块目录、`PP_CHROMIUM_EXECUTABLE` 指定 Chromium 可执行文件；未指定时使用 `playwright` 模块及其 Chromium channel。
- 截图和结果保存在 `output/playwright/`。第三方元数据请求在烟测中使用受控失败响应；它不等于真实出版商下载或远程 AI 服务验收。

当前详细审查见 [V4.0.1 逻辑与清理报告](docs/quality-audit-2026-10-12.md)。

## V4.0 workbench

- Start with the four-week reading heatmap visible. Select a day to filter its papers, or collapse **阅读热度** when you need more space. Expand **工具与页面** when needed.
- Search multiple words together, use quoted phrases, or qualify a field: `author:Jose year:2026 valley`, `doi:10.1000/example`, `notes:"low temperature"`.
- Open papers, star them or copy DOI directly. **更多** contains citation formats, editing and removal. A removal can be undone for eight seconds while the popup stays open.
- **导出文件** saves BibTeX, GB/T 7714, Markdown, RIS, CSL JSON or a complete JSON backup. **复制** keeps clipboard export available. Complete JSON backup includes all library records regardless of active filters.
- Import merges records through the background queue, keeps local notes, repairs duplicate record IDs, and retains distinct DOI identities. Regular history has a 500-record budget; favorites are preserved even when they exceed that budget. Import reports evicted non-favorites.
- See [V4.0 release notes](docs/releases/v4.0.0.md) for validation and compatibility boundaries.
- V4.0.1 repairs live citation controls and restores a readable settings layout. Find the section switch and independent GB/T 7714 / BibTeX switches under **偏好设置 → 引用格式**; see [patch notes](docs/releases/v4.0.1.md).
- V4.0.2 repairs Chrome toolbar popups collapsing to 25×25 pixels. Reload the extension and use the toolbar icon again; see [popup repair notes](docs/releases/v4.0.2.md). `npm run test:browser` now includes the native action-popup regression; `npm run test:popup` runs it separately.

- V4.0.3 restores the reading heatmap as the default library view, with keyboard-accessible date filtering and accurate date/range counts; see [reading calendar notes](docs/releases/v4.0.3.md).

- V4.0.4 strengthens DOI evidence selection, article ownership, reference exclusion, encoded/Unicode identifiers and provider identity checks; see [DOI recognition notes](docs/releases/v4.0.4.md). Reload the extension and refresh article tabs after updating.

- V4.0.5 starts with a compact light article card matching the reference screenshot. Citation, metrics, download and AI sections are opt-in; reading heatmaps remain on. Existing preferences survive upgrades. Use **常用推荐** or **恢复默认** to adopt the new defaults; see the [detailed audit](docs/defaults-and-logic-audit-2026-10-12.md).

- V4.0.6 saves text settings before popup closure, isolates cache resets and late results, strengthens bounded/literal DOI handling, preserves signed URL bytes and fixes Unicode DOI search and invalid dates. See the [system audit](docs/system-audit-2026-10-12.md) for reproductions, verification and limits.
- V4.0.7 removes the custom Google Scholar sidebar filtering panel and its settings; the citation/year sorting toolbar, Google Scholar native filters, and PaperPilot annotations/actions remain available.
- V4.0.8 fixes P0 UI & citation regressions: adds floating toast styles, JCR Q1–Q4 badge styles, and violet/cyan/amber theme tokens on Scholar/Journal pages; routes Scholar 1-click BibTeX through the core LaTeX-escaped citation builder; and unifies `copied_markdown` and `DOI` action tracking in the popup library. See [V4.0.8 release notes](docs/releases/v4.0.8.md).
- V4.0.9 expands publisher & conference adaptation (`springer` chapters/protocols, `springeropen.com`, `proceedings.neurips.cc`, `jmlr.org`, `ijcai.org`, `europepmc.org`, `osf.io`, `cshlp.org`, `nejm.org`, `ahajournals.org`, `royalsocietypublishing.org`, CNKI, Wanfang), connects `siteProfile.metadataSelectors`, eliminates Nature Index substring/publisher-umbrella false positives, adds international proxy TLD normalization, and hooks the Navigation API for SPA pages. See [V4.0.9 release notes](docs/releases/v4.0.9.md).
- V4.0.10 keeps a unique high-priority DOI when a generic identifier disagrees, requires a PDF header before replaying a download, preserves campus-proxy PDF origins, and refreshes Scholar cards when the result changes. See [V4.0.10 release notes](docs/releases/v4.0.10.md).
