/**
 * SONORA — Live Concert Tickets
 * Shared Vanilla JS Utilities:
 *  1. Active navigation link highlighting
 *  2. Quick search redirect to events.html?search=
 *  3. localStorage session check updating Sign In / Sign Up buttons
 *  4. Ticket / cart badge counter updates
 */

(function () {
  "use strict";

  const STORAGE_KEYS = {
    USER: "sonora_current_user",
    USERS: "sonora_users",
    LEGACY_USER: "sonora_user",
    CART: "sonora_cart"
  };

  /**
   * Determines whether the current document is located inside the /pages/ directory.
   */
  function isInPagesDirectory() {
    return /\/pages(\/|$)/i.test(window.location.pathname);
  }

  /**
   * Builds a relative URL to a file inside /pages/ regardless of whether
   * the current page is at root or already inside /pages/.
   */
  function getPagePath(filename) {
    return isInPagesDirectory() ? filename : `pages/${filename}`;
  }

  /**
   * Highlights the matching navigation link based on the current page path.
   */
  function highlightActiveNavLink() {
    const currentFile = window.location.pathname.split("/").pop() || "index.html";
    const navLinks = document.querySelectorAll("[data-nav-link]");

    navLinks.forEach((link) => {
      const targetHref = link.getAttribute("href") || "";
      const targetFile = targetHref.split("?")[0].split("/").pop();

      const aliases = (link.dataset.navMatch || "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);

      const isMatch =
        targetFile === currentFile || aliases.includes(currentFile);

      if (isMatch) {
        link.classList.add("active");
        link.setAttribute("aria-current", "page");
      } else {
        link.classList.remove("active");
        link.removeAttribute("aria-current");
      }
    });
  }

  /**
   * Wires quick search forms (navbar drawer or any [data-sonora-search-form])
   * to redirect to events.html?search=<encodedQuery>.
   */
  function initQuickSearch() {
    const searchForms = document.querySelectorAll("[data-sonora-search-form]");

    searchForms.forEach((form) => {
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const input = form.querySelector('input[type="search"], input[name="search"]');
        const query = input ? input.value.trim() : "";
        const targetUrl = getPagePath("events.html");

        if (query) {
          window.location.href = `${targetUrl}?search=${encodeURIComponent(query)}`;
        } else {
          window.location.href = targetUrl;
        }
      });
    });

    // Auto-focus the search input when the navbar search drawer opens
    const searchCollapseEl = document.getElementById("sonoraSearchDrawer");
    if (searchCollapseEl) {
      searchCollapseEl.addEventListener("shown.bs.collapse", () => {
        const input = searchCollapseEl.querySelector('input[type="search"]');
        if (input) {
          input.focus();
        }
      });
    }
  }

  /**
   * Safely parses JSON from localStorage.
   */
  function readStorageJson(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (error) {
      return fallback;
    }
  }

  /**
   * Returns the currently signed-in user object from localStorage,
   * or null if nobody is signed in.
   * Primary key written by login.html is STORAGE_KEYS.USER ("sonora_user").
   */
  function getCurrentUser() {
    if (window.SONORA_AUTH && typeof window.SONORA_AUTH.getCurrentUser === "function") {
      return window.SONORA_AUTH.getCurrentUser();
    }
    if (window.SonoraAuth && typeof window.SonoraAuth.getCurrentUser === "function") {
      return window.SonoraAuth.getCurrentUser();
    }

    const raw = window.localStorage.getItem(STORAGE_KEYS.USER);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        const email =
          typeof parsed === "string"
            ? parsed.trim().toLowerCase()
            : parsed && typeof parsed === "object" && parsed.email
              ? String(parsed.email).trim().toLowerCase()
              : "";
        if (email) {
          const users = readStorageJson(STORAGE_KEYS.USERS, []);
          if (Array.isArray(users)) {
            const matched = users.find(
              (u) => u && String(u.email || "").trim().toLowerCase() === email
            );
            if (matched) {
              return matched;
            }
          }
          if (parsed && typeof parsed === "object") {
            return parsed;
          }
        }
      } catch (_) {
        // Ignore malformed session
      }
    }

    return null;
  }

  /**
   * Checks whether a user is currently logged in based on localStorage.
   */
  function isUserLoggedIn() {
    return getCurrentUser() !== null;
  }

  /**
   * Checks localStorage for an active user session and updates
   * the Sign In / Sign Up pill buttons in the navbar.
   */
  function syncAuthButtons() {
    const authContainer = document.getElementById("sonoraAuthActions");
    if (!authContainer) {
      return;
    }

    const user = getCurrentUser();
    if (!user) {
      const signInHref = getPagePath("login.html");
      const signUpHref = `${getPagePath("login.html")}#signup`;
      authContainer.innerHTML = `
        <a href="${signInHref}" class="btn btn-sonora-pill btn-sonora-outline">Sign In</a>
        <a href="${signUpHref}" class="btn btn-sonora-pill btn-sonora-primary">Sign Up</a>
      `;
      return;
    }

    const displayName =
      typeof user === "string"
        ? user
        : user.name || (user.email ? user.email.split("@")[0] : "User");

    const safeName = escapeHtml(displayName);
    const ticketsHref = getPagePath("my-tickets.html");

    authContainer.innerHTML = `
      <a href="${ticketsHref}" class="btn btn-sonora-pill btn-sonora-outline" title="Signed in as ${safeName}">
        Hi, ${safeName}
      </a>
      <button type="button" id="sonoraSignOutBtn" class="btn btn-sonora-pill btn-sonora-primary">
        Sign Out
      </button>
    `;

    const signOutBtn = document.getElementById("sonoraSignOutBtn");
    if (signOutBtn) {
      signOutBtn.addEventListener("click", () => {
        if (window.SONORA_AUTH && typeof window.SONORA_AUTH.logoutUser === "function") {
          window.SONORA_AUTH.logoutUser();
        } else if (window.SonoraAuth && typeof window.SonoraAuth.signOut === "function") {
          window.SonoraAuth.signOut();
        } else {
          window.localStorage.removeItem(STORAGE_KEYS.USER);
          window.localStorage.removeItem(STORAGE_KEYS.LEGACY_USER);
          window.localStorage.removeItem("currentUser");
          window.localStorage.removeItem("isLoggedIn");
          window.localStorage.removeItem("user");
        }
        syncAuthButtons();
        updateTicketBadge();
      });
    }
  }

  /**
   * Delegates ticket badge updates to the shared SONORA_AUTH helper; otherwise falls back to stored tickets.
   */
  function updateTicketBadge() {
    if (window.SONORA_AUTH && typeof window.SONORA_AUTH.updateTicketBadge === "function") {
      window.SONORA_AUTH.updateTicketBadge();
    }


    let totalCount = 0;
    if (window.SonoraAuth && typeof window.SonoraAuth.getTicketCount === "function") {
      totalCount = window.SonoraAuth.getTicketCount();
    } else {
      const ticketsKey = getTicketsKey();
      if (ticketsKey) {
        const tickets = readStorageJson(ticketsKey, []);
        if (Array.isArray(tickets)) {
          totalCount = tickets.reduce((total, item) => {
            const qty =
              item && typeof item.quantity === "number" && item.quantity > 0
                ? item.quantity
                : 1;
            return total + qty;
          }, 0);
        }
      }
    }

    const badges = document.querySelectorAll(".nav-ticket-badge, .ticket-badge, [data-ticket-badge], .nav-link[href*='my-tickets'] .badge");
    badges.forEach((badge) => {
      badge.textContent = totalCount > 99 ? "99+" : String(totalCount);
      badge.classList.remove("d-none");
      badge.setAttribute("aria-label", `${totalCount} ${totalCount === 1 ? "ticket" : "tickets"}`);
    });
  }

  /**
   * Escapes HTML special characters to safely render user-supplied strings.
   */
  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /**
   * Updates footer copyright year if an element with [data-sonora-year] exists.
   */
  function updateFooterYear() {
    const yearEl = document.querySelector("[data-sonora-year]");
    if (yearEl) {
      yearEl.textContent = String(new Date().getFullYear());
    }
  }

  function initSonoraSharedUI() {
    highlightActiveNavLink();
    initQuickSearch();
    syncAuthButtons();
    updateTicketBadge();
    updateFooterYear();
  }

  // Expose public helpers so subpages can refresh session or badge counts dynamically
  window.SONORA_UI = {
    refreshAuth: syncAuthButtons,
    refreshBadges: updateTicketBadge,
    updateTicketBadge: updateTicketBadge,
    getCurrentUser: getCurrentUser,
    getPagePath: getPagePath,
    isUserLoggedIn: isUserLoggedIn,
    STORAGE_KEYS: STORAGE_KEYS
  };

  window.getCurrentUser = getCurrentUser;
  window.updateTicketBadge = updateTicketBadge;

  document.addEventListener("DOMContentLoaded", initSonoraSharedUI);

  // Refresh auth UI and ticket badge when restored from browser bfcache
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      syncAuthButtons();
      updateTicketBadge();
    }
  });

  // Sync UI if localStorage changes in another tab
  window.addEventListener("storage", (event) => {
    if (
      !event.key ||
      event.key === STORAGE_KEYS.USER ||
      event.key === STORAGE_KEYS.USERS ||
      event.key === STORAGE_KEYS.LEGACY_USER ||
      event.key === "currentUser" ||
      event.key === "isLoggedIn" ||
      event.key === "user"
    ) {
      syncAuthButtons();
      updateTicketBadge();
    }
  });
})();
