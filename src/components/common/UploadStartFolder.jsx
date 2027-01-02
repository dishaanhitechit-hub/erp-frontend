"use client";

import { useEffect } from "react";

// App-wide helper for every <input type="file">.
//
// A browser opens the file window in the folder used last, so after one upload
// from .../abc/xyz every other upload also opened in .../abc/xyz. Here the window
// always opens in the same folder (START_IN).
//
// - A web page may only name one of the browser's known folders: "documents",
//   "desktop", "downloads", "pictures", "music", "videos". No path like C:\ or D:\.
// - Chrome / Edge on a computer only. Phones (camera choice), Firefox and Safari
//   keep their own window.
// - The chosen files are put in the input and its "change" event is fired, so the
//   forms work as before. Drag and drop is not touched.
// - An input with data-keep-folder keeps the browser's own behaviour.

const START_IN = "documents";

const IMAGE_EXT = [".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".avif", ".heic"];

// accept=".pdf,image/*" → the "types" of showOpenFilePicker
function pickerTypes(accept) {
  const out = {};
  for (const part of (accept || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)) {
    if (part.startsWith(".")) (out["application/octet-stream"] ||= []).push(part);
    else if (part === "image/*") out[part] = IMAGE_EXT;
    else if (part.includes("/") && part !== "*/*") out[part] = [];
  }
  return Object.keys(out).length ? [{ description: "Allowed files", accept: out }] : undefined;
}

const isPhone = () => navigator.userAgentData?.mobile || /Android|iPhone|iPad|Mobi/i.test(navigator.userAgent);

export default function UploadStartFolder() {
  useEffect(() => {
    if (isPhone()) return undefined;
    let native = false; // true while the browser's own window is opened on purpose
    let open = false;

    const pick = async (el) => {
      open = true;
      try {
        const types = pickerTypes(el.accept);
        const handles = await window.showOpenFilePicker({ startIn: START_IN, multiple: el.multiple, ...(types && { types }) });
        const files = new DataTransfer();
        for (const f of await Promise.all(handles.map((h) => h.getFile()))) files.items.add(f);
        el.files = files.files;
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      } catch (e) {
        if (e?.name === "AbortError") { // closed without choosing
          el.dispatchEvent(new Event("cancel", { bubbles: true }));
          return;
        }
        // not allowed here: the browser's own window still lets the user upload
        native = true;
        try { el.click(); } finally { native = false; }
      } finally {
        open = false;
      }
    };

    const onClick = (e) => {
      const el = e.target;
      if (native || !window.showOpenFilePicker || !(el instanceof HTMLInputElement) || el.type !== "file" || el.disabled) return;
      if (el.webkitdirectory || el.hasAttribute("capture") || el.hasAttribute("data-keep-folder")) return;
      if (navigator.userActivation && !navigator.userActivation.isActive) return;
      e.preventDefault();
      if (!open) pick(el);
    };

    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, []);

  return null;
}
