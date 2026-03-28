<p align="center">
  <img src="icons/icon128.png" alt="Browser Bot" width="100">
</p>

# Browser Bot v2.0

Chrome extension for automating any website. Record your actions or build workflows manually with 20+ action types including conditions, loops, data extraction, and API calls.

## Screenshots

<p align="center">
  <img src="screenshots/task-list.png" alt="Task List" width="380">
  <br><em>Task list with saved automations</em>
</p>

<p align="center">
  <img src="screenshots/task-editor.png" alt="Task Editor" width="380">
  <br><em>Visual step-by-step task editor</em>
</p>

<p align="center">
  <img src="screenshots/recording.png" alt="Recording Mode" width="380">
  <br><em>Recording mode - captures your actions automatically</em>
</p>

<p align="center">
  <img src="screenshots/step-actions.png" alt="Step Actions" width="380">
  <br><em>20+ action types to choose from</em>
</p>

<p align="center">
  <img src="screenshots/dark-mode.png" alt="Dark Mode" width="380">
  <br><em>Dark mode</em>
</p>

## Installation

1. Open Chrome, go to `chrome://extensions/`
2. Enable **Developer mode** (top right toggle)
3. Click **Load unpacked** and select this folder
4. The Browser Bot icon appears in the toolbar

## Quick Start

### Option 1: Record (no coding needed)

1. Go to any website
2. Click the Browser Bot icon, then **Record**
3. A red **REC** badge appears - just use the site normally (click, type, navigate)
4. Open the extension again, click **Stop Recording**
5. Name your task, review steps, click **Save**
6. Hit **Run** to replay anytime

### Option 2: Import JSON

Click **Import**, paste a task definition:

```json
{
  "name": "Search Alza",
  "variables": {
    "query": "iPhone 15"
  },
  "steps": [
    { "name": "Open Alza", "action": "navigate", "url": "https://www.alza.cz", "delay": 2000 },
    { "name": "Type query", "action": "type", "selector": "input[data-testid=\"searchInput\"]", "value": "{{query}}", "delay": 500 },
    { "name": "Search", "action": "click", "selector": "button[data-testid=\"button-search\"]", "delay": 2000 },
    { "name": "Get price", "action": "extract", "selector": ".price-box__price", "attribute": "text", "outputVariable": "price", "delay": 500 }
  ]
}
```

### Option 3: Build manually

Click **+ New Task**, add steps one by one, use **Pick from page** to select elements visually.

## All Actions

### Basic

| Action | What it does | Fields |
|--------|-------------|--------|
| Navigate | Opens a URL | `url` |
| Click | Clicks an element | `selector` |
| Type | Types text into an input | `selector`, `value` |
| Submit | Submits a form | `selector` |
| Select | Picks a dropdown option | `selector`, `value` |

### Wait

| Action | What it does | Fields |
|--------|-------------|--------|
| Wait | Pauses execution | `delay` (ms) |
| Wait for Element | Waits until element appears on page | `selector`, `timeout` |

All element actions (click, type, hover...) have **smart wait** built in - they automatically wait for the element to appear and be visible before acting. No need for manual wait steps in most cases.

### Interaction

| Action | What it does | Fields |
|--------|-------------|--------|
| Hover | Triggers hover/mouseover on element | `selector` |
| Scroll | Scrolls the page | `scrollTarget` (bottom/top/element/pixels), `selector` |
| Keyboard Press | Simulates a keypress (Enter, Escape, Tab...) | `value` (key name), optional `selector` |

### Data

| Action | What it does | Fields |
|--------|-------------|--------|
| Extract Data | Reads text/attribute from element(s) | `selector`, `attribute` (text/html/href/src/value), `outputVariable`, `multiple` |
| Set Variable | Sets a variable to a value | `variableName`, `value` |
| Custom JavaScript | Runs JS code on the page | `js` (code), `outputVariable` |
| HTTP Request | Makes an API call | `httpMethod`, `httpUrl`, `httpBody`, `outputVariable` |

### Tabs

| Action | What it does | Fields |
|--------|-------------|--------|
| Open New Tab | Opens URL in a new tab | `url` |
| Switch Tab | Switches to a tab by index | `tabIndex` (0 = first) |
| Close Tab | Closes a tab | `tabIndex` |

### Flow Control

| Action | What it does | Fields |
|--------|-------------|--------|
| If/Else Condition | Runs different steps based on a condition | `conditionType`, `selector` or `variableName`, `conditionValue` |
| Loop | Repeats steps N times | `loopCount` |

**Condition types:** element exists, element not exists, text contains, URL contains, URL equals, variable equals, variable not empty.

### Capture

| Action | What it does | Fields |
|--------|-------------|--------|
| Screenshot | Captures the visible tab as PNG | `outputVariable` |

## Variables

Use `{{name}}` in any field - URLs, selectors, values, JS code, HTTP bodies.

**Task variables** - defined per task in the editor. Set default values that can be changed before each run.

**Global variables** - shared across all tasks, managed in the Variables tab.

**Loop variables** - available inside loops:
- `{{__loopIndex}}` - current index (starts at 0)
- `{{__loopIteration}}` - current iteration (starts at 1)
- `{{__loopItem}}` - current item when looping over extracted data

## Reliability Features

### Smart Waits
Every element action automatically waits for the target element to appear and be visible before interacting. Default timeout is 10 seconds. No more guessing delay values.

### Fallback Selectors
Add multiple CSS selectors per step. If the primary selector breaks (site updated its HTML), the next one is tried automatically. Add them in the "Fallback Selectors" field, one per line.

### Retry on Failure
Configure per step: number of retry attempts and delay between retries. Useful for elements that appear intermittently or on slow-loading pages.

### Screenshot on Error
When a step fails, the extension automatically captures a screenshot of the page state for debugging.

## Scheduling

Click the clock icon on any task to schedule it. Set an interval in minutes and the task runs automatically in the background.

## Execution Log

The **Log** tab shows a history of all task runs with timestamps, success/error status, and details about what went wrong.

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Alt+Shift+R` | Start/Stop recording |
| `Alt+Shift+P` | Run the last task |

## Dark Mode

Click the moon icon in the header to toggle dark mode.

## Export / Share

Click the export button on any task to copy its JSON to clipboard. Share it with others or save it to a file. Import it back with the Import button.

## Tips

- **Best selectors:** `[data-testid="..."]` selectors are the most stable. IDs (`#myId`) are good too. Avoid long class-based selectors - they break when sites update.
- **Finding selectors:** Right-click any element on a page > Inspect > right-click the HTML > Copy > Copy selector. Or use the **Pick from page** button in the step editor.
- **Delays:** Smart waits handle most timing. Only add manual Wait steps if you need to wait for animations or AJAX data that doesn't change the DOM.
- **Debugging:** Check the Log tab for error details. Edit the failing step, verify the selector still works, increase the timeout, or add retry.

## Project Structure

```
browser_extension/
  manifest.json          - Chrome extension manifest v3
  popup.html             - Extension popup UI
  styles/popup.css       - Styles with dark mode
  scripts/
    background.js        - Service worker: task execution, recording, scheduling
    popup.js             - Popup UI logic
    recorder.js          - Content script injected during recording
  icons/                 - Extension icons
  examples/              - Example task JSON files
```
