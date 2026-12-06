// File: js/modules/submission_dispatcher.js
import { HUB_CONFIG } from "../config.js";

export class SubmissionDispatcher {
  constructor(formEl, dropzoneManager) {
    this.formEl = formEl;
    this.dropzoneManager = dropzoneManager;
    this.submitButton = formEl.querySelector("#submit-btn") || formEl.querySelector("#submit-button");
    this.originalButtonHtml = this.submitButton ? this.submitButton.innerHTML : "<span>Submit Support Ticket</span>";
    this.resultEl = document.getElementById("submission-result");
    this.successModal = document.getElementById("success-modal");
    this.ticketIdEl = document.getElementById("ticket-id");
    this.closeModalBtn = document.getElementById("close-modal-btn");
    this.copyTicketBtn = document.getElementById("copy-ticket-btn");
    this.lastTicketId = "";
    this.bindEvents();
  }

  bindEvents() {
    this.formEl.addEventListener("submit", (e) => {
      e.preventDefault();
      this.handleSubmit();
    });

    if (this.closeModalBtn && this.successModal) {
      this.closeModalBtn.addEventListener("click", () => {
        this.successModal.classList.add("hidden");
      });
    }

    if (this.copyTicketBtn) {
      this.copyTicketBtn.addEventListener("click", () => {
        this.copyTicketId(this.copyTicketBtn, this.ticketIdEl?.textContent || this.lastTicketId);
      });
    }
  }

  async handleSubmit() {
    this.clearResultBanner();
    if (!this.validateForm()) return;

    this.showLoadingState();

    try {
      const formData = this.prepareFormData();
      const response = await this.sendFormData(formData);
      this.handleSuccess(response);
    } catch (error) {
      this.handleError(error);
    } finally {
      this.resetSubmitButton();
    }
  }

  validateForm() {
    const email = (this.formEl.querySelector("#input-email")?.value || "").trim();
    const subject = (this.formEl.querySelector("#input-subject")?.value || "").trim();
    const description = (this.formEl.querySelector("#input-description")?.value || "").trim();

    if (!email || !subject || !description) {
      this.renderErrorBanner("Please fill in your Email, Subject, and Description before submitting.");
      return false;
    }

    const rateLimitKey = HUB_CONFIG.STORAGE_KEYS.RATE_LIMIT;
    let rateLimitData = { timestamps: [] };
    try {
      rateLimitData = JSON.parse(localStorage.getItem(rateLimitKey) || "null") || { timestamps: [] };
    } catch {
      rateLimitData = { timestamps: [] };
    }

    const now = Date.now();
    const tenMinutesAgo = now - 10 * 60 * 1000;
    const recentSubmissions = (rateLimitData.timestamps || []).filter((ts) => ts > tenMinutesAgo);

    if (recentSubmissions.length >= HUB_CONFIG.LIMITS.MAX_TICKETS_PER_10_MIN) {
      this.renderErrorBanner(
        `You have reached the maximum number of submissions (${HUB_CONFIG.LIMITS.MAX_TICKETS_PER_10_MIN} per 10 minutes). Please try again shortly.`
      );
      return false;
    }

    return true;
  }

  prepareFormData() {
    const formData = new FormData(this.formEl);

    const inlineLogs = this.dropzoneManager.inlineTextLogs || [];
    if (inlineLogs.length > 0) {
      formData.append("inline_logs", JSON.stringify(inlineLogs));
    }

    const binaryFiles = this.dropzoneManager.binaryFiles || [];
    binaryFiles.forEach((file) => formData.append("attachments", file));

    const ticketId = this.generateTicketId();
    this.lastTicketId = ticketId;
    formData.append("_subject", this.generateEmailSubject(ticketId));
    formData.append("ticket_id", ticketId);

    const hiddenTicketInput = this.formEl.querySelector("input[name='ticket_id']");
    if (hiddenTicketInput) {
      hiddenTicketInput.value = ticketId;
    }

    return formData;
  }

  generateTicketId() {
    const year = new Date().getFullYear();
    const randomPart = Math.floor(Math.random() * 0xFFFF).toString(16).toUpperCase().padStart(4, "0");
    return `SNIP-${year}-${randomPart}`;
  }

  generateEmailSubject(ticketId) {
    const activeTabBtn = document.querySelector("#ticket-tabs button.active");
    const category = activeTabBtn ? activeTabBtn.dataset.tab : "bug";
    const versionEl = this.formEl.querySelector("#input-app-version");
    const version = versionEl && versionEl.value ? versionEl.value : "Web";
    const subject = this.formEl.querySelector("#input-subject")?.value || "User Submission";

    return `[SnipSonic Support][${ticketId}][${category.toUpperCase()}][v${version}] ${subject}`;
  }

  async readFilesAsBase64() {
    const files = this.dropzoneManager.binaryFiles || [];
    const reads = files.map((file) => new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const resultStr = String(e.target?.result || "");
        const commaIdx = resultStr.indexOf(",");
        resolve({
          name: file.name,
          type: file.type || "application/octet-stream",
          base64: commaIdx >= 0 ? resultStr.slice(commaIdx + 1) : resultStr
        });
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    }));
    const results = await Promise.all(reads);
    return results.filter(Boolean);
  }

  buildTicketDescription() {
    const nameVal = (this.formEl.querySelector("#input-name")?.value || "").trim();
    const rawDescription = (this.formEl.querySelector("#input-description")?.value || "").trim();
    const parts = [];

    if (nameVal) {
      parts.push(`**Name:** ${nameVal}`);
    }
    parts.push(rawDescription);

    const inlineLogs = this.dropzoneManager.inlineTextLogs || [];
    if (inlineLogs.length > 0) {
      const logBlocks = inlineLogs.map((item) => `### Log: ${item.name}\n\`\`\`\n${item.content}\n\`\`\``);
      parts.push(`---\n\n${logBlocks.join("\n\n")}`);
    }

    return parts.join("\n\n");
  }

  async sendFormData(formData) {
    const isGasActive = HUB_CONFIG.PROVIDER === "GOOGLE_APPS_SCRIPT" &&
      !HUB_CONFIG.ENDPOINTS.GOOGLE_APPS_SCRIPT.includes("YOUR_SCRIPT_ID");

    if (isGasActive) {
      const endpoint = HUB_CONFIG.ENDPOINTS.GOOGLE_APPS_SCRIPT;
      const attachments = await this.readFilesAsBase64();
      const activeTabBtn = document.querySelector("#ticket-tabs button.active");
      const category = activeTabBtn ? activeTabBtn.dataset.tab : "bug";

      let telemetry = {};
      const telEl = this.formEl.querySelector("#hidden-telemetry-json");
      if (telEl && telEl.value) {
        try { telemetry = JSON.parse(telEl.value); } catch {}
      }

      const payload = {
        ticket_id: this.lastTicketId,
        category,
        email: (this.formEl.querySelector("#input-email")?.value || "").trim(),
        subject: (this.formEl.querySelector("#input-subject")?.value || "").trim(),
        description: this.buildTicketDescription(),
        app_version: (this.formEl.querySelector("#input-app-version") || {}).value || "Web",
        telemetry,
        attachments
      };

      const response = await fetch(endpoint, {
        method: "POST",
        body: JSON.stringify(payload)
      });

      const rawText = await response.text();
      let parsed;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        throw new Error(response.ok ? "Unexpected response from support server." : `Server error (${response.status})`);
      }
      if (!response.ok) {
        throw new Error(parsed?.message || `Server error (${response.status})`);
      }
      return parsed;
    }

    const endpoint = HUB_CONFIG.ENDPOINTS.FORMSUBMIT;
    const response = await fetch(endpoint, {
      method: "POST",
      body: formData
    });
    return response.json();
  }

  handleSuccess(response) {
    const isSuccess =
      response?.success === "true" ||
      response?.success === true ||
      response?.code === 200 ||
      response?.ok === true ||
      response?.status === "success";

    if (!isSuccess) {
      throw new Error(response?.message || "Failed to submit the support ticket.");
    }

    const ticketIdInput = this.formEl.querySelector("input[name='ticket_id']");
    const ticketId = (ticketIdInput && ticketIdInput.value) || this.lastTicketId || "SNIP-CONFIRMED";

    this.renderSuccessBanner(ticketId);
    this.formEl.reset();
    this.dropzoneManager.binaryFiles = [];
    this.dropzoneManager.inlineTextLogs = [];
    this.dropzoneManager.updateFileList();

    const rateLimitKey = HUB_CONFIG.STORAGE_KEYS.RATE_LIMIT;
    let rateLimitData = { timestamps: [] };
    try {
      rateLimitData = JSON.parse(localStorage.getItem(rateLimitKey) || "null") || { timestamps: [] };
    } catch {
      rateLimitData = { timestamps: [] };
    }
    const tenMinutesAgo = Date.now() - 10 * 60 * 1000;
    rateLimitData.timestamps = (rateLimitData.timestamps || []).filter((ts) => ts > tenMinutesAgo);
    rateLimitData.timestamps.push(Date.now());
    localStorage.setItem(rateLimitKey, JSON.stringify(rateLimitData));
  }

  renderSuccessBanner(ticketId) {
    if (this.successModal && this.ticketIdEl) {
      this.ticketIdEl.textContent = ticketId;
      this.successModal.classList.remove("hidden");
    }

    if (!this.resultEl) return;
    this.resultEl.className = "mt-6 p-5 rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-950 text-left";
    this.resultEl.innerHTML = "";

    const headerRow = document.createElement("div");
    headerRow.className = "flex items-start justify-between gap-3";

    const infoCol = document.createElement("div");
    const title = document.createElement("p");
    title.className = "text-sm font-bold text-emerald-900";
    title.textContent = "Ticket submitted successfully";

    const sub = document.createElement("p");
    sub.className = "text-xs text-emerald-800 mt-1";
    sub.textContent = "Our engineering team has received your report. Keep your reference ID below:";

    infoCol.appendChild(title);
    infoCol.appendChild(sub);

    const dismissBtn = document.createElement("button");
    dismissBtn.type = "button";
    dismissBtn.id = "close-modal-btn";
    dismissBtn.setAttribute("aria-label", "Dismiss confirmation");
    dismissBtn.className = "text-emerald-700 hover:text-emerald-950 p-1 rounded cursor-pointer";
    dismissBtn.textContent = "✕";
    dismissBtn.addEventListener("click", () => this.clearResultBanner());

    headerRow.appendChild(infoCol);
    headerRow.appendChild(dismissBtn);

    const actionRow = document.createElement("div");
    actionRow.className = "mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white border border-emerald-200 px-3.5 py-2.5";

    const codeEl = document.createElement("code");
    codeEl.id = "ticket-id";
    codeEl.className = "font-mono text-xs sm:text-sm font-bold text-emerald-900 select-all";
    codeEl.textContent = ticketId;

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.id = "copy-ticket-btn";
    copyBtn.className = "px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition cursor-pointer";
    copyBtn.textContent = "Copy Ticket ID";
    copyBtn.addEventListener("click", () => this.copyTicketId(copyBtn, ticketId));

    actionRow.appendChild(codeEl);
    actionRow.appendChild(copyBtn);

    this.resultEl.appendChild(headerRow);
    this.resultEl.appendChild(actionRow);
    this.resultEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  renderErrorBanner(message) {
    if (!this.resultEl) {
      alert(message);
      return;
    }
    this.resultEl.className = "mt-6 p-4 rounded-2xl border border-red-200 bg-red-50 text-red-900 text-left text-xs sm:text-sm";
    this.resultEl.innerHTML = "";

    const title = document.createElement("p");
    title.className = "font-bold text-red-900";
    title.textContent = "Unable to submit support ticket";

    const detail = document.createElement("p");
    detail.className = "mt-1 text-red-800";
    detail.textContent = message;

    const hint = document.createElement("p");
    hint.className = "mt-2 text-xs text-red-700";
    hint.textContent = "Please try again or email snipsonic.studio@gmail.com directly.";

    this.resultEl.appendChild(title);
    this.resultEl.appendChild(detail);
    this.resultEl.appendChild(hint);
  }

  clearResultBanner() {
    if (!this.resultEl) return;
    this.resultEl.className = "hidden mt-6 p-5 rounded-2xl border text-sm";
    this.resultEl.innerHTML = "";
  }

  handleError(error) {
    console.error("Submission error:", error);
    this.renderErrorBanner(error?.message || "Network error while contacting support endpoint.");
  }

  showLoadingState() {
    if (!this.submitButton) return;
    this.submitButton.disabled = true;
    this.submitButton.innerHTML = `<svg class="animate-spin -ml-1 mr-2 h-4 w-4 text-white inline-block" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg><span>Sending support ticket...</span>`;
  }

  resetSubmitButton() {
    if (!this.submitButton) return;
    this.submitButton.disabled = false;
    this.submitButton.innerHTML = this.originalButtonHtml;
  }

  copyTicketId(buttonEl, ticketId) {
    if (!ticketId) return;
    navigator.clipboard.writeText(ticketId).then(() => {
      if (buttonEl) {
        buttonEl.textContent = "✓ Copied";
        setTimeout(() => {
          buttonEl.textContent = "Copy Ticket ID";
        }, 2000);
      }
    }).catch((err) => {
      console.error("Failed to copy ticket ID:", err);
    });
  }
}
