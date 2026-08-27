const DEFAULTS = {
  leads: [],
  settings: { brevoApiKey: "", brevoListId: "", autoSync: false },
  activity: []
};

const store = {
  async get() {
    const value = await chrome.storage.local.get(DEFAULTS);
    return { leads: value.leads || [], settings: { ...DEFAULTS.settings, ...(value.settings || {}) }, activity: value.activity || [] };
  },
  async set(value) {
    await chrome.storage.local.set(value);
  }
};

function id() {
  return crypto.randomUUID();
}

function activity(type, message, leadId = "") {
  return { id: id(), type, message, leadId, at: new Date().toISOString() };
}

function normalizeLead(input) {
  const now = new Date().toISOString();
  return {
    id: input.id || id(),
    name: String(input.name || "Unknown member").trim(),
    email: String(input.email || "").trim(),
    phone: String(input.phone || "").trim(),
    profileUrl: String(input.profileUrl || ""),
    groupName: String(input.groupName || "Facebook Group").trim(),
    groupUrl: String(input.groupUrl || ""),
    goal: String(input.goal || "").trim(),
    experience: String(input.experience || "").trim(),
    summary: String(input.summary || "").trim(),
    rawText: String(input.rawText || "").trim(),
    answers: Array.isArray(input.answers) ? input.answers : [],
    memberContext: input.memberContext && typeof input.memberContext === "object" ? input.memberContext : {},
    scoreReasons: Array.isArray(input.scoreReasons) ? input.scoreReasons.slice(0, 8) : [],
    completeness: Math.max(0, Math.min(100, Number(input.completeness) || 0)),
    tags: Array.isArray(input.tags) ? input.tags.slice(0, 8) : [],
    score: Math.max(1, Math.min(100, Number(input.score) || 40)),
    status: input.status || "new",
    source: input.source || "facebook",
    optedIn: input.optedIn === true,
    consentNote: String(input.consentNote || ""),
    syncedAt: input.syncedAt || "",
    // Carry the last sync failure forward: normalizeLead runs on every edit, and
    // wiping this here made a failed Brevo sync look successful as soon as the
    // owner touched any other field on the lead.
    syncError: String(input.syncError || ""),
    createdAt: input.createdAt || now,
    updatedAt: now
  };
}

async function saveLead(input) {
  const state = await store.get();
  const lead = normalizeLead(input);
  const duplicate = state.leads.find((item) =>
    (lead.profileUrl && item.profileUrl === lead.profileUrl && item.groupName === lead.groupName) ||
    (item.name === lead.name && item.groupName === lead.groupName && item.rawText === lead.rawText)
  );
  if (duplicate) return duplicate;
  state.leads.unshift(lead);
  state.activity.unshift(activity("captured", `${lead.name} added from ${lead.groupName}`, lead.id));
  state.activity = state.activity.slice(0, 100);
  await store.set({ leads: state.leads, activity: state.activity });
  if (state.settings.autoSync && lead.optedIn && lead.email) {
    try { return await syncOne(lead.id); } catch (_error) { /* sync error is stored by syncOne */ }
  }
  return lead;
}

async function updateLead(leadId, patch) {
  const state = await store.get();
  const index = state.leads.findIndex((lead) => lead.id === leadId);
  if (index < 0) throw new Error("Lead not found");
  state.leads[index] = normalizeLead({ ...state.leads[index], ...patch, id: leadId, createdAt: state.leads[index].createdAt });
  state.activity.unshift(activity("updated", `${state.leads[index].name} updated`, leadId));
  await store.set({ leads: state.leads, activity: state.activity.slice(0, 100) });
  return state.leads[index];
}

async function syncOne(leadId) {
  const state = await store.get();
  const lead = state.leads.find((item) => item.id === leadId);
  if (!lead) throw new Error("Lead not found");
  if (!lead.optedIn) throw new Error("This contact has not opted in. Brevo sync was blocked.");
  if (!lead.email) throw new Error("An email address is required for Brevo sync.");
  if (!state.settings.brevoApiKey) throw new Error("Add a Brevo API key in Settings first.");

  const nameParts = lead.name.trim().split(/\s+/);
  const body = {
    email: lead.email,
    attributes: {
      FIRSTNAME: nameParts[0] || "",
      LASTNAME: nameParts.slice(1).join(" "),
      GROUP_NAME: lead.groupName,
      MEMBER_GOAL: lead.goal.slice(0, 250),
      LEAD_SCORE: lead.score
    },
    updateEnabled: true
  };
  const listId = Number(state.settings.brevoListId);
  if (Number.isInteger(listId) && listId > 0) body.listIds = [listId];

  let response;
  try {
    const request = async (payload) => await fetch("https://api.brevo.com/v3/contacts", {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json", "api-key": state.settings.brevoApiKey },
      body: JSON.stringify(payload)
    });
    response = await request(body);
    if (!response.ok && Object.keys(body.attributes).some((key) => !["FIRSTNAME", "LASTNAME"].includes(key))) {
      const firstError = await response.clone().json().catch(() => ({}));
      if (/attribute|parameter/i.test(firstError.message || "")) {
        response = await request({ ...body, attributes: { FIRSTNAME: body.attributes.FIRSTNAME, LASTNAME: body.attributes.LASTNAME } });
      }
    }
    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      throw new Error(errorBody.message || `Brevo returned ${response.status}`);
    }
    const success = { syncedAt: new Date().toISOString(), syncError: "" };
    return await recordSync(leadId, success, `${lead.name} synced to Brevo`) || { ...lead, ...success };
  } catch (error) {
    // Never let a storage failure here replace the sync error the owner needs.
    await recordSync(leadId, { syncError: error.message || "Sync failed" }).catch(() => null);
    throw error;
  }
}

// The Brevo round-trip takes seconds, and the dashboard can save an edit while
// it is in flight. Writing back the lead list read before the request would
// silently discard that edit, so re-read storage and patch only this lead's
// sync fields. Returns null if the lead was deleted mid-request.
async function recordSync(leadId, patch, activityMessage) {
  const state = await store.get();
  const index = state.leads.findIndex((item) => item.id === leadId);
  if (index < 0) return null;
  state.leads[index] = { ...state.leads[index], ...patch };
  if (activityMessage) state.activity.unshift(activity("synced", activityMessage, leadId));
  await store.set({ leads: state.leads, activity: state.activity.slice(0, 100) });
  return state.leads[index];
}

async function importDemo() {
  const now = Date.now();
  const demo = [
    { name: "Maya Chen", email: "maya@example.com", groupName: "Creator Growth Circle", goal: "build a reliable client pipeline", experience: "Freelance designer for 4 years", summary: "Wants a more predictable way to find qualified clients.", tags: ["business growth", "marketing"], score: 86, status: "qualified", optedIn: true, source: "facebook", createdAt: new Date(now - 7200000).toISOString() },
    { name: "Jordan Ellis", email: "jordan@example.com", groupName: "Creator Growth Circle", goal: "turn a growing audience into a sustainable offer", experience: "Early-stage content creator", summary: "Exploring a first paid offer for an existing audience.", tags: ["marketing", "beginner"], score: 72, status: "contacted", optedIn: true, source: "facebook", createdAt: new Date(now - 86400000).toISOString() },
    { name: "Priya Nair", groupName: "Independent Founders Hub", goal: "learn product validation", experience: "Product manager researching a first startup", summary: "Researching validation methods before launching.", tags: ["beginner"], score: 48, status: "new", optedIn: false, source: "facebook", createdAt: new Date(now - 172800000).toISOString() }
  ].map(normalizeLead);
  await store.set({ leads: demo, activity: [activity("import", "Demo workspace created")] });
  return await store.get();
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(DEFAULTS).then((state) => chrome.storage.local.set({ ...DEFAULTS, ...state, settings: { ...DEFAULTS.settings, ...(state.settings || {}) } }));
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    switch (message.type) {
      case "GET_STATE": return await store.get();
      case "SAVE_LEAD": return await saveLead(message.lead);
      case "BULK_SAVE_LEADS": {
        const saved = [];
        for (const lead of (message.leads || [])) saved.push(await saveLead(lead));
        return saved;
      }
      case "UPDATE_LEAD": return await updateLead(message.id, message.patch || {});
      case "DELETE_LEAD": {
        const state = await store.get();
        const lead = state.leads.find((item) => item.id === message.id);
        state.leads = state.leads.filter((item) => item.id !== message.id);
        if (lead) state.activity.unshift(activity("deleted", `${lead.name} removed`));
        await store.set({ leads: state.leads, activity: state.activity.slice(0, 100) });
        return true;
      }
      case "SAVE_SETTINGS": {
        const state = await store.get();
        const settings = { ...state.settings, ...(message.settings || {}) };
        await store.set({ settings });
        return settings;
      }
      case "SYNC_LEAD": return await syncOne(message.id);
      case "SYNC_ALL": {
        const state = await store.get();
        const eligible = state.leads.filter((lead) => lead.optedIn && lead.email && !lead.syncedAt);
        const results = [];
        for (const lead of eligible) {
          try { results.push({ id: lead.id, ok: true, lead: await syncOne(lead.id) }); }
          catch (error) { results.push({ id: lead.id, ok: false, error: error.message }); }
        }
        return results;
      }
      case "IMPORT_DEMO": return await importDemo();
      case "CLEAR_DATA": {
        await chrome.storage.local.set(DEFAULTS);
        return true;
      }
      default: throw new Error("Unknown request");
    }
  })().then((data) => sendResponse({ ok: true, data })).catch((error) => sendResponse({ ok: false, error: error.message || "Request failed" }));
  return true;
});
