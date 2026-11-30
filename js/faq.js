/**
 * SONORA — Live Concert Tickets
 * FAQ Page Logic (pages/faq.html)
 *
 * Features:
 *  1. Data-driven accordion rendered from a JS array of 10+ FAQs
 *  2. Live search filtering across questions and answers
 *  3. Category filter buttons built from the array (All / Booking / Refunds / Transfers / Payments)
 *  4. localStorage: remembers last selected category and last open question
 *  5. "Ask a question" form with email + question validation, success state, localStorage save
 */

(function () {
  "use strict";

  /* ============================================================
     FAQ DATA — stored in a plain JS array.
     Each item: { id, category, question, answer }
     Categories: Booking | Refunds | Transfers | Payments
     ============================================================ */
  var FAQ_DATA = [
    {
      id: "faq-1",
      category: "Booking",
      question: "How do I book tickets?",
      answer:
        "Booking is simple. Browse upcoming concerts on our Events page, select your preferred show, then choose your seats on the interactive seat map. Add them to your cart and proceed to checkout. You will receive digital QR-code tickets in your SONORA account under My Tickets immediately after payment is confirmed."
    },
    {
      id: "faq-2",
      category: "Refunds",
      question: "What is the refund policy?",
      answer:
        "Refunds depend on how early you cancel before the event. Cancelling 7 or more days before the concert gives you a full 100% refund. Cancelling 3 to 6 days in advance gives you a 50% refund. Cancelling within 3 days of the event is not eligible for a refund. Use the Refund Estimator on our Contact page to calculate your expected PKR refund before submitting a request."
    },
    {
      id: "faq-3",
      category: "Transfers",
      question: "Are tickets transferable?",
      answer:
        "Yes — tickets can be transferred to another person up to 24 hours before the event. Go to My Tickets, select the ticket you want to transfer, and enter the recipient's registered SONORA email address. The ticket will move to their account instantly. Transferred tickets cannot be returned or refunded."
    },
    {
      id: "faq-4",
      category: "Payments",
      question: "Is my payment secure?",
      answer:
        "Absolutely. SONORA processes all payments through PCI-DSS compliant payment gateways. Your card details are never stored on our servers. We accept Jazz Cash, EasyPaisa, Visa, Mastercard, and bank debit cards. Every transaction is protected by 3D Secure authentication."
    },
    {
      id: "faq-5",
      category: "Booking",
      question: "Can I book tickets for someone else?",
      answer:
        "Yes. During checkout you can enter the attendee's name on the ticket even if the payment comes from your account. Make sure the name matches the attendee's CNIC or passport, as venue staff may request ID at entry for some events."
    },
    {
      id: "faq-6",
      category: "Booking",
      question: "How do I find my e-ticket or QR code?",
      answer:
        "After a successful purchase your digital tickets are stored in My Tickets — you can find this link in the navigation bar. Each ticket displays a unique QR code that venue staff will scan at the gate. You can screenshot the QR code for offline access; no printout is required."
    },
    {
      id: "faq-7",
      category: "Refunds",
      question: "How long does a refund take to process?",
      answer:
        "Once a refund is approved it is initiated within 2 business days. The time for the amount to appear in your account depends on your bank or mobile wallet — typically 3 to 7 business days for bank accounts, and 1 to 2 business days for Jazz Cash or EasyPaisa wallets."
    },
    {
      id: "faq-8",
      category: "Transfers",
      question: "Can I transfer a ticket to someone outside Pakistan?",
      answer:
        "Ticket transfers are supported for any registered SONORA user, regardless of location. However, the recipient must have a valid SONORA account with a verified email address. For international events that require ID matching, the recipient's name on the ticket must match their travel document."
    },
    {
      id: "faq-9",
      category: "Payments",
      question: "Which payment methods are accepted?",
      answer:
        "SONORA accepts Jazz Cash, EasyPaisa, Visa, Mastercard, and Pakistani bank debit cards. We are working to add additional local payment options. All prices are displayed in PKR. No foreign-currency surcharges are applied to domestic transactions."
    },
    {
      id: "faq-10",
      category: "Payments",
      question: "Will I be charged any booking fees on top of the ticket price?",
      answer:
        "SONORA charges a small platform fee of PKR 50–150 per ticket depending on the event tier. This fee is shown clearly on the seat selection and cart pages before you confirm your purchase — there are no hidden charges at checkout."
    },
    {
      id: "faq-11",
      category: "Booking",
      question: "What happens if an event is cancelled by the organiser?",
      answer:
        "If an event is officially cancelled by the organiser, all ticket holders receive an automatic full refund within 5 business days — no refund request is needed. You will be notified by email and in-app notification as soon as the cancellation is confirmed."
    },
    {
      id: "faq-12",
      category: "Refunds",
      question: "Can I request a refund if the event is rescheduled?",
      answer:
        "Yes. If an event is rescheduled to a date you cannot attend, you have 48 hours from the rescheduling announcement to request a full refund. After this window closes, the standard refund policy based on days before the new event date applies."
    }
  ];

  /* ============================================================
     localStorage keys
     ============================================================ */
  var STORAGE_KEY_CATEGORY   = "sonoraFaqCategory";
  var STORAGE_KEY_OPEN_ID    = "sonoraFaqOpenItem";
  var STORAGE_KEY_QUESTIONS  = "sonoraFaqQuestions";

  /* ============================================================
     Safe localStorage helpers — wrapped in try/catch so a
     blocked or full storage never breaks the page.
     ============================================================ */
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
      // Storage blocked or quota exceeded — fail silently
    }
  }

  /* ============================================================
     Escape HTML so user-typed text is never interpreted as markup
     ============================================================ */
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* Wrap every occurrence of `term` in the text with a highlight span */
  function highlightTerm(text, term) {
    if (!term) {
      return escapeHtml(text);
    }
    // Split on the term (case-insensitive) and rejoin with highlight markup
    var escapedTerm = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    var parts = String(text).split(new RegExp("(" + escapedTerm + ")", "gi"));
    return parts.map(function (part) {
      if (part.toLowerCase() === term.toLowerCase()) {
        return '<mark class="faq-match-highlight">' + escapeHtml(part) + "</mark>";
      }
      return escapeHtml(part);
    }).join("");
  }

  /* ============================================================
     State variables
     ============================================================ */
  var currentCategory = readStorage(STORAGE_KEY_CATEGORY, "All");
  var currentQuery    = "";
  var openItemId      = readStorage(STORAGE_KEY_OPEN_ID, null);

  /* ============================================================
     DOM References (populated after DOMContentLoaded)
     ============================================================ */
  var accordionEl, categoryFiltersEl, searchInputEl, resultsCountEl,
      emptyStateEl, clearSearchBtn, askForm, askEmailInput, askQuestionInput,
      askEmailError, askQuestionError, askSuccess, askAnotherBtn;

  /* ============================================================
     Build category buttons from the unique values in FAQ_DATA
     ============================================================ */
  function buildCategoryFilters() {
    // Gather unique categories and prepend "All"
    var seen = {};
    var cats = ["All"];
    FAQ_DATA.forEach(function (faq) {
      if (!seen[faq.category]) {
        seen[faq.category] = true;
        cats.push(faq.category);
      }
    });

    categoryFiltersEl.innerHTML = "";
    cats.forEach(function (cat) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "faq-cat-btn" + (cat === currentCategory ? " active" : "");
      btn.textContent = cat;
      btn.setAttribute("aria-pressed", cat === currentCategory ? "true" : "false");

      btn.addEventListener("click", function () {
        currentCategory = cat;
        writeStorage(STORAGE_KEY_CATEGORY, currentCategory);
        // Update active state on all buttons
        categoryFiltersEl.querySelectorAll(".faq-cat-btn").forEach(function (b) {
          var isActive = b.textContent === currentCategory;
          b.classList.toggle("active", isActive);
          b.setAttribute("aria-pressed", isActive ? "true" : "false");
        });
        renderAccordion();
      });

      categoryFiltersEl.appendChild(btn);
    });
  }

  /* ============================================================
     Filter FAQ_DATA by current category and search query
     Returns an array of matching FAQ objects
     ============================================================ */
  function getFilteredFaqs() {
    var query = currentQuery.toLowerCase().trim();
    return FAQ_DATA.filter(function (faq) {
      // Category filter
      if (currentCategory !== "All" && faq.category !== currentCategory) {
        return false;
      }
      // Search filter — matches question or answer text
      if (query) {
        var haystack = (faq.question + " " + faq.answer).toLowerCase();
        return haystack.indexOf(query) !== -1;
      }
      return true;
    });
  }

  /* ============================================================
     Render accordion items for the filtered FAQ list
     ============================================================ */
  function renderAccordion() {
    var filtered = getFilteredFaqs();
    var query    = currentQuery.trim();

    // Update result counter
    var total  = FAQ_DATA.length;
    var shown  = filtered.length;
    if (query || currentCategory !== "All") {
      resultsCountEl.textContent = "Showing " + shown + " of " + total + " questions";
    } else {
      resultsCountEl.textContent = "";
    }

    // Show empty state if nothing matches
    if (filtered.length === 0) {
      accordionEl.innerHTML = "";
      emptyStateEl.classList.remove("d-none");
      return;
    }

    emptyStateEl.classList.add("d-none");
    accordionEl.innerHTML = "";

    var fragment = document.createDocumentFragment();

    filtered.forEach(function (faq) {
      var isOpen    = faq.id === openItemId;
      var collapseId = "faq-collapse-" + faq.id;
      var btnId      = "faq-btn-" + faq.id;

      // Build accordion item
      var item = document.createElement("div");
      item.className = "accordion-item" + (isOpen ? " faq-item-open" : "");
      item.setAttribute("data-faq-id", faq.id);

      // Question text with optional search highlighting
      var questionHtml = highlightTerm(faq.question, query);
      var answerHtml   = highlightTerm(faq.answer, query);

      item.innerHTML =
        '<h3 class="accordion-header" id="' + escapeHtml(btnId) + '">' +
          '<button' +
            ' class="accordion-button' + (isOpen ? "" : " collapsed") + '"' +
            ' type="button"' +
            ' data-bs-toggle="collapse"' +
            ' data-bs-target="#' + escapeHtml(collapseId) + '"' +
            ' aria-expanded="' + (isOpen ? "true" : "false") + '"' +
            ' aria-controls="' + escapeHtml(collapseId) + '"' +
          '>' +
            /* Category chip */
            '<span class="faq-item-category">' + escapeHtml(faq.category) + '</span>' +
            /* Question text */
            '<span class="flex-grow-1">' + questionHtml + '</span>' +
            /* +/× toggle icon */
            '<span class="faq-toggle-icon" aria-hidden="true">+</span>' +
          '</button>' +
        '</h3>' +
        '<div' +
          ' id="' + escapeHtml(collapseId) + '"' +
          ' class="accordion-collapse collapse' + (isOpen ? " show" : "") + '"' +
          ' aria-labelledby="' + escapeHtml(btnId) + '"' +
        '>' +
          '<div class="accordion-body">' + answerHtml + '</div>' +
        '</div>';

      // Track which item is open in localStorage when Bootstrap collapses fire
      item.addEventListener("show.bs.collapse", function () {
        openItemId = faq.id;
        writeStorage(STORAGE_KEY_OPEN_ID, openItemId);
        // Update open-item class for the accent border
        accordionEl.querySelectorAll(".accordion-item").forEach(function (el) {
          el.classList.toggle("faq-item-open", el.getAttribute("data-faq-id") === faq.id);
        });
      });

      item.addEventListener("hide.bs.collapse", function () {
        if (openItemId === faq.id) {
          openItemId = null;
          writeStorage(STORAGE_KEY_OPEN_ID, null);
        }
        item.classList.remove("faq-item-open");
      });

      fragment.appendChild(item);
    });

    accordionEl.appendChild(fragment);
  }

  /* ============================================================
     Contact form validation helpers
     ============================================================ */
  function getEmailError(value) {
    var trimmed = String(value || "").trim();
    if (!trimmed) {
      return "Please enter your email address.";
    }
    // Simple RFC-like pattern that matches valid everyday email addresses
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
      return "Please enter a valid email address.";
    }
    return "";
  }

  function getQuestionError(value) {
    var trimmed = String(value || "").trim();
    if (trimmed.length < 10) {
      return "Please enter your question (at least 10 characters).";
    }
    return "";
  }

  function setFieldState(input, errorEl, errorMsg) {
    if (!input || !errorEl) { return; }
    if (errorMsg) {
      input.classList.add("faq-invalid");
      input.classList.remove("faq-valid");
      input.setAttribute("aria-invalid", "true");
      errorEl.textContent = errorMsg;
    } else {
      input.classList.remove("faq-invalid");
      input.classList.add("faq-valid");
      input.setAttribute("aria-invalid", "false");
      errorEl.textContent = "";
    }
  }

  function clearFieldState(input, errorEl) {
    if (!input || !errorEl) { return; }
    input.classList.remove("faq-invalid", "faq-valid");
    input.setAttribute("aria-invalid", "false");
    errorEl.textContent = "";
  }

  /* ============================================================
     "Ask a question" form logic
     ============================================================ */
  function initAskForm() {
    if (!askForm) { return; }

    // Live validation while typing
    askEmailInput.addEventListener("input", function () {
      setFieldState(askEmailInput, askEmailError, getEmailError(askEmailInput.value));
    });

    askQuestionInput.addEventListener("input", function () {
      setFieldState(askQuestionInput, askQuestionError, getQuestionError(askQuestionInput.value));
    });

    // Submit
    askForm.addEventListener("submit", function (event) {
      event.preventDefault();

      var emailErr    = getEmailError(askEmailInput.value);
      var questionErr = getQuestionError(askQuestionInput.value);

      setFieldState(askEmailInput,    askEmailError,    emailErr);
      setFieldState(askQuestionInput, askQuestionError, questionErr);

      // If any error exists, focus the first invalid field and stop
      if (emailErr) {
        askEmailInput.focus();
        return;
      }
      if (questionErr) {
        askQuestionInput.focus();
        return;
      }

      // All valid — save to localStorage and show success
      var existingQ = readStorage(STORAGE_KEY_QUESTIONS, []);
      var list = Array.isArray(existingQ) ? existingQ : [];
      list.push({
        email:     askEmailInput.value.trim(),
        question:  askQuestionInput.value.trim(),
        timestamp: new Date().toISOString()
      });
      writeStorage(STORAGE_KEY_QUESTIONS, list);

      // Show success, hide form
      askForm.classList.add("d-none");
      askSuccess.classList.remove("d-none");
    });

    // "Ask another question" resets the form
    if (askAnotherBtn) {
      askAnotherBtn.addEventListener("click", function () {
        askForm.reset();
        clearFieldState(askEmailInput,    askEmailError);
        clearFieldState(askQuestionInput, askQuestionError);
        askSuccess.classList.add("d-none");
        askForm.classList.remove("d-none");
        askEmailInput.focus();
      });
    }
  }

  /* ============================================================
     Initialise everything after the DOM is ready
     ============================================================ */
  document.addEventListener("DOMContentLoaded", function () {

    // Cache DOM references
    accordionEl        = document.getElementById("faqAccordion");
    categoryFiltersEl  = document.getElementById("faqCategoryFilters");
    searchInputEl      = document.getElementById("faqSearchInput");
    resultsCountEl     = document.getElementById("faqResultsCount");
    emptyStateEl       = document.getElementById("faqEmptyState");
    clearSearchBtn     = document.getElementById("faqClearSearchBtn");
    askForm            = document.getElementById("faqAskForm");
    askEmailInput      = document.getElementById("faqAskEmail");
    askQuestionInput   = document.getElementById("faqAskQuestion");
    askEmailError      = document.getElementById("faqAskEmailError");
    askQuestionError   = document.getElementById("faqAskQuestionError");
    askSuccess         = document.getElementById("faqAskSuccess");
    askAnotherBtn      = document.getElementById("faqAskAnotherBtn");

    if (!accordionEl || !categoryFiltersEl || !searchInputEl) {
      return; // Guard — only run on the FAQ page
    }

    // Build category buttons
    buildCategoryFilters();

    // Render initial accordion (honours restored category + open item from localStorage)
    renderAccordion();

    // Live search
    searchInputEl.addEventListener("input", function () {
      currentQuery = searchInputEl.value;
      renderAccordion();
    });

    // Clear search button (shown inside the empty state)
    if (clearSearchBtn) {
      clearSearchBtn.addEventListener("click", function () {
        searchInputEl.value = "";
        currentQuery = "";
        currentCategory = "All";
        writeStorage(STORAGE_KEY_CATEGORY, currentCategory);
        // Reset active button to "All"
        categoryFiltersEl.querySelectorAll(".faq-cat-btn").forEach(function (b) {
          var isAll = b.textContent === "All";
          b.classList.toggle("active", isAll);
          b.setAttribute("aria-pressed", isAll ? "true" : "false");
        });
        renderAccordion();
        searchInputEl.focus();
      });
    }

    // Ask a question form
    initAskForm();
  });

})();
