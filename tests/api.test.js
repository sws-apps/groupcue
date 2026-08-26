const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const values = new Map();
globalThis.localStorage = {
  getItem: (key) => values.has(key) ? values.get(key) : null,
  setItem: (key, value) => values.set(key, value),
  removeItem: (key) => values.delete(key)
};

require(path.join(__dirname, "..", "shared", "api.js"));

test("preview inventory supports create, update, and delete", async () => {
  values.clear();
  const saved = await globalThis.GroupCueAPI.saveLead({
    name: "Avery Stone",
    groupName: "Founder Circle",
    optedIn: false,
    status: "new"
  });
  let state = await globalThis.GroupCueAPI.getState();
  assert.equal(state.leads.length, 1);
  assert.equal(state.leads[0].optedIn, false);

  await globalThis.GroupCueAPI.updateLead(saved.id, { status: "qualified" });
  state = await globalThis.GroupCueAPI.getState();
  assert.equal(state.leads[0].status, "qualified");

  await globalThis.GroupCueAPI.deleteLead(saved.id);
  state = await globalThis.GroupCueAPI.getState();
  assert.equal(state.leads.length, 0);
});

test("sample workspace includes both opted-in and private-only leads", async () => {
  values.clear();
  const state = await globalThis.GroupCueAPI.importDemo();
  assert.equal(state.leads.length, 3);
  assert.ok(state.leads.some((lead) => lead.optedIn));
  assert.ok(state.leads.some((lead) => !lead.optedIn));
});
