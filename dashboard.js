const api = globalThis.GroupCueAPI;
const intelligence = globalThis.GroupCueIntelligence;
let state = { leads: [], settings: {}, activity: [] };
let toastTimer;
let draftInsights = { answers: [], memberContext: {}, scoreReasons: [], completeness: 0, summary: "" };

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
const escapeHtml = (value) => String(value || "").replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[character]));

const capturedInsightsPanel = document.createElement("section");
capturedInsightsPanel.id = "capturedInsights";
capturedInsightsPanel.className = "captured-insights hidden";
$("#rawText").closest("label").insertAdjacentElement("afterend", capturedInsightsPanel);

function toast(message) {
  const element = $("#toast");
  element.textContent = message;
  element.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove("show"), 3000);
}

function initials(name) {
  return String(name || "?").split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase();
}

function relativeDate(date) {
  if (!date) return "—";
  const days = Math.floor((Date.now() - new Date(date).getTime()) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(date));
}

function statusMarkup(status) {
  return `<span class="status ${escapeHtml(status || "new")}">${escapeHtml(status || "new")}</span>`;
}

function memberMarkup(lead) {
  return `<div class="member-cell"><span class="avatar">${escapeHtml(initials(lead.name))}</span><div><b>${escapeHtml(lead.name)}</b><small>${escapeHtml(lead.email || "No email")}</small></div></div>`;
}

function syncMarkup(lead) {
  if (lead.syncedAt) return '<span class="sync-state synced">✓ Synced</span>';
  if (!lead.optedIn) return '<span class="sync-state blocked">○ No opt-in</span>';
  if (!lead.email) return '<span class="sync-state blocked">○ No email</span>';
  if (lead.syncError) return `<span class="sync-state blocked">! ${escapeHtml(lead.syncError)}</span>`;
  return '<span class="sync-state">↻ Ready</span>';
}

function renderCapturedInsights(insights = {}) {
  const panel = $("#capturedInsights");
  if (!panel) return;
  draftInsights = {
    answers: Array.isArray(insights.answers) ? insights.answers : [],
    memberContext: insights.memberContext || {},
    scoreReasons: Array.isArray(insights.scoreReasons) ? insights.scoreReasons : [],
    completeness: Number(insights.completeness) || 0,
    summary: insights.summary || ""
  };
  const contextLabels = { requestAge: "Requested", location: "Location", work: "Work", education: "Education", joinedFacebook: "Facebook", groupActivity: "Group activity" };
  const context = Object.entries(draftInsights.memberContext).flatMap(([key, value]) => {
    if (!value) return [];
    if (Array.isArray(value)) return value.map((item) => String(item));
    return [`${contextLabels[key] || key}: ${value}`];
  });
  const hasData = draftInsights.answers.length || context.length || draftInsights.scoreReasons.length;
  panel.classList.toggle("hidden", !hasData);
  if (!hasData) { panel.innerHTML = ""; return; }
  panel.innerHTML = `<div class="captured-insights-head"><span>✦</span><b>Captured application intelligence</b><em>${draftInsights.completeness}% complete</em></div>${context.length ? `<div class="insight-context">${context.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}</div>` : ""}${draftInsights.scoreReasons.length ? `<p class="insight-reasons">Intent signals: ${escapeHtml(draftInsights.scoreReasons.join(" · "))}</p>` : ""}${draftInsights.answers.map((item) => `<div class="captured-qa"><b>${escapeHtml(item.question)}</b><p>${escapeHtml(item.answer)}</p></div>`).join("")}`;
}

function sortLeads(leads) {
  return leads.slice().sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
}

function renderMetrics() {
  const leads = state.leads || [];
  const weekAgo = Date.now() - 7 * 86400000;
  const qualified = leads.filter((lead) => ["qualified", "converted"].includes(lead.status)).length;
  const eligible = leads.filter((lead) => lead.optedIn && lead.email && !lead.syncedAt).length;
  $("#metricTotal").textContent = leads.length;
  $("#metricTotalSub").textContent = leads.length ? `${new Set(leads.map((lead) => lead.groupName).filter(Boolean)).size} active groups` : "No leads yet";
  $("#metricNew").textContent = leads.filter((lead) => new Date(lead.createdAt).getTime() >= weekAgo).length;
  $("#metricQualified").textContent = qualified;
  $("#qualifiedRate").textContent = `${leads.length ? Math.round((qualified / leads.length) * 100) : 0}% of inventory`;
  $("#metricSynced").textContent = leads.filter((lead) => lead.syncedAt).length;
  $("#syncEligible").textContent = `${eligible} ready to sync`;
  $("#leadCountPill").textContent = leads.length;
  $("#emptyWelcome").classList.toggle("hidden", leads.length > 0);
}

function renderChart() {
  const days = Number($("#chartRange").value || 7);
  const series = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - offset);
    const next = new Date(date.getTime() + 86400000);
    const captured = state.leads.filter((lead) => { const time = new Date(lead.createdAt).getTime(); return time >= date.getTime() && time < next.getTime(); }).length;
    const qualified = state.leads.filter((lead) => ["qualified", "converted"].includes(lead.status) && new Date(lead.updatedAt || lead.createdAt).getTime() >= date.getTime() && new Date(lead.updatedAt || lead.createdAt).getTime() < next.getTime()).length;
    series.push({ date, captured, qualified });
  }
  const max = Math.max(3, ...series.flatMap((item) => [item.captured, item.qualified]));
  $("#activityChart").innerHTML = series.map((item, index) => `<div class="bar-day"><i class="captured" style="height:${Math.max(2, (item.captured / max) * 100)}%" title="${item.captured} captured"></i><i class="qualified" style="height:${Math.max(2, (item.qualified / max) * 100)}%" title="${item.qualified} qualified"></i>${(series.length <= 7 || index % 2 === 0) ? `<label>${new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(item.date).charAt(0)}</label>` : ""}</div>`).join("");
}

function renderIntent() {
  const scores = state.leads.map((lead) => Number(lead.score) || 0);
  const high = scores.filter((score) => score >= 75).length;
  const warm = scores.filter((score) => score >= 50 && score < 75).length;
  const low = scores.filter((score) => score < 50).length;
  const total = Math.max(1, scores.length);
  const highPct = (high / total) * 100;
  const warmPct = (warm / total) * 100;
  $("#intentDonut").style.background = `conic-gradient(#ef694a 0 ${highPct}%, #e9b766 ${highPct}% ${highPct + warmPct}%, #bfd8cc ${highPct + warmPct}% 100%)`;
  $("#avgScore").textContent = scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : 0;
  $("#highIntent").textContent = high;
  $("#warmIntent").textContent = warm;
  $("#lowIntent").textContent = low;
}

function renderRecent() {
  const leads = sortLeads(state.leads).slice(0, 5);
  $("#recentEmpty").classList.toggle("hidden", leads.length > 0);
  $("#recentTable").innerHTML = leads.map((lead) => `<tr data-lead-id="${lead.id}"><td>${memberMarkup(lead)}</td><td><div class="goal-cell"><b>${escapeHtml(lead.goal || "Not captured")}</b><small>${escapeHtml(lead.summary || lead.experience || "")}</small></div></td><td>${escapeHtml(lead.groupName || "—")}</td><td><span class="score-pill">${Number(lead.score) || 0}</span></td><td>${statusMarkup(lead.status)}</td><td>${relativeDate(lead.createdAt)}</td><td><button class="row-menu" aria-label="Edit ${escapeHtml(lead.name)}">•••</button></td></tr>`).join("");
}

function filteredLeads() {
  const term = $("#leadSearch").value.trim().toLowerCase();
  const status = $("#statusFilter").value;
  return sortLeads(state.leads).filter((lead) => {
    const matchesStatus = status === "all" || lead.status === status;
    const haystack = [lead.name, lead.email, lead.goal, lead.groupName, ...(lead.tags || [])].join(" ").toLowerCase();
    return matchesStatus && (!term || haystack.includes(term));
  });
}

function renderLeads() {
  const leads = filteredLeads();
  $("#leadsEmpty").classList.toggle("hidden", leads.length > 0);
  $("#leadsTable").innerHTML = leads.map((lead) => `<tr data-lead-id="${lead.id}"><td>${memberMarkup(lead)}</td><td><div class="goal-cell"><b>${escapeHtml(lead.goal || "No goal captured")}</b><small>${(lead.tags || []).map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("")}</small></div></td><td>${escapeHtml(lead.email || lead.phone || "—")}</td><td><span class="score-pill">${Number(lead.score) || 0}</span></td><td>${statusMarkup(lead.status)}</td><td>${syncMarkup(lead)}</td><td><button class="row-menu" aria-label="Edit ${escapeHtml(lead.name)}">•••</button></td></tr>`).join("");
}

function renderSettings() {
  $("#brevoApiKey").value = state.settings.brevoApiKey || "";
  $("#brevoListId").value = state.settings.brevoListId || "";
  $("#autoSync").checked = Boolean(state.settings.autoSync);
  const configured = Boolean(state.settings.brevoApiKey);
  $("#brevoStatus").textContent = configured ? "Configured" : "Not configured";
  $("#brevoStatus").classList.toggle("green", configured);
  const aiAvailable = Boolean(globalThis.LanguageModel || (globalThis.ai && globalThis.ai.languageModel));
  $("#aiStatus").textContent = aiAvailable ? "On-device AI ready" : "Private fallback active";
}

function renderAll() {
  renderMetrics(); renderChart(); renderIntent(); renderRecent(); renderLeads(); renderSettings();
}

function setView(view) {
  const selected = ["overview", "leads", "settings"].includes(view) ? view : "overview";
  $$(".view").forEach((element) => element.classList.toggle("active", element.id === `${selected}View`));
  $$(".nav-item[data-view]").forEach((element) => element.classList.toggle("active", element.dataset.view === selected));
  $("#currentCrumb").textContent = selected.charAt(0).toUpperCase() + selected.slice(1);
  if (location.hash !== `#${selected}`) history.replaceState(null, "", `#${selected}`);
  $(".sidebar").classList.remove("open");
  if (selected === "leads") renderLeads();
}

function resetForm() {
  $("#leadForm").reset();
  $("#leadId").value = "";
  $("#leadScore").value = "40";
  $("#modalEyebrow").textContent = "New lead";
  $("#leadModalTitle").textContent = "Add an application";
  $("#deleteLead").classList.add("hidden");
  $("#consentNoteWrap").classList.add("hidden");
  $("#aiHelper").textContent = "Extract goal, experience, tags, and intent";
  renderCapturedInsights();
}

function openLeadModal(lead = null) {
  resetForm();
  if (lead) {
    $("#leadId").value = lead.id;
    $("#leadName").value = lead.name || "";
    $("#profileUrl").value = lead.profileUrl || "";
    $("#leadEmail").value = lead.email || "";
    $("#leadPhone").value = lead.phone || "";
    $("#groupName").value = lead.groupName || "";
    $("#rawText").value = lead.rawText || "";
    $("#leadGoal").value = lead.goal || "";
    $("#leadExperience").value = lead.experience || "";
    $("#leadScore").value = lead.score || 40;
    $("#leadStatus").value = lead.status || "new";
    $("#leadTags").value = (lead.tags || []).join(", ");
    $("#leadOptIn").checked = Boolean(lead.optedIn);
    $("#consentNote").value = lead.consentNote || "";
    $("#consentNoteWrap").classList.toggle("hidden", !lead.optedIn);
    $("#modalEyebrow").textContent = "Lead details";
    $("#leadModalTitle").textContent = lead.name;
    $("#deleteLead").classList.remove("hidden");
    renderCapturedInsights(lead);
  }
  $("#modalBackdrop").classList.add("open");
  $("#modalBackdrop").setAttribute("aria-hidden", "false");
  setTimeout(() => $("#leadName").focus(), 80);
}

function closeLeadModal() {
  $("#modalBackdrop").classList.remove("open");
  $("#modalBackdrop").setAttribute("aria-hidden", "true");
}

function leadFromForm() {
  const rawText = $("#rawText").value.trim();
  const parsed = rawText ? intelligence.localStructure({ rawText, goal: $("#leadGoal").value.trim(), experience: $("#leadExperience").value.trim() }) : draftInsights;
  return {
    name: $("#leadName").value.trim(), profileUrl: $("#profileUrl").value.trim(), email: $("#leadEmail").value.trim(), phone: $("#leadPhone").value.trim(),
    groupName: $("#groupName").value.trim() || "Facebook Group", rawText, goal: $("#leadGoal").value.trim(), experience: $("#leadExperience").value.trim(),
    score: Number($("#leadScore").value) || 40, status: $("#leadStatus").value, tags: $("#leadTags").value.split(",").map((tag) => tag.trim()).filter(Boolean).slice(0, 8),
    optedIn: $("#leadOptIn").checked, consentNote: $("#leadOptIn").checked ? $("#consentNote").value.trim() : "", source: "manual",
    answers: parsed.answers || [], memberContext: parsed.memberContext || {}, scoreReasons: parsed.scoreReasons || [], completeness: parsed.completeness || 0, summary: parsed.summary || draftInsights.summary || ""
  };
}

async function refresh() {
  state = await api.getState();
  renderAll();
}

async function runSync(all = true, leadId = "") {
  try {
    if (!state.settings.brevoApiKey) { setView("settings"); toast("Add your Brevo API key first."); return; }
    const results = all ? await api.syncAll() : [await api.syncLead(leadId)];
    await refresh();
    if (all) {
      const successful = results.filter((item) => item.ok).length;
      const failed = results.filter((item) => !item.ok).length;
      toast(results.length ? `${successful} synced${failed ? `, ${failed} failed` : ""}.` : "No eligible unsynced contacts.");
    } else toast("Contact synced to Brevo.");
  } catch (error) { toast(error.message || "Sync failed."); }
}

function exportCsv() {
  const columns = ["name", "email", "phone", "groupName", "goal", "experience", "score", "status", "tags", "optedIn", "applicationAnswers", "location", "requestAge", "completeness", "createdAt"];
  // csvCell also neutralises leading = + - @, so a member's answer cannot become
  // a live formula in the owner's spreadsheet.
  const quote = intelligence.csvCell;
  const valueFor = (lead, column) => {
    if (column === "applicationAnswers") return (lead.answers || []).map((item) => `${item.question}: ${item.answer}`).join(" | ");
    if (column === "location" || column === "requestAge") return (lead.memberContext || {})[column] || "";
    return lead[column];
  };
  const csv = [columns.join(","), ...filteredLeads().map((lead) => columns.map((column) => quote(valueFor(lead, column))).join(","))].join("\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  link.download = `groupcue-leads-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
  toast("Lead inventory exported.");
}

document.addEventListener("click", (event) => {
  const viewButton = event.target.closest("[data-view]");
  if (viewButton) { setView(viewButton.dataset.view); return; }
  if (event.target.closest("[data-action='new-lead']")) { openLeadModal(); return; }
  const row = event.target.closest("tr[data-lead-id]");
  if (row) { openLeadModal(state.leads.find((lead) => lead.id === row.dataset.leadId)); }
});

$("#leadForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const leadId = $("#leadId").value;
  try {
    if (leadId) await api.updateLead(leadId, leadFromForm());
    else await api.saveLead(leadFromForm());
    closeLeadModal();
    await refresh();
    toast(leadId ? "Lead updated." : "Lead added to your inventory.");
  } catch (error) { toast(error.message || "Could not save lead."); }
});

$("#structureLead").addEventListener("click", async () => {
  const rawText = $("#rawText").value.trim();
  if (!rawText) { toast("Paste application answers first."); $("#rawText").focus(); return; }
  const button = $("#structureLead");
  button.disabled = true;
  $("#aiHelper").textContent = "Reading application answers…";
  try {
    const result = await intelligence.smartStructure({ rawText, email: $("#leadEmail").value, phone: $("#leadPhone").value });
    $("#leadGoal").value = result.goal || "";
    $("#leadExperience").value = result.experience || "";
    $("#leadEmail").value = result.email || $("#leadEmail").value;
    $("#leadPhone").value = result.phone || $("#leadPhone").value;
    $("#leadScore").value = result.score || 40;
    $("#leadTags").value = (result.tags || []).join(", ");
    renderCapturedInsights(result);
    $("#aiHelper").textContent = result.engine === "on-device-ai" ? "Structured with on-device AI" : "Structured with the private local model";
    toast("Application structured. Review the suggestions before saving.");
  } catch (error) { toast(error.message || "Could not structure application."); }
  finally { button.disabled = false; }
});

$("#leadOptIn").addEventListener("change", (event) => $("#consentNoteWrap").classList.toggle("hidden", !event.target.checked));
$("#deleteLead").addEventListener("click", async () => {
  const leadId = $("#leadId").value;
  const lead = state.leads.find((item) => item.id === leadId);
  if (!lead || !confirm(`Delete ${lead.name} from your local inventory?`)) return;
  await api.deleteLead(leadId); closeLeadModal(); await refresh(); toast("Lead deleted.");
});
$("#closeModal").addEventListener("click", closeLeadModal);
$("#cancelModal").addEventListener("click", closeLeadModal);
$("#modalBackdrop").addEventListener("click", (event) => { if (event.target.id === "modalBackdrop") closeLeadModal(); });
$("#leadSearch").addEventListener("input", renderLeads);
$("#statusFilter").addEventListener("change", renderLeads);
$("#chartRange").addEventListener("change", renderChart);
$("#exportCsv").addEventListener("click", exportCsv);
$("#syncAll").addEventListener("click", () => runSync(true));
$("#syncOverview").addEventListener("click", () => runSync(true));
$("#mobile-menu, .mobile-menu");
$(".mobile-menu").addEventListener("click", () => $(".sidebar").classList.toggle("open"));

$("#brevoForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await api.saveSettings({ brevoApiKey: $("#brevoApiKey").value.trim(), brevoListId: $("#brevoListId").value.trim(), autoSync: $("#autoSync").checked });
    await refresh(); toast("Brevo settings saved locally.");
  } catch (error) { toast(error.message || "Could not save settings."); }
});

async function loadDemo() { await api.importDemo(); await refresh(); toast("Sample workspace loaded."); }
$("#loadDemo").addEventListener("click", loadDemo);
$("#settingsDemo").addEventListener("click", loadDemo);
$("#clearData").addEventListener("click", async () => { if (!confirm("Clear every locally stored lead and activity item? This cannot be undone.")) return; await api.clearData(); await refresh(); toast("Local workspace cleared."); });
$("#captureHelp").addEventListener("click", () => { $("#captureModal").classList.add("open"); $("#captureModal").setAttribute("aria-hidden", "false"); });
$$('[data-close-capture]').forEach((button) => button.addEventListener("click", () => { $("#captureModal").classList.remove("open"); $("#captureModal").setAttribute("aria-hidden", "true"); }));

window.addEventListener("hashchange", () => setView(location.hash.slice(1)));
document.addEventListener("keydown", (event) => { if (event.key === "Escape") { closeLeadModal(); $("#captureModal").classList.remove("open"); } });

$("#todayLabel").textContent = `${new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date())} · Turn application answers into useful conversations.`;
refresh().then(() => setView(location.hash.slice(1) || "overview")).catch((error) => toast(error.message || "Could not load workspace."));
