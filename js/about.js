/**
 * SONORA — Live Concert Tickets
 * About Page Logic (pages/about.html)
 *
 * Features:
 *  1. Stat cards rendered from STATS_DATA with count-up animation
 *     (animation skipped when prefers-reduced-motion is set)
 *  2. Ticket Guarantee tabs rendered from GUARANTEE_DATA (Bootstrap 5 Tabs)
 *  3. localStorage remembers the last active tab and restores it on reload
 *     (all storage access wrapped in try/catch)
 *  4. Friendly fallback messages shown if rendering fails
 */

(function () {
  "use strict";

  /* ============================================================
     1.  STAT CARDS DATA
         Each object: { icon (SVG path d-value), label, target, suffix }
         "target" is the final number the counter animates to.
     ============================================================ */
  var STATS_DATA = [
    {
      label: "Concerts Hosted",
      target: 320,
      suffix: "+",
      /* Ticket / event icon */
      iconPath: "M15 5v2m0 4v2m0 4v2M5 5a2 2 0 0 0-2 2v3a2 2 0 0 1 0 4v3a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3a2 2 0 0 1 0-4V7a2 2 0 0 0-2-2H5z"
    },
    {
      label: "Tickets Sold",
      target: 85000,
      suffix: "+",
      /* Shopping bag icon */
      iconPath: "M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0"
    },
    {
      label: "Cities Covered",
      target: 12,
      suffix: "",
      /* Map pin icon */
      iconPath: "M12 21s-7-6.2-7-11.5a7 7 0 1 1 14 0C19 14.8 12 21 12 21z M12 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"
    },
    {
      label: "Verified Venues",
      target: 48,
      suffix: "",
      /* Building / venue icon */
      iconPath: "M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M9 22V12h6v10"
    }
  ];

  /* ============================================================
     2.  TICKET GUARANTEE DATA
         Each tab: { id, label, title, body }
         "id" is used for aria-controls and must be a valid HTML id.
     ============================================================ */
  var GUARANTEE_DATA = [
    {
      id: "guarantee-authentic",
      label: "100% Authentic",
      title: "Every Ticket is 100% Authentic",
      body: "All tickets sold through SONORA come directly from verified event organisers and authorised box offices. We do not allow third-party reselling. Each ticket carries a unique cryptographic QR code generated at purchase time — it cannot be duplicated or transferred without your explicit approval. If a ticket you purchased through SONORA turns out to be invalid at the gate, we will refund you in full and cover your transport costs.",
      /* Verified shield icon path */
      iconPath: "M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0 1 12 2.944a11.955 11.955 0 0 1-8.618 3.04A12.02 12.02 0 0 0 3 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
    },
    {
      id: "guarantee-refund",
      label: "Refund Policy",
      title: "Fair and Transparent Refund Policy",
      body: "We believe ticket buyers deserve a fair refund window. Cancel 7 or more days before your concert and receive a 100% refund. Cancel 3–6 days before and receive 50%. Cancellations within 3 days of the event are non-refundable. Refunds are processed within 2 business days and reach your card, digital wallet, PayPal, or bank account within 3–7 business days. Use the Refund Estimator on our Contact page to calculate your expected USD ($) refund before submitting a request.",
      /* Refresh / refund icon path */
      iconPath: "M4 4v5h.582m15.356 2A8.001 8.001 0 0 0 4.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 0 1-15.357-2m15.357 2H15"
    },
    {
      id: "guarantee-cancelled",
      label: "If an Event is Cancelled",
      title: "Full Protection if an Event is Cancelled",
      body: "If an event is officially cancelled by the organiser, every SONORA ticket holder receives an automatic 100% refund within 5 business days — no refund request is required. You will be notified by email and in-app notification the moment we receive confirmation of the cancellation. If the event is rescheduled, you have 48 hours from the announcement to claim a full refund before the new date's standard policy takes effect.",
      /* X-circle / cancel icon path */
      iconPath: "M10 14l2-2m0 0 2-2m-2 2-2-2m2 2 2 2m7-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z"
    }
  ];

  /* ============================================================
     3.  LOCALSTORAGE KEY for the last active tab
     ============================================================ */
  var STORAGE_KEY_TAB = "sonoraAboutActiveTab";

  /* Safe localStorage read wrapped in try/catch */
  function readStorage(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw !== null ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  /* Safe localStorage write wrapped in try/catch */
  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      /* Storage blocked or quota exceeded — fail silently */
    }
  }

  /* ============================================================
     4.  COUNT-UP ANIMATION
         Animates a number from 0 to `target` over `duration` ms.
         Skipped entirely when prefers-reduced-motion: reduce is set.
     ============================================================ */
  function animateCount(el, target, duration) {
    /* Respect the user's motion preference */
    var prefersReduced = window.matchMedia &&
                         window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      /* Jump straight to the final value — no animation */
      el.textContent = target.toLocaleString("en-US");
      return;
    }

    var startTime = null;

    function step(timestamp) {
      if (!startTime) {
        startTime = timestamp;
      }
      /* Linear progress fraction (0 → 1) */
      var progress = Math.min((timestamp - startTime) / duration, 1);
      /* Ease-out: fast at start, slows down at the end */
      var eased = 1 - Math.pow(1 - progress, 3);
      var current = Math.round(eased * target);
      el.textContent = current.toLocaleString("en-US");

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

    /* Guard: if the grid container is missing, nothing to do */
    if (!grid) { return; }

    try {
      var fragment = document.createDocumentFragment();

      STATS_DATA.forEach(function (stat) {
        var col = document.createElement("div");
        col.className = "col";

        /* Build card HTML */
        col.innerHTML =
          '<div class="about-stat-card">' +
            /* Icon circle */
            '<div class="about-stat-icon" aria-hidden="true">' +
              '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="none"' +
                   ' viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">' +
                '<path stroke-linecap="round" stroke-linejoin="round" d="' + stat.iconPath + '" />' +
              '</svg>' +
            '</div>' +
            /* Number — the JS animates this element's textContent */
            '<span class="about-stat-number" aria-label="' +
              stat.target.toLocaleString("en-US") + stat.suffix + ' ' + stat.label +
            '">0</span>' +
            /* Suffix (e.g. "+") is a separate sibling so we can animate only the number */
            '<span class="about-stat-number" aria-hidden="true">' + stat.suffix + '</span>' +
            '<span class="about-stat-label">' + stat.label + '</span>' +
          '</div>';

        fragment.appendChild(col);
      });

      grid.appendChild(fragment);

      /* Start count-up animations using IntersectionObserver so they fire
         only when the cards scroll into view — better UX than firing on load. */
      var numberEls = grid.querySelectorAll(".about-stat-number");
      var animated  = false; /* only animate once per page load */

      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting && !animated) {
            animated = true;
            observer.disconnect();
            /* Each stat card has two .about-stat-number spans;
               the first (index 0, 2, 4…) holds the count, the second holds the suffix. */
            STATS_DATA.forEach(function (stat, idx) {
              var countEl = numberEls[idx * 2]; /* every other span is the count */
              if (countEl) {
                animateCount(countEl, stat.target, 1400);
              }
            });
          }
        });
      }, { threshold: 0.25 });

      /* Observe the first card — when it enters view, trigger all animations */
      var firstCard = grid.querySelector(".about-stat-card");
      if (firstCard) {
        observer.observe(firstCard);
      }

    } catch (e) {
      /* Rendering failed — show the friendly fallback */
      if (grid) { grid.classList.add("d-none"); }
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

    /* Retrieve the last active tab id from localStorage */
    var savedTabId = readStorage(STORAGE_KEY_TAB, null);

    /* Determine which tab should start active:
       use saved preference if it matches a real tab, else default to the first */
    var validSavedId = GUARANTEE_DATA.some(function (g) { return g.id === savedTabId; })
                       ? savedTabId
                       : GUARANTEE_DATA[0].id;

    try {
      var navFrag     = document.createDocumentFragment();
      var contentFrag = document.createDocumentFragment();

      GUARANTEE_DATA.forEach(function (guarantee) {
        var isActive   = guarantee.id === validSavedId;
        var panelId    = guarantee.id + "-panel";
        var btnId      = guarantee.id + "-tab";

        /* ── Tab button ── */
        var li  = document.createElement("li");
        li.className = "nav-item";
        li.setAttribute("role", "presentation");

        var btn = document.createElement("button");
        btn.className    = "nav-link" + (isActive ? " active" : "");
        btn.id           = btnId;
        btn.type         = "button";
        btn.setAttribute("data-bs-toggle", "tab");
        btn.setAttribute("data-bs-target", "#" + panelId);
        btn.setAttribute("role", "tab");
        btn.setAttribute("aria-controls", panelId);
        btn.setAttribute("aria-selected", isActive ? "true" : "false");
        btn.textContent  = guarantee.label;

        /* Remember selected tab in localStorage when user clicks */
        btn.addEventListener("shown.bs.tab", function () {
          writeStorage(STORAGE_KEY_TAB, guarantee.id);
        });

        li.appendChild(btn);
        navFrag.appendChild(li);

        /* ── Tab panel ── */
        var panel = document.createElement("div");
        panel.className  = "tab-pane fade" + (isActive ? " show active" : "");
        panel.id         = panelId;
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
              '<p class="about-guarantee-body">' + guarantee.body + '</p>' +
            '</div>' +
          '</div>';

        contentFrag.appendChild(panel);
      });

      navEl.appendChild(navFrag);
      contentEl.appendChild(contentFrag);

    } catch (e) {
      /* Rendering failed — hide tab UI, show fallback message */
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
