/**
 * SONORA — Live Concert Tickets
 * Venues Directory Controller (pages/venues.html)
 * Populates city filter dropdown from VENUES, renders responsive 2-column venue cards,
 * performs real-time search + city filtering with empty-state reset, and opens the
 * venue details modal on "View Info" click or ?id= deep link.
 */

(function () {
  "use strict";

  /**
   * Resolves a root-relative asset path (e.g., "images/venues/...") for use inside /pages/.
   */
  function resolveAssetPath(assetPath) {
    if (!assetPath) {
      return "";
    }
    const normalized = String(assetPath).trim().replace(/\\/g, "/");
    if (!normalized) {
      return "";
    }
    if (
      /^(?:https?:)?\/\//i.test(normalized) ||
      /^(?:data|blob):/i.test(normalized) ||
      normalized.startsWith("../") ||
      normalized.startsWith("/")
    ) {
      return normalized;
    }
    const cleanPath = normalized.replace(/^\.\//, "");
    return `../${cleanPath}`;
  }

  /**
   * Generates up to 2 uppercase initials from a venue name for image fallback visuals.
   */
  function getInitials(name) {
    const words = String(name || "")
      .trim()
      .split(/\s+/)
      .filter((word) => /[A-Za-z0-9]/.test(word));

    if (!words.length) {
      return "VN";
    }
    if (words.length === 1) {
      return words[0].slice(0, 2).toUpperCase();
    }
    return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
  }

  /**
   * Formats numeric capacity with locale grouping (e.g., 18000 -> "18,000").
   */
  function formatCapacity(capacity) {
    const numeric = Number(capacity);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      return "TBA";
    }
    return numeric.toLocaleString("en-US");
  }

  /**
   * Returns the VENUES array from SONORA_DATA or global VENUES.
   */
  function getVenuesList() {
    if (typeof SONORA_DATA !== "undefined") {
      if (Array.isArray(SONORA_DATA.VENUES)) {
        return SONORA_DATA.VENUES;
      }
      if (Array.isArray(SONORA_DATA.venues)) {
        return SONORA_DATA.venues;
      }
    }
    return typeof VENUES !== "undefined" && Array.isArray(VENUES) ? VENUES : [];
  }

  /**
   * Returns the CONCERTS array from SONORA_DATA or global CONCERTS.
   */
  function getConcertsList() {
    if (typeof SONORA_DATA !== "undefined") {
      if (Array.isArray(SONORA_DATA.CONCERTS)) {
        return SONORA_DATA.CONCERTS;
      }
      if (Array.isArray(SONORA_DATA.concerts)) {
        return SONORA_DATA.concerts;
      }
    }
    return typeof CONCERTS !== "undefined" && Array.isArray(CONCERTS) ? CONCERTS : [];
  }

  /**
   * Renders a venue image inside a container with a clean monogram fallback on load failure.
   */
  function renderVenueImage(containerEl, venue) {
    containerEl.textContent = "";

    const renderFallback = () => {
      containerEl.textContent = "";
      const fallback = document.createElement("div");
      fallback.className = "sonora-venue-image-fallback";

      const initials = document.createElement("span");
      initials.className = "sonora-venue-image-initials";
      initials.textContent = getInitials(venue.name);

      const cityLabel = document.createElement("span");
      cityLabel.className = "small text-uppercase";
      cityLabel.textContent = venue.city ? `${venue.city}, ${venue.country || ""}`.replace(/,\s*$/, "") : "Arena";

      fallback.appendChild(initials);
      fallback.appendChild(cityLabel);
      containerEl.appendChild(fallback);
    };

    const imageSrc = resolveAssetPath(venue.image);
    if (!imageSrc) {
      renderFallback();
      return;
    }

    const img = document.createElement("img");
    img.src = imageSrc;
    img.alt = `${venue.name} in ${venue.city || "concert venue"}`;
    img.loading = "lazy";
    img.addEventListener("error", renderFallback, { once: true });
    containerEl.appendChild(img);
  }

  /**
   * Populates the city filter dropdown with unique sorted cities from VENUES.
   */
  function populateCityFilter(citySelectEl, venues) {
    if (!citySelectEl) {
      return;
    }

    const uniqueCities = Array.from(
      new Set(
        venues
          .map((venue) => String(venue.city || "").trim())
          .filter(Boolean)
      )
    ).sort((a, b) => a.localeCompare(b));

    citySelectEl.textContent = "";

    const allOption = document.createElement("option");
    allOption.value = "all";
    allOption.textContent = "City: All";
    allOption.selected = true;
    citySelectEl.appendChild(allOption);

    uniqueCities.forEach((city) => {
      const option = document.createElement("option");
      option.value = city;
      option.textContent = city;
      citySelectEl.appendChild(option);
    });
  }

  /**
   * Formats an ISO concert date string for the venue modal upcoming shows list.
   */
  function formatConcertDateShort(isoString) {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) {
      return "Date TBA";
    }
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric"
    });
  }

  /**
   * Populates and displays the Bootstrap venue details modal for a given venue.
   */
  function openVenueModal(venue) {
    const modalEl = document.getElementById("venueDetailsModal");
    if (!modalEl || !venue) {
      return;
    }

    const locationTagEl = document.getElementById("venueModalLocationTag");
    const titleEl = document.getElementById("venueModalTitle");
    const imageFrameEl = document.getElementById("venueModalImageFrame");
    const locationEl = document.getElementById("venueModalLocation");
    const capacityEl = document.getElementById("venueModalCapacity");
    const parkingEl = document.getElementById("venueModalParking");
    const concertsListEl = document.getElementById("venueModalConcertsList");
    const eventsLinkEl = document.getElementById("venueModalEventsLink");

    const fullLocation = [venue.city, venue.country].filter(Boolean).join(", ");

    if (locationTagEl) {
      locationTagEl.textContent = venue.country || "Concert Venue";
    }
    if (titleEl) {
      titleEl.textContent = venue.name;
    }
    if (imageFrameEl) {
      renderVenueImage(imageFrameEl, venue);
    }
    if (locationEl) {
      locationEl.textContent = fullLocation || "Location TBA";
    }
    if (capacityEl) {
      capacityEl.textContent = `${formatCapacity(venue.capacity)} seats`;
    }
    if (parkingEl) {
      parkingEl.textContent = venue.parking || "Parking and transit details available at venue box office.";
    }
    if (eventsLinkEl) {
      eventsLinkEl.href = venue.city
        ? `events.html?search=${encodeURIComponent(venue.city)}`
        : "events.html";
    }

    if (concertsListEl) {
      concertsListEl.textContent = "";
      const venueIdLower = String(venue.id || "").toLowerCase();
      const upcomingShows = getConcertsList()
        .filter((concert) => String(concert.venueId || "").toLowerCase() === venueIdLower)
        .slice()
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

      if (!upcomingShows.length) {
        const emptyMsg = document.createElement("p");
        emptyMsg.className = "small text-muted-sonora mb-0";
        emptyMsg.textContent = "No upcoming concerts currently scheduled at this venue.";
        concertsListEl.appendChild(emptyMsg);
      } else {
        const fragment = document.createDocumentFragment();
        upcomingShows.slice(0, 5).forEach((concert) => {
          const row = document.createElement("a");
          row.className = "sonora-venue-modal-concert-row";
          row.href = `event-details.html?id=${encodeURIComponent(concert.id)}`;

          const info = document.createElement("div");
          info.className = "min-w-0";

          const title = document.createElement("div");
          title.className = "fw-semibold text-truncate";
          title.textContent = concert.title;

          const meta = document.createElement("div");
          meta.className = "small text-muted-sonora";
          meta.textContent = `${formatConcertDateShort(concert.date)} · ${concert.time || "Time TBA"}`;

          info.appendChild(title);
          info.appendChild(meta);

          const priceTag = document.createElement("span");
          priceTag.className = "sonora-tag flex-shrink-0";
          priceTag.textContent =
            typeof concert.price === "number" ? `$${concert.price.toFixed(0)}+` : "View";

          row.appendChild(info);
          row.appendChild(priceTag);
          fragment.appendChild(row);
        });
        concertsListEl.appendChild(fragment);
      }
    }

    if (typeof bootstrap !== "undefined" && bootstrap.Modal) {
      const modalInstance = bootstrap.Modal.getOrCreateInstance(modalEl);
      modalInstance.show();
    }
  }

  /**
   * Builds a single venue card element for the 2-column grid.
   */
  function createVenueCard(venue, onViewInfo) {
    const card = document.createElement("article");
    card.className = "sonora-card sonora-venue-card";

    const imgWrap = document.createElement("div");
    imgWrap.className = "sonora-card-img-wrap";
    renderVenueImage(imgWrap, venue);

    const body = document.createElement("div");
    body.className = "sonora-card-body";

    const headerRow = document.createElement("div");
    headerRow.className = "sonora-venue-card-header";

    const titleEl = document.createElement("h2");
    titleEl.className = "sonora-card-title";
    titleEl.textContent = venue.name;

    const viewBtn = document.createElement("button");
    viewBtn.type = "button";
    viewBtn.className = "btn btn-sonora-pill btn-sonora-outline sonora-venue-view-btn";
    viewBtn.dataset.venueId = venue.id;
    viewBtn.textContent = "View Info";
    viewBtn.setAttribute("aria-label", `View info for ${venue.name}`);
    viewBtn.addEventListener("click", () => {
      onViewInfo(venue);
    });

    headerRow.appendChild(titleEl);
    headerRow.appendChild(viewBtn);

    const metaEl = document.createElement("p");
    metaEl.className = "sonora-venue-card-meta mb-0";
    metaEl.textContent = `${venue.city} • Cap: ${formatCapacity(venue.capacity)}`;

    body.appendChild(headerRow);
    body.appendChild(metaEl);

    card.appendChild(imgWrap);
    card.appendChild(body);

    return card;
  }

  /**
   * Initializes the Venues page controller on DOMContentLoaded.
   */
  function initVenuesPage() {
    const venues = getVenuesList();
    const searchInput = document.getElementById("venueSearchInput");
    const citySelect = document.getElementById("venueCityFilter");
    const gridEl = document.getElementById("venuesGrid");
    const emptyStateEl = document.getElementById("venuesEmptyState");
    const emptyQueryEl = document.getElementById("venuesEmptyQuery");
    const resetBtn = document.getElementById("resetVenueFiltersBtn");

    if (!gridEl) {
      return;
    }

    populateCityFilter(citySelect, venues);

    const applyFiltersAndRender = () => {
      const rawQuery = searchInput ? searchInput.value.trim() : "";
      const queryLower = rawQuery.toLowerCase();
      const selectedCity = citySelect ? citySelect.value : "all";

      const filtered = venues.filter((venue) => {
        const cityMatches =
          selectedCity === "all" ||
          String(venue.city || "").toLowerCase() === selectedCity.toLowerCase();

        if (!cityMatches) {
          return false;
        }

        if (!queryLower) {
          return true;
        }

        const searchableText = [venue.name, venue.city, venue.country]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        return searchableText.includes(queryLower);
      });

      gridEl.textContent = "";

      if (filtered.length === 0) {
        gridEl.classList.add("d-none");
        if (emptyQueryEl) {
          emptyQueryEl.textContent = rawQuery || (selectedCity !== "all" ? selectedCity : "your search");
        }
        if (emptyStateEl) {
          emptyStateEl.classList.remove("d-none");
        }
        return;
      }

      gridEl.classList.remove("d-none");
      if (emptyStateEl) {
        emptyStateEl.classList.add("d-none");
      }

      const fragment = document.createDocumentFragment();
      filtered.forEach((venue) => {
        fragment.appendChild(createVenueCard(venue, openVenueModal));
      });
      gridEl.appendChild(fragment);
    };

    if (searchInput) {
      searchInput.addEventListener("input", applyFiltersAndRender);
    }

    if (citySelect) {
      citySelect.addEventListener("change", applyFiltersAndRender);
    }

    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        if (searchInput) {
          searchInput.value = "";
        }
        if (citySelect) {
          citySelect.value = "all";
        }
        applyFiltersAndRender();
        if (searchInput) {
          searchInput.focus();
        }
      });
    }

    applyFiltersAndRender();

    // Support deep links from event-details.html?id= -> venues.html?id=<venueId>
    const params = new URLSearchParams(window.location.search);
    const requestedVenueId = params.get("id");
    if (requestedVenueId && requestedVenueId.trim()) {
      const targetIdLower = requestedVenueId.trim().toLowerCase();
      const matchedVenue = venues.find(
        (venue) => String(venue.id || "").toLowerCase() === targetIdLower
      );
      if (matchedVenue) {
        openVenueModal(matchedVenue);
      }
    }
  }

  document.addEventListener("DOMContentLoaded", initVenuesPage);
})();
