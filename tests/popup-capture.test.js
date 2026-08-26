const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

test("capture click injects the page UI and retries when the tab has no listener", async () => {
  const listeners = {};
  const injected = [];
  let messageAttempts = 0;
  let popupClosed = false;

  const classList = { add() {}, remove() {} };
  const elements = new Map();
  const element = (id) => ({
    id,
    textContent: "",
    innerHTML: "",
    disabled: false,
    classList,
    addEventListener(type, handler) { listeners[`${id}:${type}`] = handler; },
    querySelector(selector) {
      if (selector === "b") return elements.get("captureLabel");
      return null;
    }
  });

  ["capture", "captureLabel", "pageHint", "totalLeads", "newLeads", "qualifiedLeads", "syncedLeads", "recentList", "openDashboard", "viewAll", "settings"].forEach((id) => elements.set(id, element(id)));
  globalThis.document = { querySelector: (selector) => elements.get(selector.replace(/^#/, "")) };
  globalThis.window = { close: () => { popupClosed = true; }, open() {} };
  globalThis.GroupCueAPI = { isExtension: true, getState: async () => ({ leads: [] }) };
  globalThis.chrome = {
    runtime: { id: "test-extension", getURL: (value) => value },
    tabs: {
      query: async () => [{ id: 17, url: "https://www.facebook.com/groups/123/member-requests/" }],
      sendMessage: async () => {
        messageAttempts += 1;
        if (messageAttempts === 1) throw new Error("Receiving end does not exist");
        return { ok: true, count: 2 };
      },
      create() {}
    },
    scripting: { executeScript: async ({ files }) => { injected.push(...files); } }
  };

  require(path.join(__dirname, "..", "popup.js"));
  await new Promise((resolve) => setImmediate(resolve));
  await listeners["capture:click"]();

  assert.equal(messageAttempts, 2);
  assert.deepEqual(injected, ["shared/intelligence.js", "content/capture.js"]);
  assert.equal(popupClosed, true);
});
