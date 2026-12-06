// File: js/app.js
import { TelemetryParser } from "./modules/url_telemetry_parser.js";
import { DropzoneManager } from "./modules/dropzone_manager.js";
import { SubmissionDispatcher } from "./modules/submission_dispatcher.js";

const ACTIVE_TAB_CLASSES = [
  "active",
  "bg-white",
  "text-emerald-600",
  "shadow-xs",
  "border",
  "border-[var(--color-border-subtle)]",
  "font-semibold"
];
const INACTIVE_TAB_CLASSES = [
  "font-medium",
  "text-[var(--color-text-secondary)]",
  "hover:text-[var(--color-text-primary)]"
];

function setActiveTicketTab(tabButtons, targetTab) {
  tabButtons.forEach((button) => {
    const isActive = button.dataset.tab === targetTab;
    button.setAttribute("aria-selected", isActive ? "true" : "false");
    ACTIVE_TAB_CLASSES.forEach((cls) => button.classList.toggle(cls, isActive));
    INACTIVE_TAB_CLASSES.forEach((cls) => button.classList.toggle(cls, !isActive));
  });
}

// Initialize DOM references
const domRefs = {
  appBanner: document.getElementById("hero-banner"),
  versionInput: document.getElementById("input-app-version"),
  subjectInput: document.getElementById("input-subject"),
  descriptionTextarea: document.getElementById("input-description"),
  badgeContainer: document.getElementById("diag-badges-container"),
  stacktraceWrapper: document.getElementById("stacktrace-wrapper"),
  stacktracePre: document.getElementById("stacktrace-pre"),
  hiddenStacktrace: document.getElementById("hidden-stacktrace"),
  pasteClipboardBtn: document.getElementById("paste-clipboard-btn"),
  manualEnvGroup: document.getElementById("manual-env-group"),
  diagCard: document.getElementById("diag-card"),
  hiddenTelemetryJson: document.getElementById("hidden-telemetry-json"),
  ticketTabs: document.getElementById("ticket-tabs"),
  dropzoneEl: document.getElementById("dropzone"),
  fileInputEl: document.getElementById("file-input"),
  fileListEl: document.getElementById("file-list"),
  inlineLogInputEl: document.getElementById("inline-log-input"),
  supportForm: document.getElementById("support-form")
};

// Initialize modules
const telemetryContext = TelemetryParser.parseCurrentUrl();
const dropzoneManager = new DropzoneManager(
  domRefs.dropzoneEl,
  domRefs.fileInputEl,
  domRefs.fileListEl,
  domRefs.inlineLogInputEl
);

if (domRefs.supportForm) {
  new SubmissionDispatcher(domRefs.supportForm, dropzoneManager);
}

// Hydrate DOM with telemetry data
TelemetryParser.hydrateDom(telemetryContext, domRefs);

// Set active tab based on telemetry or default to "bug"
if (domRefs.ticketTabs) {
  const tabButtons = domRefs.ticketTabs.querySelectorAll("button[data-tab]");
  const activeTab = telemetryContext.ticketType === "crash" ? "bug" : (telemetryContext.ticketType || "bug");
  setActiveTicketTab(tabButtons, activeTab);

  domRefs.ticketTabs.addEventListener("click", (e) => {
    const button = e.target.closest("button[data-tab]");
    if (button) {
      setActiveTicketTab(tabButtons, button.dataset.tab);
    }
  });
}

// Handle paste clipboard button safely
if (domRefs.pasteClipboardBtn) {
  domRefs.pasteClipboardBtn.addEventListener("click", async () => {
    try {
      const clipboardText = await navigator.clipboard.readText();
      if (domRefs.stacktracePre) domRefs.stacktracePre.textContent = clipboardText;
      if (domRefs.hiddenStacktrace) domRefs.hiddenStacktrace.value = clipboardText;
    } catch (err) {
      console.error("Failed to read clipboard:", err);
      alert("Could not access clipboard. Please paste manually.");
    }
  });
}

// Initialize Lucide icons if loaded
if (typeof lucide !== "undefined") {
  lucide.createIcons();
}
