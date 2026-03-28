// Background service worker - orchestrates automation tasks
// v2.0 - smart waits, variables, conditions, loops, extraction, multi-tab, HTTP, JS, retry

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// --- Execution Log ---
let executionLog = [];

function log(taskName, status, details) {
  executionLog.unshift({
    taskName,
    status,
    details,
    timestamp: new Date().toISOString(),
  });
  if (executionLog.length > 100) executionLog.pop();
  chrome.storage.local.set({ executionLog });
}

// --- Variable System ---

function resolveVariables(str, variables) {
  if (typeof str !== "string") return str;
  return str.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    return variables[key] !== undefined ? variables[key] : match;
  });
}

function resolveStepVariables(step, variables) {
  const resolved = { ...step };
  if (resolved.url) resolved.url = resolveVariables(resolved.url, variables);
  if (resolved.selector) resolved.selector = resolveVariables(resolved.selector, variables);
  if (resolved.value) resolved.value = resolveVariables(resolved.value, variables);
  if (resolved.js) resolved.js = resolveVariables(resolved.js, variables);
  if (resolved.httpUrl) resolved.httpUrl = resolveVariables(resolved.httpUrl, variables);
  if (resolved.httpBody) resolved.httpBody = resolveVariables(resolved.httpBody, variables);
  if (resolved.conditionValue) resolved.conditionValue = resolveVariables(resolved.conditionValue, variables);
  return resolved;
}

// --- Smart Wait ---

async function smartWaitForSelector(tabId, selector, timeout = 10000) {
  const result = await chrome.scripting.executeScript({
    target: { tabId },
    func: async (sel, t) => {
      const start = Date.now();
      while (Date.now() - start < t) {
        const el = document.querySelector(sel);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) return true;
        }
        await new Promise((r) => setTimeout(r, 200));
      }
      return false;
    },
    args: [selector, timeout],
  });
  if (!result[0].result) {
    throw new Error(`Element not found or not visible: ${selector} (waited ${timeout}ms)`);
  }
}

// --- Execute Single Step ---

async function executeStep(tabId, step, variables, context) {
  switch (step.action) {
    case "navigate": {
      await chrome.tabs.update(tabId, { url: step.url });
      await waitForTabLoad(tabId);
      await delay(step.delay || 1000);
      break;
    }

    case "click": {
      if (step.smartWait !== false) await smartWaitForSelector(tabId, step.selector, step.timeout || 10000);
      const selectors = step.fallbackSelectors
        ? [step.selector, ...step.fallbackSelectors]
        : [step.selector];
      await chrome.scripting.executeScript({
        target: { tabId },
        func: (sels) => {
          for (const sel of sels) {
            const el = document.querySelector(sel);
            if (el) { el.click(); return; }
          }
          throw new Error(`Element not found: ${sels.join(", ")}`);
        },
        args: [selectors],
      });
      await delay(step.delay || 500);
      break;
    }

    case "type": {
      if (step.smartWait !== false) await smartWaitForSelector(tabId, step.selector, step.timeout || 10000);
      await chrome.scripting.executeScript({
        target: { tabId },
        func: (selector, text, clearFirst) => {
          const el = document.querySelector(selector);
          if (!el) throw new Error(`Element not found: ${selector}`);
          if (clearFirst) el.value = "";
          el.focus();
          el.value = text;
          el.dispatchEvent(new Event("input", { bubbles: true }));
          el.dispatchEvent(new Event("change", { bubbles: true }));
        },
        args: [step.selector, step.value, step.clear !== false],
      });
      await delay(step.delay || 300);
      break;
    }

    case "submit": {
      if (step.smartWait !== false) await smartWaitForSelector(tabId, step.selector, step.timeout || 10000);
      await chrome.scripting.executeScript({
        target: { tabId },
        func: (selector) => {
          const el = document.querySelector(selector);
          if (!el) throw new Error(`Element not found: ${selector}`);
          const form = el.closest("form");
          if (form) form.submit();
          else el.click();
        },
        args: [step.selector],
      });
      await delay(step.delay || 1000);
      break;
    }

    case "select": {
      if (step.smartWait !== false) await smartWaitForSelector(tabId, step.selector, step.timeout || 10000);
      await chrome.scripting.executeScript({
        target: { tabId },
        func: (selector, value) => {
          const el = document.querySelector(selector);
          if (!el) throw new Error(`Element not found: ${selector}`);
          el.value = value;
          el.dispatchEvent(new Event("change", { bubbles: true }));
        },
        args: [step.selector, step.value],
      });
      await delay(step.delay || 300);
      break;
    }

    case "wait": {
      await delay(step.delay || 1000);
      break;
    }

    case "waitForSelector": {
      await smartWaitForSelector(tabId, step.selector, step.timeout || 10000);
      break;
    }

    // --- NEW: Hover ---
    case "hover": {
      if (step.smartWait !== false) await smartWaitForSelector(tabId, step.selector, step.timeout || 10000);
      await chrome.scripting.executeScript({
        target: { tabId },
        func: (selector) => {
          const el = document.querySelector(selector);
          if (!el) throw new Error(`Element not found: ${selector}`);
          el.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
          el.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
        },
        args: [step.selector],
      });
      await delay(step.delay || 500);
      break;
    }

    // --- NEW: Scroll ---
    case "scroll": {
      await chrome.scripting.executeScript({
        target: { tabId },
        func: (scrollTarget, selector) => {
          if (scrollTarget === "bottom") {
            window.scrollTo(0, document.body.scrollHeight);
          } else if (scrollTarget === "top") {
            window.scrollTo(0, 0);
          } else if (scrollTarget === "element" && selector) {
            const el = document.querySelector(selector);
            if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
          } else if (scrollTarget === "pixels") {
            window.scrollBy(0, parseInt(selector) || 500);
          }
        },
        args: [step.scrollTarget || "bottom", step.selector || ""],
      });
      await delay(step.delay || 500);
      break;
    }

    // --- NEW: Keyboard Press ---
    case "keypress": {
      await chrome.scripting.executeScript({
        target: { tabId },
        func: (selector, key) => {
          const target = selector ? document.querySelector(selector) : document.activeElement || document.body;
          if (!target) throw new Error(`Element not found: ${selector}`);
          target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
          target.dispatchEvent(new KeyboardEvent("keypress", { key, bubbles: true }));
          target.dispatchEvent(new KeyboardEvent("keyup", { key, bubbles: true }));
        },
        args: [step.selector || "", step.value || "Enter"],
      });
      await delay(step.delay || 300);
      break;
    }

    // --- NEW: Custom JavaScript ---
    case "javascript": {
      const result = await chrome.scripting.executeScript({
        target: { tabId },
        func: new Function("variables", step.js),
        args: [variables],
      });
      if (result[0].result && step.outputVariable) {
        variables[step.outputVariable] = result[0].result;
      }
      await delay(step.delay || 300);
      break;
    }

    // --- NEW: Extract Data ---
    case "extract": {
      if (step.smartWait !== false && step.selector) {
        await smartWaitForSelector(tabId, step.selector, step.timeout || 10000);
      }
      const extracted = await chrome.scripting.executeScript({
        target: { tabId },
        func: (selector, attribute, multiple) => {
          if (multiple) {
            const els = document.querySelectorAll(selector);
            return [...els].map((el) => {
              if (attribute === "text") return el.textContent.trim();
              if (attribute === "html") return el.innerHTML;
              if (attribute === "href") return el.href || el.getAttribute("href");
              return el.getAttribute(attribute) || el.textContent.trim();
            });
          } else {
            const el = document.querySelector(selector);
            if (!el) return null;
            if (attribute === "text") return el.textContent.trim();
            if (attribute === "html") return el.innerHTML;
            if (attribute === "href") return el.href || el.getAttribute("href");
            return el.getAttribute(attribute) || el.textContent.trim();
          }
        },
        args: [step.selector, step.attribute || "text", step.multiple || false],
      });
      if (step.outputVariable && extracted[0].result !== undefined) {
        variables[step.outputVariable] = extracted[0].result;
      }
      await delay(step.delay || 200);
      break;
    }

    // --- NEW: Set Variable ---
    case "setVariable": {
      variables[step.variableName] = step.value;
      break;
    }

    // --- NEW: HTTP Request ---
    case "httpRequest": {
      const options = {
        method: step.httpMethod || "GET",
        headers: step.httpHeaders || {},
      };
      if (step.httpBody && ["POST", "PUT", "PATCH"].includes(options.method)) {
        options.body = step.httpBody;
        if (!options.headers["Content-Type"]) {
          options.headers["Content-Type"] = "application/json";
        }
      }
      const response = await fetch(step.httpUrl, options);
      const text = await response.text();
      let data;
      try { data = JSON.parse(text); } catch { data = text; }
      if (step.outputVariable) {
        variables[step.outputVariable] = data;
      }
      await delay(step.delay || 200);
      break;
    }

    // --- NEW: New Tab ---
    case "newTab": {
      const newTab = await chrome.tabs.create({ url: step.url || "about:blank" });
      context.tabs.push(newTab.id);
      context.activeTabId = newTab.id;
      await waitForTabLoad(newTab.id);
      await delay(step.delay || 1000);
      return newTab.id;
    }

    // --- NEW: Switch Tab ---
    case "switchTab": {
      const tabIndex = step.tabIndex || 0;
      if (tabIndex < context.tabs.length) {
        context.activeTabId = context.tabs[tabIndex];
        await chrome.tabs.update(context.activeTabId, { active: true });
      }
      await delay(step.delay || 500);
      break;
    }

    // --- NEW: Close Tab ---
    case "closeTab": {
      const closeIdx = step.tabIndex !== undefined ? step.tabIndex : context.tabs.length - 1;
      if (closeIdx >= 0 && closeIdx < context.tabs.length) {
        const closedTabId = context.tabs[closeIdx];
        await chrome.tabs.remove(closedTabId);
        context.tabs.splice(closeIdx, 1);
        if (context.activeTabId === closedTabId && context.tabs.length > 0) {
          context.activeTabId = context.tabs[0];
        }
      }
      await delay(step.delay || 300);
      break;
    }

    // --- NEW: Screenshot (capture visible tab) ---
    case "screenshot": {
      const dataUrl = await chrome.tabs.captureVisibleTab(null, { format: "png" });
      if (step.outputVariable) {
        variables[step.outputVariable] = dataUrl;
      }
      await delay(step.delay || 200);
      break;
    }

    default:
      throw new Error(`Unknown action: ${step.action}`);
  }
}

function waitForTabLoad(tabId) {
  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      resolve();
    }, 30000);
    const listener = (updatedTabId, changeInfo) => {
      if (updatedTabId === tabId && changeInfo.status === "complete") {
        chrome.tabs.onUpdated.removeListener(listener);
        clearTimeout(timeout);
        resolve();
      }
    };
    chrome.tabs.onUpdated.addListener(listener);
  });
}

// --- Execute steps with conditions, loops, retry ---

async function executeSteps(steps, tabId, variables, context, taskName, progressOffset, totalSteps) {
  for (let i = 0; i < steps.length; i++) {
    let step = resolveStepVariables(steps[i], variables);

    // --- Condition ---
    if (step.action === "condition") {
      const condMet = await evaluateCondition(context.activeTabId || tabId, step, variables);
      const branch = condMet ? (step.thenSteps || []) : (step.elseSteps || []);
      if (branch.length > 0) {
        await executeSteps(branch, context.activeTabId || tabId, variables, context, taskName, progressOffset + i, totalSteps);
      }
      continue;
    }

    // --- Loop ---
    if (step.action === "loop") {
      const iterations = step.loopType === "data" && step.loopData
        ? (Array.isArray(variables[step.loopData]) ? variables[step.loopData].length : 0)
        : (parseInt(step.loopCount) || 1);

      for (let j = 0; j < iterations; j++) {
        variables["__loopIndex"] = j;
        variables["__loopIteration"] = j + 1;
        if (step.loopType === "data" && step.loopData && Array.isArray(variables[step.loopData])) {
          variables["__loopItem"] = variables[step.loopData][j];
        }
        if (step.loopSteps && step.loopSteps.length > 0) {
          await executeSteps(step.loopSteps, context.activeTabId || tabId, variables, context, taskName, progressOffset + i, totalSteps);
        }
      }
      continue;
    }

    // Notify popup of progress
    chrome.runtime.sendMessage({
      type: "progress",
      current: progressOffset + i + 1,
      total: totalSteps,
      stepName: step.name || step.action,
    }).catch(() => {});

    // --- Retry logic ---
    const maxRetries = step.retryCount || 0;
    const retryDelay = step.retryDelay || 1000;
    let lastError = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const currentTabId = context.activeTabId || tabId;
        const newTabId = await executeStep(currentTabId, step, variables, context);
        if (newTabId) context.activeTabId = newTabId;
        lastError = null;
        break;
      } catch (err) {
        lastError = err;
        if (attempt < maxRetries) {
          await delay(retryDelay);
        }
      }
    }

    if (lastError) {
      // Screenshot on error
      try {
        const errorScreenshot = await chrome.tabs.captureVisibleTab(null, { format: "png" });
        variables["__errorScreenshot"] = errorScreenshot;
      } catch (e) {}

      log(taskName, "error", `Step ${progressOffset + i + 1}: ${step.name || step.action} - ${lastError.message}`);
      throw lastError;
    }
  }
}

// --- Condition Evaluator ---

async function evaluateCondition(tabId, step, variables) {
  const condType = step.conditionType || "elementExists";

  switch (condType) {
    case "elementExists": {
      const result = await chrome.scripting.executeScript({
        target: { tabId },
        func: (selector) => !!document.querySelector(selector),
        args: [step.selector || ""],
      });
      return result[0].result;
    }
    case "elementNotExists": {
      const result = await chrome.scripting.executeScript({
        target: { tabId },
        func: (selector) => !document.querySelector(selector),
        args: [step.selector || ""],
      });
      return result[0].result;
    }
    case "urlContains": {
      const tab = await chrome.tabs.get(tabId);
      return tab.url.includes(step.conditionValue || "");
    }
    case "urlEquals": {
      const tab = await chrome.tabs.get(tabId);
      return tab.url === step.conditionValue;
    }
    case "textContains": {
      const result = await chrome.scripting.executeScript({
        target: { tabId },
        func: (selector, text) => {
          const el = document.querySelector(selector);
          return el ? el.textContent.includes(text) : false;
        },
        args: [step.selector || "body", step.conditionValue || ""],
      });
      return result[0].result;
    }
    case "variableEquals": {
      return String(variables[step.variableName] || "") === String(step.conditionValue || "");
    }
    case "variableNotEmpty": {
      const val = variables[step.variableName];
      return val !== undefined && val !== null && val !== "";
    }
    default:
      return false;
  }
}

// --- Run a full automation task ---

async function runTask(task) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const tabId = tab.id;
  const variables = { ...(task.variables || {}) };
  const context = { tabs: [tabId], activeTabId: tabId };

  function countSteps(steps) {
    let count = 0;
    for (const s of steps) {
      if (s.action === "condition") {
        count += countSteps(s.thenSteps || []) + countSteps(s.elseSteps || []);
      } else if (s.action === "loop") {
        count += countSteps(s.loopSteps || []);
      } else {
        count++;
      }
    }
    return count;
  }

  const totalSteps = countSteps(task.steps);

  try {
    await executeSteps(task.steps, tabId, variables, context, task.name, 0, totalSteps);
    log(task.name, "success", `Completed ${totalSteps} steps`);
    chrome.runtime.sendMessage({ type: "done", variables }).catch(() => {});

    // Send notification
    chrome.notifications.create({
      type: "basic",
      iconUrl: "icons/icon128.png",
      title: "Browser Bot",
      message: `Task "${task.name}" completed successfully!`,
    }).catch(() => {});
  } catch (err) {
    chrome.runtime.sendMessage({
      type: "error",
      error: err.message,
      variables,
    }).catch(() => {});

    chrome.notifications.create({
      type: "basic",
      iconUrl: "icons/icon128.png",
      title: "Browser Bot - Error",
      message: `Task "${task.name}" failed: ${err.message}`,
    }).catch(() => {});
  }
}

// --- Recording state ---
let recording = false;
let recordedSteps = [];
let recordingTabId = null;

async function startRecording(tabId) {
  recording = true;
  recordedSteps = [];
  recordingTabId = tabId;

  const tab = await chrome.tabs.get(tabId);
  if (tab.url && !tab.url.startsWith("chrome://")) {
    recordedSteps.push({
      name: "Navigate to page",
      action: "navigate",
      url: tab.url,
      delay: 2000,
    });
  }

  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["scripts/recorder.js"],
  });
}

async function stopRecording() {
  recording = false;
  if (recordingTabId) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: recordingTabId },
        func: () => {
          if (window.__browserBotRecorderCleanup) window.__browserBotRecorderCleanup();
        },
      });
    } catch (e) {}
  }
  recordingTabId = null;
  return recordedSteps;
}

// Re-inject recorder on navigation during recording
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo) => {
  if (recording && tabId === recordingTabId && changeInfo.status === "complete") {
    const tab = await chrome.tabs.get(tabId);
    if (tab.url && !tab.url.startsWith("chrome://")) {
      const lastStep = recordedSteps[recordedSteps.length - 1];
      if (!lastStep || lastStep.action !== "navigate" || lastStep.url !== tab.url) {
        recordedSteps.push({
          name: "Navigate to page",
          action: "navigate",
          url: tab.url,
          delay: 2000,
        });
      }
      try {
        await chrome.scripting.executeScript({
          target: { tabId },
          files: ["scripts/recorder.js"],
        });
      } catch (e) {}
    }
  }
});

// --- Scheduling (alarms) ---

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name.startsWith("task_")) {
    const taskId = parseInt(alarm.name.replace("task_", ""));
    const result = await chrome.storage.local.get("tasks");
    const tasks = result.tasks || [];
    if (tasks[taskId]) {
      runTask(tasks[taskId]);
    }
  }
});

// --- Keyboard Shortcuts ---

chrome.commands.onCommand.addListener(async (command) => {
  if (command === "toggle-recording") {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (recording) {
      await stopRecording();
    } else if (tab) {
      await startRecording(tab.id);
    }
  }
  if (command === "run-last-task") {
    const result = await chrome.storage.local.get("tasks");
    const tasks = result.tasks || [];
    if (tasks.length > 0) {
      runTask(tasks[tasks.length - 1]);
    }
  }
});

// --- Message Handler ---

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "runTask") {
    runTask(message.task);
    sendResponse({ started: true });
  }
  if (message.type === "saveTasks") {
    chrome.storage.local.set({ tasks: message.tasks });
    sendResponse({ saved: true });
  }
  if (message.type === "loadTasks") {
    chrome.storage.local.get("tasks", (result) => {
      sendResponse({ tasks: result.tasks || [] });
    });
    return true;
  }
  if (message.type === "startRecording") {
    startRecording(message.tabId).then(() => sendResponse({ started: true }));
    return true;
  }
  if (message.type === "stopRecording") {
    stopRecording().then((steps) => sendResponse({ steps }));
    return true;
  }
  if (message.type === "getRecordingState") {
    sendResponse({ recording, stepCount: recordedSteps.length });
  }
  if (message.type === "recordedStep") {
    if (recording) {
      recordedSteps.push(message.step);
      chrome.runtime.sendMessage({
        type: "recordingUpdate",
        stepCount: recordedSteps.length,
        lastStep: message.step,
      }).catch(() => {});
    }
  }
  if (message.type === "getLog") {
    chrome.storage.local.get("executionLog", (result) => {
      sendResponse({ log: result.executionLog || executionLog });
    });
    return true;
  }
  if (message.type === "clearLog") {
    executionLog = [];
    chrome.storage.local.set({ executionLog: [] });
    sendResponse({ cleared: true });
  }
  if (message.type === "scheduleTask") {
    chrome.alarms.create(`task_${message.taskIndex}`, {
      periodInMinutes: message.intervalMinutes || 60,
    });
    sendResponse({ scheduled: true });
  }
  if (message.type === "unscheduleTask") {
    chrome.alarms.clear(`task_${message.taskIndex}`);
    sendResponse({ unscheduled: true });
  }
});
