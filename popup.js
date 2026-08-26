const api = globalThis.GroupCueAPI;

function openDashboard(hash = "") {
  if (api.isExtension) chrome.tabs.create({ url: chrome.runtime.getURL(`dashboard.html${hash}`) });
  else window.open(`dashboard.html${hash}`, "_blank");
}

async function render() {
  const state = await api.getState();
  const leads = state.leads || [];
  document.querySelector("#totalLeads").textContent = leads.length;
  document.querySelector("#newLeads").textContent = leads.filter((lead) => lead.status === "new").length;
  document.querySelector("#qualifiedLeads").textContent = leads.filter((lead) => lead.status === "qualified").length;
  document.querySelector("#syncedLeads").textContent = leads.filter((lead) => lead.syncedAt).length;
  const recent = leads.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 3);
  document.querySelector("#recentList").innerHTML = recent.length ? recent.map((lead) => `<div class="lead"><span class="avatar">${(lead.name || "?").charAt(0)}</span><div class="lead-info"><b>${escapeHtml(lead.name)}</b><small>${escapeHtml(lead.goal || lead.groupName || "New member")}</small></div><span class="score">${Number(lead.score) || 0}</span></div>`).join("") : '<div class="empty">Your newest captured members will appear here.</div>';
}

function escapeHtml(value) {
  return String(value || "").replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[character]));
}

function isFacebookGroupUrl(url) {
  return /^https:\/\/(?:[^/]+\.)?facebook\.com\/groups\//i.test(url || "");
}

async function sendOpenCapture(tabId) {
  const response = await chrome.tabs.sendMessage(tabId, { type: "OPEN_CAPTURE" });
  if (!response || response.ok !== true) throw new Error("The capture panel did not respond.");
  return response;
}

async function openCapture(tab) {
  try {
    return await sendOpenCapture(tab.id);
  } catch (_initialError) {
    // Tabs that were already open when GroupCue was installed do not receive
    // manifest content scripts. Attach the private structuring and capture UI
    // on demand, then retry the same message.
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["shared/intelligence.js"] });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content/capture.js"] });
    return await sendOpenCapture(tab.id);
  }
}

document.querySelector("#capture").addEventListener("click", async () => {
  const hint = document.querySelector("#pageHint");
  const button = document.querySelector("#capture");
  if (!api.isExtension) { hint.textContent = "Capture is available when the project is loaded as a Chrome extension."; return; }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !isFacebookGroupUrl(tab.url)) {
    hint.textContent = "Open a Facebook Group page first, then try again.";
    hint.classList.remove("ready");
    return;
  }
  button.disabled = true;
  button.querySelector("b").textContent = "Connecting to this page…";
  hint.textContent = "Opening the review panel on Facebook.";
  try {
    await openCapture(tab);
    window.close();
  } catch (error) {
    button.disabled = false;
    button.querySelector("b").textContent = "Capture this page";
    hint.textContent = `Could not connect: ${error.message || "refresh the Facebook page and try again."}`;
    hint.classList.remove("ready");
  }
});

if (api.isExtension) {
  chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
    if (tab && isFacebookGroupUrl(tab.url)) {
      const hint = document.querySelector("#pageHint");
      hint.textContent = "Ready to review visible applications on this group page.";
      hint.classList.add("ready");
    }
  });
}

document.querySelector("#openDashboard").addEventListener("click", () => openDashboard());
document.querySelector("#viewAll").addEventListener("click", () => openDashboard("#leads"));
document.querySelector("#settings").addEventListener("click", () => openDashboard("#settings"));
render().catch(() => {});
