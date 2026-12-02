# Changelog

## v4.0.10 - 2026-12-02

### Fixed
- Keep a unique citation DOI when a lower-priority generic identifier disagrees. JSON-LD and profile selectors at priority 85 or above still mark a real conflict as ambiguous.
- Confirm PDF downloads with the `%PDF-` header. Replay only cache records marked verified, and label page-context or Save As downloads that could not be checked.
- Rewrite hyphenated hosts only on real proxy names, and keep RSC and IEEE PDF links on the campus proxy origin.
- Match Nature Index titles with volume or article locators, and allow a society acronym only after a multi-word title. `Science Elsevier` and `Inorganic Chemistry Elsevier` stay unmatched.
- Split `Family, Given` author lists on semicolons and `and` without breaking the comma inside each name. Leave an ampersand inside an RIS author, and omit CSL `issued` for a non-numeric year.
- Rebind a Scholar card when its title, link, or author line changes, and say when a Scholar PDF download was not header-checked.
- Activate the journal runtime for a DOI, citation metadata, or scholarly JSON-LD. A lone PDF link no longer injects it. The detector keeps watching while academic markup is still arriving.

### Added
- Load the journal card on Project MUSE, read Wanfang authors from the page, and show the PDF diagnostic line when page diagnostics are enabled.
- Recognize newer Nature Index titles, including Nature Cancer, Nature Aging, Nature Metabolism, Nature Food, and Nature Synthesis.

### Verification
- `npm run verify`: lint, 171 tests, and E2E fixtures.

## v4.0.9 - 2026-10-27

### Added & Fixed
- Wire `siteProfile.metadataSelectors` into `extractPageMetadata()` (`content/journal.js`) and unify `hasAcademicMetadata()` with resolved site profiles so CNKI, Wanfang, PubMed, eLife (`elifesciences.org`), and conference repositories work reliably even without Highwire `<meta>` tags.
- Eliminate Nature Index (`core/nature-index.js`) false positives on derivative titles (*Physical Review Applied*, *Inorganic Chemistry Frontiers*, *Clinical Cancer Research*, *Journal of Analytical Chemistry*, *Nat. Rev. Mol. Cell Biol.*) and publisher umbrella names (*Nature Portfolio*, *Cell Press*).
- Expand publisher and conference PDF adapters (`core/site-profiles.js`, `manifest.json`) for Springer chapters/protocols, SpringerOpen, `proceedings.neurips.cc` (including `/hash/` → `/file/` and Datasets & Benchmarks routes), Cell/Lancet `/abstract/` routes, EuropePMC (`?pdf=render`), OSF (`/download`), CSHLP (`.full.pdf`), JMLR, IJCAI, NEJM, AHA, ASM, Physiology, and Royal Society, while removing bogus `/doi/pdf/` probes from non-Literatum repositories (`zenodo`, `figshare`, `oup`, `cambridge`).
- Add international academic TLD and `webvpn` subdomain normalization to `normalizeProxyHost()`, sanitize author affiliation footnotes/ORCIDs with DOM fallback, and hook `window.navigation` plus bounded delayed boot checks for SPA article pages.

## v4.0.8 - 2026-10-27

### Fixed
- Add missing floating glassmorphic toast styles (`.pp-scholar-toast`, `.pp-jc-toast`) with re-entrant timer cleanup across Google Scholar and journal pages.
- Add `.pp-scholar-badge-jcr-1` ~ `4` badge color palettes, custom theme token blocks (`violet`, `cyan`, `amber`), and theme-adaptive duplicate-drawer link contrast in `content/scholar.css`.
- Route Google Scholar 1-click BibTeX generation through `PaperPilotCore.citation.buildBibtexEntries` to escape LaTeX special characters and prevent `year={null}` output.
- Align `copied_markdown` status across Scholar, Popup footprint badges, and the record editor, and decouple the Popup footprint card's `DOI` button from the journal floating card setting while recording `copied_doi` status mutations.

## v4.0.7 - 2026-10-13

- Removed the custom Google Scholar sidebar filtering panel and its obsolete filter preferences/state. The citation/year sorting toolbar remains available, along with Google Scholar native filters and PaperPilot Scholar annotations, deduplication, and item actions.


## v4.0.6 - 2026-10-12

### Fixed
- Persist text settings on input before native popup closure; delay only success feedback and prevent stale failed-save rollback from overriding newer edits.
- Settle coalesced cache flush callers on success, failure and cancellation. Isolate cache loads, request flights and late results across deletion, replacement and credential changes; preserve newer records when own storage events arrive.
- Track incomplete DOI scans and refuse truncated evidence; preserve authoritative literal suffixes and use ASCII-only DOI query folding in the library.
- Preserve signed PDF query bytes and case-sensitive URL identity; reject out-of-range import timestamps and omit credential query strings from provider failure logs.
- Remove duplicate input-save and URL-comparison branches; refresh schema-4 metadata under schema 5 while keeping user preferences, records and notes.

### Verification
- 169 tests, E2E fixtures, 24 real-extension check groups including 25 DOI pages, plus three native popup reopenings with immediate-close input persistence.
- [System audit and verification boundaries](docs/system-audit-2026-10-12.md).

## v4.0.5 - 2026-10-12

### Fixed
- Use shared screenshot-matched compact/light defaults for fresh installs and settings fallbacks; reuse them for recommended/reset presets while preserving existing upgrade preferences and data.
- Keep unknown publication years unknown; accept standard PDF metadata instead of filtering its field name as a citation; connect the journal Nature Index switch and DOI keyboard gate.
- Remove the redundant DOI action and misleading citation fallback. Handle clipboard/pin/preset failure, restore affected preferences and appearance, and synchronize externally changed view controls.
- Bind asynchronous card actions to their original article/card snapshots; check automatic metrics switches and credentials before and after queued lookups.
- Reject truncated DOI labels and enforce the per-text candidate bound.

### Verification
- `npm run verify`: 157 tests and E2E fixtures. Real extension checks cover the fresh screenshot state, failure rollback, delayed-copy SPA identity, presets, external view updates, 23 DOI scenarios and existing flows, plus three native popup reopenings.
- Detailed findings: [default-state and logic audit](docs/defaults-and-logic-audit-2026-10-12.md).

## v4.0.4 - 2026-10-12

### Fixed
- Select article DOI evidence by source priority and independent corroboration instead of tag order; refuse unresolved conflicts in metadata, URL paths/query identifiers and publisher profiles.
- Resolve JSON-LD mainEntity graph ownership, preserve query-string page identity, reject unrelated titles and conflicting tied article nodes, and bound parsing work.
- Exclude unmarked reference sections identified by headings, inline citation prose and hidden DOI nodes. Prefer explicit article identifiers and labelled DOI links/blocks.
- Parse encoded prefixes, nested encoded URLs, valid escape sequences alongside malformed escapes, non-breaking copied spaces and supplementary Unicode entities. Preserve registered Unicode/punctuation and literal percent sequences in authoritative identifiers, keep legacy SICI suffixes, and reject malformed UTF-16 before link construction.
- Use ASCII-only DOI case folding consistently for evidence, library identity, request flights and caches. Reject multi-DOI values in single-identifier fields.
- Require matching DOI identities in provider enrichment, including Unpaywall after title resolution. Bump metadata cache schema to 4 so older recognition results refresh.

### Verification
- `npm run verify`: lint, 149 tests and E2E fixtures. Browser regression includes 22 DOI page scenarios; native toolbar checks cover three reopenings with calendar, tools/settings and scroll reachability.
- Two live Crossref records, including a legacy SICI DOI, matched parsed identities. A third lookup returned HTTP 429 and was not counted as verified.
- Details: [V4.0.4 DOI recognition notes](docs/releases/v4.0.4.md).

## v4.0.3 - 2026-10-12

### Fixed
- Restore the four-week reading heatmap and activity statistics as the default expanded library view; retain optional collapse and the existing heatmap setting. Search and library records remain scrollable below the calendar.
- Use keyboard-accessible date buttons with selection state and disabled future days. Keep weekday labels aligned with local dates.
- Exclude unknown reading timestamps from daily heat rather than attributing them to today. Share date filtering between library results and the calendar banner, with correct counts and labels for the three-day and weekly ranges.

### Verification
- `npm run verify`: lint, 130 tests and E2E fixtures. Browser regression covers the visible 28-day calendar, keyboard date filtering, reset, collapse/reopen and range counts. Native Chrome action checks cover calendar visibility, undated records, light/dark themes, search/list scrolling and three reopenings.
- Details: [V4.0.3 reading calendar notes](docs/releases/v4.0.3.md).

## v4.0.2 - 2026-10-12

### Fixed
- Fix Chrome toolbar action popups collapsing to 25×25 pixels because their root size depended on the initial popup viewport.
- Keep intrinsic 420×600 root bounds for action popups and viewport-based root sizing for standalone extension tabs. Constrain the inner container so tools, navigation and settings remain reachable at Chrome's available popup height.

### Verification
- Add `scripts/native-popup-smoke.js`: open real action popups with Chrome's action API and attach to their CDP targets, instead of treating an extension tab as a toolbar popup.
- Repeat native opening/closing three times in light/dark themes; check visible feature controls, settings interaction, persistence and bottom-control reachability. `npm run test:browser` runs this regression after the existing 21 browser groups; `npm run verify` passes 130 tests and E2E fixtures.
- Details: [V4.0.2 popup repair notes](docs/releases/v4.0.2.md).

## v4.0.1 - 2026-10-12

### Fixed
- Connect journal GB/T 7714, BibTeX and landing-page switches to public settings reads and live updates; connect Scholar GB and favorite controls throughout the runtime.
- Add the citation section switch under **偏好设置 → 引用格式**, retaining independent button preferences when the section is hidden.
- Restore the original compact header typography and gradient, keep the original settings cards, and make all categories visible in a two-row grid. Put optional presets in a collapsible area and increase setting text readability.
- Search across all settings regardless of the selected category; restore the category when clearing the search, and synchronize category keyboard/ARIA state.
- Adapt the popup to narrow viewports so switches stay reachable. Restore saved checkbox states on storage failure and synchronize open settings with external updates.
- Preserve active AI streams and results during citation/appearance-only card redraws, including rapid successive updates.
- Preserve every saved feature switch during extension upgrades; migrate the retired shared DOI setting once and remove it.
- Repair duplicate backup IDs, invalid records and ambiguous DOI-less revisits; preserve all favorites and reject ambiguous note updates. Synchronize open libraries and ignore older snapshots.
- Keep PDF and metadata timeouts active through body consumption; reject empty AI connection/summary replies and preserve records when a clear operation fails.
- Restore Scholar sorting/filtering, per-query preferences and its dedicated switch. Consolidate AI providers and Nature Index matching; remove retired search UI and unused watchdog/preview paths.

### Verification
- `npm run verify`: lint, 130 tests and E2E fixtures. Chromium MV3 browser regression covers live citation controls, reloads, presets, failed saves/clear, active streams, Scholar sorting/filtering and switches, distinct-query preferences, and 320/420-pixel settings layouts.
- Details: [V4.0.1 patch notes](docs/releases/v4.0.1.md).

## v4.0.0 - 2026-10-12

### Changed
- Rebuild the daily workflow around a compact research library, with collapsed tools/activity, ranked compound search, field queries, sorting, accessible action drawers and 30-record render batches.
- Replace quadratic character-distance clustering with DOI/title indexes and conservative paper identity checks; never collapse distinct DOI identities through an identifier-less intermediary.
- Centralize record normalization, bibliography-preserving revisits, action history, unknown dates/years, and import deduplication in `core/library.js`.

### Added
- Identity-addressed queued edits, favorites, removals and eight-second undo without overwriting concurrent page additions.
- Actual export files for all six formats, clipboard export, complete JSON backups independent of filters, and atomic imports preserving local notes.

### Fixed
- Improve DOI encoding, balanced punctuation, legacy identifiers, page identity, JSON-LD selection, title search and conflicting-provider handling.
- Preserve download state, notes and enriched metadata on revisits; keep unknown years and dates unknown.
- Fix hidden-panel focus ownership, shrinking search controls, undo click interception, old-flight invalidation and PDF delay listener cleanup.

### Compatibility and verification
- User-requested V4.0 milestone; existing feature switches, GB/T citations, notes and JSON backup schema remain compatible. New record IDs and action arrays are additive.
- `npm run verify`: 121 tests plus lint and E2E fixtures. Real Chromium MV3 regression covers DOI, Scholar, library, concurrent editing, undo, native JSON download/import, settings and AI streams.
- Details: [V4.0 release notes](docs/releases/v4.0.0.md).

## v3.2.0 - 2026-10-08

### Added & Optimized
- **全局配置控制台架构重构与交互降噪**：
  - **四大场景预设一键切换（Scenario Presets）**：新增「🌟 常用推荐」、「🍃 极简专注」、「🚀 专家全能」与「🔄 恢复默认」快捷预设工具栏，用户可按学术研读专注度一键应用最佳开关组合，彻底告别繁琐逐项勾选。
  - **即时配置项模糊搜索与关键词高亮（Search & Highlight）**：支持按名称、说明及关键词（如 `DOI`、`BibTeX`、`徽章`、`预警`、`PDF`）实时搜索，提供动态结果计数胶囊（`N 项`）、关键词文本黄色高亮标注及一键 `Esc` / 清空快速还原。
  - **分类导航分段药丸与滚轮横向滑动（Category Pills & Wheel Scroll）**：提供「✨ 全部 / ⚡ 核心 / 🔘 按钮 / 📊 留痕 / 🎓 指标 / 📁 文件 / 🤖 AI」7 大快捷分类筛选药丸，并适配鼠标滚轮横向顺滑滚动。
  - **卡片手风琴折叠、状态统计药丸与偏好持久化（Accordion & Persistence）**：支持单卡点击折叠与顶栏「一键全部折叠/展开」，实时呈现开启比例徽章（如 `4/4 开启`），全开时高亮绿标呈现，并自动记忆用户折叠偏好与分类选择。
  - **界面按钮与留痕操作场景子分组及批量快捷键**：将原有繁杂平铺的 10 个按钮细分为「谷歌学术检索页」、「期刊详情悬浮元卡」及「全局核心操作」三大子区域，并配套「全开 / 全关」一键批处理开关；留痕卡片条目操作同步支持批量切换。
  - **7 维学术指标徽章紧凑网格与状态染色（Compact Tile Grid & Active Tint）**：将 CCF 推荐等级、国内核心、中科院预警、影响因子、中科院分区、JCR 指标、文献被引量等 7 项开关重构为双列紧凑卡片磁贴，大幅节省 70% 纵向滚动高度；开启状态支持翠绿色轮廓发光染色，一目了然。
  - **快捷键唤醒与外部聚焦联动**：在全局配置下支持按 `/` 或 `Ctrl/Cmd+F` 快捷聚焦搜索栏；从概览卡片跳转配置时自动恢复视图并展开目标卡片。
- **版本号升级**：同步更新 `manifest.json`、`package.json`、`popup.html` 与 `README.md` 至 v3.2.0。

## v3.1.0 - 2026-10-07

### Added
- **GB/T 7714-2015 中文国标引文导出支持**：在 `core/citation.js` 中新增国标引文规范化生成（著者-出版年制与顺序编码制），支持中英文作者规范缩写（3人以上加“等”或“et al.”）；在 Popup 留痕卡片增加 `GB` 一键复制按键，并在导出下拉列表中支持 GB/T 7714 格式批量导出。
- **期刊元卡一键国标/BibTeX引用复制**：在期刊浮动元卡（Metacard）DOI 展示区内新增 `GB` 与 `Bib` 快速复制按钮，方便用户在浏览 Nature、Science、IEEE、Elsevier、arXiv 等期刊网页时无需打开弹窗即可直接复制标准化引文。
- **文过留痕笔记专属筛选 Chip 与全局全文检索联动**：在 Popup 快捷筛选与详细 Filter Chips 中新增「📝 笔记」选项，并使搜索框可全文模糊检索笔记（`item.notes`）内容。
- **AI 学术研读 ➔ 文过留痕笔记闭环沉淀**：在期刊浮动元卡 AI 总结面板增加「📌 存入留痕」按键；在后台新增 `SAVE_FOOTPRINT_NOTES` 事务，持久化保存学术分析笔记；Popup 留痕卡片提供「📝 笔记」标识与编辑抽屉双向读写同步，并在 Markdown 复制与批量导出时完整包含研读笔记。
- **独立标准化 Nature Index 规范核心模块**：新增 `core/nature-index.js`，收录官方 82 本自然科学顶刊与医学扩增名单，支持全名、标准缩写与别名精准匹配。

### Fixed & Optimized
- **修复后台 `updateFootprintNotes` 异步锁死（Deadlock）隐患**：在无对应留痕记录直接存入笔记时，消除了原先递归进入 `enqueueHistoryMutation` 导致的 Promise 死锁，直接在事务快照中归一化写入新文献记录。
- **修复 PubMed / MEDLINE 格式作者倒置问题**：在 `core/citation.js` 的 `formatGbtAuthor` 和 RIS 构建中新增缩写判定，避免将无逗号的缩写英文名（如 `Vaswani A`、`Smith J.`）错误倒置为 `A V` 或 `J S`。
- **Google Scholar 复制 Markdown 笔记漏记留痕补齐**：在 Scholar 搜索条目点击「复制笔记 [MD]」时，同步持久化记录文过留痕（`status: "copied_markdown"`）。
- **Nature Index 假阳性高误标率彻底修复**：重构期刊匹配算法，单词刊名（如 *Nature*, *Science*, *Cell*, *Geology*）强制严格等值匹配；引入负向过滤表，彻底杜绝 *Science of The Total Environment*、*Computational Materials Science*、*Cellular Oncology*、*Engineering Geology* 等普通期刊被误标为 Nature Index。
- **收藏星标文献防驱逐淘汰保护**：重构 `background/background.js` 中的容量淘汰策略（`trimHistoryWithStarredProtection`），当历史记录达到 500 条上限时，优先淘汰未星标的旧记录，永久保护用户的精选收藏星标文献不被丢弃。

## v3.0.1 - 2026-09-20

### Fixed
- Fix popup window width collapse in Chromium toolbar caused by circular `100vw` layout evaluation.
- Lock popup physical viewport to fixed 420x600 dimensions across `html`, `body`, and container.
- Add collapsible toggle to Dashboard Overview card with state persistence (`overview_collapsed`), increasing footprint list visible height to 450px.
- Hide Dashboard Overview card automatically in Settings mode (`display: none !important`) to maximize configuration space.
- Eliminate nested scrollbar in literature footprint list to prevent scroll locking.
- Synchronize quick theme toggle button icon immediately upon popup initialization based on active appearance mode.

## v3.0.0 - 2026-09-20

### Added
- Add an Academic Analysis switch to Dashboard Overview, synchronized with settings and open journal pages.
- Add manual analysis generation, cancellation, custom perspectives, evidence-scope guidance, and partial-result labels.
- Add isolated Chromium MV3 browser regression coverage for settings, streaming, failure recovery, and responsive layouts.

### Improved
- Make the popup and journal card usable in short and narrow viewports, with accessible controls and reduced-motion support.
- Preserve analysis during metadata enrichment and restore page lifecycle handling after back navigation.
- Improve structured-author citation exports, institutional authentication-page detection, and service-worker wake-up retries.

### Fixed
- Fix recursive clipboard calls, missing preset restoration, overwritten custom prompts, and misleading preview connection success.
- Roll back failed core-setting saves and cancel in-flight analysis when its feature or card is disabled.
- Handle stalled streams, empty responses, disconnections, late messages, and retryable provider errors.

### Compatibility
- This is a user-requested major product milestone; no intentional storage schema or public message API break is introduced.
- Existing feature preferences and history remain compatible. Keep the same extension installation to retain local data.
- Selecting a perspective no longer auto-generates; click Generate explicitly. Analysis requires a detected abstract.
- See [release and migration notes](docs/releases/v3.0.0.md) for validation scope and known limitations.

## v2.4.0 - 2026-09-07

### Added & Enhanced
- **高校图书馆代理无缝穿透 (Institutional Proxy Normalization)**：新增 `normalizeProxyHost` 与 `cleanProxyUrl`，深度兼容 EZProxy、LibProxy、OCLC IDM 及中国高校 WebVPN（如 `-s.vpn.xxx.edu.cn`）；自动标准化出版商域名匹配，并保留校内代理源站以复用已认证会话进行 1-Click PDF 下载。
- **主流学术出版商与中文数据库深度适配**：
  - 新增 BioMed Central (BMC 300+ 开放获取期刊) `/counter/pdf/{doi}.pdf` 直连。
  - 新增 Cell Press (*Cell*, *Neuron*, *Immunity* 等) PII 提取与 showPdf 直链。
  - 新增 The Lancet (柳叶刀全系列) `/pdf` 与 PII 官方直链。
  - 增强 Wiley Online Library 多路由候选（`/doi/pdf/`、`/doi/epdf/`、`/doi/pdfdirect/`）。
  - 新增 Taylor & Francis 电子阅读器 `/doi/epdf/` 路由支持。
  - 新增 De Gruyter、Emerald Insight、Project MUSE 专用 PDF 映射规则。
  - 新增 ResearchGate 论文页面探测与下载端点支持。
  - 新增知网 (CNKI) 与万方数据 (Wanfang Data) 专属论文元数据选择器。
- **学术元数据与作者解析鲁棒性**：
  - 支持 Bepress/Digital Commons 与高校机构知识库多作者完整提取 (`bepress_citation_author`)。
  - 完善期刊名从 Host 推断词典。
  - 改进 Google Scholar 千分位逗号引用数及逆序出版年份精准提取。
  - 规范 Zotero/JabRef 标准 BibTeX 引用 Key 首作者姓氏提取算法。
- **系统稳健性加固**：
  - AI 总结流式长连接引入 25 秒不活动安全看门狗与超时自愈机制。
  - 增强剪贴板跨浏览器环境复制降级方案 (`execCommand` 兜底)。
  - 优化悬浮元卡拖拽边界与事件监听生命周期管理，杜绝内存泄漏。

## v2.1.1 - 2026-08-03

### Fixed

- Restored Scholar source-filter state initialization to prevent `ensureSourceFilterState is not defined` from interrupting result enhancement.

## v2.1.0 - 2026-08-03

### Performance & Compatibility

- Rendered journal metadata cards immediately from local page metadata and progressively refreshed remote enrichment.
- Bounded all-page academic detection, paused hidden-page work, and cleaned up observers and timers during page lifecycle transitions.
- Added DOI CSL JSON negotiation, title-similarity validation, metadata single-flight, cache schema versioning, and parallel scholarly provider lookups.
- Deduplicated easyScholar journal requests while preserving its default-off privacy gate.
- Added adaptive Scholar lifecycle polling and incremental Popup history rendering with debounced search.
- Expanded multilingual publisher challenge and authentication-page detection.
- Added private OpenAlex API key and scholarly contact-email settings.
- Fixed IOPscience `/article/{doi}/meta` and related presentation routes being misidentified as part of the DOI.

## v2.0.3 - 2026-08-03

### Changed

- Added an explicit easyScholar master switch that is disabled by default.
- Prevented background easyScholar requests unless the integration is explicitly enabled and configured.
- Improved weak-title detection and preserved unknown publication year and open-access status instead of inventing defaults.

## v2.0.2 - 2026-07-30

### Fixed

- Persisted Scholar favorites in footprint history and preserved them after later visit, download, or citation events.
- Restored and synchronized active Chrome PDF download tracking across MV3 service worker wake-ups.
- Kept easyScholar secret values out of Scholar and journal content-script configuration paths.

### Changed

- Removed raw easyScholar API response logging and the obsolete duplicate Popup history filter.

## v2.0.1 - 2026-07-24

### Fixed & Optimized
- **「文过留痕」与「全局配置」切换平滑无缝过渡**：重构 Popup 选项卡切换视觉引擎，新增 `nav-pill` 流体弹簧滑动指示器与视口 `transform` 3D 左右推移 + 模糊淡入淡出（Cross-fade）动画；移除旧版切换时顶部卡片的突兀高度坍塌，彻底消除卡顿与割裂感。
- **MV3 Service Worker 状态持久化**：使用 `chrome.storage.session` 对下载与重命名跟踪器进行会话存储，确保后台 SW 休眠重启后在途 PDF 重命名与缓存处理不丢失。
- **足迹历史容量限制优化**：优化 `addFootprint()` 存储上限为 500 条，大幅提升 `chrome.storage.local` 反序列化与读取性能。
- **谷歌学术 Nature Index 刊名精准匹配**：改用按刊名长度降序排列的匹配规则 `NATURE_INDEX_JOURNALS_LIST`，避免 Nature 子刊（如 *Nature Communications*）被误匹配归类为 *Nature* 父刊。
- **Unicode 引用 Key 提取支持**：在 `core/citation.js` 中使用 Unicode 字符正则（`\p{L}\p{N}`），全面兼容中文作者姓名及欧语系重音字母的 BibTeX / RIS 引用 Key 自动生成。
- **Unpaywall 邮箱集中配置**：导出集中管理的 `UNPAYWALL_EMAIL` 变量。

## v2.0.0 - 2026-07-24

### Added
- **文献留痕备份与恢复 (JSON Import/Export)**：新增完整 JSON 结构化备份导出与一键还原恢复功能，支持在跨浏览器或新设备间无损同步文献研读轨迹，且自动排重。
- **卡片直观快捷元数据编辑按键 (✏️)**：在每张留痕卡片上增设 ✏️ 快速编辑按钮，点击直接召唤浮层 Edit Drawer 修正标题、作者、年份或 DOI。
- **多维度深度组合搜索**：扩展搜索过滤匹配规则，除了标题、期刊和 DOI 外，支持按作者姓名（如 `Hinton`）或出版年份（如 `2024`）进行实时全字段检索。
- **留痕卡片 1-Click Markdown 笔记复制按键 (`MD`)**：在文献卡片工具栏增设一键 Markdown 引用复制按键，方便迅速导出形如 `[Title](URL) - *Journal* (Year)` 的卡片笔记至 Obsidian 或 Notion。
- **键盘极客快捷搜索与清除**：支持在弹出窗口任意位置按下 `/` 或 `Ctrl+F` (`Cmd+F`) 迅速展开面板并聚焦搜索框；按 `Esc` 可秒速清空搜索。
- **日期快捷选框高亮联动**：点击「今天」、「近 3 天」、「本周」等快捷筛选时间段时，按键增加 `.active` 荧光 Pill 状态指示，筛选交互更直观。

### Changed
- **「学人足迹」品牌重构为「文过留痕」**：全面重构了 Popup 界面 Tab 标签、统计栏、打卡日历、搜索框 Placeholder 及导出提示的中文文案。

### Fixed
- **日期 Quick Filter 筛选计算修复**：修正了「近 3 天」与「本周」快捷区间按键赋值导致的单日覆盖问题。
- **留痕清空按键绑定修复**：补全了 Popup 底部 `btn-clear-history` 清空按键的二次确认提示与数据持久化清空。

## v1.8.1 - 2026-07-23

### Added
- **留痕卡片 1-Click Markdown 笔记复制按键 (`MD`)**：在文献卡片工具栏增设一键 Markdown 引用复制按键，方便迅速导出形如 `[Title](URL) - *Journal* (Year)` 的卡片笔记至 Obsidian 或 Notion。
- **键盘极客快捷搜索与清除**：支持在弹出窗口任意位置按下 `/` 或 `Ctrl+F` (`Cmd+F`) 迅速展开面板并聚焦搜索框；按 `Esc` 可秒速清空搜索。
- **日期快捷选框高亮联动**：点击「今天」、「近 3 天」、「本周」等快捷筛选时间段时，按键增加 `.active` 荧光 Pill 状态指示，筛选交互更直观。

### Changed
- **「学人足迹」品牌重构为「文过留痕」**：全面重构了 Popup 界面 Tab 标签、统计栏、打卡日历、搜索框 Placeholder 及导出提示的中文文案。

### Fixed
- **日期 Quick Filter 筛选计算修复**：修正了「近 3 天」与「本周」快捷区间按键赋值导致的单日覆盖问题。
- **留痕清空按键绑定修复**：补全了 Popup 底部 `btn-clear-history` 清空按键的二次确认提示与数据持久化清空。

## v1.8.1 - 2026-07-23

### Added
- **足迹卡片 1-Click DOI 直链复制按键 (`DOI`)**：在每张足迹卡片工具栏上增设 DOI 直链一键复制按钮，方便将 `https://doi.org/...` 格式迅速分享给同行。
- **DOM-Safe 搜索关键词荧光高亮引擎**：基于原生分词拆解，在不破坏 DOM 安全的前提下，实时将搜索到的词汇应用 `.pp-highlight` 绿色荧光突出显示。

### Changed
- **快捷日期区间筛选升级**：优化了「今天」、「近 3 天」、「本周」按键的毫秒算术区间计算与过滤提示。

## v1.8.0 - 2026-07-23

### Added
- **日历打卡与搜索面板无缝联动**：引入可折叠/展开的「文献搜索与日期筛选面板 Card」，点击 28 天日历网格上的任意日期时，面板自动展开并高亮挂载日期标签，提供「今天」、「近 3 天」、「本周」快捷时间筛选。
- **智能安全日期解析引擎 (`safeParseDate`)**：彻底解决了毫秒数字戳与日期字符串在 JavaScript 中的解析歧义，确保新旧所有科研轨迹均能精准呈现与展开。

### Changed
- **单列表架构优化 (Unified Single-List)**：彻底清理了多余的内嵌重复抽屉与多重嵌套滚动条，文献统一在单一下方列表中呈现，全弹窗维持单一清爽滚动条。

### Fixed
- **Chrome 扩展窗口溢出裁剪修复**：修正了 `.pp-popup-section` 的 `overflow: hidden` 限制，全面解除 Chrome Popup 600px 剪切限制，并增加点击日期时的智能平滑滚轴定位。

## v1.7.0 - 2026-07-23

### Added
- **日历型学术研读打卡看板重设计**：针对原点阵图可读性差的问题，将其重构为 **4 周 (28 天) 星期对齐日历网格 (周一~周日)**。单元格扩展至 32px 大尺寸并直观标注**公历日期数字与本日阅读篇数**，右上方增设 **🔥 连续打卡天数追踪徽章**，大幅提升可读性、点击交互体验与科研打卡成就感。

### Changed
- **文献足迹存储上限大幅扩容**：将原先 100 篇的硬上限提升至 **3000 篇**，满足长期科研文献轨迹积累需求。
- **学人足迹卡片极致极简化重构**：移除了右侧冗余的操作按钮列（打开 / BibTeX / MD / 编辑 / 删除），实现**全卡片点击直接跳转**论文网页/PDF。右侧仅保留极简的收藏星号 (⭐)、快捷移除 (❌) 和外链图标 (↗)，标题与元数据横向空间提升 100%，排版清爽高质感。
- **Dashboard Overview 功能格改为 3行 × 2列**布局，6 个功能模块每格横向空间更充裕，名称与域标签不再截断。
- **弹出窗口高度**增大至 740px，为学人足迹列表提供更充足的可视高度（最小保障 280px），列表项增加 `flex-shrink: 0` 防止压缩变形。

### Fixed
- **Toast 弹出框样式与动画关联修复**：修正了 `popup.css` 中 `.pp-popup-toast.pp-show` 选择器缺失问题，确保保存设置与剪贴板复制提示框能够淡入滑动浮现。
- **足迹卡片快捷删除支持**：在学人足迹条目右侧直观补充独立一键删除按钮 (`.pp-foot-delete-btn`) 及其 Hover 红色警示气泡反馈。

## v1.6.0 - 2026-07-23

### Added
- Brand-new modern icon set redesign (16x16, 32x32, 48x48, 128x128) featuring emerald gradient canvas, crisp origami wing motif, and Lanczos anti-aliased rendering.

### Fixed
- Replaced direct `chrome.runtime.sendMessage` invocations in Scholar search and Popup scripts with safe wrappers to prevent `Unchecked runtime.lastError` and `Extension context invalidated` console errors.
- Added missing Promise `.catch()` error handling for `ACTIVATE_JOURNAL_PAGE` and unhandled message action fallbacks in Service Worker background script.

## v1.5.0 - 2026-07-23

### Added
- Complete UI/UX Glassmorphic Redesign across Popup, Google Scholar Sidebar, and Journal Floating Metacard.
- 6 Geek-Tier Preset Theme Engine: System Auto, Obsidian Night, Porcelain Day, Cyber Violet, Oceanic Cyan, and Sunset Amber.
- Global Keyboard Shortcuts: `Alt+P` (toggle metacard), `Alt+D` (download PDF), `Alt+C` (copy DOI).
- Footprint Quick Filter Chips (`全部`, `⭐ 精选收藏`, `📥 已下载`, `📝 已复引用`) and 1-Click `[BibTeX]` / `[MD]` copy pills.
- Crystal-clear in-place copy status badge (`✓ 已成功复制到剪贴板`) and SVG icon path optimizations.

### Fixed
- Fixed ReferenceError for pin/minimize SVG buttons on metacard header by defining `getIcon` helper.
- Fixed tab switching binding in Popup so clicking "全局配置" (`#tab-btn-set`) activates settings panel smoothly.

## v1.4.2 - 2026-07-20

### Fixed
- Prevented accepted Chrome PDF downloads from being cancelled when publishers temporarily report an empty or generic MIME type.
- Made post-dispatch verification advisory so Cookie-, Referer-, or challenge-dependent downloads can continue natively.

## v1.4.1 - 2026-07-20

### Fixed
- Kept Chrome's Save As prompt authoritative for page-context fallbacks so downloads no longer silently bypass the selected-path dialog.
- Removed full-file Data URL conversion that delayed native PDF download dispatch.

### Changed
- Dispatch high-confidence PDF candidates directly to Chrome while verification and cache warming continue in the background.
- Prewarm and actively synchronize PDF download settings to remove per-click storage latency.
- Treat direct Scholar PDF links as high-confidence native download candidates.

## v1.4.0 - 2026-07-18

### Added
- Broader Chrome PDF compatibility for SAGE, APS, AIP, BMJ, DOI-driven long-tail publishers, blob URLs, and session-bound page downloads.
- In-memory verified-target reuse, verification single-flight coordination, and richer PDF transport diagnostics.

### Changed
- Optimized high-confidence PDF discovery and dynamic journal activation for faster one-click downloads.
- Added regression and performance coverage for page-context fallback, non-standard PDF routes, and repeated downloads.

## v1.3.0 - 2026-07-17

### Added
- Independent PDF verifier and page-activation modules with focused regression coverage.
- Direct adapters for OpenReview, ACL Anthology, PMLR, NeurIPS proceedings, and CVF Open Access.
- Dashboard Overview shortcut for toggling the PDF save-location prompt, synchronized with global settings.
- Chrome page-context fallback for blob, session-bound, and non-standard PDF download controls.
- Additional DOI route adapters for SAGE, APS, AIP, BMJ, and metadata-driven long-tail publishers.

### Changed
- Converted publisher URL handling to a data-driven adapter registry.
- Replaced eager parallel PDF probes with adaptive hedged HEAD/Range verification.
- Replaced full-page mutation observers with bounded head observation and low-frequency route checks.
- Short-circuited high-confidence PDF discovery, added in-memory verified-target reuse, and separated verification single-flight from download-task creation.

### Fixed
- Accumulate split response chunks before checking the PDF signature and reject HTML/JSON disguised as binary downloads.
- Preserve functional download parameters in candidate identities and hash every candidate in request-cache keys.
- Retry failed dynamic injection, avoid duplicate runtime/CSS injection, queue same-URL downloads safely, and invalidate stale signed-link caches.
- Cache only definitive negative PDF checks; transient timeouts, authentication failures, and network errors remain retryable.
- Added transport, fallback, discovery-mode, and duration diagnostics for PDF downloads.

## v1.2.0 - 2026-07-16

### Added
- Lightweight all-page academic detector with on-demand journal runtime activation.
- Modular PDF discovery for metadata, controls, embedded viewers, JSON-LD, viewer parameters, and open shadow roots.
- Pluggable publisher adapters for long-tail journal and repository support.
- Bounded TTL/LRU caches and single-flight request coordination.
- Current-page diagnostics, regression fixtures, performance budgets, and reproducible packaging scripts.

### Changed
- Reworked the PDF candidate, verification, caching, and download pipeline for faster repeated downloads and clearer diagnostics.
- Limited heavy content scripts to academic routes while retaining broad background fetch permissions.
- Added SPA lifecycle handling and stale-callback protection for dynamic article pages.
- Updated the extension version to 1.2.0.

### Fixed
- Prevented unverified browser download fallbacks from polluting the persistent verified-PDF cache.
- Preserved case-sensitive URL paths in cache keys and accepted valid PDF headers within the first 1024 bytes.
- Removed fabricated metric estimates and simulated AI-summary fallbacks from the runtime path.

### Compatibility
Backward compatible; no settings migration is required. Publisher authentication and paywall access still depend on the active browser and institutional session.
