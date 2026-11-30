/**
 * SONORA — Live Concert Tickets
 * About Page Logic (pages/about.html)
 *
 * Features:
 *  1. Stat cards synced with SONORA_DATA + ease-out count-up animation
 *     (respects prefers-reduced-motion and safely handles viewport visibility)
 *  2. Ticket Guarantee tabs rendered from GUARANTEE_DATA with key highlights
 *  3. localStorage remembers the last active tab and restores it on reload
 *  4. Friendly fallback messages shown if rendering fails
 */

(function () {
  "use strict";

  /* ============================================================
     1.  STAT CARDS DATA (Dynamically augmented by SONORA_DATA)
     ============================================================ */
  function buildStatsData() {
    var liveConcerts = (typeof SONORA_DATA !== "undefined" && Array.isArray(SONORA_DATA.concerts))
      ? SONORA_DATA.concerts.length
      : 0;
    var liveVenues = (typeof SONORA_DATA !== "undefined" && Array.isArray(SONORA_DATA.venues))
      ? SONORA_DATA.venues.length
      : 0;

    return [
      {
        label: "Concerts Hosted",
        target: 320 + liveConcerts,
        suffix: "+",
        iconPath: "M15 5v2m0 4v2m0 4v2M5 5a2 2 0 0 0-2 2v3a2 2 0 0 1 0 4v3a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3a2 2 0 0 1 0-4V7a2 2 0 0 0-2-2H5z"
      },
      {
        label: "Tickets Sold",
        target: 85000,
        suffix: "+",
        iconPath: "M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0"
      },
      {
        label: "Cities Covered",
        target: 12,
        suffix: "",
        iconPath: "M12 21s-7-6.2-7-11.5a7 7 0 1 1 14 0C19 14.8 12 21 12 21z M12 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"
      },
      {
        label: "Verified Venues",
        target: 48 + liveVenues,
        suffix: "+",
        iconPath: "M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M9 22V12h6v10"
      }
    ];
  }

  /* ============================================================
     2.  TICKET GUARANTEE DATA
     ============================================================ */
  var GUARANTEE_DATA = [
    {
      id: "guarantee-authentic",
      label: "100% Authentic",
      title: "Every Ticket is 100% Authentic",
      highlights: [
        "Direct from verified organisers",
        "Unique cryptographic QR code",
        "Full refund + transport cover if invalid"
      ],
      body: "All tickets sold through SONORA come directly from verified event organisers and authorised box offices — we never allow unverified third-party reselling. Each ticket carries a unique cryptographic QR code generated at purchase time that cannot be duplicated. If a SONORA pass ever fails at the gate, we refund you in full and cover your transport costs.",
      iconPath: "M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0 1 12 2.944a11.955 11.955 0 0 1-8.618 3.04A12.02 12.02 0 0 0 3 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
    },
    {
      id: "guarantee-refund",
      label: "Refund Policy",
      title: "Fair and Transparent Refund Policy",
      highlights: [
        "100% refund 7+ days before show",
        "50% refund 3–6 days before show",
        "Payout in 3–7 business days"
      ],
      body: "Cancel 7 or more days before your concert for a 100% refund, or 3–6 days before for a 50% refund (cancellations within 72 hours of doors are non-refundable). Approved refunds are processed within 2 business days and settle into your JazzCash, Easypaisa, or bank account within 3–7 business days. Use the Refund Estimator on our Contact page to check your exact PKR payout.",
      iconPath: "M4 4v5h.582m15.356 2A8.001 8.001 0 0 0 4.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 0 1-15.357-2m15.357 2H15"
    },
    {
      id: "guarantee-cancelled",
      label: "If an Event is Cancelled",
      title: "Full Protection if an Event is Cancelled",
      highlights: [
        "Automatic 100% refund within 5 days",
        "No manual claim form required",
        "48-hour full refund window if rescheduled"
      ],
      body: "If an event is officially cancelled by the organiser, every SONORA ticket holder receives an automatic 100% refund within 5 business days — no refund request needed. You are notified immediately via email and in-app alert. If a concert is rescheduled, you have a 48-hour window from the announcement to claim a full refund before standard terms resume.",
      iconPath: "M10 14l2-2m0 0 2-2m-2 2-2-2m2 2 2 2m7-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z"
    }
  ];

  /* ============================================================
     3.  SAFE LOCALSTORAGE HELPERS
     ============================================================ */
  var STORAGE_KEY_TAB = "sonoraAboutActiveTab";

  function readStorage(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw !== null ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      /* Storage blocked or quota exceeded — fail silently */
    }
  }

  /* ============================================================
     4.  COUNT-UP ANIMATION
     ============================================================ */
  function animateCount(el, target, duration) {
    var prefersReduced = window.matchMedia &&
                         window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced || !window.requestAnimationFrame) {
      el.textContent = target.toLocaleString("en-PK");
      return;
    }

    var startTime = null;

    function step(timestamp) {
      if (!startTime) {
        startTime = timestamp;
      }
      var progress = Math.min((timestamp - startTime) / duration, 1);
      var eased = 1 - Math.pow(1 - progress, 3);
      var current = Math.round(eased * target);
      el.textContent = current.toLocaleString("en-PK");

      if (progress < 1) {
        requestAnimationFrame(step);
      }
    }

    requestAnimationFrame(step);
  }

  /* ============================================================
     5.  RENDER STAT CARDS
     ============================================================ */
  function renderStats() {
    var grid     = document.getElementById("aboutStatsGrid");
    var fallback = document.getElementById("aboutStatsFallback");

    if (!grid) { return; }

    var statsData = buildStatsData();

    try {
      var fragment = document.createDocumentFragment();

      statsData.forEach(function (stat) {
        var col = document.createElement("div");
        col.className = "col";

        var suffixHtml = stat.suffix
          ? '<span class="about-stat-number about-stat-suffix" aria-hidden="true">' + stat.suffix + '</span>'
          : "";

        col.innerHTML =
          '<div class="about-stat-card">' +
            '<div class="about-stat-icon" aria-hidden="true">' +
              '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="none"' +
                   ' viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">' +
                '<path stroke-linecap="round" stroke-linejoin="round" d="' + stat.iconPath + '" />' +
              '</svg>' +
            '</div>' +
            '<span class="about-stat-number about-stat-count" aria-label="' +
              stat.target.toLocaleString("en-PK") + stat.suffix + ' ' + stat.label +
            '">0</span>' +
            suffixHtml +
            '<span class="about-stat-label">' + stat.label + '</span>' +
          '</div>';

        fragment.appendChild(col);
      });

      grid.appendChild(fragment);

      var countEls = grid.querySelectorAll(".about-stat-count");
      var animated = false;

      function triggerAllCounts() {
        if (animated) { return; }
        animated = true;
        statsData.forEach(function (stat, idx) {
          if (countEls[idx]) {
            animateCount(countEls[idx], stat.target, 1400);
          }
        });
      }

      if ("IntersectionObserver" in window) {
        var observer = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              observer.disconnect();
              triggerAllCounts();
            }
          });
        }, { threshold: 0.2 });

        var firstCard = grid.querySelector(".about-stat-card");
        if (firstCard) {
          observer.observe(firstCard);
        } else {
          triggerAllCounts();
        }
      } else {
        triggerAllCounts();
      }

    } catch (e) {
      grid.classList.add("d-none");
      if (fallback) { fallback.classList.remove("d-none"); }
    }
  }

  /* ============================================================
     6.  RENDER GUARANTEE TABS
     ============================================================ */
  function renderGuaranteeTabs() {
    var navEl      = document.getElementById("guaranteeTabNav");
    var contentEl  = document.getElementById("guaranteeTabContent");
    var fallbackEl = document.getElementById("guaranteeTabFallback");

    if (!navEl || !contentEl) { return; }

    var savedTabId = readStorage(STORAGE_KEY_TAB, null);
    var validSavedId = GUARANTEE_DATA.some(function (g) { return g.id === savedTabId; })
                       ? savedTabId
                       : GUARANTEE_DATA[0].id;

    try {
      var navFrag     = document.createDocumentFragment();
      var contentFrag = document.createDocumentFragment();

      GUARANTEE_DATA.forEach(function (guarantee, index) {
        var isActive = guarantee.id === validSavedId;
        var panelId  = guarantee.id + "-panel";
        var btnId    = guarantee.id + "-tab";

        /* ── Tab button ── */
        var li = document.createElement("li");
        li.className = "nav-item";
        li.setAttribute("role", "presentation");

        var btn = document.createElement("button");
        btn.className   = "nav-link" + (isActive ? " active" : "");
        btn.id          = btnId;
        btn.type        = "button";
        btn.setAttribute("data-bs-toggle", "tab");
        btn.setAttribute("data-bs-target", "#" + panelId);
        btn.setAttribute("role", "tab");
        btn.setAttribute("aria-controls", panelId);
        btn.setAttribute("aria-selected", isActive ? "true" : "false");
        btn.textContent = guarantee.label;

        btn.addEventListener("shown.bs.tab", function () {
          writeStorage(STORAGE_KEY_TAB, guarantee.id);
        });

        /* Keyboard Left/Right navigation between tabs */
        btn.addEventListener("keydown", function (e) {
          if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
            e.preventDefault();
            var dir = e.key === "ArrowRight" ? 1 : -1;
            var nextIdx = (index + dir + GUARANTEE_DATA.length) % GUARANTEE_DATA.length;
            var nextBtn = document.getElementById(GUARANTEE_DATA[nextIdx].id + "-tab");
            if (nextBtn) {
              nextBtn.focus();
              nextBtn.click();
            }
          }
        });

        li.appendChild(btn);
        navFrag.appendChild(li);

        /* ── Highlight pills HTML ── */
        var highlightsHtml = "";
        if (Array.isArray(guarantee.highlights) && guarantee.highlights.length > 0) {
          highlightsHtml =
            '<div class="d-flex flex-wrap gap-2 mb-3">' +
              guarantee.highlights.map(function (item) {
                return '<span class="badge rounded-pill px-3 py-2 fw-normal" style="background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.12);">✓ ' + item + '</span>';
              }).join("") +
            '</div>';
        }

        /* ── Tab panel ── */
        var panel = document.createElement("div");
        panel.className = "tab-pane fade" + (isActive ? " show active" : "");
        panel.id        = panelId;
        panel.setAttribute("role", "tabpanel");
        panel.setAttribute("aria-labelledby", btnId);
        panel.setAttribute("tabindex", "0");

        panel.innerHTML =
          '<div class="about-guarantee-panel">' +
            '<div class="about-guarantee-icon" aria-hidden="true">' +
              '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" fill="none"' +
                   ' viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">' +
                '<path stroke-linecap="round" stroke-linejoin="round" d="' + guarantee.iconPath + '" />' +
              '</svg>' +
            '</div>' +
            '<div>' +
              '<h3 class="about-guarantee-title">' + guarantee.title + '</h3>' +
              highlightsHtml +
              '<p class="about-guarantee-body mb-0">' + guarantee.body + '</p>' +
            '</div>' +
          '</div>';

        contentFrag.appendChild(panel);
      });

      navEl.appendChild(navFrag);
      contentEl.appendChild(contentFrag);

    } catch (e) {
      navEl.classList.add("d-none");
      contentEl.classList.add("d-none");
      if (fallbackEl) { fallbackEl.classList.remove("d-none"); }
    }
  }

  /* ============================================================
     7.  INITIALISE ON DOM READY
     ============================================================ */
  document.addEventListener("DOMContentLoaded", function () {
    renderStats();
    renderGuaranteeTabs();
  });

})();