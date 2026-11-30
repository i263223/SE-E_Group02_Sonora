/**
 * SONORA — Live Concert Tickets
 * Contact Page Logic (pages/contact.html):
 *  1. 4-state contact form validation (default, error, valid, success)
 *  2. localStorage persistence for sent messages and auto-saved draft
 *  3. Refund Policy rules array & USD refund estimator with localStorage memory
 */

(function () {
  "use strict";

  // localStorage keys
  const SENT_MESSAGES_KEY = "sonoraContactMessages";
  const DRAFT_KEY = "sonoraContactDraft";
  const ESTIMATOR_KEY = "sonoraRefundEstimator";

  // Refund rules stored in a JS array as required
  const REFUND_RULES = [
    {
      id: "7-plus",
      label: "7 or more days before event",
      percent: 100,
      note: "Full refund (100%) applies when cancelled 7 or more days before the concert."
    },
    {
      id: "3-to-6",
      label: "3 to 6 days before event",
      percent: 50,
      note: "Half refund (50%) applies when cancelled 3 to 6 days before the concert."
    },
    {
      id: "under-3",
      label: "Under 3 days before event",
      percent: 0,
      note: "No refund (0%) is available within 3 days of the concert date."
    }
  ];

  // Safe localStorage helpers wrapped in try/catch so blocked storage never breaks the page
  function readStorage(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      return false;
    }
  }

  function removeStorage(key) {
    try {
      window.localStorage.removeItem(key);
    } catch (error) {
      // Ignore if storage is blocked
    }
  }

  // Validate a single contact field and return an error string (or "" if valid)
  function getFieldError(fieldName, value) {
    const trimmed = String(value || "").trim();

    if (fieldName === "name") {
      if (trimmed.length < 2) {
        return "Please enter your name (at least 2 characters).";
      }
      return "";
    }

    if (fieldName === "email") {
      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
      if (!emailPattern.test(trimmed)) {
        return "Please enter a valid email address.";
      }
      return "";
    }

    if (fieldName === "message") {
      if (trimmed.length < 10) {
        return "Please enter a message (at least 10 characters).";
      }
      return "";
    }

    return "";
  }

  // Apply visual + ARIA error/valid state to one input element
  function setFieldState(inputEl, errorEl, errorMessage) {
    if (!inputEl || !errorEl) {
      return;
    }

    if (errorMessage) {
      inputEl.classList.add("is-invalid-sonora");
      inputEl.classList.remove("is-valid-sonora");
      inputEl.setAttribute("aria-invalid", "true");
      errorEl.textContent = errorMessage;
    } else {
      inputEl.classList.remove("is-invalid-sonora");
      inputEl.classList.add("is-valid-sonora");
      inputEl.setAttribute("aria-invalid", "false");
      errorEl.textContent = "";
    }
  }

  // Reset a field back to State 1 (neutral default)
  function clearFieldState(inputEl, errorEl) {
    if (!inputEl || !errorEl) {
      return;
    }
    inputEl.classList.remove("is-invalid-sonora", "is-valid-sonora");
    inputEl.setAttribute("aria-invalid", "false");
    errorEl.textContent = "";
  }

  // Format a number in USD (e.g., $89.00 or $50.00)
  function formatUsd(amount) {
    const safeAmount = Number.isFinite(Number(amount)) ? Number(amount) : 0;
    const formatted = safeAmount.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return `$${formatted}`;
  }

  function initContactForm() {
    const form = document.getElementById("contactForm");
    const nameInput = document.getElementById("contactName");
    const emailInput = document.getElementById("contactEmail");
    const messageInput = document.getElementById("contactMessage");

    const nameError = document.getElementById("contactNameError");
    const emailError = document.getElementById("contactEmailError");
    const messageError = document.getElementById("contactMessageError");

    const draftStatusText = document.getElementById("draftStatusText");
    const successCard = document.getElementById("contactSuccessCard");
    const successGreeting = document.getElementById("contactSuccessGreeting");
    const sendAnotherBtn = document.getElementById("sendAnotherBtn");

    if (
      !form ||
      !nameInput ||
      !emailInput ||
      !messageInput ||
      !nameError ||
      !emailError ||
      !messageError ||
      !successCard ||
      !successGreeting ||
      !sendAnotherBtn
    ) {
      return;
    }

    const fields = [
      { key: "name", input: nameInput, errorEl: nameError },
      { key: "email", input: emailInput, errorEl: emailError },
      { key: "message", input: messageInput, errorEl: messageError }
    ];

    function updateDraftIndicator(hasDraft) {
      if (!draftStatusText) {
        return;
      }
      if (hasDraft) {
        draftStatusText.classList.remove("d-none");
      } else {
        draftStatusText.classList.add("d-none");
      }
    }

    function saveDraft() {
      const draft = {
        name: nameInput.value,
        email: emailInput.value,
        message: messageInput.value
      };
      const hasContent = Boolean(
        draft.name.trim() || draft.email.trim() || draft.message.trim()
      );

      if (hasContent) {
        const saved = writeStorage(DRAFT_KEY, draft);
        updateDraftIndicator(saved);
      } else {
        removeStorage(DRAFT_KEY);
        updateDraftIndicator(false);
      }
    }

    // Restore unfinished draft after page reload
    const savedDraft = readStorage(DRAFT_KEY, null);
    if (savedDraft && typeof savedDraft === "object") {
      if (typeof savedDraft.name === "string") {
        nameInput.value = savedDraft.name;
      }
      if (typeof savedDraft.email === "string") {
        emailInput.value = savedDraft.email;
      }
      if (typeof savedDraft.message === "string") {
        messageInput.value = savedDraft.message;
      }

      const hasRestoredText = Boolean(
        nameInput.value.trim() || emailInput.value.trim() || messageInput.value.trim()
      );
      updateDraftIndicator(hasRestoredText);
    }

    // Live validation while typing + draft saving
    fields.forEach(({ key, input, errorEl }) => {
      input.addEventListener("input", () => {
        saveDraft();
        const err = getFieldError(key, input.value);
        setFieldState(input, errorEl, err);
      });
    });

    // Submit handler
    form.addEventListener("submit", (event) => {
      event.preventDefault();

      let firstInvalidInput = null;

      fields.forEach(({ key, input, errorEl }) => {
        const err = getFieldError(key, input.value);
        setFieldState(input, errorEl, err);
        if (err && !firstInvalidInput) {
          firstInvalidInput = input;
        }
      });

      // State 2: Error state — do not submit and focus first invalid field
      if (firstInvalidInput) {
        firstInvalidInput.focus();
        return;
      }

      // State 3 -> State 4: Valid form submitted
      const trimmedName = nameInput.value.trim();
      const firstName = trimmedName.split(/\s+/)[0] || "Friend";

      // Save sent message to localStorage under sonoraContactMessages
      const existingMessages = readStorage(SENT_MESSAGES_KEY, []);
      const messageList = Array.isArray(existingMessages) ? existingMessages : [];
      messageList.push({
        name: trimmedName,
        email: emailInput.value.trim(),
        message: messageInput.value.trim(),
        timestamp: new Date().toISOString()
      });
      writeStorage(SENT_MESSAGES_KEY, messageList);

      // Clear draft after successful send
      removeStorage(DRAFT_KEY);
      updateDraftIndicator(false);

      // Show success state card replacing the form
      successGreeting.textContent = `Thank you, ${firstName}!`;
      form.classList.add("d-none");
      successCard.classList.remove("d-none");
    });

    // Reset back to State 1 (Default empty form)
    sendAnotherBtn.addEventListener("click", () => {
      form.reset();
      removeStorage(DRAFT_KEY);
      updateDraftIndicator(false);
      fields.forEach(({ input, errorEl }) => clearFieldState(input, errorEl));

      successCard.classList.add("d-none");
      form.classList.remove("d-none");
      nameInput.focus();
    });
  }

  function initRefundEstimator() {
    const rulesListEl = document.getElementById("refundRulesList");
    const estimatorForm = document.getElementById("refundEstimatorForm");
    const priceInput = document.getElementById("refundTicketPrice");
    const priceError = document.getElementById("refundPriceError");
    const daysSelect = document.getElementById("refundDaysSelect");
    const resultCard = document.getElementById("refundResultCard");
    const amountOutput = document.getElementById("refundAmountOutput");
    const percentBadge = document.getElementById("refundPercentBadge");
    const ruleNote = document.getElementById("refundRuleNote");

    if (
      !rulesListEl ||
      !priceInput ||
      !priceError ||
      !daysSelect ||
      !resultCard ||
      !amountOutput ||
      !percentBadge ||
      !ruleNote
    ) {
      return;
    }

    // Populate the policy summary list and <select> options from REFUND_RULES
    REFUND_RULES.forEach((rule) => {
      const li = document.createElement("li");
      li.className = "sonora-refund-rule-item";

      const labelSpan = document.createElement("span");
      labelSpan.textContent = rule.label;

      const percentSpan = document.createElement("span");
      percentSpan.className = "sonora-refund-rule-percent";
      percentSpan.textContent = `${rule.percent}% refund`;

      li.appendChild(labelSpan);
      li.appendChild(percentSpan);
      rulesListEl.appendChild(li);

      const option = document.createElement("option");
      option.value = rule.id;
      option.textContent = rule.label;
      daysSelect.appendChild(option);
    });

    function validatePrice(rawValue) {
      const trimmed = String(rawValue || "").trim();
      if (!trimmed) {
        return { valid: false, error: "Please enter a ticket price in USD." };
      }

      const parsed = Number(trimmed);
      if (!Number.isFinite(parsed)) {
        return { valid: false, error: "Please enter a valid numeric ticket price." };
      }

      if (parsed <= 0) {
        return { valid: false, error: "Ticket price must be greater than $0." };
      }

      return { valid: true, amount: parsed };
    }

    function updateEstimator(showErrorOnEmpty) {
      const check = validatePrice(priceInput.value);
      const selectedRule =
        REFUND_RULES.find((rule) => rule.id === daysSelect.value) || REFUND_RULES[0];

      // Remember the latest entered values in localStorage
      writeStorage(ESTIMATOR_KEY, {
        price: priceInput.value,
        daysRuleId: selectedRule.id,
        currency: "USD"
      });

      if (!check.valid) {
        resultCard.classList.add("d-none");

        if (priceInput.value.trim() === "" && !showErrorOnEmpty) {
          clearFieldState(priceInput, priceError);
        } else {
          setFieldState(priceInput, priceError, check.error);
        }
        return;
      }

      setFieldState(priceInput, priceError, "");
      const refundAmount = (check.amount * selectedRule.percent) / 100;

      amountOutput.textContent = formatUsd(refundAmount);
      percentBadge.textContent = `${selectedRule.percent}% Refund`;
      ruleNote.textContent = selectedRule.note;
      resultCard.classList.remove("d-none");
    }

    // Restore previous estimator values from localStorage (migrating legacy PKR values if present)
    const savedEstimator = readStorage(ESTIMATOR_KEY, null);
    if (savedEstimator && typeof savedEstimator === "object") {
      if (typeof savedEstimator.daysRuleId === "string") {
        const hasRule = REFUND_RULES.some((r) => r.id === savedEstimator.daysRuleId);
        if (hasRule) {
          daysSelect.value = savedEstimator.daysRuleId;
        }
      }
      if (typeof savedEstimator.price === "string" && savedEstimator.price !== "") {
        const numericSaved = Number(savedEstimator.price);
        if (savedEstimator.currency !== "USD" && Number.isFinite(numericSaved) && numericSaved >= 500) {
          priceInput.value = (numericSaved / 100).toFixed(2);
        } else {
          priceInput.value = savedEstimator.price;
        }
        updateEstimator(true);
      }
    }

    if (estimatorForm) {
      estimatorForm.addEventListener("submit", (event) => {
        event.preventDefault();
        updateEstimator(true);
      });
    }

    priceInput.addEventListener("input", () => updateEstimator(true));
    daysSelect.addEventListener("change", () => {
      // Only show empty error if the user already interacted with price
      const hadInput = priceInput.value.trim() !== "" || priceInput.classList.contains("is-invalid-sonora");
      updateEstimator(hadInput);
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initContactForm();
    initRefundEstimator();
  });
})();
