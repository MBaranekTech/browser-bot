// State
let tasks = [];
let currentTaskIndex = -1;
let currentSteps = [];
let currentVariables = {};
let editingStepIndex = -1;
let scheduleTaskIndex = -1;

// DOM elements
const taskListView = document.getElementById("taskListView");
const taskEditorView = document.getElementById("taskEditorView");
const recordingView = document.getElementById("recordingView");
const progressView = document.getElementById("progressView");
const taskList = document.getElementById("taskList");
const stepsContainer = document.getElementById("stepsContainer");
const stepModal = document.getElementById("stepModal");
const importModal = document.getElementById("importModal");
const scheduleModal = document.getElementById("scheduleModal");

// Init
loadTasks();
checkRecordingState();
initDarkMode();

// ===================== TABS =====================

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach((c) => c.classList.add("hidden"));
    tab.classList.add("active");
    document.getElementById(`${tab.dataset.tab}Tab`).classList.remove("hidden");

    if (tab.dataset.tab === "log") loadLog();
    if (tab.dataset.tab === "variables") loadGlobalVariables();
  });
});

// ===================== DARK MODE =====================

function initDarkMode() {
  chrome.storage.local.get("darkMode", (result) => {
    if (result.darkMode) document.body.classList.add("dark");
  });
}

document.getElementById("btnDarkMode").addEventListener("click", () => {
  document.body.classList.toggle("dark");
  chrome.storage.local.set({ darkMode: document.body.classList.contains("dark") });
});

// ===================== TASK LIST =====================

function loadTasks() {
  chrome.runtime.sendMessage({ type: "loadTasks" }, (response) => {
    tasks = response.tasks || [];
    renderTaskList();
  });
}

function saveTasks() {
  chrome.runtime.sendMessage({ type: "saveTasks", tasks });
}

function renderTaskList() {
  if (tasks.length === 0) {
    taskList.innerHTML = '<div class="empty-state">No tasks yet. Record or create one!</div>';
    return;
  }

  taskList.innerHTML = tasks
    .map(
      (task, i) => `
    <div class="task-card">
      <div class="task-card-header">
        <span class="task-card-name">${escapeHtml(task.name)}</span>
      </div>
      <div class="task-card-steps">${task.steps.length} step${task.steps.length !== 1 ? "s" : ""}${task.variables && Object.keys(task.variables).length ? ` &middot; ${Object.keys(task.variables).length} var` : ""}</div>
      <div class="task-card-actions">
        <button class="btn btn-success" data-action="run" data-index="${i}" title="Run">&#9654;</button>
        <button class="btn btn-secondary" data-action="edit" data-index="${i}" title="Edit">&#9998;</button>
        <button class="btn btn-secondary" data-action="schedule" data-index="${i}" title="Schedule">&#9200;</button>
        <button class="btn btn-secondary" data-action="duplicate" data-index="${i}" title="Duplicate">&#10697;</button>
        <button class="btn btn-secondary" data-action="export" data-index="${i}" title="Export">&#8681;</button>
        <button class="btn btn-danger" data-action="delete" data-index="${i}" title="Delete">&#10005;</button>
      </div>
    </div>
  `
    )
    .join("");
}

function deleteTask(index) {
  tasks.splice(index, 1);
  saveTasks();
  renderTaskList();
}

function exportTask(index) {
  const json = JSON.stringify(tasks[index], null, 2);
  navigator.clipboard.writeText(json);
  showToast("Task JSON copied to clipboard!");
}

function duplicateTask(index) {
  const copy = JSON.parse(JSON.stringify(tasks[index]));
  copy.name += " (copy)";
  tasks.push(copy);
  saveTasks();
  renderTaskList();
}

// Task list event delegation
taskList.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const index = parseInt(btn.dataset.index);
  switch (btn.dataset.action) {
    case "run": runTask(index); break;
    case "edit": editTask(index); break;
    case "export": exportTask(index); break;
    case "delete": deleteTask(index); break;
    case "duplicate": duplicateTask(index); break;
    case "schedule": openScheduleModal(index); break;
  }
});

// ===================== TASK EDITOR =====================

function editTask(index) {
  currentTaskIndex = index;
  const task = tasks[index];
  document.getElementById("taskName").value = task.name;
  currentSteps = JSON.parse(JSON.stringify(task.steps));
  currentVariables = { ...(task.variables || {}) };
  showView("editor");
  renderSteps();
  renderTaskVariables();
}

function newTask() {
  currentTaskIndex = -1;
  document.getElementById("taskName").value = "";
  currentSteps = [];
  currentVariables = {};
  showView("editor");
  renderSteps();
  renderTaskVariables();
}

function saveTask() {
  const name = document.getElementById("taskName").value.trim();
  if (!name) { showToast("Please enter a task name"); return; }
  if (currentSteps.length === 0) { showToast("Please add at least one step"); return; }

  const task = { name, steps: currentSteps };
  if (Object.keys(currentVariables).length > 0) task.variables = currentVariables;

  if (currentTaskIndex === -1) {
    tasks.push(task);
  } else {
    tasks[currentTaskIndex] = task;
  }

  saveTasks();
  showView("list");
  renderTaskList();
}

// ===================== TASK VARIABLES =====================

function renderTaskVariables() {
  const container = document.getElementById("taskVariables");
  const entries = Object.entries(currentVariables);
  if (entries.length === 0) {
    container.innerHTML = '<div class="empty-hint">No variables. Use {{name}} in step fields.</div>';
    return;
  }
  container.innerHTML = entries
    .map(
      ([key, val]) => `
    <div class="var-row">
      <input type="text" class="var-key" value="${escapeHtml(key)}" data-old-key="${escapeHtml(key)}" placeholder="name">
      <input type="text" class="var-val" value="${escapeHtml(String(val))}" placeholder="value">
      <button class="btn-icon-small" data-action="delete-var" data-key="${escapeHtml(key)}" title="Remove">&#10005;</button>
    </div>
  `
    )
    .join("");
}

document.getElementById("taskVariables").addEventListener("input", (e) => {
  if (e.target.classList.contains("var-key") || e.target.classList.contains("var-val")) {
    // Rebuild variables from inputs
    const newVars = {};
    document.querySelectorAll("#taskVariables .var-row").forEach((row) => {
      const key = row.querySelector(".var-key").value.trim();
      const val = row.querySelector(".var-val").value;
      if (key) newVars[key] = val;
    });
    currentVariables = newVars;
  }
});

document.getElementById("taskVariables").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action='delete-var']");
  if (btn) {
    delete currentVariables[btn.dataset.key];
    renderTaskVariables();
  }
});

document.getElementById("btnAddVariable").addEventListener("click", () => {
  let name = "var" + (Object.keys(currentVariables).length + 1);
  currentVariables[name] = "";
  renderTaskVariables();
});

// ===================== STEPS =====================

function renderSteps() {
  if (currentSteps.length === 0) {
    stepsContainer.innerHTML = '<div class="empty-state">No steps yet</div>';
    return;
  }

  stepsContainer.innerHTML = currentSteps
    .map(
      (step, i) => `
    <div class="step-item ${step.action === 'condition' ? 'step-condition' : ''} ${step.action === 'loop' ? 'step-loop' : ''}">
      <span class="step-number">${i + 1}</span>
      <div class="step-info">
        <div class="step-label">${escapeHtml(step.name || step.action)}${step.retryCount ? ` <span class="step-badge">retry:${step.retryCount}</span>` : ""}</div>
        <div class="step-detail">${stepSummary(step)}</div>
      </div>
      <div class="step-actions">
        ${i > 0 ? `<button data-action="move-up" data-index="${i}" title="Move up">&#9650;</button>` : ""}
        ${i < currentSteps.length - 1 ? `<button data-action="move-down" data-index="${i}" title="Move down">&#9660;</button>` : ""}
        <button data-action="edit-step" data-index="${i}" title="Edit">&#9998;</button>
        <button data-action="delete-step" data-index="${i}" title="Delete">&#10005;</button>
      </div>
    </div>
  `
    )
    .join("");
}

function stepSummary(step) {
  switch (step.action) {
    case "navigate": return escapeHtml(truncate(step.url || "", 40));
    case "click": return `Click: ${escapeHtml(truncate(step.selector || "", 35))}`;
    case "type": return `Type "${escapeHtml(truncate(step.value || "", 20))}" into ${escapeHtml(truncate(step.selector || "", 20))}`;
    case "submit": return `Submit: ${escapeHtml(truncate(step.selector || "", 35))}`;
    case "select": return `Select "${escapeHtml(truncate(step.value || "", 20))}"`;
    case "wait": return `Wait ${step.delay || 1000}ms`;
    case "waitForSelector": return `Wait for: ${escapeHtml(truncate(step.selector || "", 30))}`;
    case "hover": return `Hover: ${escapeHtml(truncate(step.selector || "", 35))}`;
    case "scroll": return `Scroll ${step.scrollTarget || "bottom"}`;
    case "keypress": return `Key: ${escapeHtml(step.value || "Enter")}`;
    case "extract": return `Extract ${step.attribute || "text"} from ${escapeHtml(truncate(step.selector || "", 20))}${step.outputVariable ? ` -> {{${step.outputVariable}}}` : ""}`;
    case "setVariable": return `{{${step.variableName}}} = ${escapeHtml(truncate(step.value || "", 25))}`;
    case "javascript": return `JS${step.outputVariable ? ` -> {{${step.outputVariable}}}` : ""}`;
    case "httpRequest": return `${step.httpMethod || "GET"} ${escapeHtml(truncate(step.httpUrl || "", 30))}`;
    case "newTab": return `Open: ${escapeHtml(truncate(step.url || "blank", 30))}`;
    case "switchTab": return `Switch to tab ${step.tabIndex || 0}`;
    case "closeTab": return `Close tab`;
    case "condition": return `IF ${step.conditionType || "elementExists"}`;
    case "loop": return `Loop ${step.loopCount || "?"} times`;
    case "screenshot": return `Capture${step.outputVariable ? ` -> {{${step.outputVariable}}}` : ""}`;
    default: return step.action;
  }
}

function moveStep(index, direction) {
  const newIndex = index + direction;
  [currentSteps[index], currentSteps[newIndex]] = [currentSteps[newIndex], currentSteps[index]];
  renderSteps();
}

function deleteStep(index) {
  currentSteps.splice(index, 1);
  renderSteps();
}

stepsContainer.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const index = parseInt(btn.dataset.index);
  switch (btn.dataset.action) {
    case "move-up": moveStep(index, -1); break;
    case "move-down": moveStep(index, 1); break;
    case "edit-step": openStepModal(index); break;
    case "delete-step": deleteStep(index); break;
  }
});

// ===================== STEP MODAL =====================

const ACTION_FIELDS = {
  navigate:        ["url"],
  click:           ["selector", "fallback", "retry"],
  type:            ["selector", "value", "retry"],
  submit:          ["selector", "retry"],
  select:          ["selector", "value"],
  wait:            [],
  waitForSelector: ["selector"],
  hover:           ["selector"],
  scroll:          ["scroll", "selector"],
  keypress:        ["selector", "value"],
  extract:         ["selector", "extract", "outputVar"],
  setVariable:     ["variableName", "value"],
  javascript:      ["js", "outputVar"],
  httpRequest:     ["http", "outputVar"],
  newTab:          ["url"],
  switchTab:       ["tabIndex"],
  closeTab:        ["tabIndex"],
  condition:       ["selector", "condition", "variableName"],
  loop:            ["loop"],
  screenshot:      ["outputVar"],
};

function openStepModal(index) {
  editingStepIndex = index;
  const step = index >= 0 ? currentSteps[index] : null;

  document.getElementById("stepModalTitle").textContent = step ? "Edit Step" : "Add Step";
  document.getElementById("stepName").value = step?.name || "";
  document.getElementById("stepAction").value = step?.action || "navigate";
  document.getElementById("stepUrl").value = step?.url || "";
  document.getElementById("stepSelector").value = step?.selector || "";
  document.getElementById("stepFallback").value = (step?.fallbackSelectors || []).join("\n");
  document.getElementById("stepValue").value = step?.value || "";
  document.getElementById("stepDelay").value = step?.delay ?? 1000;
  document.getElementById("stepScrollTarget").value = step?.scrollTarget || "bottom";
  document.getElementById("stepJs").value = step?.js || "";
  document.getElementById("stepHttpMethod").value = step?.httpMethod || "GET";
  document.getElementById("stepHttpUrl").value = step?.httpUrl || "";
  document.getElementById("stepHttpBody").value = step?.httpBody || "";
  document.getElementById("stepAttribute").value = step?.attribute || "text";
  document.getElementById("stepMultiple").checked = step?.multiple || false;
  document.getElementById("stepOutputVar").value = step?.outputVariable || "";
  document.getElementById("stepVariableName").value = step?.variableName || "";
  document.getElementById("stepConditionType").value = step?.conditionType || "elementExists";
  document.getElementById("stepConditionValue").value = step?.conditionValue || "";
  document.getElementById("stepLoopCount").value = step?.loopCount || 3;
  document.getElementById("stepTabIndex").value = step?.tabIndex || 0;
  document.getElementById("stepRetryCount").value = step?.retryCount || 0;
  document.getElementById("stepRetryDelay").value = step?.retryDelay || 1000;

  updateStepModalFields();
  stepModal.classList.remove("hidden");
}

function updateStepModalFields() {
  const action = document.getElementById("stepAction").value;
  const fields = ACTION_FIELDS[action] || [];

  const groups = ["url", "selector", "fallback", "value", "scroll", "js", "http",
                  "extract", "outputVar", "variableName", "condition", "loop",
                  "tabIndex", "retry"];

  groups.forEach((g) => {
    const el = document.getElementById(`${g}Group`);
    if (el) el.classList.toggle("hidden", !fields.includes(g));
  });
}

function saveStep() {
  const action = document.getElementById("stepAction").value;
  const step = {
    name: document.getElementById("stepName").value.trim(),
    action,
    delay: parseInt(document.getElementById("stepDelay").value) || 1000,
  };

  const fields = ACTION_FIELDS[action] || [];

  if (fields.includes("url")) step.url = document.getElementById("stepUrl").value.trim();
  if (fields.includes("selector")) step.selector = document.getElementById("stepSelector").value.trim();
  if (fields.includes("fallback")) {
    const fb = document.getElementById("stepFallback").value.trim();
    if (fb) step.fallbackSelectors = fb.split("\n").map((s) => s.trim()).filter(Boolean);
  }
  if (fields.includes("value")) step.value = document.getElementById("stepValue").value;
  if (fields.includes("scroll")) step.scrollTarget = document.getElementById("stepScrollTarget").value;
  if (fields.includes("js")) step.js = document.getElementById("stepJs").value;
  if (fields.includes("http")) {
    step.httpMethod = document.getElementById("stepHttpMethod").value;
    step.httpUrl = document.getElementById("stepHttpUrl").value.trim();
    step.httpBody = document.getElementById("stepHttpBody").value;
  }
  if (fields.includes("extract")) {
    step.attribute = document.getElementById("stepAttribute").value;
    step.multiple = document.getElementById("stepMultiple").checked;
  }
  if (fields.includes("outputVar")) {
    const ov = document.getElementById("stepOutputVar").value.trim();
    if (ov) step.outputVariable = ov;
  }
  if (fields.includes("variableName")) step.variableName = document.getElementById("stepVariableName").value.trim();
  if (fields.includes("condition")) {
    step.conditionType = document.getElementById("stepConditionType").value;
    step.conditionValue = document.getElementById("stepConditionValue").value;
    // Preserve existing then/else steps when editing
    if (editingStepIndex >= 0 && currentSteps[editingStepIndex]) {
      step.thenSteps = currentSteps[editingStepIndex].thenSteps || [];
      step.elseSteps = currentSteps[editingStepIndex].elseSteps || [];
    } else {
      step.thenSteps = [];
      step.elseSteps = [];
    }
  }
  if (fields.includes("loop")) {
    step.loopCount = parseInt(document.getElementById("stepLoopCount").value) || 3;
    if (editingStepIndex >= 0 && currentSteps[editingStepIndex]) {
      step.loopSteps = currentSteps[editingStepIndex].loopSteps || [];
    } else {
      step.loopSteps = [];
    }
  }
  if (fields.includes("tabIndex")) step.tabIndex = parseInt(document.getElementById("stepTabIndex").value) || 0;
  if (fields.includes("retry")) {
    const rc = parseInt(document.getElementById("stepRetryCount").value) || 0;
    if (rc > 0) {
      step.retryCount = rc;
      step.retryDelay = parseInt(document.getElementById("stepRetryDelay").value) || 1000;
    }
  }

  // Validation
  if (action === "navigate" && !step.url) { showToast("Please enter a URL"); return; }
  if (fields.includes("selector") && !step.selector && action !== "condition" && action !== "keypress") {
    showToast("Please enter a CSS selector"); return;
  }

  if (editingStepIndex >= 0) {
    currentSteps[editingStepIndex] = step;
  } else {
    currentSteps.push(step);
  }

  stepModal.classList.add("hidden");
  renderSteps();
}

// ===================== PICK ELEMENT =====================

async function pickElement() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => {
      if (document.getElementById("__bot_picker_overlay")) return;
      const overlay = document.createElement("div");
      overlay.id = "__bot_picker_overlay";
      overlay.style.cssText = "position:fixed;top:0;left:0;width:100%;height:100%;z-index:999999;cursor:crosshair;";
      document.body.appendChild(overlay);
      const highlight = document.createElement("div");
      highlight.style.cssText = "position:fixed;pointer-events:none;z-index:999998;border:2px solid #4361ee;background:rgba(67,97,238,0.1);transition:all 0.1s;";
      document.body.appendChild(highlight);
      const label = document.createElement("div");
      label.style.cssText = "position:fixed;z-index:1000000;background:#1a1a2e;color:white;padding:4px 8px;border-radius:4px;font-size:12px;font-family:monospace;pointer-events:none;";
      document.body.appendChild(label);
      function getSelector(el) {
        if (el.dataset && el.dataset.testid) return `[data-testid="${el.dataset.testid}"]`;
        if (el.id && el.id.length < 80) return `#${el.id}`;
        if (el.name && ["INPUT","SELECT","TEXTAREA"].includes(el.tagName)) {
          const s = `${el.tagName.toLowerCase()}[name="${el.name}"]`;
          if (document.querySelectorAll(s).length === 1) return s;
        }
        if (el.getAttribute("aria-label")) {
          const s = `[aria-label="${el.getAttribute("aria-label")}"]`;
          if (document.querySelectorAll(s).length === 1) return s;
        }
        const parts = [];
        let cur = el;
        while (cur && cur !== document.body && parts.length < 5) {
          let p = cur.tagName.toLowerCase();
          if (cur.id) { parts.unshift(`#${cur.id}`); break; }
          if (cur.dataset && cur.dataset.testid) { parts.unshift(`[data-testid="${cur.dataset.testid}"]`); break; }
          const sibs = cur.parentElement ? [...cur.parentElement.children].filter(c => c.tagName === cur.tagName) : [];
          if (sibs.length > 1) p += `:nth-of-type(${sibs.indexOf(cur)+1})`;
          parts.unshift(p);
          cur = cur.parentElement;
        }
        return parts.join(" > ");
      }
      overlay.addEventListener("mousemove", (e) => {
        overlay.style.pointerEvents = "none";
        const t = document.elementFromPoint(e.clientX, e.clientY);
        overlay.style.pointerEvents = "auto";
        if (t && t !== overlay && t !== highlight && t !== label) {
          const r = t.getBoundingClientRect();
          highlight.style.top = r.top+"px"; highlight.style.left = r.left+"px";
          highlight.style.width = r.width+"px"; highlight.style.height = r.height+"px";
          label.textContent = getSelector(t);
          label.style.top = Math.max(0,r.top-28)+"px"; label.style.left = r.left+"px";
        }
      });
      overlay.addEventListener("click", (e) => {
        e.preventDefault(); e.stopPropagation();
        overlay.style.pointerEvents = "none";
        const t = document.elementFromPoint(e.clientX, e.clientY);
        overlay.style.pointerEvents = "auto";
        chrome.runtime.sendMessage({ type: "pickedSelector", selector: t ? getSelector(t) : "" });
        overlay.remove(); highlight.remove(); label.remove();
      });
      overlay.addEventListener("contextmenu", (e) => {
        e.preventDefault(); overlay.remove(); highlight.remove(); label.remove();
      });
    },
  });
  window.close();
}

// ===================== RECORDING =====================

function checkRecordingState() {
  chrome.runtime.sendMessage({ type: "getRecordingState" }, (response) => {
    if (response && response.recording) {
      showView("recording");
      document.getElementById("recordingCount").textContent = `${response.stepCount} steps captured`;
    }
  });
}

async function startRecording() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || tab.url.startsWith("chrome://")) {
    showToast("Navigate to a website first");
    return;
  }
  chrome.runtime.sendMessage({ type: "startRecording", tabId: tab.id }, () => {
    showView("recording");
    document.getElementById("recordingCount").textContent = "0 steps captured";
    document.getElementById("recordingLastStep").textContent = "";
  });
}

function stopRecording() {
  chrome.runtime.sendMessage({ type: "stopRecording" }, (response) => {
    const steps = response.steps || [];
    if (steps.length === 0) { showView("list"); return; }
    currentTaskIndex = -1;
    document.getElementById("taskName").value = "";
    currentSteps = steps;
    currentVariables = {};
    showView("editor");
    renderSteps();
    renderTaskVariables();
  });
}

// ===================== RUN TASK =====================

function runTask(index) {
  const task = tasks[index];
  showView("progress");
  document.getElementById("progressText").textContent = `Running: ${task.name}`;
  document.getElementById("progressFill").style.width = "0%";
  document.getElementById("progressFill").style.background = "";
  document.getElementById("progressStep").textContent = `Starting...`;
  chrome.runtime.sendMessage({ type: "runTask", task });
}

// ===================== SCHEDULE =====================

function openScheduleModal(index) {
  scheduleTaskIndex = index;
  scheduleModal.classList.remove("hidden");
}

document.getElementById("btnDoSchedule").addEventListener("click", () => {
  const interval = parseInt(document.getElementById("scheduleInterval").value) || 60;
  chrome.runtime.sendMessage({
    type: "scheduleTask",
    taskIndex: scheduleTaskIndex,
    intervalMinutes: interval,
  });
  scheduleModal.classList.add("hidden");
  showToast(`Task scheduled every ${interval} min`);
});

document.getElementById("btnCancelSchedule").addEventListener("click", () => {
  scheduleModal.classList.add("hidden");
});

// ===================== IMPORT =====================

function importTask() {
  document.getElementById("importJson").value = "";
  importModal.classList.remove("hidden");
}

function doImport() {
  try {
    const task = JSON.parse(document.getElementById("importJson").value);
    if (!task.name || !task.steps) throw new Error("Invalid format: needs name and steps");
    tasks.push(task);
    saveTasks();
    importModal.classList.add("hidden");
    renderTaskList();
    showToast("Task imported!");
  } catch (e) {
    showToast("Invalid JSON: " + e.message);
  }
}

// ===================== GLOBAL VARIABLES =====================

function loadGlobalVariables() {
  chrome.storage.local.get("globalVariables", (result) => {
    const vars = result.globalVariables || {};
    const container = document.getElementById("globalVariables");
    const entries = Object.entries(vars);
    if (entries.length === 0) {
      container.innerHTML = '<div class="empty-hint">No global variables yet.</div>';
      return;
    }
    container.innerHTML = entries
      .map(
        ([key, val]) => `
      <div class="var-row">
        <input type="text" class="var-key" value="${escapeHtml(key)}" data-old-key="${escapeHtml(key)}" placeholder="name">
        <input type="text" class="var-val" value="${escapeHtml(String(val))}" placeholder="value">
        <button class="btn-icon-small" data-action="delete-gvar" data-key="${escapeHtml(key)}">&#10005;</button>
      </div>
    `
      )
      .join("");
  });
}

function saveGlobalVariables() {
  const vars = {};
  document.querySelectorAll("#globalVariables .var-row").forEach((row) => {
    const key = row.querySelector(".var-key").value.trim();
    const val = row.querySelector(".var-val").value;
    if (key) vars[key] = val;
  });
  chrome.storage.local.set({ globalVariables: vars });
}

document.getElementById("globalVariables").addEventListener("input", saveGlobalVariables);
document.getElementById("globalVariables").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action='delete-gvar']");
  if (btn) {
    chrome.storage.local.get("globalVariables", (result) => {
      const vars = result.globalVariables || {};
      delete vars[btn.dataset.key];
      chrome.storage.local.set({ globalVariables: vars }, loadGlobalVariables);
    });
  }
});

document.getElementById("btnAddGlobalVar").addEventListener("click", () => {
  chrome.storage.local.get("globalVariables", (result) => {
    const vars = result.globalVariables || {};
    let name = "var" + (Object.keys(vars).length + 1);
    vars[name] = "";
    chrome.storage.local.set({ globalVariables: vars }, loadGlobalVariables);
  });
});

// ===================== EXECUTION LOG =====================

function loadLog() {
  chrome.runtime.sendMessage({ type: "getLog" }, (response) => {
    const entries = response.log || [];
    const container = document.getElementById("logList");
    if (entries.length === 0) {
      container.innerHTML = '<div class="empty-state">No execution history yet.</div>';
      return;
    }
    container.innerHTML = entries
      .map(
        (entry) => `
      <div class="log-entry log-${entry.status}">
        <div class="log-header">
          <span class="log-status">${entry.status === "success" ? "&#10003;" : "&#10007;"}</span>
          <span class="log-name">${escapeHtml(entry.taskName)}</span>
        </div>
        <div class="log-detail">${escapeHtml(entry.details)}</div>
        <div class="log-time">${new Date(entry.timestamp).toLocaleString()}</div>
      </div>
    `
      )
      .join("");
  });
}

document.getElementById("btnClearLog").addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "clearLog" }, () => loadLog());
});

// ===================== MESSAGE LISTENER =====================

chrome.runtime.onMessage.addListener((message) => {
  if (message.type === "recordingUpdate") {
    document.getElementById("recordingCount").textContent = `${message.stepCount} steps captured`;
    document.getElementById("recordingLastStep").textContent = `Last: ${message.lastStep.name}`;
  }
  if (message.type === "progress") {
    const pct = (message.current / message.total) * 100;
    document.getElementById("progressFill").style.width = `${pct}%`;
    document.getElementById("progressStep").textContent = `Step ${message.current} / ${message.total}: ${message.stepName}`;
  }
  if (message.type === "done") {
    document.getElementById("progressText").textContent = "Done!";
    document.getElementById("progressFill").style.width = "100%";
    setTimeout(() => showView("list"), 1500);
  }
  if (message.type === "error") {
    document.getElementById("progressText").textContent = "Error!";
    document.getElementById("progressStep").textContent = message.error;
    document.getElementById("progressFill").style.background = "#e63946";
    setTimeout(() => {
      document.getElementById("progressFill").style.background = "";
      showView("list");
    }, 3000);
  }
  if (message.type === "pickedSelector") {
    document.getElementById("stepSelector").value = message.selector;
  }
});

// ===================== VIEW MANAGEMENT =====================

function showView(view) {
  taskListView.classList.add("hidden");
  taskEditorView.classList.add("hidden");
  recordingView.classList.add("hidden");
  progressView.classList.add("hidden");

  switch (view) {
    case "list": taskListView.classList.remove("hidden"); break;
    case "editor": taskEditorView.classList.remove("hidden"); break;
    case "recording": recordingView.classList.remove("hidden"); break;
    case "progress": progressView.classList.remove("hidden"); break;
  }
}

// ===================== UTILITIES =====================

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function truncate(str, len) {
  return str.length > len ? str.substring(0, len) + "..." : str;
}

function showToast(msg) {
  let toast = document.getElementById("__toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "__toast";
    toast.style.cssText = "position:fixed;bottom:12px;left:50%;transform:translateX(-50%);background:#1a1a2e;color:white;padding:8px 16px;border-radius:6px;font-size:12px;z-index:9999;transition:opacity 0.3s;";
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.style.opacity = "1";
  setTimeout(() => { toast.style.opacity = "0"; }, 2500);
}

// ===================== EVENT LISTENERS =====================

document.getElementById("btnRecord").addEventListener("click", startRecording);
document.getElementById("btnStopRecording").addEventListener("click", stopRecording);
document.getElementById("btnNewTask").addEventListener("click", newTask);
document.getElementById("btnImport").addEventListener("click", importTask);
document.getElementById("btnSaveTask").addEventListener("click", saveTask);
document.getElementById("btnCancelEdit").addEventListener("click", () => showView("list"));
document.getElementById("btnAddStep").addEventListener("click", () => openStepModal(-1));
document.getElementById("btnSaveStep").addEventListener("click", saveStep);
document.getElementById("btnCancelStep").addEventListener("click", () => stepModal.classList.add("hidden"));
document.getElementById("stepAction").addEventListener("change", updateStepModalFields);
document.getElementById("btnPick").addEventListener("click", pickElement);
document.getElementById("btnDoImport").addEventListener("click", doImport);
document.getElementById("btnCancelImport").addEventListener("click", () => importModal.classList.add("hidden"));
document.getElementById("btnLog").addEventListener("click", () => {
  document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
  document.querySelectorAll(".tab-content").forEach((c) => c.classList.add("hidden"));
  document.querySelector('[data-tab="log"]').classList.add("active");
  document.getElementById("logTab").classList.remove("hidden");
  loadLog();
});
