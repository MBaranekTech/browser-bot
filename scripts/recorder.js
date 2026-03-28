// Content script injected into pages during recording
// Captures clicks, typing, and form submissions as automation steps

(function () {
  if (window.__browserBotRecorder) return;
  window.__browserBotRecorder = true;

  // Visual indicator that recording is active
  const badge = document.createElement("div");
  badge.id = "__bot_record_badge";
  badge.textContent = "REC";
  badge.style.cssText =
    "position:fixed;top:10px;right:10px;z-index:999999;background:#e63946;color:white;" +
    "padding:6px 14px;border-radius:20px;font:bold 13px sans-serif;box-shadow:0 2px 8px rgba(0,0,0,0.3);" +
    "pointer-events:none;animation:__bot_pulse 1.5s infinite;";

  const style = document.createElement("style");
  style.textContent = `@keyframes __bot_pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }`;
  document.head.appendChild(style);
  document.body.appendChild(badge);

  // --- Selector generation ---

  function getSelector(el) {
    if (!el || el === document.body || el === document.documentElement) return "body";

    // 1. Prefer data-testid (most stable across sites)
    if (el.dataset && el.dataset.testid) {
      return `[data-testid="${el.dataset.testid}"]`;
    }

    // 2. ID (if short and not dynamic-looking)
    if (el.id && !/^\d/.test(el.id) && el.id.length < 80 && !/[:.]/.test(el.id)) {
      return `#${CSS.escape(el.id)}`;
    }

    // 3. name attribute for inputs
    if (el.name && ["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName)) {
      const sel = `${el.tagName.toLowerCase()}[name="${CSS.escape(el.name)}"]`;
      if (document.querySelectorAll(sel).length === 1) return sel;
    }

    // 4. aria-label
    if (el.getAttribute("aria-label")) {
      const sel = `[aria-label="${CSS.escape(el.getAttribute("aria-label"))}"]`;
      if (document.querySelectorAll(sel).length === 1) return sel;
    }

    // 5. Unique class combo
    if (el.className && typeof el.className === "string") {
      const classes = el.className
        .trim()
        .split(/\s+/)
        .filter((c) => c.length < 40 && !/^[\d]/.test(c))
        .slice(0, 3);
      if (classes.length) {
        const sel = `${el.tagName.toLowerCase()}.${classes.map((c) => CSS.escape(c)).join(".")}`;
        if (document.querySelectorAll(sel).length === 1) return sel;
      }
    }

    // 6. Build a path from ancestors
    const parts = [];
    let current = el;
    while (current && current !== document.body && parts.length < 5) {
      let part = current.tagName.toLowerCase();

      if (current.id && !/^\d/.test(current.id) && current.id.length < 80) {
        parts.unshift(`#${CSS.escape(current.id)}`);
        break;
      }

      if (current.dataset && current.dataset.testid) {
        parts.unshift(`[data-testid="${current.dataset.testid}"]`);
        break;
      }

      const siblings = current.parentElement
        ? [...current.parentElement.children].filter((c) => c.tagName === current.tagName)
        : [];
      if (siblings.length > 1) {
        part += `:nth-of-type(${siblings.indexOf(current) + 1})`;
      }
      parts.unshift(part);
      current = current.parentElement;
    }
    return parts.join(" > ");
  }

  function describeElement(el) {
    const tag = el.tagName.toLowerCase();
    const text = (el.textContent || "").trim().substring(0, 30);
    const placeholder = el.placeholder || "";
    const ariaLabel = el.getAttribute("aria-label") || "";
    return text || placeholder || ariaLabel || tag;
  }

  // --- Event capture ---

  // Track the last typed input to batch keystrokes
  let typingTimer = null;
  let typingTarget = null;
  let typingValue = "";

  function flushTyping() {
    if (typingTarget && typingValue) {
      const selector = getSelector(typingTarget);
      chrome.runtime.sendMessage({
        type: "recordedStep",
        step: {
          name: `Type "${typingValue.substring(0, 20)}"`,
          action: "type",
          selector,
          value: typingValue,
          delay: 500,
        },
      });
    }
    typingTarget = null;
    typingValue = "";
  }

  // Click handler
  document.addEventListener(
    "click",
    (e) => {
      const el = e.target.closest("a, button, [role='button'], input[type='submit'], input[type='checkbox'], input[type='radio'], label, [data-testid]") || e.target;

      // Ignore clicks on inputs/textareas (those are for typing)
      if (["INPUT", "TEXTAREA"].includes(el.tagName) && !["submit", "checkbox", "radio", "button"].includes(el.type)) {
        return;
      }

      flushTyping();

      const selector = getSelector(el);
      const desc = describeElement(el);

      chrome.runtime.sendMessage({
        type: "recordedStep",
        step: {
          name: `Click "${desc}"`,
          action: "click",
          selector,
          delay: 1000,
        },
      });
    },
    true
  );

  // Input handler (batches keystrokes)
  document.addEventListener(
    "input",
    (e) => {
      const el = e.target;
      if (!["INPUT", "TEXTAREA"].includes(el.tagName) && !el.isContentEditable) return;

      if (typingTarget !== el) {
        flushTyping();
        typingTarget = el;
      }

      typingValue = el.value || el.textContent || "";

      clearTimeout(typingTimer);
      typingTimer = setTimeout(flushTyping, 1500);
    },
    true
  );

  // Select/dropdown handler
  document.addEventListener(
    "change",
    (e) => {
      const el = e.target;
      if (el.tagName !== "SELECT") return;

      flushTyping();

      const selector = getSelector(el);
      const selectedText = el.options[el.selectedIndex]?.text || el.value;

      chrome.runtime.sendMessage({
        type: "recordedStep",
        step: {
          name: `Select "${selectedText.substring(0, 20)}"`,
          action: "select",
          selector,
          value: el.value,
          delay: 500,
        },
      });
    },
    true
  );

  // Form submit handler
  document.addEventListener(
    "submit",
    (e) => {
      flushTyping();

      const form = e.target;
      const submitBtn = form.querySelector('[type="submit"]') || form.querySelector("button");
      const selector = getSelector(submitBtn || form);

      chrome.runtime.sendMessage({
        type: "recordedStep",
        step: {
          name: "Submit form",
          action: submitBtn ? "click" : "submit",
          selector,
          delay: 2000,
        },
      });
    },
    true
  );

  // Cleanup function
  window.__browserBotRecorderCleanup = function () {
    flushTyping();
    badge.remove();
    style.remove();
    window.__browserBotRecorder = false;
  };
})();
