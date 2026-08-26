(function (global) {
  const clean = (value) => String(value || "").replace(/\s+/g, " ").trim();

  function findEmail(text) {
    return (String(text || "").match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i) || [""])[0];
  }

  function findPhone(text) {
    return (String(text || "").match(/(?:\+?\d[\d\s().-]{7,}\d)/) || [""])[0].trim();
  }

  function looksLikeMemberRequest(text) {
    const value = String(text || "");
    const requestSignal = /\brequested\b|\bapprove\b|\bdecline\b|participant requests?|member requests?|requested to join/i.test(value);
    const memberContext = /member\s*[·•-]\s*requested|joined facebook|friends?|groups? in common|participation questions?|membership questions?|answered|\b(?:what|why|how|have|do|are|would)\b[^\n]{0,100}\?/i.test(value);
    return requestSignal && memberContext;
  }

  function looksLikeQuestion(line) {
    const value = clean(line);
    if (value.length < 10 || value.length > 320) return false;
    if (/\?$/.test(value)) return true;
    return /^(?:what|why|how|have you|do you|did you|are you|would you|which|tell us|tell me|please share|describe)\b/i.test(value);
  }

  function isInterfaceNoise(line) {
    return /^(?:(?:approve|decline|message)(?:\s+.+)?|view profile|more|see more|view answers?|hide answers?|admin notes?|add note|view details)$/i.test(clean(line));
  }

  function extractAnswers(text) {
    const lines = String(text || "").split(/\n+/).map(clean).filter(Boolean);
    const answers = [];
    let current = null;
    for (const line of lines) {
      if (looksLikeQuestion(line)) {
        if (current && current.answer) answers.push(current);
        current = { question: line, answer: "" };
        continue;
      }
      if (!current || isInterfaceNoise(line)) continue;
      current.answer = clean([current.answer, line].filter(Boolean).join(" "));
    }
    if (current && current.answer) answers.push(current);
    return answers.slice(0, 12);
  }

  function extractMemberContext(text) {
    const lines = String(text || "").split(/\n+/).map(clean).filter(Boolean);
    const context = {};
    const requestedIndex = lines.findIndex((line) => /member\s*[·•-]\s*requested|requested to join/i.test(line));
    if (requestedIndex >= 0 && /ago$|today$|yesterday$/i.test(lines[requestedIndex + 1] || "")) context.requestAge = lines[requestedIndex + 1];
    const mappings = [
      ["location", /^lives in\s+(.+)/i],
      ["education", /^studied at\s+(.+)/i],
      ["work", /^works? at\s+(.+)/i],
      ["joinedFacebook", /^(joined facebook.+)/i],
      ["groupActivity", /^(.+(?:joined group|posts? yet).*)/i]
    ];
    for (const [key, pattern] of mappings) {
      const line = lines.find((item) => pattern.test(item));
      if (line) context[key] = clean((line.match(pattern) || [line, line])[1] || line);
    }
    context.connections = lines.filter((line) => /\bfriends?\b|groups? in common/i.test(line)).slice(0, 3);
    if (!context.connections.length) delete context.connections;
    return context;
  }

  function answerFor(answers, pattern) {
    const match = answers.find((item) => pattern.test(item.question));
    return match ? clean(match.answer) : "";
  }

  function answerAfter(text, labels) {
    const lines = String(text || "").split(/\n+/).map(clean).filter(Boolean);
    for (let index = 0; index < lines.length; index += 1) {
      if (labels.some((label) => lines[index].toLowerCase().includes(label))) {
        const inline = lines[index].split(/[:?]/).slice(1).join(":").trim();
        if (inline.length > 8) return inline;
        const next = lines[index + 1] || "";
        if (next && !/^(approve|decline|view profile|message)$/i.test(next)) return next;
      }
    }
    return "";
  }

  function inferTags(text) {
    const value = String(text || "").toLowerCase();
    const dictionary = [
      ["business growth", ["grow my business", "more clients", "scale", "revenue", "sales"]],
      ["marketing", ["marketing", "content", "audience", "brand", "leads"]],
      ["career", ["career", "job", "hire", "hired", "promotion", "leadership"]],
      ["beginner", ["beginner", "just started", "starting out", "new to"]],
      ["experienced", ["years of experience", "advanced", "expert", "agency owner"]],
      ["high intent", ["ready to invest", "hire", "need help", "as soon as possible", "book a call"]]
    ];
    return dictionary.filter(([, phrases]) => phrases.some((phrase) => value.includes(phrase))).map(([tag]) => tag);
  }

  function localStructure(input) {
    const sourceText = String(input.rawText || (input.answers || []).map((item) => `${item.question}\n${item.answer}`).join("\n"));
    const rawText = clean(sourceText);
    const answers = Array.isArray(input.answers) && input.answers.length ? input.answers.map((item) => ({ question: clean(item.question), answer: clean(item.answer) })).filter((item) => item.question && item.answer) : extractAnswers(sourceText);
    const memberContext = { ...extractMemberContext(sourceText), ...(input.memberContext || {}) };
    const goal = clean(input.goal) || answerFor(answers, /goal|achiev|want to learn|hope|reason.*join|looking (?:for|to)/i) || answerAfter(sourceText, ["goal", "achieve", "looking for", "hope to", "want to"]);
    const experience = clean(input.experience) || answerFor(answers, /experience|background|how long|skill level|tried using|currently us|tools? (?:do|have|are)/i) || answerAfter(sourceText, ["experience", "background", "how long", "level"]);
    const tags = inferTags(rawText);
    const intentSignals = [
      /ready to (?:start|invest|buy|hire)/i,
      /need help/i,
      /book (?:a )?call/i,
      /as soon as possible|right away|this month/i,
      /struggl|stuck|frustrated/i
    ];
    const matchedIntent = intentSignals.filter((pattern) => pattern.test(rawText)).length;
    const scoreReasons = [];
    let score = 30;
    if (goal) { score += 10; scoreReasons.push("clear goal"); }
    if (experience) { score += 8; scoreReasons.push("experience shared"); }
    if (answers.length) { score += Math.min(9, answers.length * 3); scoreReasons.push(`${answers.length} application answer${answers.length === 1 ? "" : "s"}`); }
    score += Math.min(18, tags.length * 4);
    score += matchedIntent * 8;
    if (matchedIntent) scoreReasons.push("strong intent language");
    if (findEmail(rawText)) { score += 8; scoreReasons.push("contact provided"); }
    score = Math.max(1, Math.min(98, score));

    const completenessParts = [Boolean(goal), Boolean(experience), answers.length > 0, Boolean(findEmail(rawText) || findPhone(rawText))];
    const completeness = Math.round((completenessParts.filter(Boolean).length / completenessParts.length) * 100);

    const summaryParts = [];
    if (goal) summaryParts.push(`Wants to ${goal.replace(/^[Ii]\s+(?:want|hope|need)\s+to\s+/i, "")}`);
    if (experience) summaryParts.push(`Experience: ${experience}`);

    return {
      goal,
      experience,
      email: clean(input.email) || findEmail(rawText),
      phone: clean(input.phone) || findPhone(rawText),
      tags,
      score,
      summary: summaryParts.join(" · ") || rawText.slice(0, 180),
      answers,
      memberContext,
      scoreReasons,
      completeness
    };
  }

  function extractJson(value) {
    const match = String(value || "").match(/\{[\s\S]*\}/);
    if (!match) throw new Error("No structured response returned");
    return JSON.parse(match[0]);
  }

  async function browserAI(input) {
    const Model = global.LanguageModel;
    const legacy = global.ai && global.ai.languageModel;
    let session;
    if (Model && typeof Model.create === "function") {
      const availability = typeof Model.availability === "function" ? await Model.availability() : "available";
      if (!/available|readily|after-download/i.test(String(availability))) throw new Error("On-device model unavailable");
      session = await Model.create({
        initialPrompts: [{ role: "system", content: "You structure group membership applications. Return only JSON. Never infer consent or invent facts." }]
      });
    } else if (legacy && typeof legacy.create === "function") {
      session = await legacy.create({ systemPrompt: "Structure a group membership application. Return only JSON and never invent facts." });
    } else {
      throw new Error("Browser AI is not available");
    }

    const prompt = `Extract this membership application into JSON with keys goal, experience, email, phone, tags (array), score (integer 1-100), and summary. Use empty strings for missing facts.\n\n${String(input.rawText || "").slice(0, 7000)}`;
    const result = await session.prompt(prompt);
    if (session.destroy) session.destroy();
    return extractJson(result);
  }

  async function smartStructure(input) {
    const fallback = localStructure(input);
    try {
      const aiResult = await browserAI(input);
      return {
        ...fallback,
        ...aiResult,
        tags: Array.isArray(aiResult.tags) ? aiResult.tags.map(clean).filter(Boolean).slice(0, 6) : fallback.tags,
        score: Math.max(1, Math.min(100, Number(aiResult.score) || fallback.score)),
        engine: "on-device-ai"
      };
    } catch (_error) {
      return { ...fallback, engine: "smart-local" };
    }
  }

  global.GroupCueIntelligence = { clean, localStructure, smartStructure, findEmail, findPhone, looksLikeMemberRequest, extractAnswers, extractMemberContext };
})(globalThis);
