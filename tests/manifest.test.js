const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));

test("uses Manifest V3 with narrow Facebook and Brevo access", () => {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.host_permissions, ["https://api.brevo.com/*"]);
  assert.deepEqual(manifest.content_scripts[0].matches, ["https://facebook.com/groups/*", "https://*.facebook.com/groups/*"]);
  assert.ok(manifest.permissions.includes("scripting"));
  assert.ok(!manifest.permissions.includes("<all_urls>"));
});

test("every declared extension asset exists", () => {
  const files = [
    manifest.background.service_worker,
    manifest.action.default_popup,
    manifest.options_page.split("#")[0],
    ...manifest.content_scripts.flatMap((entry) => entry.js),
    ...Object.values(manifest.icons),
    ...Object.values(manifest.action.default_icon)
  ];
  for (const file of new Set(files)) assert.ok(fs.existsSync(path.join(root, file)), `${file} should exist`);
});
