(function () {
  const build = "1.0.4";
  window.__groupCueCaptureBuild = build;
  // Re-injection (extension reload, popup fallback) must retire the previous
  // copy: it keeps its runtime listener and would otherwise open a second drawer.
  const generation = (window.__groupCueGeneration = (window.__groupCueGeneration || 0) + 1);
  const isCurrent = () => window.__groupCueGeneration === generation;
  document.getElementById("groupcue-root")?.remove();

  const Intelligence = globalThis.GroupCueIntelligence;
  const host = document.createElement("div");
  host.id = "groupcue-root";
  host.style.cssText = "all:initial;position:fixed;z-index:2147483647;right:22px;bottom:22px;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;";
  document.documentElement.appendChild(host);
  const root = host.attachShadow({ mode: "open" });

  root.innerHTML = `
    <style>
      *{box-sizing:border-box} button,input,textarea{font:inherit}
      .launcher{display:grid;place-items:center;width:40px;height:40px;padding:0;border:0;border-radius:50%;background:#132b2b;color:#fff;box-shadow:0 8px 24px rgba(14,37,37,.26);cursor:pointer;touch-action:none;transition:.2s transform,.2s box-shadow}
      .launcher:hover{transform:translateY(-2px);box-shadow:0 12px 30px rgba(14,37,37,.32)}
      .launcher.dragging{transform:none;cursor:grabbing;box-shadow:0 4px 14px rgba(14,37,37,.42)}
      .spark{display:grid;place-items:center;width:22px;height:22px;border-radius:7px;background:#ff6b4a;color:#fff;font-size:13px;line-height:1}
      .backdrop{position:fixed;inset:0;background:rgba(7,22,22,.32);backdrop-filter:blur(2px);display:none}.backdrop.open{display:block}
      .drawer{position:fixed;top:0;right:0;width:min(520px,100vw);height:100vh;background:#f8f6f0;color:#132b2b;box-shadow:-18px 0 60px rgba(7,22,22,.18);display:flex;flex-direction:column;transform:translateX(105%);transition:transform .26s ease}
      .backdrop.open .drawer{transform:translateX(0)}
      .header{padding:24px 24px 18px;background:#fff;border-bottom:1px solid #e7e3da;display:flex;align-items:flex-start;justify-content:space-between}.eyebrow{color:#ef5d3d;text-transform:uppercase;letter-spacing:.12em;font-size:10px;font-weight:850}.title{font:800 23px/1.2 Georgia,serif;margin:5px 0 5px}.subtitle{font-size:12px;line-height:1.45;color:#647170;max-width:390px}.close{border:0;background:#eef1ed;width:34px;height:34px;border-radius:50%;cursor:pointer;color:#324544;font-size:18px}
      .body{overflow:auto;padding:18px 20px 120px}.notice{border:1px solid #e5ded1;background:#fff;border-radius:14px;padding:13px 14px;color:#596766;font-size:12px;line-height:1.5;margin-bottom:14px}.notice strong{color:#132b2b}
      .empty{text-align:center;padding:42px 22px;background:#fff;border:1px dashed #d7d1c5;border-radius:18px}.empty-icon{width:46px;height:46px;background:#eef4ef;border-radius:15px;display:grid;place-items:center;margin:0 auto 14px;font-size:21px}.empty h3{margin:0 0 7px;font-size:16px}.empty p{font-size:12px;line-height:1.5;color:#6d7776;margin:0}.empty .diag{margin-top:10px;font:10px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;color:#98a1a0;word-break:break-all}
      .card{background:#fff;border:1px solid #e4dfd5;border-radius:17px;padding:15px;margin-bottom:12px}.card-top{display:flex;gap:10px;align-items:center}.select{accent-color:#ef5d3d;width:17px;height:17px}.avatar{display:grid;place-items:center;width:38px;height:38px;border-radius:12px;background:#dce9e1;color:#173e38;font-weight:850}.member{flex:1}.member input{border:0;padding:2px 0;width:100%;font-size:14px;font-weight:800;color:#183332;outline:none}.group{font-size:10px;color:#7c8786;margin-top:2px}.score{font-size:11px;font-weight:850;color:#2a6458;background:#e7f2ed;padding:5px 8px;border-radius:20px}
      .field{margin-top:12px}.field label{display:block;font-size:10px;letter-spacing:.06em;text-transform:uppercase;font-weight:800;color:#77807f;margin-bottom:5px}.field textarea,.field input{width:100%;border:1px solid #e1ddd5;background:#fbfaf7;border-radius:9px;padding:8px 10px;color:#203c3a;outline:none;font-size:12px;resize:vertical}.field textarea:focus,.field input:focus{border-color:#6aa395;box-shadow:0 0 0 3px #e4f0eb}.row{display:grid;grid-template-columns:1fr 1fr;gap:8px}.consent{display:flex;gap:8px;align-items:flex-start;margin-top:12px;padding:10px;border-radius:10px;background:#f6f4ef;font-size:11px;line-height:1.35;color:#596563}.consent input{margin-top:1px;accent-color:#ef5d3d}.consent strong{display:block;color:#203c3a}
      .insights{display:flex;flex-wrap:wrap;gap:5px;margin-top:10px}.insights span{font-size:10px;background:#f0f3ef;color:#58706a;padding:4px 7px;border-radius:20px}.insights .complete{background:#fff0e9;color:#a44f39}.answers{margin-top:11px;border:1px solid #e7e2d9;border-radius:10px;background:#fbfaf7}.answers summary{list-style:none;cursor:pointer;padding:9px 10px;font-size:10px;font-weight:800;color:#395650}.answers summary::-webkit-details-marker{display:none}.answers summary:after{content:'＋';float:right;color:#7b8985}.answers[open] summary:after{content:'−'}.qa{padding:9px 10px;border-top:1px solid #ebe7df}.qa b,.qa p{display:block;margin:0}.qa b{font-size:10px;line-height:1.4;color:#5e6c69}.qa p{font-size:11px;line-height:1.45;color:#193936;margin-top:4px}
      .footer{position:absolute;left:0;right:0;bottom:0;padding:15px 20px 19px;background:linear-gradient(180deg,rgba(248,246,240,0),#f8f6f0 18%);display:flex;gap:9px;align-items:center}.save{flex:1;border:0;border-radius:11px;background:#ef5d3d;color:white;padding:12px;font-weight:800;cursor:pointer}.save:disabled{opacity:.6}.rescan{border:1px solid #d7d4cc;background:#fff;border-radius:11px;color:#24403d;padding:11px 14px;font-weight:750;cursor:pointer}.toast{position:absolute;left:20px;right:20px;bottom:78px;background:#132b2b;color:#fff;border-radius:12px;padding:12px 14px;font-size:12px;box-shadow:0 12px 30px rgba(0,0,0,.2);display:none}.toast.show{display:block}
    </style>
    <button class="launcher" title="Capture applications (drag to move)" aria-label="Capture membership applications"><span class="spark">✦</span></button>
    <div class="backdrop" aria-hidden="true">
      <aside class="drawer" role="dialog" aria-label="Capture membership applications">
        <div class="header"><div><div class="eyebrow">GroupCue intake</div><div class="title">Review applications</div><div class="subtitle">Review the visible member requests before adding them to your private lead inventory.</div></div><button class="close" aria-label="Close">×</button></div>
        <div class="body"></div>
        <div class="toast" role="status"></div>
        <div class="footer"><button class="rescan">Scan again</button><button class="save">Add selected leads</button></div>
      </aside>
    </div>`;

  const launcher = root.querySelector(".launcher");
  const backdrop = root.querySelector(".backdrop");
  const body = root.querySelector(".body");
  const saveButton = root.querySelector(".save");
  let applications = [];

  function groupName() {
    const heading = [...document.querySelectorAll("h1, [role='main'] h2")].map((el) => el.textContent.trim()).find((text) => text.length > 2 && text.length < 100);
    return heading || document.title.split("|")[0].trim() || "Facebook Group";
  }

  function groupUrl() {
    const match = location.href.match(/https:\/\/[^/]+\/groups\/[^/?#]+/);
    return match ? match[0] : location.href;
  }

  function cleanLines(text) {
    return String(text || "").split(/\n+/).map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean);
  }

  const MEMBER_HREF = [
    /facebook\.com\/groups\/[^/]+\/user\/(\d+)/i,
    /facebook\.com\/profile\.php\?id=(\d+)/i,
    /facebook\.com\/user\/(\d+)/i
  ];

  // Facebook renders the avatar and the name as separate anchors for the same
  // person, and appends tracking query strings, so raw anchor counts are
  // meaningless. Collapse them to one entry per distinct member id.
  function memberLinks(card) {
    const found = new Map();
    for (const link of card.querySelectorAll("a[href]")) {
      const href = link.href || "";
      let id = "";
      for (const pattern of MEMBER_HREF) {
        const match = href.match(pattern);
        if (match) { id = match[1]; break; }
      }
      if (!id) continue;
      const text = (link.textContent || "").trim();
      const existing = found.get(id);
      if (!existing) found.set(id, { id, url: href.split("?")[0], text });
      else if (!existing.text && text) existing.text = text;
    }
    return [...found.values()];
  }

  function profileLinks(card) {
    return memberLinks(card);
  }

  function likelyName(card, lines) {
    const links = memberLinks(card);
    const heading = lines[0] || "";
    const named = links.find((link) => link.text && link.text === heading)
      || links.find((link) => link.text && heading.startsWith(link.text))
      || links.find((link) => link.text)
      || links[0];
    const ignored = /^(?:approve|decline|view|message|answers?|requested|member)\b/i;
    const fallback = lines.find((line) => line.length > 2 && line.length < 70 && !ignored.test(line));
    return { name: (named && named.text) || fallback || "Unknown member", profileUrl: (named && named.url) || "" };
  }

  function requestMarkerCount(text) {
    const value = String(text || "");
    return Math.max(
      (value.match(/\brequested\b/gi) || []).length,
      (value.match(/\bapprove\b/gi) || []).length,
      (value.match(/\bdecline\b/gi) || []).length
    );
  }

  // innerText forces a synchronous layout pass, and the ancestor walk below
  // re-reads the same containers once per seed - on a queue of 40 cards that is
  // hundreds of reflows for a few dozen distinct elements. Cache per scan; the
  // cache is dropped at the top of scanApplications so a later capture never
  // reads text from a DOM that has since changed.
  let textCache = new WeakMap();

  function textOf(element) {
    if (!element) return "";
    let text = textCache.get(element);
    if (text === undefined) {
      text = element.innerText || "";
      textCache.set(element, text);
    }
    return text;
  }

  function requestContainer(seed, main) {
    let current = seed;
    let best = null;
    for (let depth = 0; current && depth < 14; depth += 1, current = current.parentElement) {
      if (current === main || current === document.body || current === document.documentElement) break;
      const text = textOf(current);
      if (text.length > 12000) break;
      const markerCount = requestMarkerCount(text);
      if (markerCount > 1) break;
      const hasMemberIdentity = memberLinks(current).length >= 1 || /member\s*[·•-]\s*requested/i.test(text);
      if (text.length >= 55 && markerCount === 1 && hasMemberIdentity && Intelligence.looksLikeMemberRequest(text)) best = current;
    }
    return best;
  }

  const MEMBER_REQUEST_PATH = /\/groups\/[^/]+\/(?:admin\/)?(?:member[-_]requests|participant[-_]requests|pending[-_]members|requests)\b/i;

  function onMemberRequestQueue() {
    return MEMBER_REQUEST_PATH.test(location.pathname);
  }

  // Preferred detector on the member-requests queue. It keys off page structure
  // (an article that links to exactly one group member) rather than English
  // wording, so it survives translated interfaces and copy changes.
  function structuralCards(main) {
    if (!onMemberRequestQueue()) return [];
    return [...main.querySelectorAll("[role='article']")].filter((card) => {
      const text = textOf(card);
      return text.trim().length >= 20 && text.length <= 12000 && memberLinks(card).length >= 1;
    });
  }

  // Fallback for layouts without article roles: walk up from a text marker.
  function heuristicCards(main) {
    const selectors = ["[role='article']", "[role='listitem']", "div[data-pagelet*='MemberRequest']", "div[data-visualcompletion='ignore-dynamic']"];
    const structuralSeeds = selectors.flatMap((selector) => [...main.querySelectorAll(selector)]);
    const textSeeds = [...main.querySelectorAll("span, a, [role='button'], button")].filter((element) => {
      const text = (element.innerText || element.textContent || "").replace(/\s+/g, " ").trim();
      return text.length > 0 && text.length < 90 && /\brequested\b|\bapprove\b|\bdecline\b|view answers?|see answers?/i.test(text);
    });
    return [...new Set([...structuralSeeds, ...textSeeds].map((seed) => requestContainer(seed, main)).filter(Boolean))]
      .sort((left, right) => textOf(left).length - textOf(right).length);
  }

  const diagnostics = { articles: 0, structural: 0, heuristic: 0, rejected: 0, truncated: 0, onQueue: false };

  function scanApplications() {
    textCache = new WeakMap();
    const main = document.querySelector("[role='main']") || document.body;
    diagnostics.onQueue = onMemberRequestQueue();
    diagnostics.articles = main.querySelectorAll("[role='article']").length;

    const structural = structuralCards(main);
    diagnostics.structural = structural.length;
    const fallback = structural.length ? [] : heuristicCards(main);
    diagnostics.heuristic = fallback.length;
    const nodes = structural.length ? structural : fallback;
    diagnostics.rejected = 0;
    diagnostics.truncated = 0;

    const seen = new Set();
    const matches = [];
    for (const node of nodes) {
      const text = textOf(node);
      // The structural path already proved this is a member card; only the
      // heuristic path needs the English wording check.
      const accepted = structural.length
        ? text.length >= 20
        : text.length >= 55 && text.length <= 12000 && Intelligence.looksLikeMemberRequest(text);
      if (!accepted) { diagnostics.rejected += 1; continue; }
      const lines = cleanLines(text).filter((line) => !/^(approve|decline|message|view profile|more)(\s+all)?$/i.test(line));
      const person = likelyName(node, lines);
      const signature = person.profileUrl || `${person.name}|${lines.slice(-6).join("|")}`;
      if (seen.has(signature)) continue;
      seen.add(signature);
      const rawText = lines.join("\n");
      const structured = Intelligence.localStructure({ rawText });
      matches.push({
        node,
        selected: true,
        name: person.name,
        profileUrl: person.profileUrl,
        rawText,
        groupName: groupName(),
        groupUrl: groupUrl(),
        goal: structured.goal,
        experience: structured.experience,
        email: structured.email,
        phone: structured.phone,
        tags: structured.tags,
        score: structured.score,
        summary: structured.summary,
        answers: structured.answers,
        memberContext: structured.memberContext,
        scoreReasons: structured.scoreReasons,
        completeness: structured.completeness,
        optedIn: false,
        consentNote: ""
      });
      if (matches.length >= 60) { diagnostics.truncated = nodes.length - matches.length; break; }
    }
    return matches;
  }

  const escapeHtml = (value) => String(value || "").replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[character]));

  function insightMarkup(app) {
    const context = app.memberContext || {};
    const chips = [
      `${(app.answers || []).length} answer${(app.answers || []).length === 1 ? "" : "s"}`,
      context.requestAge,
      context.location,
      context.work || context.education
    ].filter(Boolean);
    return `<div class="insights"><span class="complete">${Number(app.completeness) || 0}% complete</span>${chips.map((chip) => `<span>${escapeHtml(chip)}</span>`).join("")}</div>`;
  }

  function answersMarkup(app) {
    const answers = app.answers || [];
    if (!answers.length) return "";
    return `<details class="answers"><summary>Review captured application (${answers.length})</summary>${answers.map((item) => `<div class="qa"><b>${escapeHtml(item.question)}</b><p>${escapeHtml(item.answer)}</p></div>`).join("")}</details>`;
  }

  function render() {
    if (!applications.length) {
      const reason = !diagnostics.onQueue
        ? "This does not look like the member requests queue. Open <b>Members › Member requests</b> in your group, then scan again."
        : diagnostics.articles === 0
          ? "The queue has not finished loading. Wait for the requests to appear, then scan again."
          : `Found ${diagnostics.articles} card${diagnostics.articles === 1 ? "" : "s"} on this page but could not read a member from ${diagnostics.rejected || diagnostics.articles} of them. Facebook may have changed this layout — please report the numbers below.`;
      body.innerHTML = `<div class="notice"><strong>Tip:</strong> Open your group’s member requests page and expand each application you want to capture.</div><div class="empty"><div class="empty-icon">⌁</div><h3>No applications captured</h3><p>${reason}</p><p class="diag">queue=${diagnostics.onQueue} articles=${diagnostics.articles} structural=${diagnostics.structural} heuristic=${diagnostics.heuristic} rejected=${diagnostics.rejected} build=${build}</p></div>`;
      saveButton.disabled = true;
      saveButton.textContent = "Add selected leads";
      return;
    }
    body.innerHTML = `<div class="notice"><strong>${applications.length} application${applications.length === 1 ? "" : "s"} found.</strong>${diagnostics.truncated ? ` ${diagnostics.truncated} more are on this page — add these first, then scan again.` : ""} Smart fields are suggestions. Consent is never assumed—only check email opt-in when the member explicitly agreed.</div>` + applications.map((app, index) => `
      <section class="card" data-index="${index}">
        <div class="card-top"><input class="select" type="checkbox" ${app.selected ? "checked" : ""} aria-label="Select ${escapeHtml(app.name)}"><div class="avatar">${escapeHtml(app.name.charAt(0).toUpperCase())}</div><div class="member"><input data-field="name" value="${escapeHtml(app.name)}" aria-label="Member name"><div class="group">${escapeHtml(app.groupName)}</div></div><span class="score">${app.score}</span></div>${insightMarkup(app)}${answersMarkup(app)}
        <div class="field"><label>Primary goal</label><textarea data-field="goal" rows="2" aria-label="Primary goal">${escapeHtml(app.goal)}</textarea></div>
        <div class="field"><label>Experience</label><textarea data-field="experience" rows="2" aria-label="Experience">${escapeHtml(app.experience)}</textarea></div>
        <div class="row"><div class="field"><label>Email</label><input data-field="email" type="email" value="${escapeHtml(app.email)}" aria-label="Email"></div><div class="field"><label>Phone</label><input data-field="phone" value="${escapeHtml(app.phone)}" aria-label="Phone"></div></div>
        <label class="consent"><input data-field="optedIn" type="checkbox" ${app.optedIn ? "checked" : ""}><span><strong>Explicit email opt-in verified</strong>Required before this contact can sync to Brevo.</span></label>
      </section>`).join("");
    saveButton.disabled = false;
    updateSaveLabel();
  }

  function updateSaveLabel() {
    const count = applications.filter((item) => item.selected).length;
    saveButton.textContent = count ? `Add ${count} selected lead${count === 1 ? "" : "s"}` : "Select a lead to add";
    saveButton.disabled = count === 0;
  }

  function openDrawer() {
    if (!host.isConnected) document.documentElement.appendChild(host);
    applications = scanApplications();
    render();
    backdrop.classList.add("open");
    backdrop.setAttribute("aria-hidden", "false");
  }

  function closeDrawer() {
    backdrop.classList.remove("open");
    backdrop.setAttribute("aria-hidden", "true");
  }

  function toast(message) {
    const element = root.querySelector(".toast");
    element.textContent = message;
    element.classList.add("show");
    setTimeout(() => element.classList.remove("show"), 2800);
  }

  // The launcher sits on top of Facebook's own UI, so where it lands matters:
  // it can cover the Approve/Decline buttons of the last card in the queue.
  // Drag moves the host with left/top, never a transform - a transformed
  // ancestor becomes the containing block for its position:fixed descendants,
  // which would pull the drawer and backdrop out of the viewport.
  const EDGE_MARGIN = 8;
  const DRAG_THRESHOLD = 4;
  let placement = null;
  let drag = null;
  let draggedThisClick = false;

  function applyPlacement(left, top) {
    const rect = launcher.getBoundingClientRect();
    const maxLeft = Math.max(EDGE_MARGIN, window.innerWidth - rect.width - EDGE_MARGIN);
    const maxTop = Math.max(EDGE_MARGIN, window.innerHeight - rect.height - EDGE_MARGIN);
    placement = {
      left: Math.min(Math.max(left, EDGE_MARGIN), maxLeft),
      top: Math.min(Math.max(top, EDGE_MARGIN), maxTop)
    };
    host.style.left = `${placement.left}px`;
    host.style.top = `${placement.top}px`;
    host.style.right = "auto";
    host.style.bottom = "auto";
  }

  chrome.storage.local.get({ launcherPosition: null })
    .then(({ launcherPosition }) => {
      if (isCurrent() && launcherPosition && Number.isFinite(launcherPosition.left) && Number.isFinite(launcherPosition.top)) {
        applyPlacement(launcherPosition.left, launcherPosition.top);
      }
    })
    .catch(() => { /* keep the default bottom-right corner */ });

  launcher.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const rect = launcher.getBoundingClientRect();
    drag = {
      pointerId: event.pointerId,
      grabX: event.clientX - rect.left,
      grabY: event.clientY - rect.top,
      startX: event.clientX,
      startY: event.clientY,
      moved: false
    };
    launcher.setPointerCapture(event.pointerId);
  });

  launcher.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    // Ignore the few pixels of travel in an ordinary click so opening the drawer
    // never turns into an accidental move.
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < DRAG_THRESHOLD) return;
    drag.moved = true;
    launcher.classList.add("dragging");
    applyPlacement(event.clientX - drag.grabX, event.clientY - drag.grabY);
  });

  function endDrag(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const moved = drag.moved;
    drag = null;
    launcher.classList.remove("dragging");
    // Releasing a pointer the element no longer captures throws, and Chrome
    // releases implicitly on pointerup.
    if (launcher.hasPointerCapture?.(event.pointerId)) launcher.releasePointerCapture(event.pointerId);
    if (!moved) return;
    draggedThisClick = true;
    if (placement) chrome.storage.local.set({ launcherPosition: placement }).catch(() => {});
  }

  launcher.addEventListener("pointerup", endDrag);
  launcher.addEventListener("pointercancel", endDrag);

  // isCurrent() keeps a retired copy (extension reload, popup fallback re-inject)
  // from clamping a host that is no longer in the document.
  window.addEventListener("resize", () => {
    if (isCurrent() && placement) applyPlacement(placement.left, placement.top);
  });

  launcher.addEventListener("click", () => {
    // click fires after pointerup; a drag must not also open the drawer.
    if (draggedThisClick) { draggedThisClick = false; return; }
    openDrawer();
  });
  root.querySelector(".close").addEventListener("click", closeDrawer);
  root.querySelector(".rescan").addEventListener("click", () => { applications = scanApplications(); render(); });
  backdrop.addEventListener("click", (event) => { if (event.target === backdrop) closeDrawer(); });
  root.addEventListener("change", (event) => {
    const card = event.target.closest(".card");
    if (!card) return;
    const app = applications[Number(card.dataset.index)];
    if (event.target.classList.contains("select")) app.selected = event.target.checked;
    if (event.target.dataset.field === "optedIn") app.optedIn = event.target.checked;
    updateSaveLabel();
  });
  root.addEventListener("input", (event) => {
    const card = event.target.closest(".card");
    if (!card || !event.target.dataset.field) return;
    applications[Number(card.dataset.index)][event.target.dataset.field] = event.target.value;
  });

  saveButton.addEventListener("click", async () => {
    const selected = applications.filter((item) => item.selected).map(({ node, selected: _selected, ...lead }) => ({ ...lead, source: "facebook", status: "new" }));
    if (!selected.length) return;
    saveButton.disabled = true;
    saveButton.textContent = "Adding leads…";
    try {
      const response = await chrome.runtime.sendMessage({ type: "BULK_SAVE_LEADS", leads: selected });
      if (!response || response.ok === false) throw new Error((response && response.error) || "Could not save leads");
      toast(`${selected.length} lead${selected.length === 1 ? "" : "s"} added to GroupCue`);
      applications = applications.filter((item) => !item.selected);
      setTimeout(render, 500);
    } catch (error) {
      toast(error.message || "Could not save leads");
      saveButton.disabled = false;
      updateSaveLabel();
    }
  });

  chrome.runtime.onMessage.addListener((message, _sender, respond) => {
    if (!isCurrent()) return;
    if (message.type === "OPEN_CAPTURE") {
      openDrawer();
      respond({ ok: true, count: applications.length });
    }
  });
})();
