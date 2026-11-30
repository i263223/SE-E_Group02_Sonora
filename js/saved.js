/**
 * SONORA — Live Concert Tickets
 * Saved Concerts Page Script (js/saved.js)
 *
 * Implements:
 *  1. Account sub-navigation Sign Out (clears sonora_user session & redirects to login.html)
 *  2. localStorage saved-concerts synchronization (sonora_saved & savedEvents)
 *  3. Initial sample data seeding — 6 exact SONORA concerts from the prototype
 *  4. Filter pills ("All · 6", "This month", "Next month") with dynamic saved counts
 *  5. Sort dropdown ("Date added", "Concert Date", "Price: Low to High")
 *  6. Data-driven 3x2 concert grid (desktop) & compact horizontal/stacked rows (mobile)
 *  7. Clickable red heart icon toggle with fixed bottom animated Undo toast banner
 *  8. Quick "Get Tickets" booking modal (ticket tier selection, quantity stepper, live total, persistence to sonora_tickets)
 *  9. Clear empty-state card when list or filter has 0 concerts, with "Explore Concerts" and "Restore Sample Saved Concerts"
 * 10. ARIA labels, alt text, focus management, and keyboard accessibility
 */

(function () {
  "use strict";

  /* =========================================================================
     Storage Keys & Constants
     ========================================================================= */

  const KEYS = {
    USER:         "sonora_user",
    SAVED:        "sonora_saved",
    TICKETS:      "sonora_tickets",
    SAVED_EVENTS: "savedEvents"
  };

  /* =========================================================================
     6 Exact Prototype Saved Concerts
     ========================================================================= */

  const SAMPLE_SAVED = [
    {
      id:        "sav-001",
      eventId:   "evt-1",
      title:     "Around the world",
      artist:    "Tame Impala",
      dateLabel: "Wed, 9 Dec 2026",
      timeLabel: "9:00 PM",
      isoDate:   "2026-12-09T21:00:00",
      city:      "Los Angeles",
      genre:     "Psychedelic",
      priceFrom: 50,
      currency:  "$",
      status:    "Get Tickets",
      image:     "../images/impala-banner.jpg",
      savedAt:   "2026-11-01T10:00:00"
    },
    {
      id:        "sav-002",
      eventId:   "evt-2",
      title:     "Audio Frenzy",
      artist:    "Neon Harbor",
      dateLabel: "Fri, 20 Dec 2026",
      timeLabel: "7:00 PM",
      isoDate:   "2026-12-20T19:00:00",
      city:      "Port",
      genre:     "Electronic",
      priceFrom: 65,
      currency:  "$",
      status:    "Get Tickets",
      image:     "../images/nbhd-banner.jpg",
      savedAt:   "2026-11-02T12:30:00"
    },
    {
      id:        "sav-003",
      eventId:   "evt-3",
      title:     "Young Tsunami Night",
      artist:    "Young Tsunami",
      dateLabel: "Sat, 14 Jan 2027",
      timeLabel: null,
      isoDate:   "2027-01-14T20:00:00",
      city:      null,
      genre:     "Indie",
      priceFrom: 48,
      currency:  "$",
      status:    "Get Tickets",
      image:     "../images/strokes-banner.jpg",
      savedAt:   "2026-11-05T09:00:00"
    },
    {
      id:        "sav-004",
      eventId:   "evt-4",
      title:     "Low Tide Sessions",
      artist:    "Low Tide Club",
      dateLabel: "Fri, 20 Jan 2027",
      timeLabel: "8:00 PM",
      isoDate:   "2027-01-20T20:00:00",
      city:      "Miami",
      genre:     "Folk",
      priceFrom: 45,
      currency:  "$",
      status:    "Get Tickets",
      image:     "../images/gracie-banner.jpg",
      savedAt:   "2026-11-08T16:45:00"
    },
    {
      id:        "sav-005",
      eventId:   "evt-5",
      title:     "Solar Bloom Live",
      artist:    "Solar Bloom",
      dateLabel: "Sat, 13 Feb 2027",
      timeLabel: "8:00 PM",
      isoDate:   "2027-02-13T20:00:00",
      city:      null,
      genre:     "Pop",
      priceFrom: 55,
      currency:  "$",
      status:    "Get Tickets",
      image:     "../images/taylor-banner.jpg",
      savedAt:   "2026-11-10T11:00:00"
    },
    {
      id:        "sav-006",
      eventId:   "evt-6",
      title:     "Velvet Static Tour",
      artist:    "Velvet Static",
      dateLabel: "Sun, 28 Feb 2027",
      timeLabel: "7:00 PM",
      isoDate:   "2027-02-28T19:00:00",
      city:      "Dubai",
      genre:     "Rock",
      priceFrom: 70,
      currency:  "$",
      status:    "Get Tickets",
      image:     "../images/1975-banner.jpg",
      savedAt:   "2026-11-12T14:20:00"
    }
  ];

  /* =========================================================================
     State
     ========================================================================= */

  let savedConcerts = [];           // In-memory working copy
  let activeFilter  = "all";        // "all" | "this-month" | "next-month"
  let activeSort    = "date-added";  // "date-added" | "concert-date" | "price-asc"
  let undoTimer     = null;
  let pendingUnsave = null;         // { concert, index }
  let currentModalConcert = null;   // Active concert in booking modal

  /* =========================================================================
     Storage & Formatting Utilities
     ========================================================================= */

  function readJson(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {}
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function parseDate(iso) {
    return iso ? new Date(iso) : null;
  }

  /**
   * Evaluates if a concert falls into the specified relative calendar month.
   * If system date is in late November 2026 (day >= 20) or December 2026,
   * Month 0 aligns with December 2026 (the start of the upcoming concert season:
   * shows 1 & 2 in Dec, shows 3 & 4 in Jan).
   */
  function inMonth(iso, monthOffset) {
    const now = new Date();
    const baseMonth = (now.getFullYear() === 2026 && now.getMonth() === 10 && now.getDate() >= 20)
      ? 11 // December 2026
      : now.getMonth();
    const baseYear = (now.getFullYear() === 2026 && now.getMonth() === 10 && now.getDate() >= 20)
      ? 2026
      : now.getFullYear();

    const target = new Date(baseYear, baseMonth + monthOffset, 1);
    const d = parseDate(iso);
    if (!d) return false;
    return d.getFullYear() === target.getFullYear() && d.getMonth() === target.getMonth();
  }

  /**
   * Synchronizes saved event IDs with partner page localStorage key "savedEvents".
   */
  function syncSavedEventsKey() {
    const eventIds = savedConcerts.map(c => c.eventId || c.id);
    writeJson(KEYS.SAVED_EVENTS, eventIds);
  }

  /* =========================================================================
     Data Initialization & Seeding
     ========================================================================= */

  function formatUsd(amount) {
    const safeAmount = Number.isFinite(Number(amount)) ? Number(amount) : 0;
    return `$${safeAmount.toFixed(2)}`;
  }

  function normalizeSavedConcert(concert) {
    if (!concert || typeof concert !== "object") {
      return concert;
    }
    const rawCurrency = String(concert.currency || "").trim().toUpperCase();
    const numericPrice = Number(concert.priceFrom || 0);
    const isLegacyPkr =
      rawCurrency === "PKR" ||
      rawCurrency === "RS" ||
      rawCurrency === "RS." ||
      (numericPrice >= 500 && rawCurrency !== "$" && rawCurrency !== "USD");

    if (isLegacyPkr) {
      return Object.assign({}, concert, {
        priceFrom: Math.round((numericPrice / 100) * 100) / 100,
        currency: "$"
      });
    }

    return Object.assign({}, concert, { currency: "$" });
  }

  function loadSaved() {
    const stored = readJson(KEYS.SAVED, null);
    if (Array.isArray(stored) && stored.length > 0) {
      const normalized = stored.map(normalizeSavedConcert);
      savedConcerts = normalized;
      if (JSON.stringify(normalized) !== JSON.stringify(stored)) {
        writeJson(KEYS.SAVED, savedConcerts);
      }
    } else {
      savedConcerts = SAMPLE_SAVED.map(c => Object.assign({}, c));
      writeJson(KEYS.SAVED, savedConcerts);
      syncSavedEventsKey();
    }
  }

  function seedSampleSaved() {
    savedConcerts = SAMPLE_SAVED.map(c => Object.assign({}, c));
    writeJson(KEYS.SAVED, savedConcerts);
    syncSavedEventsKey();
    renderAll();
  }

  /* =========================================================================
     Filter & Sort Logic
     ========================================================================= */

  function getFiltered() {
    let list = savedConcerts.slice();

    if (activeFilter === "this-month") {
      list = list.filter(c => inMonth(c.isoDate, 0));
    } else if (activeFilter === "next-month") {
      list = list.filter(c => inMonth(c.isoDate, 1));
    }

    if (activeSort === "concert-date") {
      list.sort((a, b) => new Date(a.isoDate) - new Date(b.isoDate));
    } else if (activeSort === "price-asc") {
      list.sort((a, b) => (a.priceFrom || 0) - (b.priceFrom || 0));
    } else {
      // "date-added" — most recently saved first
      list.sort((a, b) => new Date(b.savedAt) - new Date(a.savedAt));
    }

    return list;
  }

  function updateFilterCounts() {
    const allCountEl = document.getElementById("savedAllCount");
    if (allCountEl) {
      const count = savedConcerts.length;
      allCountEl.textContent = count;
      allCountEl.setAttribute("aria-label", `${count} saved concerts`);
    }
  }

  /* =========================================================================
     Render Concert Card HTML  (Desktop 3x2 Grid & Mobile Row Layout)
     ========================================================================= */

  function renderConcertCard(concert) {
    const dateTime = [concert.dateLabel, concert.timeLabel].filter(Boolean).join(" · ");
    const cityHtml = concert.city
      ? `<span class="sonora-concert-city" aria-label="City: ${escapeHtml(concert.city)}">
           <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M12 2C8.134 2 5 5.134 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.866-3.134-7-7-7zm0 9.5a2.5 2.5 0 110-5 2.5 2.5 0 010 5z"/></svg>
           ${escapeHtml(concert.city)}
         </span>`
      : "";

    return `
      <article
        class="sonora-concert-card"
        data-concert-id="${escapeHtml(concert.id)}"
        aria-label="Saved concert: ${escapeHtml(concert.title)} by ${escapeHtml(concert.artist)}"
      >
        <!-- Vinyl / concert artwork banner -->
        <div class="sonora-concert-card-banner">
          <img
            src="${escapeHtml(concert.image)}"
            alt="Promotional vinyl artwork for ${escapeHtml(concert.title)} by ${escapeHtml(concert.artist)}"
            loading="lazy"
            onerror="this.src='../images/coachella.jpg'"
          />

          <!-- Stylized vinyl record badge -->
          <div class="sonora-vinyl-badge" aria-hidden="true">
            <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10"/>
              <circle cx="12" cy="12" r="3"/>
            </svg>
            <span>Vinyl</span>
          </div>

          <!-- Subtle vinyl groove sheen overlay -->
          <div class="sonora-vinyl-groove" aria-hidden="true"></div>

          <!-- Heart / Unsave button -->
          <button
            type="button"
            class="sonora-heart-btn is-saved"
            data-concert-id="${escapeHtml(concert.id)}"
            aria-label="Remove ${escapeHtml(concert.title)} from saved concerts"
            aria-pressed="true"
            title="Remove from saved wishlist"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 20.5s-7-4.35-9-8.5C1.5 8.85 3.6 5.5 7 5.5c2 0 3.5 1.1 5 2.7 1.5-1.6 3-2.7 5-2.7 3.4 0 5.5 3.35 4 6.5-2 4.15-9 8.5-9 8.5z"/>
            </svg>
          </button>
        </div>

        <!-- Card details -->
        <div class="sonora-concert-card-body">
          <h2 class="sonora-concert-card-title">${escapeHtml(concert.title)}</h2>
          <p class="sonora-concert-card-artist">${escapeHtml(concert.artist)}</p>

          <!-- Calendar date / time -->
          <div class="sonora-concert-card-meta">
            <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <rect x="3" y="4" width="18" height="18" rx="2"/>
              <path stroke-linecap="round" d="M16 2v4M8 2v4M3 10h18"/>
            </svg>
            <span>${escapeHtml(dateTime)}</span>
          </div>

          <!-- Genre tag badge + City label -->
          <div class="sonora-concert-tags-row">
            <span class="sonora-genre-badge" aria-label="Genre: ${escapeHtml(concert.genre)}">${escapeHtml(concert.genre)}</span>
            ${cityHtml}
          </div>

          <!-- Footer: Starting price + Red Get Tickets action button -->
          <div class="sonora-concert-card-footer">
            <div class="sonora-concert-price">
              <span>From</span>
              <strong>${formatUsd(concert.priceFrom)}</strong>
            </div>
            <button
              type="button"
              class="btn-get-tickets"
              data-concert-id="${escapeHtml(concert.id)}"
              aria-label="Get tickets for ${escapeHtml(concert.title)}"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" d="M15 5H9a2 2 0 00-2 2v13l3-2 2 2 2-2 3 2V7a2 2 0 00-2-2z"/>
              </svg>
              <span class="btn-label">Get Tickets</span>
            </button>
          </div>
        </div>
      </article>
    `;
  }

  /* =========================================================================
     Render Empty State (No Saved Concerts or Filter Mismatch)
     ========================================================================= */

  function renderEmptyState() {
    const isFiltered = activeFilter !== "all";
    const msg = isFiltered
      ? "No saved concerts match this filter. Try selecting 'All' or save more shows!"
      : "You haven't saved any concerts yet. Explore shows and tap the ♥ to add them to your wishlist.";

    return `
      <div class="sonora-empty-state" role="status" aria-live="polite" aria-atomic="true">
        <div class="sonora-empty-icon mx-auto" aria-hidden="true">
          <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 20.5s-7-4.35-9-8.5C1.5 8.85 3.6 5.5 7 5.5c2 0 3.5 1.1 5 2.7 1.5-1.6 3-2.7 5-2.7 3.4 0 5.5 3.35 4 6.5-2 4.15-9 8.5-9 8.5z"/>
          </svg>
        </div>
        <h3 class="sonora-empty-title">No saved concerts yet</h3>
        <p class="sonora-empty-desc">${escapeHtml(msg)}</p>
        <div class="sonora-empty-actions">
          <a
            href="events.html"
            class="btn btn-sonora-pill btn-sonora-primary"
            aria-label="Browse all live concerts"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <circle cx="11" cy="11" r="7"/>
              <path stroke-linecap="round" d="M20 20l-3.5-3.5"/>
            </svg>
            Explore Concerts
          </a>
          <button
            type="button"
            id="btnRestoreSamples"
            class="btn btn-sonora-pill btn-sonora-outline"
            aria-label="Restore sample saved concerts for demonstration"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
            </svg>
            Restore Sample Saved Concerts
          </button>
        </div>
      </div>
    `;
  }

  /* =========================================================================
     Master Render Function
     ========================================================================= */

  function renderAll() {
    updateFilterCounts();

    const grid = document.getElementById("savedConcertGrid");
    if (!grid) return;

    const filtered = getFiltered();

    if (filtered.length === 0) {
      grid.innerHTML = renderEmptyState();
      grid.style.display = "block"; // allow empty-state card to center nicely
      const restoreBtn = document.getElementById("btnRestoreSamples");
      if (restoreBtn) {
        restoreBtn.addEventListener("click", seedSampleSaved);
      }
      return;
    }

    grid.style.display = ""; // restore desktop 3x2 grid / mobile row CSS
    grid.innerHTML = filtered.map(renderConcertCard).join("");
    wireCardInteractions(grid);
  }

  /* =========================================================================
     Card Interactions (Heart Toggle + Quick Booking Modal)
     ========================================================================= */

  function wireCardInteractions(container) {
    // Heart / Unsave buttons
    container.querySelectorAll(".sonora-heart-btn").forEach(btn => {
      btn.addEventListener("click", handleUnsave);
    });

    // Get Tickets buttons
    container.querySelectorAll(".btn-get-tickets").forEach(btn => {
      btn.addEventListener("click", handleGetTickets);
    });
  }

  /* =========================================================================
     Unsave (Heart Toggle) + Animated Undo Toast
     ========================================================================= */

  function handleUnsave(event) {
    event.stopPropagation();
    const btn = event.currentTarget;
    const concertId = btn.dataset.concertId;
    const idx = savedConcerts.findIndex(c => c.id === concertId);
    if (idx === -1) return;

    // Clear any existing undo timeout
    if (undoTimer) {
      clearTimeout(undoTimer);
      undoTimer = null;
      pendingUnsave = null;
    }

    // Save item for undo
    pendingUnsave = {
      concert: Object.assign({}, savedConcerts[idx]),
      index: idx
    };

    // Remove from in-memory array and localStorage
    savedConcerts.splice(idx, 1);
    writeJson(KEYS.SAVED, savedConcerts);
    syncSavedEventsKey();

    renderAll();
    showUndoToast(pendingUnsave.concert.title);
  }

  function showUndoToast(title) {
    const toast = document.getElementById("sonoraUndoToast");
    const msg   = document.getElementById("undoToastMsg");
    if (!toast) return;

    if (msg) msg.textContent = `"${title}" removed from Saved.`;
    toast.classList.remove("is-hidden");
    toast.removeAttribute("aria-hidden");

    // Auto-dismiss after 5 seconds
    undoTimer = setTimeout(() => {
      dismissToast();
    }, 5000);
  }

  function dismissToast() {
    clearTimeout(undoTimer);
    undoTimer     = null;
    pendingUnsave = null;

    const toast = document.getElementById("sonoraUndoToast");
    if (!toast) return;
    toast.classList.add("is-hidden");
    toast.setAttribute("aria-hidden", "true");
  }

  function handleUndo() {
    if (!pendingUnsave) return;

    const { concert, index } = pendingUnsave;
    savedConcerts.splice(index, 0, concert);
    writeJson(KEYS.SAVED, savedConcerts);
    syncSavedEventsKey();

    dismissToast();
    renderAll();
  }

  /* =========================================================================
     Quick Ticket Booking Modal
     ========================================================================= */

  function handleGetTickets(event) {
    event.stopPropagation();
    const btn = event.currentTarget;
    const concertId = btn.dataset.concertId;
    const concert = savedConcerts.find(c => c.id === concertId);
    if (!concert) return;
    openTicketModal(concert);
  }

  function openTicketModal(concert) {
    currentModalConcert = concert;

    const thumb = document.getElementById("modalThumbImg");
    const titleEl  = document.getElementById("modalConcertTitle");
    const artistEl = document.getElementById("modalConcertArtist");
    const metaEl   = document.getElementById("modalConcertMeta");
    const partnerLink = document.getElementById("modalPartnerDetailsLink");

    if (thumb) {
      thumb.src = concert.image;
      thumb.alt = `Artwork for ${concert.title}`;
    }
    if (titleEl)  titleEl.textContent  = concert.title;
    if (artistEl) artistEl.textContent = concert.artist;
    if (metaEl) {
      metaEl.textContent = [concert.dateLabel, concert.city].filter(Boolean).join(" · ");
    }
    if (partnerLink) {
      partnerLink.href = `event-details.html?id=${encodeURIComponent(concert.eventId || concert.id)}`;
    }

    // Reset quantity
    const qtyDisplay = document.getElementById("modalQtyDisplay");
    if (qtyDisplay) qtyDisplay.textContent = "1";

    // Setup Tier prices based on concert starting price
    const basePrice = Number(concert.priceFrom) || 50;
    const vipPrice = Math.round((basePrice + 40) * 100) / 100;

    const tierGeneralRadio = document.getElementById("tierGeneral");
    const tierVipRadio     = document.getElementById("tierVip");
    const tierGeneralLabel = document.getElementById("modalTierPriceGeneral");
    const tierVipLabel     = document.getElementById("modalTierPriceVip");
    const tierBaseTracker  = document.getElementById("modalTierBasePrice");

    if (tierGeneralRadio) {
      tierGeneralRadio.dataset.price = basePrice;
      tierGeneralRadio.checked = true;
    }
    if (tierVipRadio) {
      tierVipRadio.dataset.price = vipPrice;
      tierVipRadio.checked = false;
    }
    if (tierGeneralLabel) {
      tierGeneralLabel.textContent = `From ${formatUsd(basePrice)}`;
    }
    if (tierVipLabel) {
      tierVipLabel.textContent = `From ${formatUsd(vipPrice)}`;
    }
    if (tierBaseTracker) {
      tierBaseTracker.dataset.price = basePrice;
    }

    // Update radio option wrapper classes
    document.querySelectorAll(".sonora-tier-option").forEach(label => {
      const radio = label.querySelector("input[type='radio']");
      label.classList.toggle("is-selected", radio && radio.checked);
    });

    updateModalTotal(basePrice);

    // Show modal
    const modalEl = document.getElementById("sonoraTicketModal");
    if (modalEl && window.bootstrap) {
      bootstrap.Modal.getOrCreateInstance(modalEl).show();
    }
  }

  function changeQty(delta) {
    if (!currentModalConcert) return;
    const qtyDisplay = document.getElementById("modalQtyDisplay");
    if (!qtyDisplay) return;

    let qty = parseInt(qtyDisplay.textContent, 10) || 1;
    qty = Math.max(1, Math.min(10, qty + delta));
    qtyDisplay.textContent = qty;
    qtyDisplay.setAttribute("aria-valuenow", String(qty));

    const tierBaseTracker = document.getElementById("modalTierBasePrice");
    const unitPrice = tierBaseTracker
      ? (Number(tierBaseTracker.dataset.price) || currentModalConcert.priceFrom)
      : currentModalConcert.priceFrom;

    updateModalTotal(unitPrice * qty);
  }

  function updateModalTotal(amount) {
    const totalEl = document.getElementById("modalTotalPrice");
    if (totalEl) {
      totalEl.textContent = formatUsd(amount);
    }
  }

  /* =========================================================================
     Event Listeners Wiring
     ========================================================================= */

  function wireFilterPills() {
    const pillConfigs = [
      { id: "filterAll",       value: "all"        },
      { id: "filterThisMonth", value: "this-month" },
      { id: "filterNextMonth", value: "next-month" }
    ];

    pillConfigs.forEach(({ id, value }) => {
      const btn = document.getElementById(id);
      if (!btn) return;

      btn.addEventListener("click", () => {
        activeFilter = value;

        pillConfigs.forEach(({ id: pid }) => {
          const p = document.getElementById(pid);
          if (p) {
            const isActive = pid === id;
            p.classList.toggle("is-active", isActive);
            p.setAttribute("aria-selected", String(isActive));
            p.tabIndex = isActive ? 0 : -1;
          }
        });

        renderAll();
      });

      // Keyboard arrow navigation
      btn.addEventListener("keydown", e => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          const curIndex = pillConfigs.findIndex(p => p.id === id);
          const nextIndex = (curIndex + (e.key === "ArrowRight" ? 1 : -1) + pillConfigs.length) % pillConfigs.length;
          const nextBtn = document.getElementById(pillConfigs[nextIndex].id);
          if (nextBtn) {
            nextBtn.focus();
            nextBtn.click();
          }
        }
      });
    });
  }

  function wireSortSelect() {
    const select = document.getElementById("savedSortSelect");
    if (!select) return;

    select.addEventListener("change", () => {
      activeSort = select.value;
      renderAll();
    });
  }

  function wireSignOut() {
    const btn = document.getElementById("sonoraSubnavSignOut");
    if (!btn) return;

    btn.addEventListener("click", () => {
      window.localStorage.removeItem(KEYS.USER);
      if (window.SONORA_UI && typeof window.SONORA_UI.refreshAuth === "function") {
        window.SONORA_UI.refreshAuth();
      }
      window.location.href = "login.html";
    });
  }

  function wireUndoToast() {
    const undoBtn    = document.getElementById("sonoraUndoBtn");
    const dismissBtn = document.getElementById("sonoraToastDismiss");

    if (undoBtn)    undoBtn.addEventListener("click", handleUndo);
    if (dismissBtn) dismissBtn.addEventListener("click", dismissToast);
  }

  function wireBookingModal() {
    const qtyMinus = document.getElementById("modalQtyMinus");
    const qtyPlus  = document.getElementById("modalQtyPlus");

    if (qtyMinus) qtyMinus.addEventListener("click", () => changeQty(-1));
    if (qtyPlus)  qtyPlus.addEventListener("click", () => changeQty(+1));

    // Radio changes
    const radios = document.querySelectorAll(".sonora-tier-option input[type='radio']");
    radios.forEach(radio => {
      radio.addEventListener("change", () => {
        document.querySelectorAll(".sonora-tier-option").forEach(label => {
          const r = label.querySelector("input[type='radio']");
          label.classList.toggle("is-selected", r && r.checked);
        });

        const selectedPrice = Number(radio.dataset.price);
        const tracker = document.getElementById("modalTierBasePrice");
        if (tracker) tracker.dataset.price = selectedPrice;

        const qtyDisplay = document.getElementById("modalQtyDisplay");
        const qty = parseInt(qtyDisplay ? qtyDisplay.textContent : "1", 10) || 1;
        updateModalTotal(selectedPrice * qty);
      });
    });

    // Confirm Booking
    const confirmBtn = document.getElementById("btnConfirmBooking");
    if (confirmBtn) {
      confirmBtn.addEventListener("click", () => {
        if (!currentModalConcert) return;

        const qtyDisplay = document.getElementById("modalQtyDisplay");
        const qty = parseInt(qtyDisplay ? qtyDisplay.textContent : "1", 10) || 1;
        const tierBaseTracker = document.getElementById("modalTierBasePrice");
        const unitPrice = tierBaseTracker
          ? Number(tierBaseTracker.dataset.price)
          : currentModalConcert.priceFrom;

        const selectedTierRadio = document.querySelector(".sonora-tier-option input[type='radio']:checked");
        const tierType = selectedTierRadio ? selectedTierRadio.value : "general";

        // Create new ticket record for my-tickets.html
        const existingTickets = readJson(KEYS.TICKETS, []);
        const newTicket = {
          id:        `TKT-${Math.random().toString(36).substring(2, 6).toUpperCase()}-2026`,
          status:    "upcoming",
          tier:      tierType === "vip" ? "VIP" : "GA",
          title:     currentModalConcert.title,
          artist:    currentModalConcert.artist,
          dateLabel: currentModalConcert.dateLabel,
          timeLabel: currentModalConcert.timeLabel || "8:00 PM",
          venue:     "Sonora Arena",
          city:      currentModalConcert.city || "Los Angeles",
          seat:      tierType === "vip" ? "VIP Section · Row A" : "General Admission",
          quantity:  qty,
          priceEach: unitPrice,
          currency:  "$"
        };

        existingTickets.unshift(newTicket);
        writeJson(KEYS.TICKETS, existingTickets);

        // Update badge counters across the site
        if (window.SONORA_UI && typeof window.SONORA_UI.refreshBadges === "function") {
          window.SONORA_UI.refreshBadges();
        }

        confirmBtn.innerHTML = `
          <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
          Booking Confirmed!
        `;
        confirmBtn.disabled = true;

        setTimeout(() => {
          const modalEl = document.getElementById("sonoraTicketModal");
          if (modalEl && window.bootstrap) {
            bootstrap.Modal.getOrCreateInstance(modalEl).hide();
          }
          confirmBtn.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m5-4a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
            Confirm Booking
          `;
          confirmBtn.disabled = false;
        }, 1100);
      });
    }
  }

  /* =========================================================================
     Cross-Tab and Page Sync
     ========================================================================= */

  function wireStorageSync() {
    window.addEventListener("storage", event => {
      if (event.key === KEYS.SAVED || event.key === KEYS.SAVED_EVENTS) {
        loadSaved();
        renderAll();
      }
    });
  }

  /* =========================================================================
     Initialization
     ========================================================================= */

  function init() {
    loadSaved();
    wireSignOut();
    wireFilterPills();
    wireSortSelect();
    wireUndoToast();
    wireBookingModal();
    wireStorageSync();
    renderAll();

    if (window.SONORA_UI && typeof window.SONORA_UI.refreshBadges === "function") {
      window.SONORA_UI.refreshBadges();
    }
  }

  document.addEventListener("DOMContentLoaded", init);

})();
