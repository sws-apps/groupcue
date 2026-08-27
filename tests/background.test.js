const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

// Drives the real service worker through its message listener, over a chrome
// stub that clones on read and write the way chrome.storage.local does - a
// stub that shared object references would hide the clobbering this checks for.
const stored = {};
let messageHandler = null;

globalThis.chrome = {
  storage: {
    local: {
      async get(defaults) {
        const keys = defaults && typeof defaults === "object" ? Object.keys(defaults) : Object.keys(stored);
        const out = {};
        for (const key of keys) out[key] = key in stored ? structuredClone(stored[key]) : structuredClone(defaults[key]);
        return out;
      },
      async set(value) {
        for (const [key, entry] of Object.entries(value)) stored[key] = structuredClone(entry);
      }
    }
  },
  runtime: {
    onMessage: { addListener: (handler) => { messageHandler = handler; } },
    onInstalled: { addListener: () => {} }
  }
};

require(path.join(__dirname, "..", "background.js"));

const send = (message) => new Promise((resolve) => messageHandler(message, {}, resolve));

async function seedLead(patch = {}) {
  for (const key of Object.keys(stored)) delete stored[key];
  await send({ type: "SAVE_SETTINGS", settings: { brevoApiKey: "test-key", autoSync: false } });
  const saved = await send({ type: "SAVE_LEAD", lead: { name: "Avery Stone", email: "avery@example.com", groupName: "Founder Circle", optedIn: true, ...patch } });
  assert.equal(saved.ok, true);
  return saved.data;
}

const leadFromState = async (id) => (await send({ type: "GET_STATE" })).data.leads.find((lead) => lead.id === id);

test("a failed Brevo sync stays visible after the owner edits the lead", async () => {
  const lead = await seedLead();
  globalThis.fetch = async () => ({
    ok: false,
    status: 400,
    clone() { return this; },
    json: async () => ({ message: "Key not enabled for this list" })
  });

  const failed = await send({ type: "SYNC_LEAD", id: lead.id });
  assert.equal(failed.ok, false);
  assert.equal(failed.error, "Key not enabled for this list");
  assert.equal((await leadFromState(lead.id)).syncError, "Key not enabled for this list");

  // Editing an unrelated field used to run the lead back through normalizeLead,
  // which blanked syncError and made the failure look like a success.
  await send({ type: "UPDATE_LEAD", id: lead.id, patch: { status: "contacted" } });
  const edited = await leadFromState(lead.id);
  assert.equal(edited.status, "contacted");
  assert.equal(edited.syncError, "Key not enabled for this list");
});

test("an edit saved during the Brevo round-trip is not clobbered by the sync", async () => {
  const lead = await seedLead({ goal: "original goal" });
  let releaseRequest;
  const inFlight = new Promise((resolve) => { releaseRequest = resolve; });
  globalThis.fetch = async () => {
    await inFlight;
    return { ok: true, status: 201, clone() { return this; }, json: async () => ({ id: 42 }) };
  };

  const syncing = send({ type: "SYNC_LEAD", id: lead.id });
  await send({ type: "UPDATE_LEAD", id: lead.id, patch: { goal: "edited mid-sync" } });
  releaseRequest();
  const synced = await syncing;

  assert.equal(synced.ok, true);
  const finalLead = await leadFromState(lead.id);
  assert.equal(finalLead.goal, "edited mid-sync");
  assert.ok(finalLead.syncedAt, "sync timestamp should still be recorded");
  assert.equal(finalLead.syncError, "");
  assert.equal(synced.data.goal, "edited mid-sync");
});

test("syncing a lead deleted mid-request neither throws nor resurrects it", async () => {
  const lead = await seedLead();
  let releaseRequest;
  const inFlight = new Promise((resolve) => { releaseRequest = resolve; });
  globalThis.fetch = async () => {
    await inFlight;
    return { ok: true, status: 201, clone() { return this; }, json: async () => ({ id: 43 }) };
  };

  const syncing = send({ type: "SYNC_LEAD", id: lead.id });
  await send({ type: "DELETE_LEAD", id: lead.id });
  releaseRequest();

  assert.equal((await syncing).ok, true);
  assert.equal((await send({ type: "GET_STATE" })).data.leads.length, 0);
});
