/**
 * SONORA — Live Concert Tickets
 * Client-side Account, Tickets & Saved Concerts Store (js/auth.js)
 * Exposes window.SonoraAuth using localStorage with zero hardcoded dummy tickets.
 * Newly registered accounts start completely empty (0 tickets, 0 saved concerts).
 */

(function () {
  "use strict";

  const STORAGE_KEYS = {
    USER: "sonora_user",
    ACCOUNTS: "sonora_accounts",
    CART: "sonora_cart",
    SAVED_GUEST: "savedEvents"
  };

  const LEGACY_DUMMY_TICKET_IDS = new Set([
    "TKT-9F3A-2026",
    "TKT-4C10-2026",
    "TKT-A3D1-2026",
    "TKT-B72F-2026",
    "TKT-C8E0-2026"
  ]);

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
    } catch (_) {
      // Ignore storage quota errors
    }
  }

  function normalizeEmail(email) {
    return String(email || "").trim().toLowerCase();
  }

  function formatNameFromEmail(email) {
    const localPart = String(email || "").split("@")[0] || "Fan";
    return localPart
      .replace(/[._-]+/g, " ")
      .trim()
      .replace(/\b\w/g, (char) => char.toUpperCase());
  }

  function getUserIdentifier(user) {
    if (!user) return "";
    if (typeof user === "string") {
      return user.trim().toLowerCase().replace(/\s+/g, "_");
    }
    const email = normalizeEmail(user.email);
    if (email) return email;
    if (user.name && typeof user.name === "string" && user.name.trim()) {
      return user.name.trim().toLowerCase().replace(/\s+/g, "_");
    }
    return "";
  }

  function getCurrentUser() {
    const raw = window.localStorage.getItem(STORAGE_KEYS.USER);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && (parsed.email || parsed.name)) {
          return parsed;
        }
        if (typeof parsed === "string" && parsed.trim()) {
          return {
            email: parsed.includes("@") ? normalizeEmail(parsed) : "",
            name: parsed.trim()
          };
        }
      } catch (_) {
        if (raw.trim()) {
          return {
            email: raw.includes("@") ? normalizeEmail(raw) : "",
            name: raw.trim()
          };
        }
      }
    }

    for (const fallbackKey of ["currentUser", "user"]) {
      const fallbackRaw = window.localStorage.getItem(fallbackKey);
      if (!fallbackRaw) continue;
      try {
        const parsed = JSON.parse(fallbackRaw);
        if (parsed && typeof parsed === "object" && (parsed.email || parsed.name)) {
          return parsed;
        }
        if (typeof parsed === "string" && parsed.trim()) {
          return {
            email: parsed.includes("@") ? normalizeEmail(parsed) : "",
            name: parsed.trim()
          };
        }
      } catch (_) {
        if (fallbackRaw.trim()) {
          return {
            email: fallbackRaw.includes("@") ? normalizeEmail(fallbackRaw) : "",
            name: fallbackRaw.trim()
          };
        }
      }
    }

    return null;
  }

  function isLoggedIn() {
    return getCurrentUser() !== null;
  }

  function getTicketsKey(userOverride) {
    const id = getUserIdentifier(userOverride || getCurrentUser());
    return id ? `sonora_tickets_${id}` : null;
  }

  function getSavedKey(userOverride) {
    const id = getUserIdentifier(userOverride || getCurrentUser());
    return id ? `sonora_saved_${id}` : null;
  }

  function getAccounts() {
    const accounts = readJson(STORAGE_KEYS.ACCOUNTS, []);
    return Array.isArray(accounts) ? accounts : [];
  }

  function findAccountByEmail(email) {
    const normalized = normalizeEmail(email);
    if (!normalized) return null;
    return getAccounts().find((acc) => acc && normalizeEmail(acc.email) === normalized) || null;
  }

  function upsertAccountRecord(accountData) {
    const normalized = normalizeEmail(accountData && accountData.email);
    if (!normalized) return null;

    const accounts = getAccounts();
    const existing = findAccountByEmail(normalized);
    const updated = {
      name: (accountData.name || (existing && existing.name) || formatNameFromEmail(normalized)).trim(),
      email: normalized,
      createdAt: (existing && existing.createdAt) || new Date().toISOString(),
      tickets: Array.isArray(accountData.tickets)
        ? accountData.tickets
        : (existing && Array.isArray(existing.tickets) ? existing.tickets : []),
      saved: Array.isArray(accountData.saved)
        ? accountData.saved
        : (existing && Array.isArray(existing.saved) ? existing.saved : [])
    };

    const nextAccounts = accounts.filter((acc) => acc && normalizeEmail(acc.email) !== normalized);
    nextAccounts.push(updated);
    writeJson(STORAGE_KEYS.ACCOUNTS, nextAccounts);
    return updated;
  }

  /**
   * Resolves a concert from js/data.js (SONORA_DATA) by concertId.
   */
  function buildConcertDetails(concertId) {
    if (!concertId || typeof SONORA_DATA === "undefined") {
      return null;
    }

    const concert =
      typeof SONORA_DATA.getConcertById === "function"
        ? SONORA_DATA.getConcertById(concertId)
        : null;
    if (!concert) {
      return null;
    }

    const lineup =
      typeof SONORA_DATA.getConcertLineup === "function"
        ? SONORA_DATA.getConcertLineup(concert)
        : [];
    const primaryArtist =
      typeof SONORA_DATA.getArtistById === "function"
        ? SONORA_DATA.getArtistById(concert.artistId)
        : null;
    const artistName =
      lineup.length > 1
        ? lineup.map((a) => a.name).join(", ")
        : (primaryArtist ? primaryArtist.name : "Featured Artist");

    const venue =
      typeof SONORA_DATA.getVenueById === "function"
        ? SONORA_DATA.getVenueById(concert.venueId)
        : null;

    const venueName = venue ? venue.name : concert.city || "Sonora Arena";
    const cityName = (venue && venue.city) || concert.city || "";
    const venueLabel = cityName ? `${venueName}, ${cityName}` : venueName;

    const parsedDate = concert.date ? new Date(concert.date) : null;
    const validDate = parsedDate && !Number.isNaN(parsedDate.getTime());

    const dateLabel = validDate
      ? parsedDate.toLocaleDateString("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
          year: "numeric"
        })
      : "Date TBA";

    const timeLabel =
      concert.time ||
      (validDate
        ? parsedDate.toLocaleTimeString("en-US", {
            hour: "numeric",
            minute: "2-digit",
            hour12: true
          })
        : "8:00 PM");

    const fallbackRaw =
      typeof SONORA_DATA.getConcertBannerFallback === "function"
        ? SONORA_DATA.getConcertBannerFallback(concert)
        : "images/coachella.jpg";

    return {
      concertId: concert.id,
      title: concert.title,
      artist: artistName,
      venue: venueName,
      city: cityName,
      venueLabel,
      date: concert.date,
      dateLabel,
      timeLabel,
      genre: concert.genre || "Live Music",
      price: Number(concert.price) || 0,
      image: concert.banner || concert.image || "images/coachella.jpg",
      bannerFallback: fallbackRaw
    };
  }

  function isDummyTicket(ticket) {
    if (!ticket || typeof ticket !== "object") return false;
    if (ticket.id && LEGACY_DUMMY_TICKET_IDS.has(String(ticket.id))) {
      return true;
    }
    return false;
  }

  function enrichTicketWithCatalog(ticket) {
    if (!ticket || typeof ticket !== "object") return ticket;
    const copy = Object.assign({}, ticket);
    const catalog = copy.concertId ? buildConcertDetails(copy.concertId) : null;

    if (catalog) {
      copy.concertId = catalog.concertId;
      copy.title = catalog.title;
      copy.concertTitle = catalog.title;
      copy.artist = catalog.artist;
      copy.artistName = catalog.artist;
      copy.date = copy.date || catalog.date;
      copy.dateLabel = copy.dateLabel || catalog.dateLabel;
      copy.timeLabel = copy.timeLabel || catalog.timeLabel;
      copy.venue = catalog.venue;
      copy.city = catalog.city;
      copy.venueLabel = catalog.venueLabel;
      if (typeof copy.priceEach !== "number" || Number.isNaN(copy.priceEach)) {
        copy.priceEach = catalog.price;
      }
    }

    copy.currency = "$";
    copy.quantity = Number(copy.quantity) > 0 ? Number(copy.quantity) : 1;
    return copy;
  }

  function getTickets() {
    const user = getCurrentUser();
    const key = getTicketsKey(user);
    if (!key) {
      return [];
    }

    const stored = readJson(key, null);
    let list = Array.isArray(stored) ? stored : null;

    if (!list && user && user.email) {
      const account = findAccountByEmail(user.email);
      list = account && Array.isArray(account.tickets) ? account.tickets : [];
    }

    if (!Array.isArray(list)) {
      list = [];
    }

    const cleaned = list
      .filter((t) => t && typeof t === "object" && !isDummyTicket(t))
      .map(enrichTicketWithCatalog);

    if (stored !== null && cleaned.length !== list.length) {
      writeJson(key, cleaned);
    }

    return cleaned;
  }

  function saveTickets(ticketList) {
    const user = getCurrentUser();
    const key = getTicketsKey(user);
    if (!key) {
      return [];
    }

    const cleanList = (Array.isArray(ticketList) ? ticketList : [])
      .filter((t) => t && typeof t === "object" && !isDummyTicket(t))
      .map(enrichTicketWithCatalog);

    writeJson(key, cleanList);

    if (user && user.email) {
      upsertAccountRecord({
        name: user.name,
        email: user.email,
        tickets: cleanList
      });
    }

    notifyBadgeUpdate();
    return cleanList;
  }

  function addTickets(newTickets) {
    const incoming = (Array.isArray(newTickets) ? newTickets : [newTickets])
      .filter(Boolean)
      .map(enrichTicketWithCatalog);
    if (!incoming.length) {
      return getTickets();
    }

    const existing = getTickets();
    return saveTickets(existing.concat(incoming));
  }

  function addTicket(ticket) {
    return addTickets([ticket]);
  }

  function getTicketCount() {
    if (!isLoggedIn()) {
      return 0;
    }
    const tickets = getTickets();
    return tickets.reduce((total, item) => {
      const qty =
        item && typeof item.quantity === "number" && item.quantity > 0
          ? item.quantity
          : 1;
      return total + qty;
    }, 0);
  }

  function resolveSavedEntry(rawItem, index) {
    const eventId =
      typeof rawItem === "string"
        ? rawItem
        : rawItem && typeof rawItem === "object"
          ? rawItem.eventId || rawItem.concertId || rawItem.id
          : null;

    if (!eventId || /^sav-00\d+$/.test(String(eventId))) {
      return null;
    }

    const cleanId = String(eventId).replace(/^sav-/, "");
    const catalog = buildConcertDetails(cleanId);

    if (catalog) {
      return {
        id: `sav-${catalog.concertId}`,
        eventId: catalog.concertId,
        concertId: catalog.concertId,
        title: catalog.title,
        artist: catalog.artist,
        venue: catalog.venue,
        city: catalog.city || null,
        dateLabel: catalog.dateLabel,
        timeLabel: catalog.timeLabel,
        isoDate: catalog.date,
        genre: catalog.genre,
        priceFrom: catalog.price,
        currency: "$",
        status: "Get Tickets",
        image: catalog.image.startsWith("../") ? catalog.image : `../${catalog.image}`,
        fallbackImage: catalog.bannerFallback.startsWith("../")
          ? catalog.bannerFallback
          : `../${catalog.bannerFallback}`,
        savedAt:
          (rawItem && typeof rawItem === "object" && rawItem.savedAt) ||
          new Date(Date.now() - index * 1000).toISOString()
      };
    }

    if (rawItem && typeof rawItem === "object" && rawItem.title) {
      return Object.assign({}, rawItem, { currency: "$" });
    }
    return null;
  }

  function getSavedConcerts() {
    const user = getCurrentUser();
    const key = getSavedKey(user);

    if (!key) {
      const guestIds = readJson(STORAGE_KEYS.SAVED_GUEST, []);
      return (Array.isArray(guestIds) ? guestIds : [])
        .map((id, idx) => resolveSavedEntry(id, idx))
        .filter(Boolean);
    }

    let stored = readJson(key, null);
    if (!Array.isArray(stored) && user && user.email) {
      const account = findAccountByEmail(user.email);
      stored = account && Array.isArray(account.saved) ? account.saved : [];
    }

    const list = Array.isArray(stored) ? stored : [];
    return list.map((item, idx) => resolveSavedEntry(item, idx)).filter(Boolean);
  }

  function saveSavedConcerts(savedList) {
    const user = getCurrentUser();
    const clean = (Array.isArray(savedList) ? savedList : [])
      .map((item, idx) => resolveSavedEntry(item, idx))
      .filter(Boolean);

    const key = getSavedKey(user);
    if (!key) {
      const ids = clean.map((c) => c.eventId || c.concertId).filter(Boolean);
      writeJson(STORAGE_KEYS.SAVED_GUEST, ids);
      return clean;
    }

    writeJson(key, clean);
    writeJson(
      STORAGE_KEYS.SAVED_GUEST,
      clean.map((c) => c.eventId || c.concertId).filter(Boolean)
    );

    if (user && user.email) {
      upsertAccountRecord({
        name: user.name,
        email: user.email,
        saved: clean
      });
    }

    return clean;
  }

  function isConcertSaved(concertId) {
    const cleanId = String(concertId || "").replace(/^sav-/, "");
    return getSavedConcerts().some(
      (c) => String(c.eventId || c.concertId || "") === cleanId
    );
  }

  function saveConcert(concertIdOrObj) {
    const rawId =
      typeof concertIdOrObj === "string"
        ? concertIdOrObj
        : concertIdOrObj && (concertIdOrObj.eventId || concertIdOrObj.concertId || concertIdOrObj.id);
    const cleanId = String(rawId || "").replace(/^sav-/, "");
    if (!cleanId) return getSavedConcerts();

    const current = getSavedConcerts();
    if (current.some((c) => String(c.eventId || c.concertId) === cleanId)) {
      return current;
    }

    const entry = resolveSavedEntry(
      typeof concertIdOrObj === "object"
        ? Object.assign({}, concertIdOrObj, { eventId: cleanId, savedAt: new Date().toISOString() })
        : { eventId: cleanId, savedAt: new Date().toISOString() },
      0
    );
    if (!entry) return current;

    return saveSavedConcerts([entry].concat(current));
  }

  function removeSavedConcert(concertId) {
    const cleanId = String(concertId || "").replace(/^sav-/, "");
    const filtered = getSavedConcerts().filter(
      (c) =>
        String(c.eventId || "") !== cleanId &&
        String(c.concertId || "") !== cleanId &&
        String(c.id || "") !== String(concertId)
    );
    return saveSavedConcerts(filtered);
  }

  function toggleSavedConcert(concertId) {
    if (isConcertSaved(concertId)) {
      removeSavedConcert(concertId);
      return false;
    }
    saveConcert(concertId);
    return true;
  }

  function register(fullName, email) {
    const cleanEmail = normalizeEmail(email);
    const cleanName = String(fullName || "").trim() || formatNameFromEmail(cleanEmail);

    const existing = findAccountByEmail(cleanEmail);
    const account = existing
      ? upsertAccountRecord({ name: cleanName, email: cleanEmail })
      : upsertAccountRecord({
          name: cleanName,
          email: cleanEmail,
          tickets: [],
          saved: []
        });

    if (!existing) {
      writeJson(getTicketsKey({ email: cleanEmail }), []);
      writeJson(getSavedKey({ email: cleanEmail }), []);
      writeJson(STORAGE_KEYS.SAVED_GUEST, []);
    }

    const userPayload = {
      name: account ? account.name : cleanName,
      email: cleanEmail,
      keepSignedIn: true,
      signedInAt: new Date().toISOString()
    };

    writeJson(STORAGE_KEYS.USER, userPayload);
    syncSavedEventsForCurrentUser();
    notifyAuthAndBadges();
    return userPayload;
  }

  function login(email, keepSignedIn) {
    const cleanEmail = normalizeEmail(email);
    const existing = findAccountByEmail(cleanEmail);
    const resolvedName = existing ? existing.name : formatNameFromEmail(cleanEmail);

    if (!existing) {
      upsertAccountRecord({
        name: resolvedName,
        email: cleanEmail,
        tickets: [],
        saved: []
      });
      if (!readJson(getTicketsKey({ email: cleanEmail }), null)) {
        writeJson(getTicketsKey({ email: cleanEmail }), []);
      }
      if (!readJson(getSavedKey({ email: cleanEmail }), null)) {
        writeJson(getSavedKey({ email: cleanEmail }), []);
      }
    }

    const userPayload = {
      name: resolvedName,
      email: cleanEmail,
      keepSignedIn: Boolean(keepSignedIn),
      signedInAt: new Date().toISOString()
    };

    writeJson(STORAGE_KEYS.USER, userPayload);
    syncSavedEventsForCurrentUser();
    notifyAuthAndBadges();
    return userPayload;
  }

  function syncSavedEventsForCurrentUser() {
    const user = getCurrentUser();
    if (!user) {
      writeJson(STORAGE_KEYS.SAVED_GUEST, []);
      return;
    }
    const saved = getSavedConcerts();
    writeJson(
      STORAGE_KEYS.SAVED_GUEST,
      saved.map((c) => c.eventId || c.concertId).filter(Boolean)
    );
  }

  function signOut() {
    window.localStorage.removeItem(STORAGE_KEYS.USER);
    window.localStorage.removeItem("currentUser");
    window.localStorage.removeItem("isLoggedIn");
    window.localStorage.removeItem("user");
    writeJson(STORAGE_KEYS.SAVED_GUEST, []);
    notifyAuthAndBadges();
  }

  function notifyBadgeUpdate() {
    if (window.SONORA_UI && typeof window.SONORA_UI.updateTicketBadge === "function") {
      window.SONORA_UI.updateTicketBadge();
    } else if (typeof window.updateTicketBadge === "function") {
      window.updateTicketBadge();
    }
  }

  function notifyAuthAndBadges() {
    if (window.SONORA_UI && typeof window.SONORA_UI.refreshAuth === "function") {
      window.SONORA_UI.refreshAuth();
    }
    notifyBadgeUpdate();
  }

  window.SonoraAuth = {
    STORAGE_KEYS,
    getCurrentUser,
    isLoggedIn,
    getTicketsKey,
    getSavedKey,
    findAccountByEmail,
    register,
    login,
    signOut,
    buildConcertDetails,
    getTickets,
    saveTickets,
    addTicket,
    addTickets,
    getTicketCount,
    getSavedConcerts,
    saveSavedConcerts,
    saveConcert,
    removeSavedConcert,
    toggleSavedConcert,
    isConcertSaved
  };
})();
