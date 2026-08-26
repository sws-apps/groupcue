(function (global) {
  const STORAGE_KEY = "groupcue_preview_state";
  const isExtension = Boolean(global.chrome && chrome.runtime && chrome.runtime.id);
  const defaults = {
    leads: [],
    settings: { brevoApiKey: "", brevoListId: "", autoSync: false },
    activity: []
  };

  function previewState() {
    try {
      return { ...defaults, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") };
    } catch (_error) {
      return structuredClone(defaults);
    }
  }

  function setPreviewState(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return state;
  }

  async function send(type, payload = {}) {
    if (isExtension) {
      const response = await chrome.runtime.sendMessage({ type, ...payload });
      if (!response || response.ok === false) throw new Error((response && response.error) || "Extension request failed");
      return response.data;
    }

    const state = previewState();
    if (type === "GET_STATE") return state;
    if (type === "SAVE_LEAD") {
      const lead = { ...payload.lead, id: payload.lead.id || crypto.randomUUID(), createdAt: payload.lead.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
      state.leads.unshift(lead);
      setPreviewState(state);
      return lead;
    }
    if (type === "UPDATE_LEAD") {
      const index = state.leads.findIndex((lead) => lead.id === payload.id);
      if (index >= 0) state.leads[index] = { ...state.leads[index], ...payload.patch, updatedAt: new Date().toISOString() };
      setPreviewState(state);
      return state.leads[index];
    }
    if (type === "DELETE_LEAD") {
      state.leads = state.leads.filter((lead) => lead.id !== payload.id);
      setPreviewState(state);
      return true;
    }
    if (type === "SAVE_SETTINGS") {
      state.settings = { ...state.settings, ...payload.settings };
      setPreviewState(state);
      return state.settings;
    }
    if (type === "IMPORT_DEMO") {
      state.leads = demoLeads();
      state.activity = [{ id: crypto.randomUUID(), type: "import", message: "Demo workspace created", at: new Date().toISOString() }];
      setPreviewState(state);
      return state;
    }
    if (type === "CLEAR_DATA") {
      setPreviewState(structuredClone(defaults));
      return true;
    }
    if (type.startsWith("SYNC_")) throw new Error("Brevo sync is available when GroupCue is loaded as a Chrome extension.");
    return null;
  }

  function demoLeads() {
    const now = Date.now();
    return [
      {
        id: crypto.randomUUID(), name: "Maya Chen", email: "maya@example.com", phone: "", groupName: "Creator Growth Circle",
        goal: "build a reliable client pipeline for her design studio", experience: "Freelance designer for 4 years", summary: "Wants a more predictable way to find qualified clients.",
        tags: ["business growth", "marketing"], score: 86, status: "qualified", optedIn: true, syncedAt: new Date(now - 3600000).toISOString(), source: "facebook", createdAt: new Date(now - 7200000).toISOString(), rawText: "I run a small design studio and want a reliable client pipeline. I have been freelancing for four years."
      },
      {
        id: crypto.randomUUID(), name: "Jordan Ellis", email: "jordan@example.com", phone: "", groupName: "Creator Growth Circle",
        goal: "turn a growing audience into a sustainable offer", experience: "Content creator, early stage", summary: "Exploring a first paid offer for an existing audience.",
        tags: ["marketing", "beginner"], score: 72, status: "contacted", optedIn: true, syncedAt: "", source: "facebook", createdAt: new Date(now - 86400000).toISOString(), rawText: "My audience is growing and I want to create my first paid offer. Yes, you can email me about relevant resources."
      },
      {
        id: crypto.randomUUID(), name: "Priya Nair", email: "", phone: "", groupName: "Independent Founders Hub",
        goal: "learn how other founders validate new product ideas", experience: "Product manager researching a first startup", summary: "Researching validation methods before launching.",
        tags: ["beginner"], score: 48, status: "new", optedIn: false, syncedAt: "", source: "facebook", createdAt: new Date(now - 172800000).toISOString(), rawText: "I am a product manager exploring my first startup and want to learn product validation."
      }
    ];
  }

  global.GroupCueAPI = {
    getState: () => send("GET_STATE"),
    saveLead: (lead) => send("SAVE_LEAD", { lead }),
    updateLead: (id, patch) => send("UPDATE_LEAD", { id, patch }),
    deleteLead: (id) => send("DELETE_LEAD", { id }),
    saveSettings: (settings) => send("SAVE_SETTINGS", { settings }),
    syncLead: (id) => send("SYNC_LEAD", { id }),
    syncAll: () => send("SYNC_ALL"),
    importDemo: () => send("IMPORT_DEMO"),
    clearData: () => send("CLEAR_DATA"),
    isExtension
  };
})(globalThis);
