(function () {
  var PREF_KEY = "abstraction_reader_prefs_v1";
  var LAST_KEY = "abstraction_reader_last_v1";
  var VISITED_KEY = "abstraction_reader_visited_v1";
  var DEFAULTS = {
    fontSize: 18,
    theme: "light",
    font: "sans",
    lineHeight: "1.85",
    maxWidth: "820px",
    tocHidden: false
  };

  function loadJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  var prefs = Object.assign({}, DEFAULTS, loadJson(PREF_KEY, {}));

  function clampFont(n) {
    n = parseInt(n, 10);
    if (isNaN(n)) return DEFAULTS.fontSize;
    return Math.max(14, Math.min(26, n));
  }

  function syncTocToggleUi() {
    var tocBtn = document.getElementById("toc-toggle");
    if (!tocBtn) return;
    var isVisible = window.innerWidth <= 1279
      ? document.body.classList.contains("toc-mobile-open")
      : !prefs.tocHidden;
    tocBtn.classList.toggle("active", isVisible);
    tocBtn.setAttribute("aria-pressed", isVisible ? "true" : "false");
  }

  function applyPrefs(rerenderMermaid) {
    var root = document.documentElement;
    prefs.fontSize = clampFont(prefs.fontSize);
    root.style.setProperty("--reader-font-size", prefs.fontSize + "px");
    root.style.setProperty("--reader-line-height", prefs.lineHeight);
    root.style.setProperty("--reader-max-width", prefs.maxWidth);
    root.setAttribute("data-theme", prefs.theme);
    root.setAttribute("data-font", prefs.font);
    root.setAttribute("data-toc", prefs.tocHidden ? "hidden" : "visible");

    var label = document.getElementById("font-size-label");
    if (label) label.textContent = prefs.fontSize + "px";
    var sliderVal = document.getElementById("font-size-slider-val");
    if (sliderVal) sliderVal.textContent = prefs.fontSize + "px";
    var slider = document.getElementById("font-size-slider");
    if (slider) slider.value = prefs.fontSize;

    document.querySelectorAll("[data-set-theme]").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-set-theme") === prefs.theme);
    });
    document.querySelectorAll("[data-set-font]").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-set-font") === prefs.font);
    });
    document.querySelectorAll("[data-set-lh]").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-set-lh") === String(prefs.lineHeight));
    });
    document.querySelectorAll("[data-set-width]").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-set-width") === String(prefs.maxWidth));
    });
    document.querySelectorAll("[data-set-toc]").forEach(function (btn) {
      var isHide = btn.getAttribute("data-set-toc") === "hide";
      btn.classList.toggle("active", isHide === !!prefs.tocHidden);
    });
    syncTocToggleUi();

    saveJson(PREF_KEY, prefs);
    if (rerenderMermaid) renderMermaidDiagrams();
  }

  function renderMermaidDiagrams() {
    if (!window.mermaid) return;
    var nodes = Array.prototype.slice.call(document.querySelectorAll("pre.mermaid"));
    if (!nodes.length) return;
    var mTheme = prefs.theme === "dark" ? "dark" : (prefs.theme === "sepia" ? "base" : "default");
    var vars = prefs.theme === "sepia"
      ? { background: "#efe7d5", primaryColor: "#e6d6bc", primaryTextColor: "#2e241b", primaryBorderColor: "#9a6938", lineColor: "#766857" }
      : undefined;
    nodes.forEach(function (el) {
      var src = el.getAttribute("data-mermaid-src");
      if (src !== null) {
        el.removeAttribute("data-processed");
        el.textContent = src;
      }
    });
    try {
      var cfg = { startOnLoad: false, theme: mTheme, securityLevel: "loose" };
      if (vars) cfg.themeVariables = vars;
      window.mermaid.initialize(cfg);
      var ret = window.mermaid.run({ nodes: nodes });
      if (ret && typeof ret.catch === "function") ret.catch(function () {});
    } catch (e) {}
  }

  function renderMath() {
    if (typeof window.renderMathInElement !== "function") return;
    var targets = document.querySelectorAll(".article-body, .toc");
    targets.forEach(function (el) {
      try {
        window.renderMathInElement(el, {
          delimiters: [
            { left: "$$", right: "$$", display: true },
            { left: "$", right: "$", display: false }
          ],
          macros: {
            "\\llbracket": "\\mathopen{\\lbrack\\mkern-3mu\\lbrack}",
            "\\rrbracket": "\\mathclose{\\rbrack\\mkern-3mu\\rbrack}"
          },
          throwOnError: false,
          ignoredTags: ["script", "noscript", "style", "textarea", "pre", "code"]
        });
      } catch (e) {}
    });
  }

  function setupProgressAndVisited() {
    var body = document.body;
    var slug = body.getAttribute("data-slug");
    var title = body.getAttribute("data-title");
    var volTitle = body.getAttribute("data-vol-title");

    var visited = loadJson(VISITED_KEY, {});
    if (slug) {
      visited[slug] = true;
      saveJson(VISITED_KEY, visited);
    }
    document.querySelectorAll("[data-chapter-slug]").forEach(function (el) {
      var s = el.getAttribute("data-chapter-slug");
      if (visited[s]) el.classList.add("visited");
    });

    if (body.getAttribute("data-page") === "home") {
      var last = loadJson(LAST_KEY, null);
      var banner = document.getElementById("resume-banner");
      if (last && last.slug && banner) {
        var nameEl = document.getElementById("resume-chapter-title");
        var metaEl = document.getElementById("resume-chapter-meta");
        var linkEl = document.getElementById("resume-link");
        if (nameEl) nameEl.textContent = last.title || last.slug;
        if (metaEl) metaEl.textContent = (last.volTitle || "") + (last.pct ? (" · 已读 " + last.pct + "%") : "");
        if (linkEl) linkEl.setAttribute("href", last.slug + "#resume");
        banner.classList.add("visible");
      }
      return;
    }

    // Restore scroll if coming from resume link
    var lastSaved = loadJson(LAST_KEY, null);
    if (window.location.hash === "#resume" && lastSaved && lastSaved.slug === slug && lastSaved.scrollY > 0) {
      setTimeout(function () { window.scrollTo(0, lastSaved.scrollY); }, 120);
    }

    var bar = document.getElementById("progress-bar");
    var saveTimer = null;
    function updateProgress() {
      var doc = document.documentElement;
      var max = Math.max(1, doc.scrollHeight - window.innerHeight);
      var y = window.scrollY || doc.scrollTop || 0;
      var pct = Math.min(100, Math.max(0, Math.round((y / max) * 100)));
      if (bar) bar.style.width = pct + "%";
      clearTimeout(saveTimer);
      saveTimer = setTimeout(function () {
        saveJson(LAST_KEY, { slug: slug, title: title, volTitle: volTitle, scrollY: y, pct: pct });
      }, 250);
    }
    window.addEventListener("scroll", updateProgress, { passive: true });
    updateProgress();
  }

  function setupTocSpy() {
    var tocLinks = Array.prototype.slice.call(document.querySelectorAll(".toc a[href^='#']"));
    if (!tocLinks.length) return;
    var headings = tocLinks.map(function (a) {
      return document.getElementById(a.getAttribute("href").slice(1));
    }).filter(Boolean);
    if (!headings.length) return;

    function onScroll() {
      var pos = window.scrollY + 95;
      var activeId = headings[0].id;
      for (var i = 0; i < headings.length; i++) {
        if (headings[i].offsetTop <= pos) activeId = headings[i].id;
        else break;
      }
      tocLinks.forEach(function (a) {
        a.classList.toggle("active", a.getAttribute("href") === "#" + activeId);
      });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  function setupLightbox() {
    var lb = document.getElementById("lightbox");
    var lbImg = document.getElementById("lightbox-img");
    var lbCap = document.getElementById("lightbox-caption");
    if (!lb || !lbImg) return;
    document.querySelectorAll(".book-figure img").forEach(function (img) {
      img.addEventListener("click", function () {
        lbImg.src = img.src;
        lbImg.alt = img.alt || "";
        if (lbCap) lbCap.textContent = img.alt || "";
        lb.classList.add("open");
      });
    });
    lb.addEventListener("click", function () { lb.classList.remove("open"); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") lb.classList.remove("open");
    });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function highlightMatch(text, q) {
    var esc = escapeHtml(text);
    if (!q) return esc;
    var safeQ = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return esc.replace(new RegExp("(" + safeQ + ")", "gi"), "<mark>$1</mark>");
  }

  function setupSearch() {
    var backdrop = document.getElementById("search-backdrop");
    var input = document.getElementById("search-input");
    var resultsEl = document.getElementById("search-results");
    var openBtns = document.querySelectorAll("[data-open-search]");
    if (!backdrop || !input || !resultsEl) return;

    var typeMap = { c: "章节", s: "小节", p: "人物", t: "术语" };
    function openSearch() {
      backdrop.classList.add("open");
      setTimeout(function () { input.focus(); input.select(); }, 30);
      runSearch(input.value);
    }
    function closeSearch() { backdrop.classList.remove("open"); }

    function runSearch(raw) {
      var q = (raw || "").trim();
      var idx = window.__BOOK_SEARCH_INDEX__;
      if (!idx || !idx.items) {
        resultsEl.innerHTML = '<div class="search-empty">索引加载中…</div>';
        return;
      }
      if (!q) {
        var starters = idx.items.filter(function (it) { return it[0] === "c"; }).slice(0, 12);
        resultsEl.innerHTML = starters.map(function (it) {
          var href = it[3] + (it[4] ? "#" + it[4] : "");
          return '<a class="search-item" href="' + escapeHtml(href) + '"><div><div class="search-item-main">' + escapeHtml(it[1]) + '</div><div class="search-item-sub">' + escapeHtml(it[2]) + '</div></div><span class="search-tag">' + (typeMap[it[0]] || "") + '</span></a>';
        }).join("");
        return;
      }
      var ql = q.toLowerCase();
      var hits = [];
      for (var i = 0; i < idx.items.length; i++) {
        var it = idx.items[i];
        var hay1 = (it[1] || "").toLowerCase();
        var hay2 = (it[2] || "").toLowerCase();
        if (hay1.indexOf(ql) !== -1 || hay2.indexOf(ql) !== -1) {
          var score = hay1 === ql ? 0 : (hay1.indexOf(ql) === 0 ? 1 : (hay1.indexOf(ql) !== -1 ? 2 : 3));
          hits.push({ score: score, it: it });
        }
      }
      hits.sort(function (a, b) {
        if (a.score !== b.score) return a.score - b.score;
        var order = { c: 0, s: 1, t: 2, p: 3 };
        return (order[a.it[0]] || 9) - (order[b.it[0]] || 9);
      });
      hits = hits.slice(0, 50);
      if (!hits.length) {
        resultsEl.innerHTML = '<div class="search-empty">未找到匹配项：“' + escapeHtml(q) + '”</div>';
        return;
      }
      resultsEl.innerHTML = hits.map(function (h) {
        var it = h.it;
        var href = it[3] + (it[4] ? "#" + it[4] : "");
        return '<a class="search-item" href="' + escapeHtml(href) + '"><div><div class="search-item-main">' + highlightMatch(it[1], q) + '</div><div class="search-item-sub">' + highlightMatch(it[2], q) + '</div></div><span class="search-tag">' + (typeMap[it[0]] || "") + '</span></a>';
      }).join("");
    }

    openBtns.forEach(function (b) { b.addEventListener("click", openSearch); });
    backdrop.addEventListener("click", function (e) { if (e.target === backdrop) closeSearch(); });
    input.addEventListener("input", function () { runSearch(input.value); });
    document.addEventListener("keydown", function (e) {
      var tag = (document.activeElement && document.activeElement.tagName) || "";
      var typing = tag === "INPUT" || tag === "TEXTAREA";
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openSearch();
      } else if (e.key === "/" && !typing) {
        e.preventDefault();
        openSearch();
      } else if (e.key === "Escape" && backdrop.classList.contains("open")) {
        closeSearch();
      }
    });
  }

  function setupControls() {
    var decBtn = document.getElementById("font-dec");
    var incBtn = document.getElementById("font-inc");
    var slider = document.getElementById("font-size-slider");
    var resetBtn = document.getElementById("font-reset");
    var settingsBtn = document.getElementById("settings-toggle");
    var settingsPanel = document.getElementById("settings-panel");
    var sidebarBtn = document.getElementById("sidebar-toggle");
    var overlay = document.getElementById("sidebar-overlay");

    if (decBtn) decBtn.addEventListener("click", function () { prefs.fontSize = clampFont(prefs.fontSize - 1); applyPrefs(false); });
    if (incBtn) incBtn.addEventListener("click", function () { prefs.fontSize = clampFont(prefs.fontSize + 1); applyPrefs(false); });
    if (slider) slider.addEventListener("input", function () { prefs.fontSize = clampFont(slider.value); applyPrefs(false); });
    if (resetBtn) resetBtn.addEventListener("click", function () {
      prefs = Object.assign({}, DEFAULTS);
      applyPrefs(true);
    });

    if (settingsBtn && settingsPanel) {
      settingsBtn.addEventListener("click", function (e) {
        e.stopPropagation();
        settingsPanel.classList.toggle("open");
      });
      settingsPanel.addEventListener("click", function (e) { e.stopPropagation(); });
      document.addEventListener("click", function () { settingsPanel.classList.remove("open"); });
    }

    document.querySelectorAll("[data-set-theme]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        prefs.theme = btn.getAttribute("data-set-theme");
        applyPrefs(true);
      });
    });
    document.querySelectorAll("[data-set-font]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        prefs.font = btn.getAttribute("data-set-font");
        applyPrefs(false);
      });
    });
    document.querySelectorAll("[data-set-lh]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        prefs.lineHeight = btn.getAttribute("data-set-lh");
        applyPrefs(false);
      });
    });
    document.querySelectorAll("[data-set-width]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        prefs.maxWidth = btn.getAttribute("data-set-width");
        applyPrefs(false);
      });
    });
    document.querySelectorAll("[data-set-toc]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var hide = btn.getAttribute("data-set-toc") === "hide";
        prefs.tocHidden = hide;
        if (window.innerWidth <= 1279) {
          document.body.classList.toggle("toc-mobile-open", !hide);
          if (!hide) document.body.classList.remove("sidebar-mobile-open");
        }
        applyPrefs(false);
      });
    });

    var tocBtn = document.getElementById("toc-toggle");
    var tocCloseBtn = document.getElementById("toc-close");
    if (tocBtn) {
      tocBtn.addEventListener("click", function () {
        if (window.innerWidth <= 1279) {
          document.body.classList.remove("sidebar-mobile-open");
          document.body.classList.toggle("toc-mobile-open");
          syncTocToggleUi();
        } else {
          prefs.tocHidden = !prefs.tocHidden;
          applyPrefs(false);
        }
      });
    }
    if (tocCloseBtn) {
      tocCloseBtn.addEventListener("click", function () {
        if (window.innerWidth <= 1279) {
          document.body.classList.remove("toc-mobile-open");
          syncTocToggleUi();
        } else {
          prefs.tocHidden = true;
          applyPrefs(false);
        }
      });
    }
    document.querySelectorAll(".toc a").forEach(function (a) {
      a.addEventListener("click", function () {
        if (window.innerWidth <= 1279) {
          document.body.classList.remove("toc-mobile-open");
          syncTocToggleUi();
        }
      });
    });
    window.addEventListener("resize", syncTocToggleUi);

    if (sidebarBtn) {
      sidebarBtn.addEventListener("click", function () {
        if (window.innerWidth <= 960) {
          document.body.classList.remove("toc-mobile-open");
          document.body.classList.toggle("sidebar-mobile-open");
          syncTocToggleUi();
        } else {
          document.body.classList.toggle("sidebar-collapsed");
        }
      });
    }
    if (overlay) {
      overlay.addEventListener("click", function () {
        document.body.classList.remove("sidebar-mobile-open");
        document.body.classList.remove("toc-mobile-open");
        syncTocToggleUi();
      });
    }

    // Keyboard prev/next chapter navigation
    document.addEventListener("keydown", function (e) {
      var tag = (document.activeElement && document.activeElement.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "ArrowLeft") {
        var prev = document.getElementById("pager-prev");
        if (prev && prev.href) window.location.href = prev.href;
      } else if (e.key === "ArrowRight") {
        var next = document.getElementById("pager-next");
        if (next && next.href) window.location.href = next.href;
      }
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    applyPrefs(false);
    setupControls();
    setupProgressAndVisited();
    setupTocSpy();
    setupLightbox();
    setupSearch();
    renderMath();
    renderMermaidDiagrams();
  });
})();
