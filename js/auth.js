/**
 * SONORA — Live Concert Tickets
 * Shared Client-Side Authentication, Tickets & Saved Concerts Helper (js/auth.js)
 *
 * Storage schema:
 *  - sonora_users: Array of { name, email, password, tickets: [], saved: [], createdAt }
 *  - sonora_current_user: Active session object { name, email, keepSignedIn, signedInAt }
 * Newly registered accounts start with no tickets or saved concerts.
 */

(function () {
  "use strict";

  const STORAGE_KEYS = {
    USERS: "sonora_users",
    CURRENT_USER: "sonora_current_user",
    USER: "sonora_user",
    ACCOUNTS: "sonora_accounts",
    CART: "sonora_cart",
    SAVED_GUEST: "savedEvents"
  };

  const LEGACY_SESSION_KEYS = [
    "sonora_user",
    "currentUser",
    "isLoggedIn",
    "user"
  ];

  const LEGACY_DUMMY_TICKET_IDS = new Set([
    "TKT-9F3A-2026",
    "TKT-4C10-2026",
    "TKT-A3D1-2026",
    "TKT-B72F-2026",
    "TKT-C8E0-2026"
  ]);

  function normalizeEmail(email) {
    return String(email || "").trim().toLowerCase();
  }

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
      return true;
    } catch (_) {
      return false;
    }
  }

  function normalizeUserRecord(user) {
    if (!user || typeof user !== "object") {
      return null;
    }
    const email = normalizeEmail(user.email);
    if (!email) {
      return null;
    }
    return {
      name: String(user.name || "").trim() || email.split("@")[0],
      email: email,
      password: typeof user.password === "string" ? user.password : "",
      tickets: Array.isArray(user.tickets) ? user.tickets : [],
      saved: Array.isArray(user.saved) ? user.saved : [],
      createdAt: user.createdAt || new Date().toISOString()
    };
  }

  /**
   * Returns all registered users from localStorage under sonora_users.
   */
  function getUsers() {
    const raw = readJson(STORAGE_KEYS.USERS, []);
    if (!Array.isArray(raw)) {
      return [];
    }
    return raw.map(normalizeUserRecord).filter(Boolean);
  }

  /**
   * Persists the registered users array to localStorage under sonora_users.
   */
  function saveUsers(users) {
    const sanitized = Array.isArray(users)
      ? users.map(normalizeUserRecord).filter(Boolean)
      : [];
    return writeJson(STORAGE_KEYS.USERS, sanitized);
  }

  /**
   * Finds a registered user by email (case-insensitive).
   */
  function findUserByEmail(email) {
    const target = normalizeEmail(email);
    if (!target) {
      return null;
    }
    return getUsers().find((u) => u.email === target) || null;
  }

  /**
   * Returns the active logged-in user record from sonora_users based on sonora_current_user,
   * or null if no valid session exists.
   */
  function getCurrentUser() {
    const raw = readJson(STORAGE_KEYS.CURRENT_USER, null);
    if (!raw) {
      return null;
    }
    const email =
      typeof raw === "string"
        ? normalizeEmail(raw)
        : normalizeEmail(raw.email);

    if (!email) {
      return null;
    }

    return findUserByEmail(email);
  }

  function isLoggedIn() {
    return getCurrentUser() !== null;
  }

  function setCurrentSession(user, keepSignedIn) {
    return writeJson(STORAGE_KEYS.CURRENT_USER, {
      name: user.name,
      email: user.email,
      keepSignedIn: Boolean(keepSignedIn),
      signedInAt: new Date().toISOString()
    });
  }

  /**
   * Registers a new user in sonora_users and starts a session in sonora_current_user.
   * Rejects duplicate emails.
   */
  function registerUser({ name, email, password }) {
    const cleanName = String(name || "").trim();
    const cleanEmail = normalizeEmail(email);
    const rawPassword = String(password || "");

    if (!cleanName || cleanName.length < 2) {
      return {
        ok: false,
        field: "name",
        error: "Enter your full name (at least 2 characters)."
      };
    }

    if (!cleanEmail) {
      return {
        ok: false,
        field: "email",
        error: "Email is required."
      };
    }

    if (rawPassword.length < 6) {
      return {
        ok: false,
        field: "password",
        error: "Password must be at least 6 characters."
      };
    }

    const users = getUsers();
    const exists = users.some((u) => u.email === cleanEmail);
    if (exists) {
      return {
        ok: false,
        field: "email",
        error: "An account with this email already exists. Please sign in instead."
      };
    }

    const newUser = {
      name: cleanName,
      email: cleanEmail,
      password: rawPassword,
      tickets: [],
      saved: [],
      createdAt: new Date().toISOString()
    };

    users.push(newUser);
    saveUsers(users);
    setCurrentSession(newUser, true);

    return { ok: true, user: newUser };
  }

  /**
   * Validates email and password against sonora_users and starts a session in sonora_current_user.
   */
  function loginUser({ email, password, keepSignedIn }) {
    const cleanEmail = normalizeEmail(email);
    const rawPassword = String(password || "");

    const user = findUserByEmail(cleanEmail);
    if (!user) {
      return {
        ok: false,
        field: "email",
        error: "No account found with this email address."
      };
    }

    if (user.password !== rawPassword) {
      return {
        ok: false,
        field: "password",
        error: "Incorrect password. Please try again."
      };
    }

    setCurrentSession(user, keepSignedIn);
    return { ok: true, user: user };
  }

  /**
   * Clears the active session from localStorage.
   */
  function logoutUser() {
    try {
      window.localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
      LEGACY_SESSION_KEYS.forEach((key) => {
        window.localStorage.removeItem(key);
      });
    } catch (_) {
      // Ignore storage errors
    }
  }

  /**
   * Updates the currently logged-in user record inside sonora_users.
   */
  function updateCurrentUser(updater) {
    const current = getCurrentUser();
    if (!current || typeof updater !== "function") {
      return null;
    }

    const users = getUsers();
    const idx = users.findIndex((u) => u.email === current.email);
    if (idx === -1) {
      return null;
    }

    const updated = normalizeUserRecord(updater(Object.assign({}, users[idx])));
    if (!updated) {
      return null;
    }

    users[idx] = updated;
    saveUsers(users);
    return updated;
  }

  function getUserTickets() {
    const user = getCurrentUser();
    return user && Array.isArray(user.tickets)
      ? user.tickets.filter((ticket) => !ticket || !LEGACY_DUMMY_TICKET_IDS.has(String(ticket.id))).slice()
      : [];
  }

  function getTicketTime(ticket) {
    if (!ticket || typeof ticket !== "object") {
      return NaN;
    }
    const dateValue = ticket.date || ticket.isoDate;
    if (dateValue) {
      const parsed = new Date(dateValue).getTime();
      if (!Number.isNaN(parsed)) {
        return parsed;
      }
    }
    if (ticket.dateLabel) {
      const dateTimeStr = ticket.timeLabel
        ? `${ticket.dateLabel} ${ticket.timeLabel}`
        : ticket.dateLabel;
      const parsedWithTime = new Date(dateTimeStr).getTime();
      if (!Number.isNaN(parsedWithTime)) {
        return parsedWithTime;
      }
      const parsedDateOnly = new Date(ticket.dateLabel).getTime();
      if (!Number.isNaN(parsedDateOnly)) {
        return parsedDateOnly;
      }
    }
    return NaN;
  }

  function isUpcomingTicket(ticket) {
    if (!ticket || typeof ticket !== "object") {
      return false;
    }
    const time = getTicketTime(ticket);
    return Number.isNaN(time) || time >= Date.now();
  }

  /**
   * Returns the number of upcoming tickets for the active user,
   * matching the "Upcoming" tab count on my-tickets.html.
   * Returns 0 if nobody is logged in.
   */
  function getTicketCount() {
    if (!getCurrentUser()) {
      return 0;
    }
    return getUserTickets().filter(isUpcomingTicket).length;
  }

  /**
   * Updates all [data-sonora-ticket-badge] elements from getTicketCount()
   * and hides the badge when the count is 0 or no user is logged in.
   */
  function updateTicketBadge() {
    const badges = document.querySelectorAll("[data-sonora-ticket-badge]");
    if (!badges.length) {
      return;
    }

    const count = getTicketCount();

    badges.forEach((badge) => {
      if (count > 0) {
        badge.textContent = count > 99 ? "99+" : String(count);
        badge.classList.remove("d-none");
        badge.setAttribute("aria-label", `${count} upcoming tickets`);
      } else {
        badge.textContent = "";
        badge.classList.add("d-none");
        badge.removeAttribute("aria-label");
      }
    });
  }

  function saveUserTickets(ticketsArray) {
    const nextTickets = Array.isArray(ticketsArray)
      ? ticketsArray.filter((ticket) => !ticket || !LEGACY_DUMMY_TICKET_IDS.has(String(ticket.id)))
      : [];
    const updated = updateCurrentUser((user) => {
      user.tickets = nextTickets;
      return user;
    });
    return Boolean(updated);
  }

  function addUserTickets(newTickets) {
    const items = Array.isArray(newTickets) ? newTickets : [];
    const updated = updateCurrentUser((user) => {
      user.tickets = user.tickets.concat(items);
      return user;
    });
    return updated ? updated.tickets : null;
  }

  function getUserSaved() {
    const user = getCurrentUser();
    return user && Array.isArray(user.saved) ? user.saved.slice() : [];
  }

  function saveUserSaved(savedArray) {
    const nextSaved = Array.isArray(savedArray) ? savedArray : [];
    const updated = updateCurrentUser((user) => {
      user.saved = nextSaved;
      return user;
    });
    return Boolean(updated);
  }

  function getTicketsKey() {
    return getCurrentUser() ? STORAGE_KEYS.USERS : null;
  }

  function getSavedKey() {
    return getCurrentUser() ? STORAGE_KEYS.USERS : null;
  }

  const ticketList = () => getUserTickets();
  const saveTicketList = (items) => {
    saveUserTickets(items);
    return getUserTickets();
  };
  const addTicketList = (items) => addUserTickets(Array.isArray(items) ? items : [items]) || [];
  const savedList = () => getUserSaved();
  const saveSavedList = (items) => {
    saveUserSaved(items);
    return getUserSaved();
  };

  window.SONORA_AUTH = {
    STORAGE_KEYS: STORAGE_KEYS,
    getUsers: getUsers,
    saveUsers: saveUsers,
    findUserByEmail: findUserByEmail,
    getCurrentUser: getCurrentUser,
    isLoggedIn: isLoggedIn,
    registerUser: registerUser,
    loginUser: loginUser,
    logoutUser: logoutUser,
    getUserTickets: getUserTickets,
    getTicketCount: getTicketCount,
    updateTicketBadge: updateTicketBadge,
    saveUserTickets: saveUserTickets,
    addUserTickets: addUserTickets,
    getUserSaved: getUserSaved,
    saveUserSaved: saveUserSaved
  };

 window.SonoraAuth = {
    STORAGE_KEYS: STORAGE_KEYS,
    getCurrentUser: getCurrentUser,
    isLoggedIn: isLoggedIn,
    getTicketsKey: getTicketsKey,
    getSavedKey: getSavedKey,
    register: (name, email) => {
      const existing = findUserByEmail(email);
      if (existing) {
        setCurrentSession(existing, true);
        return getCurrentUser();
      }
      const result = registerUser({ name, email, password: "" });
      return result.ok ? result.user : null;
    },
    login: (email, keepSignedIn) => {
      const user = findUserByEmail(email);
      if (!user) return null;
      setCurrentSession(user, keepSignedIn);
      return user;
    },
    signOut: logoutUser,
    getTickets: ticketList,
    saveTickets: saveTicketList,
    addTicket: (ticket) => addTicketList([ticket]),
    addTickets: addTicketList,
    getTicketCount: getTicketCount,
    getSavedConcerts: savedList,
    saveSavedConcerts: saveSavedList,
    saveConcert: (concert) => {
      const id = typeof concert === "string" ? concert : concert && concert.id;
      if (!id) return getUserSaved();
      const obj = typeof concert === "object" && concert !== null ? concert : { id };
      const current = getUserSaved().filter((item) => (typeof item === "string" ? item : item && item.id) !== id);
      saveUserSaved(current.concat([obj]));
      return getUserSaved();
    },
    removeSavedConcert: (id) => {
      saveUserSaved(getUserSaved().filter((item) => (typeof item === "string" ? item : item && item.id) !== id));
      return getUserSaved();
    },
    toggleSavedConcert: (concert) => {
      const id = typeof concert === "string" ? concert : concert && concert.id;
      if (!id) return false;
      const saved = getUserSaved();
      const exists = saved.some((item) => (typeof item === "string" ? item : item && item.id) === id);
      const obj = typeof concert === "object" && concert !== null ? concert : { id };
      saveUserSaved(
        exists
          ? saved.filter((item) => (typeof item === "string" ? item : item && item.id) !== id)
          : saved.concat([obj])
      );
      return !exists;
    },
    isConcertSaved: (id) => {
      return getUserSaved().some((item) => (typeof item === "string" ? item : item && item.id) === id);
    }
  };

  window.getTicketCount = getTicketCount;
  window.updateTicketBadge = updateTicketBadge;
})();