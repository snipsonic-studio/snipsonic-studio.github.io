(function () {
  var DISMISS_KEY = "snipsonic_ph_banner_dismissed_v1";

  function isEditorRoute(pathname) {
    return /^\/editor(\/|$)/i.test(pathname || "");
  }

  function hasPreviewFlag(search) {
    if (!search) return false;
    if (typeof URLSearchParams === "function") {
      try {
        return new URLSearchParams(search).get("preview_ph") === "1";
      } catch (e) {}
    }
    return /(?:^|[?&])preview_ph=1(?:&|$)/.test(search);
  }

  function getDismissed() {
    try {
      return window.localStorage.getItem(DISMISS_KEY) === "1";
    } catch (e) {
      return false;
    }
  }

  function setDismissed() {
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch (e) {}
  }

  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-9999px";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
    } catch (e) {}
    document.body.removeChild(ta);
  }

  function copyCode(code, onDone) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(code).then(onDone, function () {
        fallbackCopy(code);
        onDone();
      });
    } else {
      fallbackCopy(code);
      onDone();
    }
  }

  function initBanner() {
    var banner = document.getElementById("ph-launch-banner");
    if (!banner) return;

    if (isEditorRoute(window.location.pathname)) {
      banner.hidden = true;
      return;
    }

    var isPreview = hasPreviewFlag(window.location.search);
    var launchStart = Date.parse(banner.getAttribute("data-launch-start") || "");
    var launchEnd = Date.parse(banner.getAttribute("data-launch-end") || "");
    var now = Date.now();
    var withinWindow = !isNaN(launchStart) && !isNaN(launchEnd) && now >= launchStart && now < launchEnd;
    var shouldShow = isPreview || (withinWindow && !getDismissed());

    if (!shouldShow) {
      banner.hidden = true;
      return;
    }

    if (isPreview) {
      var previewBadge = document.getElementById("ph-banner-preview-badge");
      if (previewBadge) {
        previewBadge.hidden = false;
      }
    }

    banner.hidden = false;

    var copyBtn = document.getElementById("ph-banner-copy-btn");
    if (copyBtn && !copyBtn.getAttribute("data-ph-bound")) {
      copyBtn.setAttribute("data-ph-bound", "1");
      var resetTimer = null;
      copyBtn.addEventListener("click", function () {
        var code = copyBtn.getAttribute("data-code") || "LAUNCH20";
        var defaultLabel = copyBtn.getAttribute("data-default-label") || "LAUNCH20";
        var copiedLabel = copyBtn.getAttribute("data-copied-label") || "Copied!";
        copyCode(code, function () {
          copyBtn.textContent = copiedLabel;
          if (resetTimer) {
            window.clearTimeout(resetTimer);
          }
          resetTimer = window.setTimeout(function () {
            copyBtn.textContent = defaultLabel;
            resetTimer = null;
          }, 2000);
        });
      });
    }

    var dismissBtn = document.getElementById("ph-banner-dismiss-btn");
    if (dismissBtn && !dismissBtn.getAttribute("data-ph-bound")) {
      dismissBtn.setAttribute("data-ph-bound", "1");
      dismissBtn.addEventListener("click", function () {
        banner.hidden = true;
        if (!isPreview) {
          setDismissed();
        }
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initBanner);
  } else {
    initBanner();
  }
})();
