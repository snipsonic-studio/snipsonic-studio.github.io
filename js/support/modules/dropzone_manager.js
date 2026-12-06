// File: js/modules/dropzone_manager.js
import { HUB_CONFIG } from "../config.js";

export class DropzoneManager {
  constructor(dropzoneEl, fileInputEl, fileListEl, inlineLogInputEl) {
    this.dropzoneEl = dropzoneEl;
    this.fileInputEl = fileInputEl;
    this.fileListEl = fileListEl;
    this.inlineLogInputEl = inlineLogInputEl;
    this.binaryFiles = [];
    this.inlineTextLogs = [];
    this.bindEvents();
  }

  bindEvents() {
    if (!this.dropzoneEl || !this.fileInputEl) return;

    ["dragenter", "dragover"].forEach((evt) => {
      this.dropzoneEl.addEventListener(evt, (e) => {
        e.preventDefault();
        this.dropzoneEl.classList.add("border-emerald-500", "bg-emerald-500/5");
      });
    });

    ["dragleave", "drop"].forEach((evt) => {
      this.dropzoneEl.addEventListener(evt, (e) => {
        e.preventDefault();
        this.dropzoneEl.classList.remove("border-emerald-500", "bg-emerald-500/5");
      });
    });

    this.dropzoneEl.addEventListener("drop", (e) => {
      e.preventDefault();
      this.dropzoneEl.classList.remove("border-emerald-500", "bg-emerald-500/5");
      if (e.dataTransfer?.files?.length) {
        this.handleFiles(e.dataTransfer.files);
      }
    });

    this.fileInputEl.addEventListener("change", (e) => {
      if (e.target.files?.length) {
        this.handleFiles(e.target.files);
      }
    });

    this.dropzoneEl.addEventListener("click", () => {
      this.fileInputEl.click();
    });
  }

  handleFiles(files) {
    for (const file of files) {
      if (this.isTextLogFile(file)) {
        this.readTextFile(file);
      } else if (this.isBinaryFile(file)) {
        this.addBinaryFile(file);
      } else {
        this.showError(`Unsupported file format: ${file.name}`);
      }
    }
  }

  isTextLogFile(file) {
    const logExtensions = [".log", ".txt", ".json", ".srt", ".xml"];
    return logExtensions.some((ext) => file.name.toLowerCase().endsWith(ext));
  }

  isBinaryFile(file) {
    const binaryExtensions = [".png", ".jpg", ".jpeg", ".webp", ".mp4", ".webm"];
    return binaryExtensions.some((ext) => file.name.toLowerCase().endsWith(ext));
  }

  readTextFile(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const content = String(e.target.result || "");
      if (content.length > HUB_CONFIG.LIMITS.MAX_INLINE_LOG_CHARS) {
        this.showError(`Log file too large: ${file.name} (${Math.round(content.length / 1024)}KB)`);
        return;
      }
      this.inlineTextLogs.push({ name: file.name, content });
      this.updateFileList();
    };
    reader.readAsText(file);
  }

  addBinaryFile(file) {
    const fileSizeMB = file.size / (1024 * 1024);
    if (fileSizeMB > HUB_CONFIG.LIMITS.MAX_BINARY_FILE_SIZE_MB) {
      this.showError(`File exceeds maximum size: ${file.name} (${fileSizeMB.toFixed(1)}MB, max 5MB)`);
      return;
    }
    this.binaryFiles.push(file);
    this.updateFileList();
  }

  updateFileList() {
    if (!this.fileListEl) return;
    this.fileListEl.innerHTML = "";
    const allFiles = [...this.inlineTextLogs, ...this.binaryFiles];

    allFiles.forEach((file, index) => {
      const fileItem = document.createElement("div");
      fileItem.className = "flex items-center justify-between gap-2 px-3 py-2 bg-[var(--color-surface-base)] border border-[var(--color-border-subtle)] rounded-xl";

      const fileInfo = document.createElement("div");
      fileInfo.className = "flex items-center gap-2 min-w-0";

      const fileIcon = document.createElement("div");
      fileIcon.className = "w-6 h-6 shrink-0 flex items-center justify-center bg-emerald-500/10 text-emerald-700 rounded-md";
      fileIcon.innerHTML = "<svg class=\"w-3.5 h-3.5\" fill=\"none\" stroke=\"currentColor\" viewBox=\"0 0 24 24\"><path stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z\"></path></svg>";

      const fileName = document.createElement("span");
      fileName.className = "text-xs font-medium text-[var(--color-text-primary)] truncate";
      fileName.textContent = file.name;

      fileInfo.appendChild(fileIcon);
      fileInfo.appendChild(fileName);

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.setAttribute("aria-label", `Remove ${file.name}`);
      removeBtn.className = "shrink-0 p-1 rounded text-[var(--color-text-muted)] hover:text-red-600 transition cursor-pointer";
      removeBtn.innerHTML = "<svg class=\"w-4 h-4\" fill=\"none\" stroke=\"currentColor\" viewBox=\"0 0 24 24\"><path stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M6 18L18 6M6 6l12 12\"></path></svg>";
      removeBtn.addEventListener("click", () => this.removeFile(index));

      fileItem.appendChild(fileInfo);
      fileItem.appendChild(removeBtn);
      this.fileListEl.appendChild(fileItem);
    });

    if (this.inlineLogInputEl) {
      this.inlineLogInputEl.value = JSON.stringify(this.inlineTextLogs);
    }
  }

  removeFile(index) {
    if (index < this.inlineTextLogs.length) {
      this.inlineTextLogs.splice(index, 1);
    } else {
      this.binaryFiles.splice(index - this.inlineTextLogs.length, 1);
    }
    this.updateFileList();
  }

  showError(message) {
    if (!this.fileListEl) return;
    const errorEl = document.createElement("div");
    errorEl.className = "text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-1";
    errorEl.textContent = message;
    this.fileListEl.appendChild(errorEl);
    setTimeout(() => errorEl.remove(), 5000);
  }

  getFormData() {
    const formData = new FormData();
    this.binaryFiles.forEach((file) => formData.append("attachments", file));
    return formData;
  }
}
