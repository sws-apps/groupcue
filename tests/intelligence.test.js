const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

require(path.join(__dirname, "..", "shared", "intelligence.js"));

test("structures goals, experience, contact details, and useful tags", () => {
  const result = globalThis.GroupCueIntelligence.localStructure({
    rawText: `What is your main goal?
I want to grow my business and find more clients this quarter.
What is your experience?
I have run a small design studio for four years.
Best email: maya@example.com`
  });

  assert.match(result.goal, /grow my business/i);
  assert.match(result.experience, /design studio/i);
  assert.equal(result.email, "maya@example.com");
  assert.ok(result.tags.includes("business growth"));
  assert.ok(result.score > 40);
});

test("never creates an opt-in field from application text", () => {
  const result = globalThis.GroupCueIntelligence.localStructure({
    rawText: "Yes. I would like help with marketing. Contact me at jordan@example.com."
  });

  assert.equal(Object.hasOwn(result, "optedIn"), false);
});

test("keeps intent scores inside the supported range", () => {
  const high = globalThis.GroupCueIntelligence.localStructure({
    rawText: "I am ready to invest, need help, want to hire, and would like to book a call as soon as possible. Email me at founder@example.com."
  });
  const low = globalThis.GroupCueIntelligence.localStructure({ rawText: "Curious." });

  assert.ok(high.score >= 1 && high.score <= 100);
  assert.ok(low.score >= 1 && low.score <= 100);
  assert.ok(high.score > low.score);
});

test("extracts international-looking phone numbers", () => {
  const result = globalThis.GroupCueIntelligence.localStructure({
    rawText: "You can reach me on +63 917 555 0182."
  });
  assert.equal(result.phone, "+63 917 555 0182");
});

test("recognizes Facebook's current participant-request card wording", () => {
  const requestText = `EL Gucriano
Member · Requested
6 hours ago
1,084 friends · 1 friend in group
5 groups in common · 49 other groups
Joined Facebook 10 years ago
Have you tried using any AI automation or coding tools?
Yes, actively using them.
What do you want to learn or achieve from joining this group?
Opportunity to be hired as a vibe coder.`;

  assert.equal(globalThis.GroupCueIntelligence.looksLikeMemberRequest(requestText), true);
  assert.equal(globalThis.GroupCueIntelligence.looksLikeMemberRequest("Participant requests · 3"), false);
});

test("separates application answers and useful member context from Facebook noise", () => {
  const requestText = `EL Gucriano
Member · Requested
6 hours ago
1,084 friends · 1 friend in group
5 groups in common · 49 other groups
Joined Facebook 10 years ago
Lives in Calbayog, Philippines
Studied at STI Calbayog
Recently joined group, no posts yet
Have you tried using any AI automation or coding tools?
Yes, actively using them.
What do you want to learn or achieve from joining this group?
Opportunity to be hired as a vibe coder and build AI tools for VA work.
Approve
Decline with feedback`;
  const result = globalThis.GroupCueIntelligence.localStructure({ rawText: requestText });

  assert.equal(result.answers.length, 2);
  assert.match(result.experience, /actively using/i);
  assert.match(result.goal, /hired as a vibe coder/i);
  assert.equal(result.memberContext.requestAge, "6 hours ago");
  assert.equal(result.memberContext.location, "Calbayog, Philippines");
  assert.equal(result.memberContext.education, "STI Calbayog");
  assert.ok(result.completeness >= 75);
  assert.ok(!result.answers[1].answer.includes("Approve"));
});
