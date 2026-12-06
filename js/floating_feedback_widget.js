// File: public/js/floating_feedback_widget.js
import { ALLOWED_IMAGE_TYPES, compressWidgetImage, formatBytes } from "./widget_image_compressor.js";

const GAS_ENDPOINT =
  "https://script.google.com/macros/s/AKfycbx-Kh_rfk9-9YuUEtQgxY561KgyjuVI6ICYwyv9YvM6b-s4tIjikCyxd63Qul2YTRmQGg/exec";
const COOLDOWN_MS = 30_000;
const COOLDOWN_KEY = "snipsonic_widget_last_submit_v1";

function emitSxoEvent(eventName, label) {
  const detail = {
    event: eventName,
    label: String(label || eventName).slice(0, 80),
    path: window.location.pathname,
    ts: Date.now(),
  };
  (window.__snipsonicSxoEvents = window.__snipsonicSxoEvents || []).push(detail);
  window.dispatchEvent(new CustomEvent("snipsonic:sxo", { detail }));
}

function generateWidgetTicketId() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `MSG-${code}`;
}

function initFloatingFeedbackWidget() {
  if (/^(\/vi)?\/(support|editor)\/?$/i.test(window.location.pathname)) return;
  const root = document.getElementById("ss-feedback-widget");
  if (!root || root.dataset.initialized === "1") return;
  root.dataset.initialized = "1";

  const $ = (id) => document.getElementById(id);
  const trigger = $("ss-widget-trigger");
  const drawer = $("ss-widget-drawer");
  const closeBtn = $("ss-widget-close");
  const form = $("ss-widget-form");
  const topicsWrap = $("ss-widget-topics");
  const nameInput = $("ss-widget-name");
  const emailInput = $("ss-widget-email");
  const messageInput = $("ss-widget-message");
  const hpInput = $("ss-widget-hp-input");
  const dropzone = $("ss-widget-dropzone");
  const fileInput = $("ss-widget-file");
  const previewWrap = $("ss-widget-preview");
  const previewImg = $("ss-widget-preview-img");
  const previewName = $("ss-widget-preview-name");
  const previewSize = $("ss-widget-preview-size");
  const removeImgBtn = $("ss-widget-remove-img");
  const submitBtn = $("ss-widget-submit");
  const errorBox = $("ss-widget-error");
  const errorMsg = $("ss-widget-error-msg");
  const retryBtn = $("ss-widget-retry");
  const successBox = $("ss-widget-success");
  const ticketIdEl = $("ss-widget-ticket-id");
  const anotherBtn = $("ss-widget-another");

  if (!trigger || !drawer || !form) return;

  let isOpen = false;
  let isSubmitting = false;
  let selectedTopic = { category: "message", topicLabel: "Question" };
  let attachment = null;
  const originalSubmitHtml = submitBtn ? submitBtn.innerHTML : "Send message";

  const setDrawerOpen = (nextOpen, restoreFocus = false) => {
    isOpen = nextOpen;
    drawer.hidden = !nextOpen;
    trigger.setAttribute("aria-expanded", nextOpen ? "true" : "false");
    if (nextOpen) setTimeout(() => nameInput?.focus(), 20);
    else if (restoreFocus) trigger.focus();
  };

  const showError = (text) => {
    if (!errorBox || !errorMsg) return;
    errorMsg.textContent = text;
    errorBox.hidden = false;
  };

  const clearError = () => {
    if (errorBox) errorBox.hidden = true;
    if (errorMsg) errorMsg.textContent = "";
  };

  const clearAttachment = () => {
    attachment = null;
    if (fileInput) fileInput.value = "";
    if (previewWrap) previewWrap.hidden = true;
    if (previewImg) previewImg.removeAttribute("src");
  };

  const attachFile = async (file) => {
    clearError();
    try {
      attachment = await compressWidgetImage(file);
      if (previewImg) previewImg.src = attachment.previewUrl;
      if (previewName) previewName.textContent = attachment.name;
      if (previewSize) previewSize.textContent = formatBytes(attachment.approxBytes);
      if (previewWrap) previewWrap.hidden = false;
    } catch (err) {
      clearAttachment();
      showError(
        err?.message === "INVALID_TYPE"
          ? (root.dataset.invalidFileError || "Please attach a PNG, JPG, or WebP image.")
          : (err?.message || "Failed to process attached image.")
      );
    }
  };

  const showSuccess = (ticketId) => {
    clearError();
    form.hidden = true;
    if (ticketIdEl) ticketIdEl.textContent = ticketId;
    if (successBox) successBox.hidden = false;
  };

  const resetToForm = () => {
    clearError();
    form.reset();
    clearAttachment();
    if (successBox) successBox.hidden = true;
    form.hidden = false;
    nameInput?.focus();
  };

  trigger.addEventListener("click", () => setDrawerOpen(!isOpen, false));
  closeBtn?.addEventListener("click", () => setDrawerOpen(false, true));
  anotherBtn?.addEventListener("click", resetToForm);
  retryBtn?.addEventListener("click", () => form.requestSubmit());
  removeImgBtn?.addEventListener("click", clearAttachment);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isOpen) setDrawerOpen(false, true);
  });

  document.addEventListener("click", (e) => {
    if (isOpen && !root.contains(e.target)) setDrawerOpen(false, false);
  });

  document.addEventListener("paste", (e) => {
    if (!isOpen || !e.clipboardData?.items) return;
    for (const item of e.clipboardData.items) {
      if (item.kind === "file" && ALLOWED_IMAGE_TYPES.has(item.type)) {
        const pastedFile = item.getAsFile();
        if (pastedFile) {
          e.preventDefault();
          attachFile(pastedFile);
          break;
        }
      }
    }
  });

  topicsWrap?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-category]");
    if (!btn) return;
    topicsWrap.querySelectorAll("button[data-category]").forEach((pill) => {
      const active = pill === btn;
      pill.classList.toggle("is-active", active);
      pill.setAttribute("aria-checked", active ? "true" : "false");
    });
    selectedTopic = {
      category: btn.dataset.category || "message",
      topicLabel: btn.dataset.topicLabel || "Question",
    };
  });

  if (dropzone && fileInput) {
    dropzone.addEventListener("click", () => fileInput.click());
    dropzone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        fileInput.click();
      }
    });
    ["dragenter", "dragover"].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => { e.preventDefault(); dropzone.classList.add("is-dragover"); });
    });
    ["dragleave", "drop"].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => { e.preventDefault(); dropzone.classList.remove("is-dragover"); });
    });
    dropzone.addEventListener("drop", (e) => {
      const file = e.dataTransfer?.files?.[0];
      if (file) attachFile(file);
    });
    fileInput.addEventListener("change", () => {
      const file = fileInput.files?.[0];
      if (file) attachFile(file);
    });
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    clearError();

    const name = (nameInput?.value || "").trim();
    const email = (emailInput?.value || "").trim();
    const message = (messageInput?.value || "").trim();

    if (!name || !message) {
      showError(root.dataset.requiredError || "Please enter your Name and Message before sending.");
      (!name ? nameInput : messageInput)?.focus();
      return;
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showError(root.dataset.locale === "vi" ? "Địa chỉ email chưa đúng định dạng." : "Please enter a valid email address or leave it blank.");
      emailInput?.focus();
      return;
    }

    if (hpInput && hpInput.value.trim() !== "") {
      showSuccess(generateWidgetTicketId());
      return;
    }

    const lastSubmitTs = Number(localStorage.getItem(COOLDOWN_KEY) || "0");
    const elapsed = Date.now() - lastSubmitTs;
    if (lastSubmitTs > 0 && elapsed < COOLDOWN_MS) {
      const waitSec = Math.ceil((COOLDOWN_MS - elapsed) / 1000);
      showError((root.dataset.cooldownError || "Please wait {sec}s before sending another message.").replace("{sec}", String(waitSec)));
      return;
    }

    const ticketId = generateWidgetTicketId();
    const snippet = message.replace(/\s+/g, " ").slice(0, 55);
    const payload = {
      ticket_id: ticketId,
      category: selectedTopic.category,
      email: email || "anonymous@snipsonic.local",
      subject: `[Widget · ${selectedTopic.topicLabel}] ${name} — ${snippet}`,
      description: [
        `**Name:** ${name}`,
        `**Email:** ${email || "Not provided"}`,
        `**Topic:** ${selectedTopic.topicLabel}`,
        "**Source:** Floating Website Widget",
        `**Page:** ${window.location.href}`,
        "---",
        message,
      ].join("\n"),
      app_version: "Web-Widget",
      telemetry: {
        page_url: window.location.href,
        viewport: `${window.innerWidth}x${window.innerHeight}`,
        lang: document.documentElement.lang || root.dataset.locale || "en",
        user_agent: navigator.userAgent,
      },
      attachments: attachment ? [{ name: attachment.name, type: attachment.type, base64: attachment.base64 }] : [],
    };

    isSubmitting = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      const sendingLabel = root.dataset.sendingLabel || "Sending...";
      submitBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="animation:ssSpin .8s linear infinite" aria-hidden="true"><circle cx="12" cy="12" r="9" opacity="0.25"></circle><path d="M21 12a9 9 0 0 0-9-9"></path></svg><span>${sendingLabel}</span>`;
    }

    try {
      const res = await fetch(GAS_ENDPOINT, { method: "POST", body: JSON.stringify(payload) });
      const raw = await res.text();
      let data = null;
      try { data = JSON.parse(raw); } catch {}
      const ok = res.ok && (data?.success === true || data?.success === "true" || data?.code === 200 || data?.ok === true || data?.status === "success");
      if (!ok) throw new Error(data?.message || `Server error (${res.status})`);
      localStorage.setItem(COOLDOWN_KEY, String(Date.now()));
      emitSxoEvent("widget_submit", selectedTopic.topicLabel);
      showSuccess(ticketId);
    } catch (err) {
      showError(err?.message || "Network error. Please try again.");
    } finally {
      isSubmitting = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalSubmitHtml;
      }
    }
  });
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initFloatingFeedbackWidget);
else initFloatingFeedbackWidget();
