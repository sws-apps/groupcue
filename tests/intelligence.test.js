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

// Synthetic card reproducing the line SHAPE of Facebook's August 2026
// member-requests layout: "Requested" and "Joined Facebook" are labels whose
// value sits on the following line. The 1.0.3 heuristics expected the retired
// "Member · Requested" wording and matched nothing here.
// Names and details are invented; never commit real applicant data.
const CURRENT_CARD = `Sample Applicant
Requested
19 minutes ago
Approve
Decline
24 groups in common
 · 326 other groups
Joined Facebook
17 years ago
Lives in Example City
Studied at Example University
Works at Example Studio
Hasn't answered membership questions
Do you agree to the group rules from the admin?
No response`;

test("recognizes the current Requested/age card wording", () => {
  assert.equal(globalThis.GroupCueIntelligence.looksLikeMemberRequest(CURRENT_CARD), true);
});

test("reads member context split across label and value lines", () => {
  const context = globalThis.GroupCueIntelligence.localStructure({ rawText: CURRENT_CARD }).memberContext;
  assert.equal(context.requestAge, "19 minutes ago");
  assert.equal(context.joinedFacebook, "Joined Facebook 17 years ago");
  assert.equal(context.location, "Example City");
  assert.equal(context.education, "Example University");
  assert.equal(context.work, "Example Studio");
  assert.equal(context.groupsInCommon, "24 groups in common");
});

test("does not treat an unanswered questionnaire as an answer", () => {
  const result = globalThis.GroupCueIntelligence.localStructure({ rawText: CURRENT_CARD });
  assert.deepEqual(result.answers, []);
  assert.equal(result.memberContext.answeredQuestions, false);
  assert.deepEqual(result.memberContext.unansweredQuestions, ["Do you agree to the group rules from the admin?"]);
  assert.equal(result.completeness, 0);
});

test("summarizes from context instead of echoing card chrome", () => {
  const summary = globalThis.GroupCueIntelligence.localStructure({ rawText: CURRENT_CARD }).summary;
  assert.match(summary, /Has not answered the membership questions/);
  assert.doesNotMatch(summary, /Approve|Decline|Requested/);
});

test("still structures a card whose questions were answered", () => {
  const result = globalThis.GroupCueIntelligence.localStructure({
    rawText: `Second Applicant
Requested
3 hours ago
Approve
Decline
Joined Facebook
9 years ago
Lives in Example City
What do you want to learn or achieve from joining this group?
I want to grow my business and find more clients this quarter. Ready to invest.
Have you tried using any AI automation or coding tools?
Yes, actively using them for two years.`
  });
  assert.equal(result.answers.length, 2);
  assert.match(result.goal, /grow my business/i);
  assert.match(result.experience, /actively using them/i);
  assert.equal(result.memberContext.requestAge, "3 hours ago");
  assert.ok(result.score > 50);
});

test("csv cells neutralise spreadsheet formulas without mangling ordinary text", () => {
  const { csvCell } = globalThis.GroupCueIntelligence;

  // A member answer is attacker-controlled text; it must never execute when the
  // owner opens the export.
  assert.equal(csvCell('=HYPERLINK("http://evil.example","Click")'), `"'=HYPERLINK(""http://evil.example"",""Click"")"`);
  assert.equal(csvCell("+63917 555 0101"), `"'+63917 555 0101"`);
  assert.equal(csvCell("-1+1"), `"'-1+1"`);
  assert.equal(csvCell("@SUM(A1:A9)"), `"'@SUM(A1:A9)"`);
  assert.equal(csvCell("\t=1+1"), `"'\t=1+1"`);
  assert.equal(csvCell("   =1+1"), `"'   =1+1"`);

  // Everything else keeps its exact previous shape.
  assert.equal(csvCell("Avery Stone"), `"Avery Stone"`);
  assert.equal(csvCell('He said "hello"'), `"He said ""hello"""`);
  assert.equal(csvCell(["marketing", "beginner"]), `"marketing; beginner"`);
  assert.equal(csvCell(""), `""`);
  assert.equal(csvCell(undefined), `""`);
  assert.equal(csvCell(86), `"86"`);
});
