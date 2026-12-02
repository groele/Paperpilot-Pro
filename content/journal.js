/**
 * PaperPilot Pro - Journal Abstract Metacard Injector
 * Extracts Dublin Core & Highwire metadata, queries Unpaywall, and handles float card interactions.
 */

(function() {
  if (globalThis.__PAPERPILOT_JOURNAL_LOADED__) return;
  globalThis.__PAPERPILOT_JOURNAL_LOADED__ = true;

  let paperMeta = null;
  let cardEl = null;
  let currentTheme = window.PaperPilotCore.settings.DEFAULTS.appearance_mode;
  let pdfUrlCandidateCache = null;
  let siteProfileCache = null;
  let lastPdfDownloadStatus = null;
  let lastPdfDiscoveryDiagnostics = null;
  let initGeneration = 0;
  let cardRenderGeneration = 0;
  let disposeAnalysis = null;
  let pendingAnalysis = null;
  let disposeDrag = null;

  function removeMetacard(preserveAnalysis = false) {
    ++cardRenderGeneration;
    const analysis = preserveAnalysis ? cardEl?.querySelector(".pp-jc-ai-section") || pendingAnalysis : null;
    pendingAnalysis = analysis;
    if (!analysis) {
      disposeAnalysis?.();
      disposeAnalysis = null;
    }
    disposeDrag?.();
    disposeDrag = null;
    window.removeEventListener("keydown", globalThis.__PAPERPILOT_METACARD_KEYBOARD__);
    cardEl?.remove();
    cardEl = null;
    return analysis;
  }
  const PDF_URL_CANDIDATE_CACHE_MS = 30000;
  const PDF_EMPTY_CANDIDATE_CACHE_MS = 2000;
  const MAX_PDF_URL_CANDIDATES = 32;

  function robustCopyToClipboard(text) {
    if (!text) return Promise.reject(new Error("Empty copy text"));
    if (navigator.clipboard && (window.isSecureContext || location.protocol === 'https:')) {
      return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    }
    return fallbackCopy(text);
  }

  function fallbackCopy(text) {
    return new Promise((resolve, reject) => {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.style.position = "fixed";
        textarea.style.left = "-9999px";
        textarea.style.top = "-9999px";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        const successful = document.execCommand("copy");
        document.body.removeChild(textarea);
        if (successful) resolve();
        else reject(new Error("execCommand copy failed"));
      } catch (err) {
        reject(err);
      }
    });
  }

  function safeSendMessage(message, callback, retries = 2) {
    try {
      if (typeof chrome === "undefined" || !chrome.runtime || !chrome.runtime.id) {
        if (callback) callback({ success: false, error: "Extension context invalidated" });
        return;
      }
      chrome.runtime.sendMessage(message, (response) => {
        const err = chrome.runtime.lastError;
        if (err) {
          const isWakeupDelay = /could not establish connection|receiving end does not exist/i.test(err.message || "");
          if (isWakeupDelay && retries > 0) {
            setTimeout(() => {
              safeSendMessage(message, callback, retries - 1);
            }, (3 - retries) * 120);
            return;
          }
          if (callback) callback({ success: false, error: err.message });
        } else {
          if (callback) callback(response);
        }
      });
    } catch (e) {
      if (callback) callback({ success: false, error: e.message || "Message error" });
    }
  }

  function getPublicSettings(keys, callback) {
    safeSendMessage({ action: "GET_PUBLIC_SETTINGS", keys }, response => callback(window.PaperPilotCore.settings.withDefaults(response?.settings || {})));
  }

  function setPublicSettings(settings, callback = () => {}) {
    safeSendMessage({ action: "SET_PUBLIC_SETTINGS", settings }, callback);
  }

  const PDF_PRIORITY_SELECTORS = [
    "a.c-pdf-download__link",
    "a[data-track-action='download pdf']",
    "a[data-track-action='Pdf download']",
    "a[data-track-action='PDF download']",
    "a[aria-label*='Download PDF' i]",
    "a[title*='Download PDF' i]",
    "a.pdf-download-btn",
    "a.c-pdf__button",
    "a.wd-jnl-art-pdf",
    "a.al-link.pdf",
    "a.download-pdf",
    "a.download-pdf-link",
    "a.article-pdf-download",
    "a.article-tools__pdf",
    "a.article-header__download-pdf",
    "a[data-testid*='pdf' i]",
    "a[data-test*='pdf' i]",
    "a[data-aa-name*='pdf' i]",
    "a[aria-label*='PDF' i]",
    "a[aria-label*='Download' i][href*='pdf' i]",
    ".pdf-link a",
    "a[download][href*='pdf']",
    "a[href*='/pdfdirect/']",
    "a[href*='/article-pdf/']",
    "a[href*='/content/pdf/']",
    "a[href*='/doi/pdf/']",
    "a[href*='/doi/epdf/']",
    "a[href*='/pdfdownload/']",
    "a[href*='/pdffile/']",
    "a[href*='/pdfft']",
    "a[href*='/viewer/'][href*='pdf' i]",
    "a[href*='download=pdf' i]",
    "a[href*='downloadpdf' i]",
    "a[href*='type=printable' i]",
    "a[title*='PDF' i]",
    "a.c-article-pdf-preview",
    "a[href*='pdf'][role='button']",
    "a[href$='.pdf']",
    "a[href*='.pdf?']"
  ];

  const PDF_META_SELECTORS = [
    "meta[name='citation_pdf_url']",
    "meta[property='citation_pdf_url']",
    "meta[name='eprints.document_url']",
    "meta[name='prism.pdf']",
    "meta[name='bepress_citation_pdf_url']",
    "meta[name='wkhealth_pdf_url']",
    "link[type='application/pdf']",
    "link[rel='alternate'][type='application/pdf']"
  ];

  const PDF_EMBED_SELECTORS = [
    "iframe[src]",
    "embed[src]",
    "object[data]",
    "iframe[data-src]",
    "embed[data-src]"
  ];

  function getIcon(name, fallback = "") {
    const icon = window.PP_ICONS?.[name];
    if (icon) return icon;
    if (name === "pin") {
      return `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="pp-feather pp-feather-pin"><path d="M12 17v5"></path><path d="M5 17h14"></path><path d="M7 9l2-7h6l2 7"></path><path d="M8 9h8l2 8H6l2-8z"></path></svg>`;
    }
    if (name === "pin_off") {
      return `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="pp-feather pp-feather-pin-off"><path d="M12 17v5"></path><path d="M5 17h14"></path><path d="M7 9l2-7h6l2 7"></path><path d="M8 9h8l2 8H6l2-8z"></path><line x1="4" y1="4" x2="20" y2="20"></line></svg>`;
    }
    if (name === "minimize") {
      return `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="pp-feather pp-feather-minus"><line x1="5" y1="12" x2="19" y2="12"></line></svg>`;
    }
    return fallback;
  }

  function getCurrentSiteProfile() {
    const href = window.location.href;
    if (siteProfileCache && siteProfileCache.href === href) {
      return siteProfileCache.profile;
    }

    const profile = window.PaperPilotCore?.siteProfiles?.resolve?.(href) || null;
    siteProfileCache = { href, profile };
    return profile;
  }

  function escapeHtml(value) {
    return window.PaperPilotCore?.sanitize?.escapeHtml
      ? window.PaperPilotCore.sanitize.escapeHtml(value)
      : String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function escapeAttr(value) {
    return window.PaperPilotCore?.sanitize?.escapeAttr
      ? window.PaperPilotCore.sanitize.escapeAttr(value)
      : escapeHtml(value).replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function getCandidateUrl(candidate) {
    return typeof candidate === "string" ? candidate : candidate?.url || "";
  }

  function normalizeUrlForCompare(rawUrl) {
    try {
      const url = new URL(rawUrl, window.location.href);
      url.hash = "";
      return url.href;
    } catch (e) {
      return String(rawUrl || "").replace(/#.*$/, "");
    }
  }

  function isSameUrl(a, b) {
    return normalizeUrlForCompare(a) === normalizeUrlForCompare(b);
  }

  function querySelectorAllSafe(selectors) {
    const selectorList = Array.isArray(selectors) ? selectors.join(",") : selectors;
    try {
      return Array.from(document.querySelectorAll(selectorList));
    } catch (e) {
      if (!Array.isArray(selectors)) return [];
      const nodes = [];
      selectors.forEach(selector => {
        try {
          document.querySelectorAll(selector).forEach(node => nodes.push(node));
        } catch (_) {}
      });
      return nodes;
    }
  }

  function isSupplementaryPdfElement(el) {
    const text = `${el.textContent || ""} ${el.getAttribute("aria-label") || ""} ${el.getAttribute("title") || ""}`.toLowerCase();
    return text.includes("supplementary") ||
      text.includes("supplemental") ||
      text.includes("supporting information") ||
      text.includes("peer review") ||
      text.includes("citation") ||
      text.includes("references") ||
      text.includes("bibtex") ||
      text.includes("ris");
  }

  function isPublisherChallengePage() {
    const title = (document.title || "").toLowerCase();
    const bodyPreview = (document.body?.textContent || "").slice(0, 1500).toLowerCase();
    const href = window.location.href.toLowerCase();
    const path = window.location.pathname.toLowerCase();
    const isAuthUrl = href.includes("carsi.edu.cn") ||
      path.includes("/cas/login") ||
      path.includes("/shibboleth") ||
      path.includes("/openathens") ||
      path.includes("/idp/profile/");
    if (isAuthUrl) return true;

    const challengeHints = window.PaperPilotCore?.siteProfiles?.COMMON_CHALLENGE_SIGNALS || [
      "just a moment",
      "checking your browser",
      "enable javascript and cookies",
      "verify you are human",
      "access denied",
      "attention required",
      "unusual traffic", "sign in to access", "login required", "authentication required",
      "shibboleth", "openathens", "carsi", "cas/login",
      "请稍候", "正在检查您的浏览器", "验证您是真人", "访问被拒绝", "需要登录", "机构登录",
      "统一身份认证", "统一认证", "身份认证", "单点登录", "校园网认证",
      "ログインしてください", "アクセスが拒否されました", "로그인이 필요합니다", "사람인지 확인",
      "connectez-vous pour accéder", "accès refusé", "anmeldung erforderlich", "zugriff verweigert",
      "inicie sesión para acceder", "acceso denegado"
    ];
    return challengeHints.some(hint => title.includes(hint) || bodyPreview.includes(hint));
  }

  function isLikelyPdfUrl(rawUrl) {
    if (!rawUrl) return false;
    let url;
    try {
      url = new URL(rawUrl, window.location.href);
    } catch (e) {
      return false;
    }
    const href = url.href.toLowerCase();
    const path = url.pathname.toLowerCase();
    return path.endsWith(".pdf") ||
      path.includes("/pdf/") ||
      path.includes("/pdfdirect/") ||
      path.includes("/epdf/") ||
      path.includes("/article-pdf/") ||
      path.includes("/content/pdf/") ||
      path.includes("/download/pdf") ||
      path.includes("/pdffile/") ||
      path.includes("/pdfft") ||
      href.includes(".pdf?") ||
      href.includes("pdf=true") ||
      url.searchParams.has("downloadpdf") ||
      url.searchParams.get("download") === "pdf" ||
      url.searchParams.get("type") === "printable" ||
      ["file", "url", "src", "pdf"].some(param => isLikelyPdfParamValue(url.searchParams.get(param)));
  }

  function isLikelyPdfParamValue(value) {
    if (!value) return false;
    let decoded = String(value).toLowerCase();
    try {
      decoded = decodeURIComponent(value).toLowerCase();
    } catch (e) {}
    return decoded.includes(".pdf") ||
      decoded.includes("/pdf/") ||
      decoded.includes("/pdfdirect/") ||
      decoded.includes("/epdf/") ||
      decoded.includes("/article-pdf/") ||
      decoded.includes("/content/pdf/");
  }

  function extractPdfUrlFromViewerParams(rawUrl) {
    try {
      const url = new URL(rawUrl, window.location.href);
      for (let param of ["file", "url", "src", "pdf"]) {
        const value = url.searchParams.get(param);
        if (isLikelyPdfParamValue(value)) {
          return new URL(value, window.location.href).href;
        }
      }
    } catch (e) {}
    return "";
  }

  function getScienceDirectPii(rawUrl = window.location.href) {
    let url;
    try {
      url = new URL(rawUrl, window.location.href);
    } catch (e) {
      return "";
    }

    const host = url.hostname.toLowerCase();
    if (!host.includes("sciencedirect.com") && !host.includes("elsevier.com")) return "";

    const source = `${url.pathname}${url.search}`;
    const patterns = [
      /\/science\/article\/pii\/([^/?#]+)/i,
      /\/reader\/sd\/pii\/([^/?#]+)/i,
      /[?&]pii=([^&#]+)/i,
      /[?&]pid=([^&#]+)/i
    ];
    for (const pattern of patterns) {
      const match = source.match(pattern);
      if (match && match[1]) {
        return decodeURIComponent(match[1]).replace(/\.pdf$/i, "");
      }
    }

    return "";
  }

  function hasScienceDirectSignedPdfParams(url) {
    return Boolean(url.searchParams.get("md5") && url.searchParams.get("pid"));
  }

  function finalizeScienceDirectDownloadUrl(url) {
    url.searchParams.set("download", "true");
    if (!url.searchParams.has("isDTMRedir")) {
      url.searchParams.set("isDTMRedir", "true");
    }
    return url.href;
  }

  function normalizeScienceDirectPdfUrl(candidate, rawUrl = window.location.href) {
    if (!candidate) return "";
    let url;
    try {
      url = new URL(candidate, rawUrl);
    } catch (e) {
      return "";
    }

    const host = url.hostname.toLowerCase();
    if (!host.includes("sciencedirect.com") && !host.includes("elsevier.com")) {
      return url.href;
    }

    const pii = getScienceDirectPii(url.href);
    if (!pii) return url.href;

    const path = url.pathname.toLowerCase();
    if ((path.includes("/pdfft") || path.endsWith("/pdf") || path.includes("/pdf/")) && hasScienceDirectSignedPdfParams(url)) {
      return finalizeScienceDirectDownloadUrl(url);
    }

    return "";
  }

  function preparePdfCandidateUrl(candidate, baseUrl = window.location.href) {
    if (!candidate) return "";
    try {
      const url = new URL(candidate, baseUrl);
      const host = url.hostname.toLowerCase();
      if (host.includes("sciencedirect.com") || host.includes("elsevier.com")) {
        return normalizeScienceDirectPdfUrl(url.href, baseUrl);
      }
      return url.href;
    } catch (e) {
      return candidate;
    }
  }

  function getScienceDirectPdfUrlFromDom() {
    const host = window.location.hostname.toLowerCase();
    if (!host.includes("sciencedirect.com") && !host.includes("elsevier.com")) {
      return "";
    }

    const selectors = [
      "a[href*='/pdfft']",
      "a[href*='/science/article/pii/'][href*='pdf' i]",
      "a[href*='/reader/sd/pii/']",
      "a[data-aa-name*='pdf' i]",
      "a[data-testid*='pdf' i]",
      "a[aria-label*='pdf' i]",
      "a[title*='pdf' i]",
      "button[data-aa-name*='pdf' i]",
      "button[data-testid*='pdf' i]",
      "button[aria-label*='pdf' i]",
      "[data-pii]",
      "[data-pii-value]",
      "[data-article-pii]"
    ];

    for (const selector of selectors) {
      const el = document.querySelector(selector);
      if (!el) continue;

      const href = el.href || el.getAttribute("href") || el.getAttribute("data-href") || el.getAttribute("data-url") || "";
      const normalizedHref = normalizeScienceDirectPdfUrl(href);
      if (normalizedHref) return normalizedHref;

      const pii = el.getAttribute("data-pii") || el.getAttribute("data-pii-value") || el.getAttribute("data-article-pii") || "";
      if (pii) continue;
    }

    const scripts = Array.from(document.scripts || []);
    let scannedChars = 0;
    for (const script of scripts) {
      const text = script.textContent || "";
      if (!text || !/(pdfft|reader\/sd\/pii|science\/article\/pii)/i.test(text)) continue;
      scannedChars += text.length;
      if (scannedChars > 2000000) break;

      const encodedUrlMatch = text.match(/(?:https?:\\?\/\\?\/[^"'<>\s]+sciencedirect\.com[^"'<>\s]+|\/science\/article\/pii\/[^"'<>\s]+\/(?:pdf|pdfft)[^"'<>\s]*)/i);
      if (encodedUrlMatch && encodedUrlMatch[0]) {
        const candidate = encodedUrlMatch[0]
          .replace(/\\u002F/g, "/")
          .replace(/\\u0026/g, "&")
          .replace(/\\\//g, "/")
          .replace(/&amp;/g, "&");
        const normalized = normalizeScienceDirectPdfUrl(candidate);
        if (normalized) return normalized;
      }
    }

    return "";
  }

  function inferPublisherPdfUrlFromCurrentPage(rawUrl = window.location.href) {
    let url;
    try {
      url = new URL(cleanProxyUrl(rawUrl));
    } catch (e) {
      return "";
    }

    const host = url.hostname.toLowerCase();
    const path = url.pathname;

    // Nature / Springer Nature article pages expose stable PDFs at /articles/{article-id}.pdf.
    if (host.includes("nature.com") && /\/articles\/[^/?#]+$/i.test(path) && !isLikelyPdfUrl(url.href)) {
      return `${url.origin}${path}.pdf`;
    }

    if (host.includes("sciencedirect.com") || host.includes("elsevier.com")) {
      const pii = getScienceDirectPii(url.href);
      if (pii) return "";
    }

    return "";
  }

  function addUrlCandidate(candidates, rawUrl, baseUrl = window.location.href, seen = null, details = {}) {
    if (!rawUrl) return;
    try {
      const parsed = new URL(rawUrl, baseUrl);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return;
      const url = parsed.href;
      const key = normalizeUrlForCompare(url);
      if (seen) {
          if (seen.has(key)) return;
          seen.add(key);
        }
      if (!candidates.some(candidate => getCandidateUrl(candidate) === url)) {
        candidates.push({
          url,
          source: details.source || "dom-link-scan",
          text: details.text || "",
          reason: details.reason || "",
          score: details.score || 0
        });
      }
    } catch (e) {
      const key = normalizeUrlForCompare(rawUrl);
      if (seen) {
        if (seen.has(key)) return;
        seen.add(key);
      }
      if (!candidates.some(candidate => getCandidateUrl(candidate) === rawUrl)) {
        candidates.push({
          url: rawUrl,
          source: details.source || "dom-link-scan",
          text: details.text || "",
          reason: details.reason || "",
          score: details.score || 0
        });
      }
    }
  }

  function collectPdfUrlCandidates() {
    const cacheKey = normalizeUrlForCompare(window.location.href);
    if (pdfUrlCandidateCache &&
        pdfUrlCandidateCache.key === cacheKey &&
        Date.now() - pdfUrlCandidateCache.createdAt < (pdfUrlCandidateCache.urls.length ? PDF_URL_CANDIDATE_CACHE_MS : PDF_EMPTY_CANDIDATE_CACHE_MS)) {
      return pdfUrlCandidateCache.urls.slice();
    }

    const discovery = window.PaperPilotCore?.pdfDiscovery?.collect?.(document, window.location, {
      maxCandidates: MAX_PDF_URL_CANDIDATES,
      maxNodes: 3000,
      maxShadowRoots: 16,
      maxElementsPerRoot: 2500,
      maxScriptChars: 400000,
      deferDeepScan: true
    });
    if (discovery) {
      const specialized = [
        getScienceDirectPdfUrlFromDom(),
        inferPublisherPdfUrlFromCurrentPage(window.location.href),
        extractPdfUrlFromViewerParams(window.location.href)
      ].filter(Boolean).map(url => ({
        url: preparePdfCandidateUrl(url),
        source: "publisher-specialized",
        reason: "publisher-specific page extraction",
        score: 97
      }));
      const urls = window.PaperPilotCore?.pdf?.preparePdfCandidates
        ? window.PaperPilotCore.pdf.preparePdfCandidates([
            ...specialized,
            ...(discovery.candidates || [])
          ], { baseUrl: window.location.href }).slice(0, MAX_PDF_URL_CANDIDATES)
        : [...specialized, ...(discovery.candidates || [])].slice(0, MAX_PDF_URL_CANDIDATES);
      lastPdfDiscoveryDiagnostics = discovery.diagnostics || null;
      pdfUrlCandidateCache = {
        key: cacheKey,
        createdAt: Date.now(),
        urls
      };
      return urls.slice();
    }

    const candidates = [];
    const seen = new Set();
    const add = (rawUrl, baseUrl = window.location.href, details = {}) => {
      if (candidates.length >= MAX_PDF_URL_CANDIDATES) return;
      addUrlCandidate(candidates, rawUrl, baseUrl, seen, details);
    };

    querySelectorAllSafe(PDF_PRIORITY_SELECTORS).forEach(el => {
      if (!isSupplementaryPdfElement(el)) {
        const rawUrl = el.href || el.getAttribute("href") || el.getAttribute("data-href") || el.getAttribute("data-url") || "";
        add(preparePdfCandidateUrl(rawUrl), window.location.href, {
          source: "explicit-pdf-button",
          text: `${el.textContent || ""} ${el.getAttribute("aria-label") || ""} ${el.getAttribute("title") || ""}`.trim(),
          reason: "matched priority PDF selector",
          score: 96
        });
      }
    });

    querySelectorAllSafe(PDF_META_SELECTORS).forEach(el => {
      const name = el.getAttribute("name") || el.getAttribute("property") || el.getAttribute("rel") || "";
      const pdfMetaSource = /citation_pdf_url/i.test(name) ? "citation_pdf_url" : "pdf-meta";
      add(preparePdfCandidateUrl(el.content || el.href || el.getAttribute("href") || ""), window.location.href, {
        source: pdfMetaSource,
        text: name,
        reason: "matched PDF metadata tag",
        score: /citation_pdf_url/i.test(name) ? 94 : 90
      });
    });

    querySelectorAllSafe(PDF_EMBED_SELECTORS).forEach(el => {
      const candidate = el.getAttribute("src") || el.getAttribute("data") || el.getAttribute("data-src") || "";
      if (candidate && isLikelyPdfUrl(candidate)) {
        add(preparePdfCandidateUrl(candidate), window.location.href, {
          source: "embedded-pdf-viewer",
          reason: "matched embedded PDF viewer",
          score: 84
        });
      }
    });

    if (candidates.length < MAX_PDF_URL_CANDIDATES) {
      const allLinks = document.links || document.querySelectorAll("a[href]");
      for (const link of allLinks) {
        if (candidates.length >= MAX_PDF_URL_CANDIDATES) break;
        if (isSupplementaryPdfElement(link)) continue;
        const href = link.href || "";
        const lowerHref = href.toLowerCase();
        const text = `${link.textContent || ""} ${link.getAttribute("aria-label") || ""} ${link.getAttribute("title") || ""}`.toLowerCase();
        const trimmedText = text.trim();
        if (isLikelyPdfUrl(href) ||
            trimmedText === "pdf" ||
            text.includes("download pdf") ||
            text.includes("open pdf") ||
            text.includes("pdf full text") ||
            text.includes("下载pdf") ||
            (text.includes("pdf") && (lowerHref.includes("download") || lowerHref.includes("article") || lowerHref.includes("doi") || lowerHref.includes("pii")))) {
          add(preparePdfCandidateUrl(href), window.location.href, {
            source: "dom-link-scan",
            text,
            reason: "matched page PDF link scan",
            score: trimmedText === "pdf" || text.includes("download pdf") ? 82 : 70
          });
        }
      }
    }

    add(inferPublisherPdfUrlFromCurrentPage(window.location.href), window.location.href, {
      source: "publisher-rule:page-inference",
      reason: "inferred from current publisher URL",
      score: 92
    });
    add(extractPdfUrlFromViewerParams(window.location.href), window.location.href, {
      source: "viewer-param",
      reason: "extracted from PDF viewer parameter",
      score: 88
    });

    const urls = candidates.filter(Boolean).slice(0, MAX_PDF_URL_CANDIDATES);
    pdfUrlCandidateCache = {
      key: cacheKey,
      createdAt: Date.now(),
      urls
    };
    return urls.slice();
  }

  function buildDownloadUrlCandidates() {
    const siteProfile = getCurrentSiteProfile();
    const candidates = [
      ...(siteProfile?.pdfCandidates || []),
      ...collectPdfUrlCandidates(),
      paperMeta?.pdfUrl ? { url: paperMeta.pdfUrl, source: "metadata-pdf-url", reason: "enriched metadata PDF URL", score: 88 } : null,
      { url: inferPublisherPdfUrlFromCurrentPage(window.location.href), source: "publisher-rule:page-inference", reason: "inferred from current publisher URL", score: 92 },
      { url: extractPdfUrlFromViewerParams(window.location.href), source: "viewer-param", reason: "extracted from PDF viewer parameter", score: 88 }
    ];

    if (paperMeta?.pdfUrl) {
      const landingDerived = inferPublisherPdfUrlFromCurrentPage(paperMeta.pdfUrl);
      if (landingDerived) {
        candidates.push({
          url: landingDerived,
          source: "publisher-rule:metadata-landing",
          reason: "inferred from metadata landing URL",
          score: 92
        });
      }
    }

    return candidates.filter(candidate => getCandidateUrl(candidate));
  }

  function getPdfCandidateDiagnostics() {
    const rawCandidates = buildDownloadUrlCandidates();
    const siteProfile = getCurrentSiteProfile();
    const prepared = window.PaperPilotCore?.pdf?.preparePdfCandidates
      ? window.PaperPilotCore.pdf.preparePdfCandidates(rawCandidates)
      : rawCandidates.map(url => ({ url, source: "page", score: 0 }));
    const first = prepared[0] || null;
    return {
      count: prepared.length,
      firstSource: first?.source || "无",
      fast: Boolean(first && window.PaperPilotCore?.pdf?.shouldFastDownloadCandidate?.(first)),
      firstUrl: first?.url || "",
      lastError: lastPdfDownloadStatus?.errorCode || "",
      profileId: siteProfile?.id || "unknown",
      discovery: lastPdfDiscoveryDiagnostics
    };
  }

  function formatPdfDownloadError(response) {
    const code = response?.errorCode || "";
    const map = {
      PDF_URL_MISSING: "未发现可下载的 PDF 候选链接",
      PDF_NOT_CONFIRMED: "候选链接未确认是正文 PDF",
      PDF_AUTH_REQUIRED: "出版商要求登录或机构访问",
      PDF_HTML_RESPONSE: "候选链接返回的是网页而不是 PDF",
      PDF_TIMEOUT: "PDF 校验超时，可尝试重新下载",
      PDF_NETWORK_ERROR: "网络请求失败，请检查代理或机构网络",
      PDF_DOWNLOAD_FAILED: "浏览器下载任务创建失败",
      PDF_PAGE_CONTEXT_UNAVAILABLE: "当前页面无法执行原生 PDF 下载",
      PDF_PAGE_CONTEXT_FAILED: "页面上下文 PDF 下载失败"
    };
    return map[code] || response?.error || "PDF 下载失败";
  }

  function updatePdfDiagnostics(response = null) {
    if (response) lastPdfDownloadStatus = response;
    const target = cardEl?.querySelector("#pp-jc-pdf-diag");
    if (!target) return;
    const diagnostics = getPdfCandidateDiagnostics();
    const parts = [
      `站点 ${diagnostics.profileId}`,
      `候选 ${diagnostics.count}`,
      `首选 ${diagnostics.firstSource}`,
      diagnostics.fast ? "快速下载" : "需校验"
    ];
    const perf = response?.diagnostics || null;
    if (perf) {
      const cacheLabel = perf.cacheHit === "request"
        ? "请求缓存命中"
        : (perf.cacheHit === "url" ? "URL缓存命中" : "");
      if (cacheLabel) parts.push(cacheLabel);
      if (perf.verificationMode) parts.push(perf.verificationMode);
      if (Number.isFinite(perf.attemptedCount)) parts.push(`尝试 ${perf.attemptedCount}`);
      if (perf.discoveryMode && perf.discoveryMode !== "candidate-cache") parts.push(`发现 ${perf.discoveryMode}`);
      if (perf.transport) parts.push(`传输 ${perf.transport}`);
      if (perf.fallbackUsed) parts.push("页面回退");
      if (Number.isFinite(perf.durationMs) && perf.durationMs > 0) parts.push(`${perf.durationMs}ms`);
    }
    if (response?.unverified) parts.push("尚未确认 PDF 文件头");
    if (response && !response.ok && !response.success) {
      parts.push(formatPdfDownloadError(response));
    }
    target.textContent = parts.join(" · ");
    if (diagnostics.firstUrl) target.title = diagnostics.firstUrl;
  }

  function inferJournalFromHost(rawUrl = window.location.href) {
    let host = "";
    try {
      host = new URL(cleanProxyUrl(rawUrl)).hostname.toLowerCase();
    } catch (e) {
      host = window.location.hostname.toLowerCase();
    }

    const hostMap = [
      ["nature.com", "Nature Portfolio"],
      ["science.org", "Science"],
      ["sciencedirect.com", "ScienceDirect"],
      ["springer.com", "Springer"],
      ["springerlink.com", "Springer"],
      ["wiley.com", "Wiley Online Library"],
      ["pubs.acs.org", "ACS Publications"],
      ["ieee.org", "IEEE Xplore"],
      ["arxiv.org", "arXiv"],
      ["biorxiv.org", "bioRxiv"],
      ["medrxiv.org", "medRxiv"],
      ["cell.com", "Cell Press"],
      ["thelancet.com", "The Lancet"],
      ["plos.org", "PLOS"],
      ["mdpi.com", "MDPI"],
      ["frontiersin.org", "Frontiers"],
      ["tandfonline.com", "Taylor & Francis Online"],
      ["sagepub.com", "SAGE Journals"],
      ["oup.com", "Oxford Academic"],
      ["cambridge.org", "Cambridge Core"],
      ["rsc.org", "Royal Society of Chemistry"],
      ["aps.org", "APS Journals"],
      ["pnas.org", "PNAS"],
      ["aip.org", "AIP Publishing"],
      ["iopscience.iop.org", "IOPscience"],
      ["spiedigitallibrary.org", "SPIE Digital Library"],
      ["dl.acm.org", "ACM Digital Library"],
      ["jstor.org", "JSTOR"],
      ["projecteuclid.org", "Project Euclid"],
      ["jstage.jst.go.jp", "J-STAGE"],
      ["pmc.ncbi.nlm.nih.gov", "PubMed Central"],
      ["pubmed.ncbi.nlm.nih.gov", "PubMed"],
      ["ncbi.nlm.nih.gov", "NCBI"],
      ["biomedcentral.com", "BioMed Central"],
      ["researchgate.net", "ResearchGate"],
      ["semanticscholar.org", "Semantic Scholar"],
      ["cnki.net", "CNKI"],
      ["wanfangdata.com.cn", "Wanfang Data"]
    ];

    return hostMap.find(([domain]) => host.includes(domain))?.[1] || "";
  }

  function isCurrentPdfSurface() {
    const contentType = (document.contentType || "").toLowerCase();
    return contentType.includes("pdf") || isLikelyPdfUrl(window.location.href);
  }

  // Institutional Proxy & VPN (EZproxy / Bupt vpn) URL cleaner
  function cleanProxyUrl(urlString) {
    if (!urlString) return "";
    if (globalThis.PaperPilotCore?.siteProfiles?.cleanProxyUrl) {
      return globalThis.PaperPilotCore.siteProfiles.cleanProxyUrl(urlString);
    }
    try {
      const url = new URL(urlString);
      let host = url.hostname.toLowerCase();

      // 1. Strip EZproxy patterns
      const proxyPatterns = [
        /\.ezp\./i,
        /\.ezproxy\./i,
        /\.proxy\./i,
        /\.libproxy\./i
      ];
      for (let pattern of proxyPatterns) {
        const match = host.split(pattern);
        if (match.length > 1) {
          host = match[0];
          break;
        }
      }

      // 2. Strip VPN patterns
      if (host.includes(".vpn.") || host.includes("-vpn-") || host.includes("-s.vpn.")) {
        const parts = host.split(/\.vpn\.|-s\.vpn\.|-vpn-/i);
        if (parts.length > 0) {
          host = parts[0];
        }
      }

      // 3. General flattened domain normalization (convert link-springer-com to link.springer.com)
      if (host.includes("-com") || host.includes("-org") || host.includes("-net") || host.includes("-edu") || host.includes("-gov") || host.includes("-co-uk")) {
        host = host.replace(/-com\b/g, ".com")
                   .replace(/-org\b/g, ".org")
                   .replace(/-net\b/g, ".net")
                   .replace(/-edu\b/g, ".edu")
                   .replace(/-gov\b/g, ".gov")
                   .replace(/-co-uk\b/g, ".co.uk")
                   .replace(/-gov-cn\b/g, ".gov.cn");
        host = host.replace(/-/g, ".");
      }

      if (url.searchParams.has("url")) {
        const targetUrl = url.searchParams.get("url");
        if (targetUrl.startsWith("http://") || targetUrl.startsWith("https://")) {
          return cleanProxyUrl(targetUrl);
        }
      }

      url.hostname = host;
      return url.href;
    } catch (e) {
      return urlString;
    }
  }

  function updateAllThemes() {
    const card = document.getElementById("pp-journal-metacard");
    if (card) {
      card.setAttribute("data-pp-theme", currentTheme);
    }
    const toasts = document.querySelectorAll(".pp-jc-toast");
    toasts.forEach(t => t.setAttribute("data-pp-theme", currentTheme));
  }

  function flattenJsonLd(value, output = [], depth = 0) {
    if (!value || depth > 8 || output.length >= 512) return output;
    if (Array.isArray(value)) {
      value.slice(0, 512).forEach(item => flattenJsonLd(item, output, depth + 1));
      return output;
    }
    if (typeof value !== "object") return output;

    output.push(value);
    if (value["@graph"]) flattenJsonLd(value["@graph"], output, depth + 1);
    if (value.mainEntity) flattenJsonLd(value.mainEntity, output, depth + 1);
    return output;
  }

  function getJsonLdNodes() {
    const nodes = [];
    let budget = 240000;
    for (const script of Array.from(document.querySelectorAll('script[type="application/ld+json"]')).slice(0, 128)) {
      const text = script.textContent || "";
      if (budget <= 0 || nodes.length >= 512) break;
      if (text.length > budget) continue;
      budget -= text.length;
      try {
        flattenJsonLd(JSON.parse(text), nodes);
      } catch (_) {}
    }
    return nodes;
  }

  function getJsonLdArticle() {
    const articleTypes = new Set([
      "ScholarlyArticle",
      "MedicalScholarlyArticle",
      "Report",
      "Article",
      "CreativeWork",
      "TechArticle"
    ]);

    const core = window.PaperPilotCore?.metadata;
    const currentTitle = document.querySelector('meta[name="citation_title" i], meta[name="dc.title" i]')?.content || document.querySelector('h1, [itemprop="headline"]')?.textContent || "";
    const canonicalUrl = document.querySelector('link[rel="canonical"]')?.href || window.location.href;
    const urlKey = value => {
      try { const url = new URL(value, window.location.href); return `${url.origin}${url.pathname.replace(/\/$/, "")}${url.search}`; }
      catch (_) { return ""; }
    };
    const currentDoi = core?.normalizeDoi?.(window.location.href) || core?.normalizeDoi?.(canonicalUrl);
    const nodes = getJsonLdNodes();
    const ownedIds = new Set(), ownedNodes = new Set();
    const entityId = value => {
      try { return new URL(value, window.location.href).href; } catch (_) { return ""; }
    };
    for (const node of nodes) {
      const types = Array.isArray(node["@type"]) ? node["@type"] : [node["@type"]];
      const pageUrl = node.url || node["@id"];
      if (!types.some(type => /(?:^|[:/])(?:WebPage|ItemPage)$/.test(String(type))) || typeof pageUrl !== "string" || urlKey(pageUrl) !== urlKey(canonicalUrl)) continue;
      const entities = Array.isArray(node.mainEntity) ? node.mainEntity : [node.mainEntity];
      for (const entity of entities) {
        if (!entity) continue;
        if (typeof entity === "object") ownedNodes.add(entity);
        const id = typeof entity === "string" ? entity : entity["@id"];
        if (typeof id === "string") ownedIds.add(entityId(id));
      }
    }
    const articles = nodes.filter(node => {
      const rawType = node["@type"];
      const types = Array.isArray(rawType) ? rawType : [rawType];
      return types.some(type => articleTypes.has(String(type || "").replace(/^(?:schema:|https?:\/\/schema\.org\/)/i, ""))) &&
             (node.headline || node.name || node.doi || node.identifier);
    }).map(node => {
      const nodeUrl = node.url || node.mainEntityOfPage?.["@id"] || node.mainEntityOfPage;
      const nodeDoi = extractJsonLdDoi(node);
      const samePage = (typeof nodeUrl === "string" && urlKey(nodeUrl) === urlKey(canonicalUrl)) || ownedNodes.has(node) || (typeof node["@id"] === "string" && ownedIds.has(entityId(node["@id"])));
      const sameDoi = currentDoi && nodeDoi && core.doiKey(currentDoi) === core.doiKey(nodeDoi);
      const headline = normalizeJsonLdText(node.headline || node.name);
      if (currentDoi && nodeDoi && !sameDoi) return { node, score: -Infinity };
      if (currentTitle && headline && !core?.isTitleMatch?.(currentTitle, headline)) return { node, score: -Infinity };
      let score = samePage || sameDoi ? 30 : (nodeUrl ? -6 : 0);
      if (currentTitle && headline) score += core?.isTitleMatch?.(currentTitle, headline) ? 20 : -20;
      if (/ScholarlyArticle/.test(String(node["@type"]))) score += 2;
      return { node, score, doi: nodeDoi };
    }).filter(candidate => candidate.score >= 0).sort((a, b) => b.score - a.score);
    const firstDoi = articles[0]?.doi;
    if (articles.some(candidate => articles[0].score - candidate.score < 4 && candidate.doi && firstDoi && core.doiKey(candidate.doi) !== core.doiKey(firstDoi))) return null;
    return articles[0]?.node || null;
  }

  function normalizeJsonLdText(value) {
    if (!value) return "";
    if (typeof value === "string") return value.trim();
    if (typeof value === "object") {
      return (value.name || value.headline || value.value || value["@value"] || "").trim?.() || "";
    }
    return String(value).trim();
  }

  function extractDoiFromCandidates(candidates, options = {}) {
    const coreExtractor = window.PaperPilotCore?.metadata?.extractDois;
    if (typeof coreExtractor === "function") {
      const matches = coreExtractor(candidates, options);
      return matches.length === 1 ? matches[0] : "";
    }

    // All activation paths load core/metadata.js before this runtime. A
    // second, weaker regex would silently undo the shared parser's rules.
    return "";
  }

  function extractArticleDomDoi() {
    const core = window.PaperPilotCore?.metadata;
    if (!core?.selectDoiEvidence) return "";
    const excluded = 'nav, aside, footer, cite, [hidden], [aria-hidden="true"], [role="doc-bibliography"], [role="doc-biblioentry"], [id*="reference" i], [class*="reference" i], .ref-list, .bib-list, .bibliography, .literature-cited, [id^="pp-"], [class*="related" i], [class*="recommend" i]';
    const referenceHeading = /^(?:references?|bibliography|literature cited|related (?:articles?|research)|参考文献|参考资料|引用文献)\s*[:：]?$/i;
    const excludedNode = node => {
      if (node.closest(excluded) || !node.getClientRects().length) return true;
      for (let parent = node.parentElement, depth = 0; parent && depth < 8 && !/^(?:MAIN|ARTICLE|BODY)$/.test(parent.tagName); parent = parent.parentElement, depth++) {
        const heading = parent.querySelector(':scope > h2, :scope > h3, :scope > h4, :scope > header > h2, :scope > header > h3');
        if (heading && referenceHeading.test(heading.textContent.trim())) return true;
        if (/^(?:UL|OL)$/.test(parent.tagName) && referenceHeading.test(parent.previousElementSibling?.textContent?.trim() || "")) return true;
      }
      return false;
    };
    const structuredValues = [], linkValues = [], textValues = [];
    const links = document.querySelectorAll('a[href*="doi.org/" i], a[href*="/doi/10." i], [itemprop="identifier"], [data-doi]');
    for (const node of Array.from(links).slice(0, 256)) {
      if (excludedNode(node)) continue;
      const value = node.getAttribute("data-doi") || node.getAttribute("content") || node.href || node.textContent || "";
      if (node.matches('[data-doi], [itemprop="identifier"]')) structuredValues.push(value);
      else {
        const text = (node.textContent || "").trim();
        const paragraph = node.closest('p');
        const labelled = /^(?:doi\b|https?:\/\/(?:dx\.)?doi\.org\/|10\.\d{4,9}\/)/i.test(text);
        const inHeader = node.closest('article header, main header, .article-info, .article-header, [class*="doi" i], [id*="doi" i]');
        if (inHeader || (labelled && (!paragraph || /^\s*(?:doi\b|https?:\/\/(?:dx\.)?doi\.org\/)/i.test(paragraph.textContent)))) linkValues.push(value);
      }
    }
    // Read only DOI-labelled blocks, excluding references and the extension's
    // own card. An arbitrary DOI anywhere in body text is not article evidence.
    const blocks = document.querySelectorAll('[class*="doi" i], [id*="doi" i], article header, main header, .article-info, .article-header, p');
    let budget = 20000;
    for (const block of Array.from(blocks).slice(0, 256)) {
      if (budget <= 0) break;
      if (excludedNode(block)) continue;
      const rawText = block.textContent || "";
      const limit = Math.min(budget, 2000);
      let text = rawText.slice(0, limit);
      budget -= text.length;
      if (rawText.length > limit && /\S/.test(rawText[limit - 1]) && /\S/.test(rawText[limit])) text = text.replace(/\S+$/, "");
      const structured = !block.matches("p");
      const label = structured ? /(?:\bdoi\s*[:：]|https?:\/\/(?:dx\.)?doi\.org\/)/i : /^\s*(?:doi\s*[:：]|https?:\/\/(?:dx\.)?doi\.org\/)/i;
      if (label.test(text)) textValues.push(text);
    }
    return core.selectDoiEvidence([
      {source:"article-identifier",priority:100,values:structuredValues,authoritative:true},
      {source:"article-doi-link",priority:90,values:linkValues,authoritative:true},
      {source:"article-doi-label",priority:80,values:textValues}
    ]).doi;
  }

  function extractJsonLdDoi(article) {
    if (!article) return "";
    const candidates = [
      article.doi,
      article.identifier,
      article.sameAs,
      article.url,
      article.mainEntityOfPage
    ];

    return window.PaperPilotCore?.metadata?.normalizeDoi?.(candidates) || "";
  }

  function hasAcademicMetadata() {
    let path = window.location.pathname.toLowerCase();
    let host = window.location.hostname.toLowerCase();

    try {
      const cleaned = new URL(cleanProxyUrl(window.location.href));
      path = cleaned.pathname.toLowerCase();
      host = cleaned.hostname.toLowerCase();
    } catch (e) {}

    // 1. Exclude homepages, empty paths, and standard help/search directories
    if (path === "/" || path === "/index.html" || path === "/index.htm" || path === "/index.php") {
      return false;
    }

    // Ignore search, collections, browse, login, help pages, etc.
    const nonArticlePatterns = [
      /\/search\b/, /\/browse\b/, /\/explore\b/, /\/collections\b/,
      /\/subjects\b/, /\/about\b/, /\/help\b/, /\/terms\b/,
      /\/privacy\b/, /\/contact\b/, /\/login\b/, /\/register\b/
    ];
    if (nonArticlePatterns.some(pat => pat.test(path))) {
      return false;
    }

    // Publisher anti-bot / access challenge pages can inherit academic URLs but do not expose article data.
    // Stop here so stale metadata is not shown and HTML challenge pages are never offered as PDF downloads.
    if (isPublisherChallengePage()) {
      return false;
    }

    // 2. High-confidence Academic Metadata tags (og:type removed)
    const academicKeys = [
      "citation_title", "citation_doi", "citation_journal_title", "citation_author",
      "citation_publication_date", "dc.identifier.doi", "dc.identifier", "dc.title",
      "dc.date", "dc.creator", "prism.doi", "prism.publicationName", "prism.coverDate",
      "bepress_citation_doi", "eprints.title", "wkhealth_title", "article:doi",
      "article:published_time", "rft_id", "rft.jtitle", "rft.atitle", "dc.publisher"
    ];
    const hasMetaTags = academicKeys.some(key => {
      const el = document.querySelector(`meta[name="${key}"], meta[property="${key}"]`);
      return el && el.content && el.content.trim().length > 0;
    });
    if (hasMetaTags || getJsonLdArticle()) return true;

    // 3. Fallback: known academic publisher domain OR active siteProfile AND specific article indicators
    const siteProfile = getCurrentSiteProfile();
    const academicDomains = [
      "nature.com", "science.org", "sciencedirect.com", "springer.com", "springerlink.com",
      "springeropen.com", "wiley.com", "onlinelibrary.wiley.com", "pubs.acs.org", "ieee.org",
      "ieeexplore.ieee.org", "arxiv.org", "biorxiv.org", "medrxiv.org", "cell.com", "thelancet.com",
      "plos.org", "journals.plos.org", "mdpi.com", "frontiersin.org", "tandfonline.com",
      "sagepub.com", "oup.com", "academic.oup.com", "cambridge.org", "rsc.org",
      "aps.org", "journals.aps.org", "pnas.org", "jbc.org", "aip.org",
      "pubs.aip.org", "iopscience.iop.org", "optica.org", "spiedigitallibrary.org",
      "royalsocietypublishing.org", "annualreviews.org", "nejm.org", "jamanetwork.com",
      "bmj.com", "lww.com", "karger.com", "hindawi.com", "degruyter.com", "emerald.com",
      "dl.acm.org", "asa.scitation.org", "scitation.org", "jstage.jst.go.jp", "copernicus.org",
      "egusphere.copernicus.org", "agu.org", "physiology.org", "ahajournals.org",
      "asm.org", "aacrjournals.org", "psychiatryonline.org", "thieme-connect.de",
      "ametsoc.org", "worldscientific.com", "jto.org", "jci.org", "jps.jp",
      "biomedcentral.com", "ncbi.nlm.nih.gov", "pubmed.ncbi.nlm.nih.gov",
      "pmc.ncbi.nlm.nih.gov", "jstor.org", "projecteuclid.org", "muse.jhu.edu",
      "elifesciences.org", "elife.org", "peerj.com", "f1000research.com", "ssrn.com",
      "researchsquare.com", "preprints.org", "chemrxiv.org", "eartharxiv.org", "zenodo.org",
      "figshare.com", "osf.io", "doaj.org", "scielo.org", "redalyc.org", "europepmc.org",
      "siam.org", "ams.org", "maa.org", "edpsciences.org", "cshlp.org",
      "microbiologyresearch.org", "genetics.org", "rupress.org", "portlandpress.com",
      "brill.com", "mitpressjournals.org", "journals.uchicago.edu", "ucpress.edu",
      "allenpress.com", "ingentaconnect.com", "cabi.org", "ajol.info",
      "openreview.net", "aclanthology.org", "proceedings.mlr.press", "papers.nips.cc",
      "proceedings.neurips.cc", "openaccess.thecvf.com", "jmlr.org", "ijcai.org",
      "aaai.org", "semanticscholar.org", "researchgate.net", "cnki.net", "wanfangdata.com.cn"
    ];

    const isAcademicHost = (siteProfile && siteProfile.id !== "unknown") ||
                           academicDomains.some(domain => host.includes(domain));
    if (!isAcademicHost) return false;

    // Must have at least one article-related URL path segment, DOI pattern, or DOM abstract/title container
    const articleKeywords = [
      "/article", "/doi", "/abs", "/pdf", "/content", "/document",
      "/pubmed", "/pmc", "/journal", "/pii/", "/fulltext", "/download", "/pdf/", "/epdf/",
      "/reader", "/view", "/record", "/chapter", "/proceedings", "/paper", "/preprint",
      "/articles/", "/article-pdf/", "/stamp/", "/stable/", "/core/journals/",
      "/kcms", "/periodical", "/publication/", "/forum", "/protocol/"
    ];
    const hasArticleKeyword = articleKeywords.some(kw => path.includes(kw)) ||
                              Boolean(siteProfile?.pdfCandidates?.length);

    const doiRegex = /\b10\.\d{4,9}\/[-._;()/:a-z0-9]+\b/i;
    const hasDoiInUrl = doiRegex.test(window.location.href);

    const hasAbstractEl = !!document.querySelector(".abstract, [class*='abstract'], #abstract, article.abstract, .abstract-content, #abstract-content, #ChDivSummary, .wx-tit, .detailTitle");

    return isCurrentPdfSurface() || hasArticleKeyword || hasDoiInUrl || hasAbstractEl;
  }

  // Initialize
  function init() {
    const generation = ++initGeneration;
    if (document.visibilityState === "hidden") return false;
    if (!hasAcademicMetadata()) return false;

    // 1. Extract metadata from the current abstract page
    paperMeta = extractPageMetadata();
    console.log("PaperPilot Pro: Page metadata extracted:", paperMeta);

    if (!paperMeta.doi && !paperMeta.title) {
      console.log("PaperPilot Pro: No DOI or Title resolved on this page. Stopping.");
      return false;
    }

    // Paint useful local metadata immediately; remote metrics/OA enrichment is progressive.
    injectMetacard();

    // 2. Query Background for cache/Unpaywall/OpenAlex resolution
    safeSendMessage({
      action: "FETCH_METADATA",
      doi: paperMeta.doi,
      title: paperMeta.title,
      journal: paperMeta.journal,
      pageUrl: window.location.href
    }, (response) => {
      if (generation !== initGeneration) return;
      if (response && response.success && response.data) {
        const enriched = response.data;
        console.log("PaperPilot Pro: Metadata enriched successfully:", enriched);

        // Merge enriched data (including DOI)
        paperMeta.doi = enriched.doi || paperMeta.doi;
        paperMeta.pdfUrl = enriched.pdfUrl || paperMeta.pdfUrl;
        paperMeta.journal = enriched.journal || paperMeta.journal;
        paperMeta.authors = Array.isArray(enriched.authors) && enriched.authors.length > 0 ? enriched.authors : paperMeta.authors;
        paperMeta.year = enriched.year || paperMeta.year;
        paperMeta.impactFactor = enriched.impactFactor;
        paperMeta.jcrQuartile = enriched.jcrQuartile;
        paperMeta.casPartition = enriched.casPartition || "N/A";
        paperMeta.citeScore = enriched.citeScore;
        paperMeta.oaStatus = enriched.oaStatus;
        paperMeta.isEstimated = false;
        paperMeta.ccfRank = enriched.ccfRank || "";
        paperMeta.isCssci = enriched.isCssci || false;
        paperMeta.isPku = enriched.isPku || false;
        paperMeta.sciWarn = enriched.sciWarn || "";
        paperMeta.metricsSource = enriched.metricsSource || "";
        paperMeta.source = enriched.source || response.source || "";
        paperMeta.cachedAt = enriched.cachedAt || response.cachedAt || null;

        // Refresh the already visible card with enriched data.
        const analysis = removeMetacard(true);
        injectMetacard(analysis);

        // Auto-log only on a known publisher profile with a real DOI. A page that
        // merely looks academic should not write itself into the reading library.
        const visitDoi = window.PaperPilotCore?.metadata?.normalizeDoi?.(paperMeta.doi) || "";
        const visitProfile = getCurrentSiteProfile();
        if (visitDoi && visitProfile && visitProfile.id && visitProfile.id !== "unknown") {
          logFootprint("visited");
        }

        // 3. Handle Auto-Redirect if enabled
        getPublicSettings(["auto_redirect", "pdf_landing_cache"], (config) => {
          if (generation !== initGeneration) return;
          if (config.auto_redirect && paperMeta.pdfUrl && !isSameUrl(paperMeta.pdfUrl, window.location.href)) {
            const landingCache = config.pdf_landing_cache || {};
            landingCache[paperMeta.pdfUrl] = window.location.href;
            setPublicSettings({ pdf_landing_cache: landingCache }, () => {
              showToast("正在自动直链跳转至 PDF 全文页...");
              setTimeout(() => {
                window.location.href = paperMeta.pdfUrl;
              }, 1200);
            });
          }
        });
      }
    });

    // Load theme
    getPublicSettings(["appearance_mode"], (res) => {
      if (res.appearance_mode) {
        currentTheme = res.appearance_mode;
        updateAllThemes();
      }
    });

    return true;
  }

  function refreshMetacardForPublicSettings(keys) {
    const changed = new Set(keys || []);
    if (changed.has("appearance_mode")) {
      getPublicSettings(["appearance_mode"], config => {
        currentTheme = config.appearance_mode || "system";
        updateAllThemes();
      });
    }
    const redrawKeys = [
      "enable_ni", "enable_metacard", "enable_metrics_display", "enable_metrics_auto_detect",
      "enable_journal_copy_doi_btn", "enable_pdf_download_btn", "enable_ai_summary_btn",
      "enable_journal_citation_tools", "enable_journal_copy_gbt_btn",
      "enable_journal_copy_bib_btn", "enable_journal_open_landing_btn",
      "enable_ccf_badge", "enable_core_badge", "enable_warn_badge", "enable_if_badge",
      "enable_cas_badge", "enable_jcr_badge", "enable_cite_badge", "enable_pdf_badge",
      "enable_page_diagnostics", "metacard_pinned", "ai_preset"
    ];
    if (!redrawKeys.some(key => changed.has(key))) return;
    const preserveAnalysis = !["enable_metacard", "enable_ai_summary_btn", "ai_preset"].some(key => changed.has(key));
    const analysis = removeMetacard(preserveAnalysis);
    injectMetacard(analysis);
  }

  // Local DOM PDF Link Sniffer for both OA and Institutional Paid Databases
  function sniffLocalPdfUrl() {
    // 0. Current document can already be the PDF surface (publisher PDF URL, browser PDF viewer, or ePDF route).
    const viewerPdfUrl = extractPdfUrlFromViewerParams(window.location.href);
    if (viewerPdfUrl) {
      return viewerPdfUrl;
    }
    if (isCurrentPdfSurface()) {
      return window.location.href;
    }

    const scienceDirectPdfUrl = getScienceDirectPdfUrlFromDom();
    if (scienceDirectPdfUrl) {
      return scienceDirectPdfUrl;
    }

    const collectedPdfUrl = getCandidateUrl(collectPdfUrlCandidates()[0]);
    if (collectedPdfUrl) {
      return collectedPdfUrl;
    }

    return inferPublisherPdfUrlFromCurrentPage() || "";
  }

  function extractProfileSelectorValues(siteProfile, fieldName) {
    const selectors = siteProfile?.metadataSelectors;
    if (!Array.isArray(selectors)) return [];
    const results = [];
    for (const rule of selectors) {
      if (!rule || typeof rule !== "object" || String(rule.name || "").toLowerCase() !== fieldName.toLowerCase() || !rule.selector) {
        continue;
      }
      for (const el of querySelectorAllSafe(rule.selector).slice(0, 32)) {
        const val = (el.getAttribute?.("content") || el.getAttribute?.("href") || el.textContent || "").replace(/\s+/g, " ").trim();
        if (val) results.push(val);
      }
    }
    return results;
  }

  function cleanAuthorName(raw) {
    const text = String(raw || "")
      .replace(/https?:\/\/orcid\.org\/\S+/gi, "")
      .replace(/[\u00B9\u00B2\u00B3\u2070-\u2079†‡*§¶]+/g, "")
      .replace(/\s+\d+(?:\s*,\s*\d+)*\s*$/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!text || text.length > 100 || /^(?:and|et al\.?|author|authors|correspondence|email)$/i.test(text)) {
      return "";
    }
    return text;
  }

  // Dublin Core & Highwire standard academic metadata extraction
  function extractPageMetadata() {
    const jsonLdArticle = getJsonLdArticle();
    const siteProfile = getCurrentSiteProfile();
    const getMeta = (names) => {
      for (let name of names) {
        const el = document.querySelector(`meta[name="${name}"], meta[property="${name}"]`);
        if (el && el.content) return el.content.trim();
      }
      return "";
    };
    const getMetaCandidates = (names) => {
      const tags = Array.from(document.querySelectorAll("meta[name], meta[property]"));
      return names.flatMap(name => tags
        .filter(el => String(el.getAttribute("name") || el.getAttribute("property") || "").toLowerCase() === name.toLowerCase())
        .map(el => (el.content || "").trim()).filter(Boolean));
    };

    // DOI Sniffer
    const doiMetaNames = [
      "citation_doi", "prism.doi", "dc.identifier.doi", "bepress_citation_doi",
      "article:doi", "doi", "rft.doi"
    ];
    const canonicalUrl = document.querySelector('link[rel="canonical"]')?.href || "";
    const profileDoiValues = extractProfileSelectorValues(siteProfile, "doi");
    const doiEvidence = window.PaperPilotCore.metadata.selectDoiEvidence([
      {source:"doi-metadata",priority:100,values:getMetaCandidates(doiMetaNames),authoritative:true},
      {source:"article-jsonld",priority:90,values:extractJsonLdDoi(jsonLdArticle),authoritative:true},
      {source:"profile-selector",priority:85,values:profileDoiValues,authoritative:true},
      {source:"page-route",priority:80,values:[...(siteProfile?.doiCandidates || []),window.location.href]},
      {source:"canonical-route",priority:80,values:canonicalUrl},
      {source:"generic-identifier-metadata",priority:70,values:getMetaCandidates(["eprints.id_number","dc.identifier","rft_id","dc.identifier.uri"]),authoritative:true}
    ]);
    const doi = doiEvidence.doi || (doiEvidence.ambiguous ? "" : extractArticleDomDoi());

    // Title Sniffer
    let title = getMeta([
      "citation_title", "dc.title", "prism.title", "og:title", "twitter:title",
      "bepress_citation_title", "eprints.title", "wkhealth_title", "rft.atitle",
      "DC.Title", "dc.Title", "article:title"
    ]) || normalizeJsonLdText(jsonLdArticle?.headline || jsonLdArticle?.name) || extractProfileSelectorValues(siteProfile, "title")[0] || "";
    if (!title) {
      const titleEl = document.querySelector("h1, [data-test='article-title'], [data-testid='article-title'], [data-article-title], [itemprop='headline'], [itemprop='name'], .article-title, .c-article-title, .publicationContentTitle, .citation__title, .hlFld-Title, .document-title, .chapter-title, .wi-article-title, .ArticleTitle, .NLM_article-title");
      title = (titleEl?.textContent || document.title).split(" - ")[0].split(" | ")[0].split(" - Nature")[0].trim();
    }
    if (globalThis.PaperPilotCore?.metadata?.cleanTitleString) {
      title = globalThis.PaperPilotCore.metadata.cleanTitleString(title);
    }

    // Abstract Sniffer
    let abstract = getMeta([
      "citation_abstract", "dc.description", "description", "og:description",
      "twitter:description", "bepress_citation_abstract", "eprints.abstract",
      "DC.Description", "dc.Description", "article:description"
    ]) || normalizeJsonLdText(jsonLdArticle?.abstract || jsonLdArticle?.description) || extractProfileSelectorValues(siteProfile, "abstract")[0] || "";
    if (!abstract || abstract.length < 50) {
      const abstractEl = document.querySelector(".abstract, [class*='abstract'], #abstract, article.abstract, .abstract-content, #abstract-content, [data-test='abstract'], [data-testid='abstract'], [itemprop='description'], .article-section__abstract, .c-article-section__content, .hlFld-Abstract, .abstractSection, .NLM_abstract, section[aria-labelledby*='abstract' i]");
      if (abstractEl) {
        abstract = (abstractEl.innerText || abstractEl.textContent || "").replace(/^abstract\s*[:：]?\s*/i, "").trim();
      }
    }

    // Journal Venue name (prioritize genuine journal/venue metadata before publisher umbrella names)
    let journal = getMeta([
      "citation_journal_title", "citation_conference_title", "prism.publicationName",
      "bepress_citation_journal_title", "eprints.publication", "journal_title",
      "container-title", "rft.jtitle", "rft.stitle", "dc.source", "DC.Source"
    ]) || normalizeJsonLdText(jsonLdArticle?.isPartOf) || extractProfileSelectorValues(siteProfile, "journal")[0] || "";
    if (!journal) {
      journal = getMeta([
        "citation_publisher", "dc.publisher", "article:publisher", "og:site_name"
      ]) || normalizeJsonLdText(jsonLdArticle?.publisher) || inferJournalFromHost();
    }

    // Authors list
    let authors = [];
    const authorEls = document.querySelectorAll('meta[name="citation_author"], meta[name="dc.creator"], meta[name="DC.Creator"], meta[name="article:author"], meta[property="article:author"], meta[name="bepress_citation_author"], meta[name="author"]');
    authorEls.forEach(el => {
      const cleaned = cleanAuthorName(el.content);
      if (cleaned) authors.push(cleaned);
    });

    if (authors.length === 0) {
      const authorsMeta = getMeta(["citation_authors", "dc.creator", "DC.Creator", "bepress_citation_author", "eprints.creators_name", "rft.au"]);
      if (authorsMeta) {
        authors = authorsMeta.split(/[,;]/).map(cleanAuthorName).filter(Boolean);
      }
    }
    if (authors.length === 0 && jsonLdArticle?.author) {
      const jsonAuthors = Array.isArray(jsonLdArticle.author) ? jsonLdArticle.author : [jsonLdArticle.author];
      authors = jsonAuthors.map(normalizeJsonLdText).map(cleanAuthorName).filter(Boolean);
    }
    if (authors.length === 0) {
      const profileAuthors = extractProfileSelectorValues(siteProfile, "author")
        .flatMap(val => val.split(/[;，、]/))
        .map(cleanAuthorName)
        .filter(Boolean);
      if (profileAuthors.length > 0) {
        authors = profileAuthors;
      } else {
        const domAuthorEls = querySelectorAllSafe([
          "a[data-test='author-name']",
          ".c-article-author-list__item a",
          "[itemprop='author'] [itemprop='name']",
          "a[rel='author']",
          ".author-group .text",
          ".authors-info .authors-container span a"
        ]).slice(0, 24);
        authors = Array.from(new Set(domAuthorEls.map(el => cleanAuthorName(el.textContent)).filter(Boolean)));
      }
    }

    // Year
    let year = null;
    const dateStr = getMeta([
      "citation_publication_date", "citation_date", "prism.coverDate", "dc.date",
      "article:published_time", "date", "bepress_citation_publication_date",
      "eprints.date", "DC.Date", "dc.Date", "prism.publicationDate", "epubdate", "pubdate",
      "citation_online_date"
    ]) || normalizeJsonLdText(jsonLdArticle?.datePublished) ||
      document.querySelector("article header time[datetime], .article-header time[datetime], time[itemprop='datePublished']")?.getAttribute("datetime") || "";
    if (dateStr) {
      const yrMatch = dateStr.match(/\b(19\d{2}|20\d{2})\b/);
      if (yrMatch) year = parseInt(yrMatch[1], 10);
    }

    return {
      doi: doi || "",
      title: title || "",
      abstract: abstract || "",
      journal: journal || "",
      authors: authors,
      year: year,
      pdfUrl: sniffLocalPdfUrl() || "",
      impactFactor: "N/A",
      jcrQuartile: "N/A",
      casPartition: "N/A",
      citeScore: "N/A",
      oaStatus: "Unknown",
      isEstimated: false,
      metricsSource: "unconfigured",
      source: "页面元数据",
      cachedAt: null,
      ccfRank: "",
      isCssci: false,
      isPku: false,
      sciWarn: ""
    };
  }

  // Deduce the original HTML landing page from redirect cache, DOI, or specific host rules
  function deduceLandingPage(rawUrl, doi, title, cachedLandingUrl) {
    // Rule 1: Check direct cache lookup first
    if (cachedLandingUrl) {
      return cachedLandingUrl;
    }

    // Rule 2: If DOI is valid, return doi.org URL
    if (doi && doi.trim().length > 0) {
      return window.PaperPilotCore.metadata.doiUrl(doi);
    }

    let host = window.location.hostname.toLowerCase();
    let url = rawUrl;
    try {
      url = cleanProxyUrl(rawUrl);
      host = new URL(url).hostname.toLowerCase();
    } catch (e) {}
    const href = url.toLowerCase();

    // Rule 3: arXiv PDF back-resolve
    if (host.includes("arxiv.org") && href.includes("/pdf/")) {
      const match = url.match(/\/pdf\/([^\s?#]+)/);
      if (match) {
        let id = match[1];
        if (id.endsWith(".pdf")) {
          id = id.slice(0, -4);
        }
        return `https://arxiv.org/abs/${id}`;
      }
    }

    // Rule 4: bioRxiv/medRxiv and preprint PDF back-resolve
    if ((host.includes("biorxiv.org") || host.includes("medrxiv.org")) && href.includes(".full.pdf")) {
      return url.replace(".full.pdf", "");
    }
    if ((host.includes("researchsquare.com") || host.includes("preprints.org")) && isLikelyPdfUrl(url)) {
      return doi ? window.PaperPilotCore.metadata.doiUrl(doi) : url.replace(/\/pdf([?#].*)?$/i, "$1");
    }

    // Rule 5: Springer Link / Elsevier / IEEE PDF URL signature back-resolve
    // Springer Link
    if (host.includes("springer.com") && href.includes("/content/pdf/")) {
      const match = url.match(/\/content\/pdf\/(10\.\d{4,9}\/[^\s?#]+)\.pdf/i);
      if (match) {
        return `https://link.springer.com/article/${match[1]}`;
      }
    }

    // Elsevier (ScienceDirect)
    if ((host.includes("elsevier.com") || host.includes("sciencedirect.com")) && (href.includes("/reader/sd/pii/") || href.includes("/science/article/pii/"))) {
      const pii = getScienceDirectPii(url);
      if (pii) {
        return `https://www.sciencedirect.com/science/article/pii/${pii}`;
      }
    }

    // Nature Portfolio PDF pages generally keep the article id in /articles/.
    if (host.includes("nature.com") && href.includes(".pdf")) {
      return url.replace(/\.pdf([?#].*)?$/i, "$1");
    }

    // Wiley exposes both /doi/pdf/ and /doi/pdfdirect/ routes.
    if (host.includes("wiley.com") && (href.includes("/doi/pdf/") || href.includes("/doi/pdfdirect/") || href.includes("/doi/epdf/"))) {
      return url
        .replace(/\/doi\/pdfdirect\//i, "/doi/full/")
        .replace(/\/doi\/pdf\//i, "/doi/full/")
        .replace(/\/doi\/epdf\//i, "/doi/full/")
        .replace(/\.pdf([?#].*)?$/i, "$1");
    }

    // PubMed Central PDF paths are nested below the stable article id.
    if (host.includes("ncbi.nlm.nih.gov") && href.includes("/articles/") && href.includes("/pdf/")) {
      return url.replace(/\/pdf\/.*$/i, "/");
    }

    // MDPI PDFs can be converted back to the article page by dropping /pdf and .pdf suffix.
    if (host.includes("mdpi.com") && href.includes("/pdf")) {
      return url
        .replace(/\/pdf([?#].*)?$/i, "$1")
        .replace(/\.pdf([?#].*)?$/i, "$1");
    }

    // PLOS printable article file route.
    if (host.includes("plos.org") && href.includes("/article/file")) {
      const current = new URL(url);
      const id = current.searchParams.get("id");
      if (id) return `${current.origin}/article?id=${encodeURIComponent(id)}`;
    }

    // IEEE Xplore
    if (host.includes("ieee.org") && href.includes("/stamp/stamp.jsp")) {
      const match = url.match(/[?&]arnumber=(\d+)/i);
      if (match) {
        return `https://ieeexplore.ieee.org/document/${match[1]}`;
      }
    }

    // ACS / RSC / Wiley / Taylor / SAGE often expose PDF paths that keep the DOI suffix.
    if (href.includes("/doi/pdf/") || href.includes("/doi/epdf/") || href.includes("/doi/full/") || href.includes("/doi/abs/")) {
      return url
        .replace(/\/doi\/pdf\//i, "/doi/")
        .replace(/\/doi\/epdf\//i, "/doi/")
        .replace(/\/doi\/full\//i, "/doi/")
        .replace(/\/doi\/abs\//i, "/doi/")
        .replace(/\.pdf([?#].*)?$/i, "$1");
    }

    // PNAS / Science / BMJ style PDF endpoints often map back to the same path without .full.pdf/.pdf.
    if (href.includes(".full.pdf")) {
      return url.replace(/\.full\.pdf([?#].*)?$/i, "$1");
    }
    if (href.endsWith(".pdf") || href.includes(".pdf?")) {
      return url.replace(/\.pdf([?#].*)?$/i, "$1");
    }

    // Rule 6: Embedded DOI in URL path
    const urlDoi = extractDoiFromCandidates([url]);
    if (urlDoi) {
      return window.PaperPilotCore.metadata.doiUrl(urlDoi);
    }

    // Rule 7: Title Search fallback
    if (title && title.trim().length > 0) {
      return `https://scholar.google.com/scholar?q=${encodeURIComponent(title.trim())}`;
    }

    return null;
  }

  // Inject beautiful Glassmorphic Float Panel
  function injectMetacard(preservedAnalysis = null) {
    const renderGeneration = ++cardRenderGeneration;
    const pageGeneration = initGeneration;
    getPublicSettings([
      "enable_ni",
      "enable_metacard",
      "enable_metrics_display",
      "enable_metrics_auto_detect",
      "enable_journal_copy_doi_btn",
      "enable_journal_citation_tools",
      "enable_journal_copy_gbt_btn",
      "enable_journal_copy_bib_btn",
      "enable_journal_open_landing_btn",
      "pdf_landing_cache",
      "enable_pdf_download_btn",
      "enable_ai_summary_btn",
      "ai_preset",
      "enable_ccf_badge",
      "enable_core_badge",
      "enable_warn_badge",
      "enable_if_badge",
      "enable_cas_badge",
      "enable_jcr_badge",
      "enable_cite_badge",
      "enable_pdf_badge",
      "enable_page_diagnostics",
      "metacard_pinned"
    ], (config) => {
      if (renderGeneration !== cardRenderGeneration || pageGeneration !== initGeneration || !paperMeta) return;
      if (config.enable_metacard === false) {
        disposeAnalysis?.();
        disposeAnalysis = null;
        pendingAnalysis = null;
        console.log("PaperPilot Pro: Metacard is disabled in settings. Skipping injection.");
        return;
      }
      if (document.getElementById("pp-journal-metacard")) return;

      cardEl = document.createElement("div");
      cardEl.id = "pp-journal-metacard";
      cardEl.className = "pp-jc-floating-card";
      cardEl.setAttribute("data-pp-theme", currentTheme);
      cardEl.dataset.aiPreset = config.ai_preset || "tldr";
      if (config.metacard_pinned === true) {
        cardEl.classList.add("pp-jc-pinned");
      }

      // Set minimized layout
      const isNi = config.enable_ni !== false && checkNatureIndexMatch(paperMeta.journal);

      const enable_metrics_display = config.enable_metrics_display !== false;
      const enable_pdf_download_btn = config.enable_pdf_download_btn !== false;
      const enable_ai_summary_btn = config.enable_ai_summary_btn !== false;


      // Deduce original landing page URL
      const currentUrl = window.location.href;
      const cachedLandingUrl = config.pdf_landing_cache ? config.pdf_landing_cache[currentUrl] : null;
      const resolvedLandingUrl = deduceLandingPage(currentUrl, paperMeta.doi, paperMeta.title, cachedLandingUrl);

      const showLandingBtn = resolvedLandingUrl && !isSameUrl(resolvedLandingUrl, currentUrl);
      const pdfDiagnostics = getPdfCandidateDiagnostics();
      const display = {
        journal: escapeHtml(paperMeta.journal || "学术期刊"),
        year: escapeHtml(paperMeta.year ? `${paperMeta.year} 年` : "年份未标注"),
        title: escapeHtml(paperMeta.title || ""),
        doi: escapeHtml(paperMeta.doi || "暂无 DOI"),
        impactFactor: escapeHtml(paperMeta.impactFactor || "N/A"),
        casPartition: escapeHtml(paperMeta.casPartition || "N/A"),
        jcrQuartile: escapeHtml(paperMeta.jcrQuartile || "N/A"),
        citeScore: escapeHtml(paperMeta.citeScore || "N/A"),
        dataSource: escapeHtml(paperMeta.metricsSource || paperMeta.source || "未配置数据源"),
        ccfRank: escapeHtml(paperMeta.ccfRank || ""),
        sciWarn: escapeHtml(paperMeta.sciWarn || ""),
        pdfFirstUrlAttr: escapeAttr(pdfDiagnostics.firstUrl || ""),
        pdfFirstSource: escapeHtml(pdfDiagnostics.firstSource || "无"),
        pdfProfileId: escapeHtml(pdfDiagnostics.profileId || "unknown")
      };

      // Build float metacard DOM content
      cardEl.innerHTML = `
        <!-- Drag handle header -->
        <div class="pp-jc-card-header" id="pp-jc-card-hdr">
          <div class="pp-jc-card-header-main">
            <div class="pp-jc-card-logo">PP</div>
            <div class="pp-jc-card-brand-info">
              <div class="pp-jc-card-title">PaperPilot <span class="pp-jc-accent-text">Pro</span></div>
              <div class="pp-jc-card-subtitle">${display.journal}</div>
            </div>
          </div>
          <div class="pp-jc-card-header-actions">
            <button type="button" class="pp-jc-hdr-btn ${config.metacard_pinned === true ? 'pp-jc-active' : ''}" id="pp-jc-btn-pin" title="${config.metacard_pinned === true ? '取消固定侧边栏' : '固定侧边栏'}">
              ${config.metacard_pinned === true ? getIcon("pin_off", "⊘") : getIcon("pin", "⌖")}
            </button>
            <button type="button" class="pp-jc-hdr-btn" id="pp-jc-btn-min" title="最小化面板">${getIcon("minimize", "−")}</button>
            <button type="button" class="pp-jc-hdr-btn" id="pp-jc-btn-help" title="帮助与快捷键">?</button>
          </div>
        </div>

        <!-- Minimized representation inside round bubble -->
        <div class="pp-jc-minimized-pill" id="pp-jc-min-pill" title="点击展开 PaperPilot Pro">
          <div class="pp-jc-ripple-ring"></div>
          <div class="pp-jc-minimized-logo">${window.PP_ICONS.ai_sparkles}</div>
          <span class="pp-jc-minimized-tooltip">展开 PaperPilot</span>
        </div>

        <!-- Card Core Body -->
        <div class="pp-jc-card-content">
          <!-- Hero section -->
          <div class="pp-jc-hero-area">
            <div class="pp-jc-hero-journal-row">
              <span class="pp-jc-journal-badge ${isNi ? 'pp-ni-badge' : ''}">
                ${isNi ? "Nature Index 顶刊" : display.journal}
              </span>
              <span class="pp-jc-year-tag">${display.year}</span>
            </div>
            <div class="pp-jc-hero-title-box" id="pp-jc-title-box" title="点击复制完整文献标题">
              <h2 class="pp-jc-paper-title">${display.title}</h2>
            </div>
          </div>

          ${config.enable_pdf_badge !== false ? `
          <!-- Status Banner -->
          <div class="pp-jc-status-banner ${paperMeta.pdfUrl ? 'pp-status-ok' : 'pp-status-warn'}">
            <span class="pp-status-dot"></span>
            <span>${paperMeta.pdfUrl ? '检测到 PDF 候选 · 下载时自动校验' : '暂无 PDF 地址 · 可打开文献或复制引用'}</span>
          </div>
          ` : ''}
          ${config.enable_page_diagnostics ? '<div class="pp-jc-pdf-diag" id="pp-jc-pdf-diag"></div>' : ''}

          <!-- Metadata DOI Field -->
          <div class="pp-jc-meta-field">
            <div class="pp-jc-meta-hdr">
              <span class="pp-jc-meta-lbl">DOI 标识码</span>
              <span class="pp-jc-in-place-badge" id="pp-jc-doi-badge">✓ 已复制 DOI</span>
            </div>
            <div class="pp-jc-meta-val-box" id="pp-jc-doi-val-box">
              <span class="pp-jc-meta-val" title="${display.doi}">${display.doi}</span>
              ${(paperMeta.doi && config.enable_journal_copy_doi_btn !== false) ? `
                <button type="button" class="pp-jc-meta-copy-btn" id="pp-jc-btn-copy-doi" title="一键复制 DOI 标识符">
                  ${window.PP_ICONS.copy} DOI
                </button>
              ` : ''}
            </div>
          </div>

          <!-- Academic Citation Field (Moved out of DOI box) -->
          ${(paperMeta.title && config.enable_journal_citation_tools !== false && (config.enable_journal_copy_gbt_btn !== false || config.enable_journal_copy_bib_btn !== false)) ? `
          <div class="pp-jc-citation-field">
            <div class="pp-jc-citation-hdr">
              <span class="pp-jc-meta-lbl">学术引用格式</span>
              <span class="pp-jc-in-place-badge" id="pp-jc-cite-badge">✓ 已复制引用</span>
            </div>
            <div class="pp-jc-citation-actions">
              ${(config.enable_journal_copy_gbt_btn !== false) ? `
                <button type="button" class="pp-jc-cite-btn pp-jc-cite-btn-gb" id="pp-jc-btn-copy-gb" title="一键复制 GB/T 7714-2015 国标引用">
                  ${window.PP_ICONS.cite || window.PP_ICONS.copy} GB/T 7714
                </button>
              ` : ''}
              ${(config.enable_journal_copy_bib_btn !== false) ? `
                <button type="button" class="pp-jc-cite-btn pp-jc-cite-btn-bib" id="pp-jc-btn-copy-bib" title="一键复制 BibTeX 引用格式">
                  ${window.PP_ICONS.cite || window.PP_ICONS.copy} BibTeX
                </button>
              ` : ''}
            </div>
          </div>
          ` : ''}

          <!-- Metrics Drawer -->
          ${(enable_metrics_display && (
            config.enable_if_badge !== false ||
            config.enable_cas_badge !== false ||
            config.enable_jcr_badge !== false ||
            config.enable_cite_badge !== false ||
            (paperMeta.ccfRank && config.enable_ccf_badge !== false) ||
            ((paperMeta.isCssci || paperMeta.isPku) && config.enable_core_badge !== false) ||
            (paperMeta.sciWarn && config.enable_warn_badge !== false)
          )) ? `
          <div class="pp-jc-drawer">
            <div class="pp-jc-drawer-title" id="pp-jc-drawer-hdr">
              <span>📊 期刊分区与学术指标</span>
              <span id="pp-jc-drawer-arrow">▲</span>
            </div>
            <div class="pp-jc-drawer-body" id="pp-jc-drawer-body">
              ${(config.enable_if_badge !== false) ? `
              <div class="pp-jc-metric-row">
                <span class="pp-jc-metric-lbl">最新影响因子 (IF)</span>
                <span class="pp-jc-metric-val pp-val-if">${display.impactFactor}</span>
              </div>
              ` : ''}

              ${(config.enable_cas_badge !== false) ? `
              <div class="pp-jc-metric-row">
                <span class="pp-jc-metric-lbl">中科院分区</span>
                <span class="pp-jc-metric-val pp-val-cas">${display.casPartition}</span>
              </div>
              ` : ''}

              ${(config.enable_jcr_badge !== false) ? `
              <div class="pp-jc-metric-row">
                <span class="pp-jc-metric-lbl">JCR 分区</span>
                <span class="pp-jc-metric-val">${display.jcrQuartile}</span>
              </div>
              ` : ''}

              ${(config.enable_cite_badge !== false) ? `
              <div class="pp-jc-metric-row">
                <span class="pp-jc-metric-lbl">CiteScore</span>
                <span class="pp-jc-metric-val">${display.citeScore}</span>
              </div>
              ` : ''}

              <div class="pp-jc-metric-row">
                <span class="pp-jc-metric-lbl">数据来源</span>
                <span class="pp-jc-metric-val">${display.dataSource}</span>
              </div>

              ${(paperMeta.ccfRank && config.enable_ccf_badge !== false) ? `
              <div class="pp-jc-metric-row">
                <span class="pp-jc-metric-lbl">CCF 等级</span>
                <span class="pp-jc-metric-val pp-jc-metric-ccf">${display.ccfRank}</span>
              </div>
              ` : ''}

              ${((paperMeta.isCssci || paperMeta.isPku) && config.enable_core_badge !== false) ? `
              <div class="pp-jc-metric-row">
                <span class="pp-jc-metric-lbl">国内核心收录</span>
                <span class="pp-jc-metric-val pp-jc-metric-core">
                  ${[paperMeta.isCssci ? "南大核心" : "", paperMeta.isPku ? "北大核心" : ""].filter(Boolean).join(" / ")}
                </span>
              </div>
              ` : ''}

              ${(paperMeta.sciWarn && config.enable_warn_badge !== false) ? `
              <div class="pp-jc-metric-row pp-jc-warn-row">
                <span class="pp-jc-metric-lbl" style="color: #ef4444; font-weight: bold;">中科院预警</span>
                <span class="pp-jc-metric-val pp-jc-metric-warn">${display.sciWarn}</span>
              </div>
              ` : ''}
            </div>
          </div>
          ` : ''}

          <!-- Primary Actions -->
          <div class="pp-jc-actions-grid">
            ${(showLandingBtn && config.enable_journal_open_landing_btn !== false) ? `
              <button type="button" class="pp-jc-action-btn pp-jc-btn-web" id="pp-jc-btn-open-landing">
                ${window.PP_ICONS.webpage} 打开论文网页端
              </button>
            ` : ''}

            ${(paperMeta.pdfUrl && enable_pdf_download_btn) ? `
              <button type="button" class="pp-jc-action-btn pp-jc-btn-download" id="pp-jc-btn-download">
                ${window.PP_ICONS.download} 一键下载 PDF 全文
              </button>
            ` : ''}

            ${enable_ai_summary_btn ? `
            <div class="pp-jc-ai-section">
              <div class="pp-jc-ai-chips-hdr">
                <span class="pp-jc-ai-chips-title">${window.PP_ICONS.ai_sparkles || '✨'} 学术分析视角</span>
              </div>
              <p class="pp-jc-ai-scope">仅依据标题与摘要，区分论文陈述与待验证推断。点击生成后发送至已配置的 AI 服务。</p>
              <div class="pp-jc-ai-chips" id="pp-jc-ai-chips" role="group" aria-label="学术分析视角">
                <button type="button" class="pp-jc-ai-chip active" data-preset="tldr" title="3行精简要点与结论速览">⚡ 极速速读</button>
                <button type="button" class="pp-jc-ai-chip" data-preset="novelty" title="深入剖析核心创新点与突破">💡 创新贡献</button>
                <button type="button" class="pp-jc-ai-chip" data-preset="methodology" title="拆解技术路线与算法框架">🔬 技术路线</button>
                <button type="button" class="pp-jc-ai-chip" data-preset="limitations" title="审视假设限制与潜在局限性">⚠️ 局限批判</button>
                <button type="button" class="pp-jc-ai-chip" data-preset="glossary" title="提取核心术语并提供解析">🌐 术语精讲</button>
                <button type="button" class="pp-jc-ai-chip" data-preset="custom" title="使用扩展设置中的自定义提示词">✎ 自定义</button>
              </div>
              <button type="button" class="pp-jc-action-btn pp-jc-btn-ai" id="pp-jc-btn-ai-sum">
                ${window.PP_ICONS.ai_sparkles} <span id="pp-jc-ai-btn-label">AI 流式智能速读 (TL;DR)</span>
              </button>
              <button type="button" class="pp-jc-ai-stop" id="pp-jc-ai-stop" hidden>停止生成</button>
              <p class="pp-jc-ai-status" id="pp-jc-ai-status" role="status" aria-live="polite"></p>
              <div class="pp-jc-ai-summary-box" id="pp-jc-ai-box"></div>
            </div>
            ` : ''}
          </div>
        </div>
      `;

      document.body.appendChild(cardEl);
      if (config.enable_page_diagnostics) updatePdfDiagnostics(lastPdfDownloadStatus);
      pendingAnalysis = null;
      if (preservedAnalysis && config.enable_ai_summary_btn !== false) {
        cardEl.querySelector(".pp-jc-ai-section")?.replaceWith(preservedAnalysis);
      } else if (preservedAnalysis) {
        disposeAnalysis?.();
        disposeAnalysis = null;
      }

      // Make Card Draggable
      const header = cardEl.querySelector("#pp-jc-card-hdr");
      disposeDrag = makeCardDraggable(cardEl, header);

      // Hook events
      bindMetacardEvents(resolvedLandingUrl);
    });
  }

  // Bind interactive actions in Metacard float dashboard
  function bindMetacardEvents(resolvedLandingUrl) {
    const boundCard = cardEl;
    const cardMeta = {...paperMeta, authors:[...(paperMeta.authors || [])], pageUrl:window.location.href};
    const pinBtn = boundCard.querySelector("#pp-jc-btn-pin");
    const minBtn = boundCard.querySelector("#pp-jc-btn-min");
    const pill = boundCard.querySelector("#pp-jc-min-pill");
    const drawerHdr = boundCard.querySelector("#pp-jc-drawer-hdr");
    const copyDoiBtn = boundCard.querySelector("#pp-jc-btn-copy-doi");
    const downloadBtn = boundCard.querySelector("#pp-jc-btn-download");
    const aiBtn = boundCard.querySelector("#pp-jc-btn-ai-sum");
    const helpBtn = boundCard.querySelector("#pp-jc-btn-help");
    const openLandingBtn = boundCard.querySelector("#pp-jc-btn-open-landing");
    const titleBox = boundCard.querySelector("#pp-jc-title-box");

    if (titleBox && cardMeta.title) {
      titleBox.onclick = () => {
        robustCopyToClipboard(cardMeta.title).then(() => {
          showToast("已将完整论文标题复制到剪贴板！");
        }).catch(() => showToast("复制失败，请手动选择复制"));
      };
    }

    const setPinnedState = (pinned) => {
      ["top", "left", "right", "max-height"].forEach(property => boundCard.style.removeProperty(property));
      boundCard.classList.toggle("pp-jc-pinned", pinned);
      if (pinBtn) {
        pinBtn.classList.toggle("pp-jc-active", pinned);
        pinBtn.title = pinned ? "取消固定侧边栏" : "固定侧边栏";
        pinBtn.innerHTML = pinned ? getIcon("pin_off", "⊘") : getIcon("pin", "⌖");
      }
    };

    if (pinBtn) {
      pinBtn.onclick = (event) => {
        event.stopPropagation();
        const previous = boundCard.classList.contains("pp-jc-pinned");
        const previousStyle = boundCard.getAttribute("style");
        const pinned = !previous;
        pinBtn.disabled = true;
        setPinnedState(pinned);
        setPublicSettings({ metacard_pinned: pinned }, response => {
          pinBtn.disabled = false;
          if (!response?.success) {
            setPinnedState(previous);
            if (previousStyle === null) boundCard.removeAttribute("style");
            else boundCard.setAttribute("style", previousStyle);
            showToast("固定状态保存失败，已恢复原状态");
            return;
          }
          showToast(pinned ? "侧边栏已固定" : "侧边栏已恢复可拖动");
        });
      };
    }

    // Open landing page logic
    if (openLandingBtn && resolvedLandingUrl) {
      openLandingBtn.onclick = () => {
        window.open(resolvedLandingUrl, "_blank");
      };
    }

    // Help box
    if (helpBtn) {
      helpBtn.onclick = () => {
        showToast(["Alt+P：展开/折叠面板", downloadBtn ? "Alt+D：下载 PDF" : "", copyDoiBtn ? "Alt+C：复制 DOI" : ""].filter(Boolean).join(" · "));
      };
    }

    // Minimize logic
    if (minBtn) {
      minBtn.onclick = (e) => {
        e.stopPropagation();
        boundCard.classList.add("pp-jc-minimized");
      };
    }

    // Keyboard Shortcuts Handler (Alt+P, Alt+D, Alt+C)
    const onGlobalKeydown = (e) => {
      if (e.target?.closest?.("input, textarea, select, [contenteditable='true']")) return;
      if (e.altKey && !e.ctrlKey && !e.metaKey && boundCard?.isConnected) {
        const key = e.key.toLowerCase();
        if (key === 'p') {
          e.preventDefault();
          boundCard.classList.toggle("pp-jc-minimized");
          showToast(boundCard.classList.contains("pp-jc-minimized") ? "已折叠面板 (Alt+P)" : "已展开面板 (Alt+P)");
        } else if (key === 'd') {
          e.preventDefault();
          if (downloadBtn) downloadBtn.click();
          else showToast(cardMeta.pdfUrl ? "PDF 下载按钮已关闭，可在设置中开启" : "当前页面未检测到可直接下载的 PDF");
        } else if (key === 'c') {
          e.preventDefault();
          if (copyDoiBtn) copyDoiBtn.click();
          else showToast("DOI 复制功能未开启或没有可用 DOI");
        }
      }
    };
    window.removeEventListener("keydown", globalThis.__PAPERPILOT_METACARD_KEYBOARD__);
    globalThis.__PAPERPILOT_METACARD_KEYBOARD__ = onGlobalKeydown;
    window.addEventListener("keydown", onGlobalKeydown);

    if (pill) {
      pill.onclick = () => {
        boundCard.classList.remove("pp-jc-minimized");
      };
    }

    // DOI & Citation copy
    const copyGbBtn = boundCard.querySelector("#pp-jc-btn-copy-gb");
    const copyBibBtn = boundCard.querySelector("#pp-jc-btn-copy-bib");

    if (copyDoiBtn) {
      copyDoiBtn.onclick = () => {
        robustCopyToClipboard(cardMeta.doi).then(() => {
          showToast("✓ DOI 已成功写入剪贴板！");
          const valBox = boundCard.querySelector("#pp-jc-doi-val-box");
          const badge = boundCard.querySelector("#pp-jc-doi-badge");
          const origHTML = copyDoiBtn.innerHTML;

          if (valBox) valBox.classList.add("pp-copied-active");
          if (badge) badge.classList.add("pp-show");
          copyDoiBtn.innerHTML = `${getIcon("check", "✓")} 已复制`;
          copyDoiBtn.classList.add("pp-copied-success");

          safeSendMessage({
            action: "ADD_FOOTPRINT",
            footprint: {
              title: cardMeta.title,
              authors: cardMeta.authors,
              journal: cardMeta.journal,
              year: cardMeta.year,
              doi: cardMeta.doi,
              pdfUrl: cardMeta.pdfUrl,
              status: "copied_doi"
            }
          });

          setTimeout(() => {
            if (valBox) valBox.classList.remove("pp-copied-active");
            if (badge) badge.classList.remove("pp-show");
            copyDoiBtn.innerHTML = origHTML;
            copyDoiBtn.classList.remove("pp-copied-success");
          }, 2200);
        }).catch(() => showToast("复制失败，请手动选择复制"));
      };
    }

    if (copyGbBtn) {
      copyGbBtn.onclick = () => {
        const text = window.PaperPilotCore?.citation?.buildGbt7714Entries
          ? window.PaperPilotCore.citation.buildGbt7714Entries([cardMeta], { numbered: false })
          : `${cardMeta.authors?.join(", ") || ""}. ${cardMeta.title}[J]. ${cardMeta.journal || ""}, ${cardMeta.year || ""}.`;
        robustCopyToClipboard(text).then(() => {
          showToast("✓ GB/T 7714 国标引用已写入剪贴板！");
          const badge = boundCard.querySelector("#pp-jc-cite-badge");
          const origHTML = copyGbBtn.innerHTML;
          if (badge) {
            badge.innerText = "✓ 已复制 GB/T 7714";
            badge.classList.add("pp-show");
          }
          copyGbBtn.innerHTML = `${getIcon("check", "✓")} 已复制`;
          copyGbBtn.classList.add("pp-copied-success");

          safeSendMessage({
            action: "ADD_FOOTPRINT",
            footprint: {
              title: cardMeta.title,
              authors: cardMeta.authors,
              journal: cardMeta.journal,
              year: cardMeta.year,
              doi: cardMeta.doi,
              pdfUrl: cardMeta.pdfUrl,
              status: "copied_citation"
            }
          });

          setTimeout(() => {
            if (badge) badge.classList.remove("pp-show");
            copyGbBtn.innerHTML = origHTML;
            copyGbBtn.classList.remove("pp-copied-success");
          }, 2200);
        }).catch(() => showToast("复制失败，请手动选择复制"));
      };
    }

    if (copyBibBtn) {
      copyBibBtn.onclick = () => {
        const text = window.PaperPilotCore?.citation?.buildBibtexEntries
          ? window.PaperPilotCore.citation.buildBibtexEntries([cardMeta])
          : `@article{paper,\n  title={${cardMeta.title}},\n  author={${(cardMeta.authors || []).join(" and ")}}\n}`;
        robustCopyToClipboard(text).then(() => {
          showToast("✓ BibTeX 引用已写入剪贴板！");
          const badge = boundCard.querySelector("#pp-jc-cite-badge");
          const origHTML = copyBibBtn.innerHTML;
          if (badge) {
            badge.innerText = "✓ 已复制 BibTeX";
            badge.classList.add("pp-show");
          }
          copyBibBtn.innerHTML = `${getIcon("check", "✓")} 已复制`;
          copyBibBtn.classList.add("pp-copied-success");

          safeSendMessage({
            action: "ADD_FOOTPRINT",
            footprint: {
              title: cardMeta.title,
              authors: cardMeta.authors,
              journal: cardMeta.journal,
              year: cardMeta.year,
              doi: cardMeta.doi,
              pdfUrl: cardMeta.pdfUrl,
              status: "copied_bibtex"
            }
          });

          setTimeout(() => {
            if (badge) badge.classList.remove("pp-show");
            copyBibBtn.innerHTML = origHTML;
            copyBibBtn.classList.remove("pp-copied-success");
          }, 2200);
        }).catch(() => showToast("复制失败，请手动选择复制"));
      };
    }

    // Toggle drawers
    if (drawerHdr) {
      drawerHdr.onclick = () => {
        const body = boundCard.querySelector("#pp-jc-drawer-body");
        const arrow = boundCard.querySelector("#pp-jc-drawer-arrow");
        if (body) {
          const isCollapsed = body.classList.toggle("pp-jc-collapsed");
          if (arrow) {
            arrow.innerText = isCollapsed ? "▼" : "▲";
          }
        }
      };
    }

    // Direct PDF downloader with auto rename
    if (downloadBtn) {
      downloadBtn.onclick = () => {
        getPublicSettings(["pdf_naming"], (config) => {
          const pattern = config.pdf_naming || "1";
          const firstAuthor = cardMeta.authors.length > 0 ? cardMeta.authors[0] : "Unknown";

          let name = `[${cardMeta.journal}] ${firstAuthor} - ${cardMeta.title}`;
          if (pattern === "2") {
            name = `[${cardMeta.year}] ${cardMeta.title}`;
          } else if (pattern === "3" && cardMeta.doi) {
            name = cardMeta.doi.replace(/\//g, "_");
          } else if (pattern === "4") {
            name = `${cardMeta.title} (${cardMeta.year})`;
          }

          // Clean characters invalid in filename
          const cleanName = name.replace(/[\/\\:*?"<>|]/g, "_").substring(0, 100) + ".pdf";

          showToast("正在请求下载并自动批量规范重命名...");
          safeSendMessage({
            action: "DOWNLOAD_PDF",
            url: cardMeta.pdfUrl,
            urls: buildDownloadUrlCandidates(),
            filename: cleanName,
            pageUrl: window.location.href
          }, (response) => {
            if (response && response.success) {
              const savedPath = response.filename ? `：${response.filename}` : "";
              const unverifiedNote = response.unverified ? "（尚未确认 PDF 文件头，若打开的是登录页请改从出版商按钮下载）" : "";
              updatePdfDiagnostics(response);
              showToast(`PDF 下载任务已创建${savedPath}${unverifiedNote}`);
              logFootprint("downloaded", cardMeta);
            } else {
              updatePdfDiagnostics(response);
              const error = formatPdfDownloadError(response);
              const fallback = response?.fallbackUrl ? "；可复制 DOI 或打开首选候选重试" : "";
              showToast(`PDF 下载失败：${error}${fallback}`);
            }
          });
        });
      };
    }

    // One active request per analysis section; late messages cannot mutate newer runs.
    if (aiBtn && !aiBtn.dataset.bound) {
      aiBtn.dataset.bound = "true";
      const section = aiBtn.closest(".pp-jc-ai-section");
      const aiBox = section.querySelector("#pp-jc-ai-box");
      const chips = section.querySelectorAll(".pp-jc-ai-chip");
      const btnLabel = section.querySelector("#pp-jc-ai-btn-label");
      const stopBtn = section.querySelector("#pp-jc-ai-stop");
      const status = section.querySelector("#pp-jc-ai-status");
      const source = { title: cardMeta.title || "", abstract: cardMeta.abstract || "" };
      const labels = {
        tldr: "极速速读", novelty: "创新贡献", methodology: "技术路线",
        limitations: "局限批判", glossary: "术语精讲", custom: "自定义"
      };
      let activePreset = labels[boundCard.dataset.aiPreset] ? boundCard.dataset.aiPreset : "tldr";
      let activePort = null;
      let idleTimer = null;
      let totalTimer = null;
      let requestId = 0;
      let lastGeneratedText = "";
      let resultPreset = "";
      let complete = false;

      function stopRequest() {
        ++requestId;
        clearTimeout(idleTimer);
        clearTimeout(totalTimer);
        const port = activePort;
        activePort = null;
        if (port) { try { port.disconnect(); } catch (_) {} }
        aiBtn.disabled = false;
        stopBtn.hidden = true;
        aiBox.setAttribute("aria-busy", "false");
        aiBox.querySelector(".pp-jc-ai-cursor")?.remove();
        btnLabel.textContent = `生成分析 · ${labels[activePreset]}`;
      }
      disposeAnalysis = stopRequest;

      function updateSelection() {
        chips.forEach(chip => {
          const selected = chip.dataset.preset === activePreset;
          chip.classList.toggle("active", selected);
          chip.setAttribute("aria-pressed", String(selected));
        });
        btnLabel.textContent = `生成分析 · ${labels[activePreset]}`;
      }
      chips.forEach(chip => {
        chip.onclick = event => {
          event.stopPropagation();
          if (activePort) {
            stopRequest();
            status.textContent = "已停止上一视角的生成，请点击生成新分析。";
          }
          activePreset = chip.dataset.preset;
          updateSelection();
        };
      });
      updateSelection();
      stopBtn.onclick = () => {
        stopRequest();
        status.textContent = "已停止生成，已接收的内容保留供查看。";
      };
      if (!source.abstract.trim()) {
        aiBtn.disabled = true;
        status.textContent = "未检测到摘要，暂不能生成可靠分析。请在包含摘要的论文页面重试。";
      }

      aiBtn.onclick = () => {
        if (!source.abstract.trim() || activePort) return;
        stopRequest();
        const id = requestId;
        resultPreset = activePreset;
        const presetName = labels[resultPreset];
        lastGeneratedText = "";
        complete = false;
        aiBtn.disabled = true;
        stopBtn.hidden = false;
        status.textContent = "正在连接 AI 服务…";
        btnLabel.textContent = "正在生成…";
        aiBox.classList.add("pp-show");
        aiBox.setAttribute("aria-busy", "true");
        aiBox.innerHTML = `
          <div class="pp-jc-ai-hdr">
            <div class="pp-jc-ai-tags">
              <span class="pp-jc-ai-badge" id="pp-jc-ai-provider-badge">正在连接</span>
              <span class="pp-jc-ai-tag">${escapeHtml(presetName)} · 标题与摘要</span>
            </div>
            <div class="pp-jc-ai-actions" style="display:flex;gap:4px;">
              <button type="button" class="pp-jc-ai-copy-btn" id="pp-jc-ai-save-note" hidden title="将本次 AI 研读分析存入文过留痕笔记">📌 存入留痕</button>
              <button type="button" class="pp-jc-ai-copy-btn" id="pp-jc-ai-copy" hidden>复制</button>
            </div>
          </div>
          <div class="pp-jc-ai-content" id="pp-jc-ai-content"><span class="pp-jc-ai-cursor">▌</span></div>`;
        const content = aiBox.querySelector("#pp-jc-ai-content");
        const badge = aiBox.querySelector("#pp-jc-ai-provider-badge");
        const copy = aiBox.querySelector("#pp-jc-ai-copy");
        const saveNote = aiBox.querySelector("#pp-jc-ai-save-note");
        copy.onclick = () => {
          const note = `### AI 学术研读 [${presetName}]${complete ? "" : "（未完成）"}\n**文献**：${source.title}\n**依据**：标题与摘要；模型推断需核验原文。\n\n${lastGeneratedText}`;
          robustCopyToClipboard(note).then(() => showToast("AI 分析已复制为 Markdown"))
            .catch(() => showToast("复制失败，请选择分析内容手动复制"));
        };
        saveNote.onclick = () => {
          const note = `### AI 学术研读 [${presetName}]${complete ? "" : "（未完成）"}\n**文献**：${source.title}\n**依据**：标题与摘要；模型推断需核验原文。\n\n${lastGeneratedText}`;
          safeSendMessage({
            action: "SAVE_FOOTPRINT_NOTES",
            doi: cardMeta.doi,
            title: cardMeta.title,
            notes: note
          }, response => {
            if (response?.success) {
              showToast("已将 AI 分析存入文过留痕笔记");
              saveNote.textContent = "已存入 ✓";
            } else {
              showToast("存入笔记失败，请手动复制");
            }
          });
        };
        const fail = message => {
          if (id !== requestId) return;
          stopRequest();
          badge.textContent = "未完成";
          if (!lastGeneratedText) content.textContent = message;
          status.textContent = message;
        };
        const resetIdle = () => {
          clearTimeout(idleTimer);
          idleTimer = setTimeout(() => fail("AI 响应超时，请检查服务后重试。"), 45000);
        };
        try {
          const port = chrome.runtime.connect({ name: "AI_STREAM" });
          activePort = port;
          resetIdle();
          totalTimer = setTimeout(() => fail("生成时间过长，已停止。可缩短提示词后重试。"), 180000);
          port.onMessage.addListener(msg => {
            if (id !== requestId || activePort !== port) return;
            resetIdle();
            if (msg.type === "start") {
              badge.textContent = `${msg.provider || "AI"} · ${msg.model || ""}`;
              status.textContent = "正在根据标题与摘要生成分析…";
            } else if (msg.type === "chunk") {
              lastGeneratedText = msg.accumulated || (lastGeneratedText + (msg.chunk || ""));
              content.textContent = lastGeneratedText;
              copy.hidden = !lastGeneratedText;
              saveNote.hidden = !lastGeneratedText;
            } else if (msg.type === "done") {
              lastGeneratedText = msg.fullText || lastGeneratedText;
              if (!lastGeneratedText.trim()) { fail("AI 未返回有效内容，请重试。"); return; }
              complete = true;
              content.textContent = lastGeneratedText;
              copy.hidden = false;
              saveNote.hidden = false;
              stopRequest();
              status.textContent = "分析完成 · 请结合原文核验方法、数据与结论。";
            } else if (msg.type === "error") {
              fail(msg.errorCode === "AI_API_KEY_MISSING"
                ? "尚未配置 API Key，请在扩展的全局配置中设置 AI 服务。"
                : msg.error || "生成失败，请检查 AI 服务配置后重试。");
            }
          });
          port.onDisconnect.addListener(() => {
            const message = chrome.runtime.lastError?.message;
            if (id === requestId && activePort === port) fail(message || "连接已中断，已保留接收内容，可重新生成。");
          });
          port.postMessage({ action: "AI_STREAM_START", ...source, preset: resultPreset });
        } catch (error) {
          fail(error.message || "无法连接 AI 服务，请重新加载扩展后重试。");
        }
      };
    }
  }

  // Draggable drag handle mechanics
  function makeCardDraggable(card, header) {
    let pos1 = 0, pos2 = 0, pos3 = 0, pos4 = 0;
    let isDragging = false;
    header.addEventListener("mousedown", dragMouseDown);
    const constrainToViewport = () => {
      if (card.classList.contains("pp-jc-pinned") || !card.style.top) return;
      const top = Math.min(parseFloat(card.style.top) || 10, Math.max(10, window.innerHeight - 60));
      const left = Math.min(parseFloat(card.style.left) || 10, Math.max(10, window.innerWidth - card.offsetWidth - 10));
      card.style.setProperty("top", `${top}px`, "important");
      card.style.setProperty("left", `${left}px`, "important");
      card.style.setProperty("max-height", `${Math.max(48, window.innerHeight - top - 10)}px`, "important");
    };
    window.addEventListener("resize", constrainToViewport, { passive: true });

    function dragMouseDown(e) {
      if (e.target.closest?.(".pp-jc-hdr-btn")) return; // Don't trigger on close/min btns
      if (card.classList.contains("pp-jc-pinned")) return;
      e.preventDefault();
      isDragging = true;
      pos3 = e.clientX;
      pos4 = e.clientY;
      document.addEventListener("mousemove", elementDrag, { passive: false });
      document.addEventListener("mouseup", closeDragElement, { passive: true });
      window.addEventListener("blur", closeDragElement, { passive: true });
    }

    function elementDrag(e) {
      if (!isDragging) return;
      e.preventDefault();
      pos1 = pos3 - e.clientX;
      pos2 = pos4 - e.clientY;
      pos3 = e.clientX;
      pos4 = e.clientY;

      const maxTop = Math.max(10, window.innerHeight - 60);
      const maxLeft = Math.max(10, window.innerWidth - (card.offsetWidth || 100));
      const targetTop = Math.max(10, Math.min(maxTop, card.offsetTop - pos2));
      const targetLeft = Math.max(10, Math.min(maxLeft, card.offsetLeft - pos1));

      card.style.setProperty("top", targetTop + "px", "important");
      card.style.setProperty("left", targetLeft + "px", "important");
      card.style.setProperty("right", "auto", "important");
      card.style.setProperty("max-height", `${Math.max(48, window.innerHeight - targetTop - 10)}px`, "important");
    }

    function closeDragElement() {
      if (!isDragging) return;
      isDragging = false;
      document.removeEventListener("mousemove", elementDrag);
      document.removeEventListener("mouseup", closeDragElement);
      window.removeEventListener("blur", closeDragElement);
    }
    return () => {
      closeDragElement();
      header.removeEventListener("mousedown", dragMouseDown);
      window.removeEventListener("resize", constrainToViewport);
    };
  }

  // Match standard Nature Index Journals list
  function checkNatureIndexMatch(journalName) {
    return window.PaperPilotCore.natureIndex.isNatureIndex(journalName);
  }

  // Logs Footprint history event to background database
  function logFootprint(status, source = paperMeta) {
    safeSendMessage({
      action: "ADD_FOOTPRINT",
      footprint: {
        title: source.title,
        authors: source.authors,
        journal: source.journal,
        year: source.year,
        doi: source.doi,
        pdfUrl: source.pdfUrl,
        pageUrl: source.pageUrl || window.location.href,
        status: status
      }
    });
  }

  function getCurrentPageDiagnostics(refresh = false) {
    if (refresh) {
      pdfUrlCandidateCache = null;
      siteProfileCache = null;
      lastPdfDownloadStatus = null;
      paperMeta = extractPageMetadata();
    }
    const meta = paperMeta || extractPageMetadata();
    const siteProfile = getCurrentSiteProfile();
    const rawCandidates = buildDownloadUrlCandidates();
    const preparedCandidates = window.PaperPilotCore?.pdf?.preparePdfCandidates
      ? window.PaperPilotCore.pdf.preparePdfCandidates(rawCandidates)
      : rawCandidates.map(candidate => typeof candidate === "string" ? { url: candidate, source: "page", score: 0 } : candidate);
    const first = preparedCandidates[0] || null;
    return {
      ok: true,
      data: {
        pageType: "journal",
        url: window.location.href,
        profileId: siteProfile?.id || "unknown",
        doi: meta.doi || "",
        title: meta.title || "",
        journal: meta.journal || "",
        pdfCandidateCount: preparedCandidates.length,
        firstPdfSource: first?.source || "",
        firstPdfUrl: first?.url || "",
        fastDownload: Boolean(first && window.PaperPilotCore?.pdf?.shouldFastDownloadCandidate?.(first)),
        lastError: lastPdfDownloadStatus?.errorCode || "",
        metricsSource: meta.metricsSource || meta.source || "未配置数据源",
        cachedAt: meta.cachedAt || null,
        stale: Boolean(meta.stale)
      },
      source: "content/journal",
      cachedAt: Date.now()
    };
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    const action = message?.action || message?.type;
    if (action === "PUBLIC_SETTINGS_CHANGED") {
      refreshMetacardForPublicSettings(message.keys);
      return false;
    }
    if (action === "PDF_DOWNLOAD_STATUS") {
      if (message.phase === "complete") showToast("PDF 下载完成");
      if (message.phase === "interrupted") showToast(`PDF 下载中断：${message.error || "请重试或检查登录状态"}`);
      return false;
    }
    if (action === "diagnostics.currentPage" || action === "pdf.candidates") {
      sendResponse(getCurrentPageDiagnostics(Boolean(message.refresh)));
      return false;
    }
    return false;
  });

  // Injected notification toast
  function showToast(message) {
    let toast = document.querySelector(".pp-jc-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.className = "pp-jc-toast";
      toast.setAttribute("data-pp-theme", currentTheme);
      toast.innerHTML = `${window.PP_ICONS.check} <span class="pp-jc-toast-msg"></span>`;
      document.body.appendChild(toast);
    } else {
      toast.setAttribute("data-pp-theme", currentTheme);
    }
    toast.querySelector(".pp-jc-toast-msg").innerText = message;

    if (toast._ppShowTimer) clearTimeout(toast._ppShowTimer);
    if (toast._ppHideTimer) clearTimeout(toast._ppHideTimer);
    toast._ppShowTimer = setTimeout(() => toast.classList.add("pp-show"), 10);
    toast._ppHideTimer = setTimeout(() => {
      toast.classList.remove("pp-show");
    }, 2800);
  }

  function getArticleIdentity() {
    const title = document.querySelector("meta[name='citation_title' i],meta[name='dc.title' i]")?.content ||
                  document.querySelector("h1, [data-test='article-title'], [data-testid='article-title'], .document-title, .wx-tit h1, .detailTitle")?.textContent ||
                  document.title || "";
    const doi = document.querySelector("meta[name='citation_doi' i],meta[name='dc.identifier' i],meta[name='prism.doi' i]")?.content || "";
    return `${window.location.href}|${doi.trim()}|${title.trim().slice(0, 160)}`;
  }

  function installPageLifecycleWatcher() {
    if (globalThis.__PAPERPILOT_JOURNAL_ROUTE_WATCHER__) return;
    globalThis.__PAPERPILOT_JOURNAL_ROUTE_WATCHER__ = true;
    let currentIdentity = getArticleIdentity();
    let timer = null;
    let observer = null;
    let pollTimer = null;
    let disposed = false;
    const bootTimers = [];

    const checkRoute = () => {
      if (disposed || document.visibilityState === "hidden") return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        const nextIdentity = getArticleIdentity();
        if (nextIdentity === currentIdentity && (paperMeta || cardEl)) return;
        currentIdentity = nextIdentity;
        pdfUrlCandidateCache = null;
        siteProfileCache = null;
        lastPdfDownloadStatus = null;
        lastPdfDiscoveryDiagnostics = null;
        paperMeta = null;
        removeMetacard();
        init();
      }, 350);
    };

    // Schedule bounded delayed checks when an SPA page has not yet mounted its article DOM at t=0.
    if (!paperMeta && !cardEl) {
      for (const delay of [450, 1400, 3200]) {
        bootTimers.push(setTimeout(() => {
          if (!disposed && !paperMeta && !cardEl && document.visibilityState !== "hidden") {
            currentIdentity = getArticleIdentity();
            init();
          }
        }, delay));
      }
    }

    // Article identity is represented by URL, title and citation metadata, so
    // watching the document head plus a low-frequency URL poll avoids a
    // permanent full-page subtree observer on mutation-heavy journal apps.
    if (document.head) {
      observer = new MutationObserver(checkRoute);
      observer.observe(document.head, {
        childList: true,
        subtree: true,
        attributes: true
      });
    }
    const startPolling = () => {
      if (!pollTimer && !disposed && document.visibilityState !== "hidden") {
        pollTimer = setInterval(checkRoute, 15000);
      }
    };
    const stopPolling = () => {
      if (pollTimer) clearInterval(pollTimer);
      pollTimer = null;
    };
    startPolling();
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") stopPolling();
      else {
        checkRoute();
        startPolling();
        if (!paperMeta && !cardEl) init();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange, { passive: true });
    window.addEventListener("popstate", checkRoute, { passive: true });
    window.addEventListener("hashchange", checkRoute, { passive: true });
    const historyRestores = [];
    ["pushState", "replaceState"].forEach(method => {
      const original = history[method];
      if (typeof original !== "function" || original.__ppJournalRoute) return;
      const wrapped = function(...args) {
        const result = original.apply(this, args);
        try { checkRoute(); } catch (_) {}
        return result;
      };
      wrapped.__ppJournalRoute = true;
      history[method] = wrapped;
      historyRestores.push(() => {
        if (history[method] === wrapped) history[method] = original;
      });
    });
    window.navigation?.addEventListener?.("navigate", checkRoute);
    window.addEventListener("pagehide", () => {
      disposed = true;
      ++initGeneration;
      removeMetacard();
      clearTimeout(timer);
      bootTimers.forEach(clearTimeout);
      stopPolling();
      observer?.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("popstate", checkRoute);
      window.removeEventListener("hashchange", checkRoute);
      historyRestores.forEach(restore => restore());
      window.navigation?.removeEventListener?.("navigate", checkRoute);
      globalThis.__PAPERPILOT_JOURNAL_ROUTE_WATCHER__ = false;
    }, { once: true });
  }

  window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    init();
    installPageLifecycleWatcher();
  });

  // Run initialization
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      init();
      installPageLifecycleWatcher();
    }, { once: true });
  } else {
    init();
    installPageLifecycleWatcher();
  }
})();
