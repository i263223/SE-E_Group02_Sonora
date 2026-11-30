/**
 * SONORA — Live Concert Tickets
 * Saved Concerts Page Script (js/saved.js)
 * Displays only user-saved concerts synced with shared SONORA_DATA catalog (js/data.js)
 */

(function () {
  "use strict";

  const KEYS = {
    USER:         "sonora_user",
    SAVED:        "sonora_saved",
    SAVED_EVENTS: "savedEvents"
  };


  function resolveTicketsKey() {
    if (window.SonoraAuth && typeof window.SonoraAuth.getTicketsKey === "function") {
      return window.SonoraAuth.getTicketsKey();
    }
    return (window.SONORA_UI && typeof window.SONORA_UI.getTicketsKey === "function")
      ? window.SONORA_UI.getTicketsKey()
      : (typeof getTicketsKey === "function" ? getTicketsKey() : null);
  }


  let savedConcerts = [];
  let activeFilter  = "all";
  let activeSort    = "date-added";
  let undoTimer     = null;
  let pendingUnsave = null;
  let currentModalConcert = null;

  /* =========================================================================
     Map Shared Catalog (data.js) to Saved Concert Objects
     ========================================================================= */

  function resolveImagePath(rawImg) {
    const path = rawImg || "images/coachella.jpg";
    return path.startsWith("../") || path.startsWith("http") ? path : `../${path}`;
  }

  function mapCatalogConcertToSaved(concert, index) {
    const hasData = typeof SONORA_DATA !== "undefined";
    const lineup = hasData && typeof SONORA_DATA.getConcertLineup === "function"
      ? SONORA_DATA.getConcertLineup(concert)
      : [];
    const primaryArtist = hasData && typeof SONORA_DATA.getArtistById === "function"
      ? SONORA_DATA.getArtistById(concert.artistId)
      : null;
    const artistName = lineup.length > 1
      ? lineup.map(a => a.name).join(", ")
      : (primaryArtist ? primaryArtist.name : "Live Artist");

    const venue = hasData && typeof SONORA_DATA.getVenueById === "function"
      ? SONORA_DATA.getVenueById(concert.venueId)
      : null;

    const d = new Date(concert.date);
    const dateLabel = isNaN(d.getTime())
      ? concert.date
      : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

    const imagePath = resolveImagePath(concert.banner || concert.image);
    const fallbackRaw = hasData && typeof SONORA_DATA.getConcertBannerFallback === "function"
      ? SONORA_DATA.getConcertBannerFallback(concert)
      : "images/coachella.jpg";

    return {
      id:            `sav-${concert.id}`,
      eventId:       concert.id,
      title:         concert.title,
      artist:        artistName,
      venue:         venue ? venue.name : "Sonora Arena",
      dateLabel:     dateLabel,
      timeLabel:     concert.time || "8:00 PM",
      isoDate:       concert.date,
      city:          concert.city || null,
      genre:         concert.genre || "Live Music",
      priceFrom:     Number(concert.price) || 50,
      currency:      "$",
      status:        "Get Tickets",
      image:         imagePath,
      fallbackImage: resolveImagePath(fallbackRaw),
      savedAt:       new Date(Date.now() - index * 3600000).toISOString()
    };
  }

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

  function inMonth(iso, monthOffset) {
    const now = new Date();
    const baseMonth = (now.getFullYear() === 2026 && now.getMonth() === 10 && now.getDate() >= 20)
      ? 11
      : now.getMonth();
    const baseYear = (now.getFullYear() === 2026 && now.getMonth() === 10 && now.getDate() >= 20)
      ? 2026
      : now.getFullYear();

    const target = new Date(baseYear, baseMonth + monthOffset, 1);
    const d = parseDate(iso);
    if (!d) return false;
    return d.getFullYear() === target.getFullYear() && d.getMonth() === target.getMonth();
  }

  function syncSavedEventsKey() {
    const eventIds = savedConcerts.map(c => c.eventId || c.id);
    writeJson(KEYS.SAVED_EVENTS, eventIds);
  }

  function extractEventIds(rawList) {
    if (!Array.isArray(rawList)) return [];
    return rawList
      .map(item => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object") return item.eventId || item.id || null;
        return null;
      })
      .filter(Boolean);
  }

  /* =========================================================================
     Data Initialization (User-Saved Only — Empty When Nothing Saved)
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
      const catalogConcert = typeof SONORA_DATA !== "undefined" && typeof SONORA_DATA.getConcertById === "function"
        ? SONORA_DATA.getConcertById(concert.eventId || concert.id)
        : null;
      const usdPrice = catalogConcert && Number.isFinite(Number(catalogConcert.price))
        ? Number(catalogConcert.price)
        : Math.round((numericPrice / 100) * 100) / 100;

      return Object.assign({}, concert, {
        priceFrom: usdPrice,
        currency: "$"
      });
    }

    return Object.assign({}, concert, { currency: "$" });
  }

  function isLoggedIn() {
    return Boolean(window.SONORA_AUTH && window.SONORA_AUTH.isLoggedIn());
  }

  function loadSaved() {
    if (window.SONORA_AUTH && typeof window.SONORA_AUTH.getUserSaved === "function") {
      savedConcerts = window.SONORA_AUTH.getUserSaved().map(normalizeSavedConcert);
      return;
    }
    if (window.SonoraAuth && typeof window.SonoraAuth.getSavedConcerts === "function") {
      savedConcerts = window.SonoraAuth.getSavedConcerts().map(normalizeSavedConcert);
      return;
    }

    const partnerRaw =
      readJson(KEYS.SAVED_EVENTS, null) ??
      readJson("sonora_wishlist", null) ??
      readJson("wishlist", null);

    const rawStored = window.SONORA_AUTH.getUserSaved();
    const cleanStored = Array.isArray(rawStored)
      ? rawStored
          .filter(item => item && typeof item === "object" && !/^sav-00\d+$/.test(item.id || ""))
          .map(normalizeSavedConcert)
      : [];

    if (Array.isArray(partnerRaw) && partnerRaw.length > 0) {
      const ids = extractEventIds(partnerRaw);
      const existingMap = new Map(
        cleanStored.map(item => [item.eventId || item.id, item])
      );

      savedConcerts = ids
        .map((id, idx) => {
          if (existingMap.has(id)) return existingMap.get(id);
          const catalogConcert = typeof SONORA_DATA !== "undefined"
            ? SONORA_DATA.getConcertById(id)
            : null;
          return catalogConcert ? mapCatalogConcertToSaved(catalogConcert, idx) : null;
        })
        .filter(Boolean);

      window.SONORA_AUTH.saveUserSaved(savedConcerts);
      return;
    }

    if (Array.isArray(partnerRaw) && partnerRaw.length === 0) {
      savedConcerts = [];
      window.SONORA_AUTH.saveUserSaved([]);
      return;
    }

    savedConcerts = cleanStored;
    if (JSON.stringify(cleanStored) !== JSON.stringify(rawStored)) {
      window.SONORA_AUTH.saveUserSaved(savedConcerts);
    }
    }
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
     Render Concert Card HTML
     ========================================================================= */

  function renderConcertCard(concert) {
    const dateTime = [concert.dateLabel, concert.timeLabel].filter(Boolean).join(" · ");
    const fallbackImg = concert.fallbackImage || "../images/coachella.jpg";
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
        <div class="sonora-concert-card-banner">
          <img
            src="${escapeHtml(concert.image)}"
            alt="Promotional vinyl artwork for ${escapeHtml(concert.title)} by ${escapeHtml(concert.artist)}"
            loading="lazy"
            onerror="this.onerror=null;this.src='${escapeHtml(fallbackImg)}'"
          />
          <div class="sonora-vinyl-badge" aria-hidden="true">
            <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10"/>
              <circle cx="12" cy="12" r="3"/>
            </svg>
            <span>Vinyl</span>
          </div>
          <div class="sonora-vinyl-groove" aria-hidden="true"></div>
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

        <div class="sonora-concert-card-body">
          <h2 class="sonora-concert-card-title">${escapeHtml(concert.title)}</h2>
          <p class="sonora-concert-card-artist">${escapeHtml(concert.artist)}</p>

          <div class="sonora-concert-card-meta">
            <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <rect x="3" y="4" width="18" height="18" rx="2"/>
              <path stroke-linecap="round" d="M16 2v4M8 2v4M3 10h18"/>
            </svg>
            <span>${escapeHtml(dateTime)}</span>
          </div>

          <div class="sonora-concert-tags-row">
            <span class="sonora-genre-badge" aria-label="Genre: ${escapeHtml(concert.genre)}">${escapeHtml(concert.genre)}</span>
            ${cityHtml}
          </div>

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
     Render Empty State
     ========================================================================= */

  function renderEmptyState() {
    const isFiltered = activeFilter !== "all" && savedConcerts.length > 0;
    const title = isFiltered
      ? "No saved concerts in this timeframe"
      : "No saved concerts yet";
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
        <h3 class="sonora-empty-title">${escapeHtml(title)}</h3>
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
            Browse Concerts
          </a>
        </div>
      </div>
    `;
  }

  function renderGuestPrompt() {
    return `
      <div class="sonora-empty-state" role="status" aria-live="polite" aria-atomic="true">
        <div class="sonora-empty-icon mx-auto" aria-hidden="true">
          <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/>
          </svg>
        </div>
        <h3 class="sonora-empty-title">Sign in to view saved concerts</h3>
        <p class="sonora-empty-desc">You&rsquo;re browsing as a guest. Sign in or create an account to save shows and manage your wishlist.</p>
        <div class="sonora-empty-actions">
          <a
            href="login.html?redirect=saved.html"
            class="btn btn-sonora-pill btn-sonora-primary"
            aria-label="Sign in to view saved concerts"
          >
            Sign In
          </a>
          <a
            href="login.html?redirect=saved.html#signup"
            class="btn btn-sonora-pill btn-sonora-outline"
            aria-label="Create a SONORA account"
          >
            Create Account
          </a>
        </div>
      </div>
    `;
  }

  /* =========================================================================
     Master Render & Interactions
     ========================================================================= */

  function renderAll() {
    const signOutBtn = document.getElementById("sonoraSubnavSignOut");
    if (signOutBtn) {
      signOutBtn.hidden = !isLoggedIn();
    }

    updateFilterCounts();

    const grid = document.getElementById("savedConcertGrid");
    if (!grid) return;

    if (!isLoggedIn()) {
      grid.innerHTML = renderGuestPrompt();
      grid.style.display = "block";
      return;
    }

    const filtered = getFiltered();

    if (filtered.length === 0) {
      grid.innerHTML = renderEmptyState();
      grid.style.display = "block";
      return;
    }

    grid.style.display = "";
    grid.innerHTML = filtered.map(renderConcertCard).join("");
    wireCardInteractions(grid);
  }

  function wireCardInteractions(container) {
    container.querySelectorAll(".sonora-heart-btn").forEach(btn => {
      btn.addEventListener("click", handleUnsave);
    });

    container.querySelectorAll(".btn-get-tickets").forEach(btn => {
      btn.addEventListener("click", handleGetTickets);
    });
  }

  function handleUnsave(event) {
    event.stopPropagation();
    const btn = event.currentTarget;
    const concertId = btn.dataset.concertId;
    const idx = savedConcerts.findIndex(c => c.id === concertId);
    if (idx === -1) return;

    if (undoTimer) {
      clearTimeout(undoTimer);
      undoTimer = null;
      pendingUnsave = null;
    }

    pendingUnsave = {
      concert: Object.assign({}, savedConcerts[idx]),
      index: idx
    };

    savedConcerts.splice(idx, 1);
    if (window.SONORA_AUTH && typeof window.SONORA_AUTH.saveUserSaved === "function") {
      window.SONORA_AUTH.saveUserSaved(savedConcerts);
    } else if (window.SonoraAuth && typeof window.SonoraAuth.saveSavedConcerts === "function") {
      window.SonoraAuth.saveSavedConcerts(savedConcerts);
    } else {
      writeJson(KEYS.SAVED, savedConcerts);
      syncSavedEventsKey();
    }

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
    if (window.SONORA_AUTH && typeof window.SONORA_AUTH.saveUserSaved === "function") {
      window.SONORA_AUTH.saveUserSaved(savedConcerts);
    } else if (window.SonoraAuth && typeof window.SonoraAuth.saveSavedConcerts === "function") {
      window.SonoraAuth.saveSavedConcerts(savedConcerts);
    } else {
      writeJson(KEYS.SAVED, savedConcerts);
      syncSavedEventsKey();
    }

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
      thumb.onerror = function () {
        this.onerror = null;
        this.src = concert.fallbackImage || "../images/coachella.jpg";
      };
    }
    if (titleEl)  titleEl.textContent  = concert.title;
    if (artistEl) artistEl.textContent = concert.artist;
    if (metaEl) {
      metaEl.textContent = [concert.dateLabel, concert.city].filter(Boolean).join(" · ");
    }
    if (partnerLink) {
      partnerLink.href = `event-details.html?id=${encodeURIComponent(concert.eventId || concert.id)}`;
    }

    const qtyDisplay = document.getElementById("modalQtyDisplay");
    if (qtyDisplay) {
      qtyDisplay.textContent = "1";
      qtyDisplay.setAttribute("aria-valuenow", "1");
    }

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

    document.querySelectorAll(".sonora-tier-option").forEach(label => {
      const radio = label.querySelector("input[type='radio']");
      label.classList.toggle("is-selected", radio && radio.checked);
    });

    updateModalTotal(basePrice);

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
    btn.hidden = !isLoggedIn();

    btn.addEventListener("click", () => {
      if (window.SONORA_AUTH && typeof window.SONORA_AUTH.logoutUser === "function") {
        window.SONORA_AUTH.logoutUser();
      } else if (window.SonoraAuth && typeof window.SonoraAuth.signOut === "function") {
        window.SonoraAuth.signOut();
      } else {
        window.localStorage.removeItem(KEYS.USER);
        window.localStorage.removeItem("currentUser");
        window.localStorage.removeItem("isLoggedIn");
        window.localStorage.removeItem("user");
      }
      if (window.SONORA_UI && typeof window.SONORA_UI.refreshAuth === "function") {
        window.SONORA_UI.refreshAuth();
      }
      if (window.SONORA_AUTH && typeof window.SONORA_AUTH.updateTicketBadge === "function") {
        window.SONORA_AUTH.updateTicketBadge();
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

    const confirmBtn = document.getElementById("btnConfirmBooking");
    if (confirmBtn) {
      confirmBtn.addEventListener("click", () => {
        if (!currentModalConcert) return;
        if (!isLoggedIn()) {
          window.location.href = "login.html?redirect=saved.html";
          return;
        }

        const qtyDisplay = document.getElementById("modalQtyDisplay");
        const qty = parseInt(qtyDisplay ? qtyDisplay.textContent : "1", 10) || 1;
        const tierBaseTracker = document.getElementById("modalTierBasePrice");
        const unitPrice = tierBaseTracker
          ? Number(tierBaseTracker.dataset.price)
          : currentModalConcert.priceFrom;

        const selectedTierRadio = document.querySelector(".sonora-tier-option input[type='radio']:checked");
        const tierType = selectedTierRadio ? selectedTierRadio.value : "general";

        const ticketsKey = resolveTicketsKey();
        if (!ticketsKey) {
          alert("Please sign in or create an account to book tickets.");
          window.location.href = "login.html?redirect=saved.html";
          return;
        }

        const concertId = currentModalConcert.eventId || currentModalConcert.concertId || "";
        const catalogDetails =
          concertId &&
          window.SonoraAuth &&
          typeof window.SonoraAuth.buildConcertDetails === "function"
            ? window.SonoraAuth.buildConcertDetails(concertId)
            : null;

        const baseTitle = (catalogDetails && catalogDetails.title) || currentModalConcert.title;
        const baseArtist = (catalogDetails && catalogDetails.artist) || currentModalConcert.artist;
        const baseDateIso = (catalogDetails && catalogDetails.date) || currentModalConcert.isoDate || "";
        const baseDateLabel = (catalogDetails && catalogDetails.dateLabel) || currentModalConcert.dateLabel;
        const baseTimeLabel = (catalogDetails && catalogDetails.timeLabel) || currentModalConcert.timeLabel || "8:00 PM";
        const baseVenue = (catalogDetails && catalogDetails.venue) || currentModalConcert.venue || "Sonora Arena";
        const baseCity = (catalogDetails && catalogDetails.city) || currentModalConcert.city || "";
        const basePrice = (catalogDetails && catalogDetails.price) || currentModalConcert.priceFrom || 50;
        const finalUnitPrice = Number.isFinite(unitPrice) && unitPrice > 0 ? unitPrice : basePrice;


        const newTicket = {
          id:           `TKT-${Math.random().toString(36).substring(2, 6).toUpperCase()}-2026`,
          concertId:    concertId,
          status:       "upcoming",
          tier:         tierType === "vip" ? "VIP" : "GA",
          title:        baseTitle,
          concertTitle: baseTitle,
          artist:       baseArtist,
          artistName:   baseArtist,
          date:         baseDateIso,
          dateLabel:    baseDateLabel,
          timeLabel:    baseTimeLabel,
          venue:        baseVenue,
          city:         baseCity,
          venueLabel:   baseCity ? `${baseVenue}, ${baseCity}` : baseVenue,
          seat:         tierType === "vip" ? "VIP Section · Row A" : "General Admission",
          quantity:     qty,
          priceEach:    finalUnitPrice,
          subtotal:     Math.round(finalUnitPrice * qty * 100) / 100,
          currency:     "$"
        };

        if (window.SONORA_AUTH && typeof window.SONORA_AUTH.addUserTickets === "function") {
          window.SONORA_AUTH.addUserTickets([newTicket]);
        } else if (window.SonoraAuth && typeof window.SonoraAuth.addTicket === "function") {
          window.SonoraAuth.addTicket(newTicket);
        } else {
          const existingTickets = readJson(ticketsKey, []);
          existingTickets.unshift(newTicket);
          writeJson(ticketsKey, existingTickets);
        }

        if (window.SONORA_AUTH && typeof window.SONORA_AUTH.updateTicketBadge === "function") {
          window.SONORA_AUTH.updateTicketBadge();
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

  function wireStorageSync() {
    window.addEventListener("storage", event => {
      const userSavedKey =
        window.SonoraAuth && typeof window.SonoraAuth.getSavedKey === "function"
          ? window.SonoraAuth.getSavedKey()
          : null;
      if (

        !event.key ||
        event.key === KEYS.SAVED ||
        event.key === KEYS.SAVED_EVENTS ||
        event.key === "sonora_wishlist" ||
        event.key === "wishlist" ||
        event.key === KEYS.USER ||
        (userSavedKey && event.key === userSavedKey) ||
        (window.SONORA_AUTH &&
          (event.key === window.SONORA_AUTH.STORAGE_KEYS.CURRENT_USER ||
            event.key === window.SONORA_AUTH.STORAGE_KEYS.USERS))
      ) {
        loadSaved();
        renderAll();
      }
    });
  }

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
