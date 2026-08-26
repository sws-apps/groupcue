# GroupCue

GroupCue is a Manifest V3 Chrome extension for Facebook Group owners. It reviews membership applications already visible to the group owner, suggests structured lead fields, stores approved records in a private local inventory, and can optionally sync explicitly opted-in contacts to Brevo.

## What is included

- A Facebook Group page capture drawer with editable review cards
- Exact question-and-answer preservation plus goal, experience, contact, tag, summary, and intent-score structuring
- Separate member context for request age, location, work or education, and relevant group activity
- Chrome on-device language model support with a deterministic private fallback
- A full lead inventory with search, status filters, edit/delete, and CSV export
- Overview metrics, activity chart, intent mix, and recent lead dashboard
- Manual application entry and AI-assisted structuring
- Explicit email-consent tracking
- Optional one-click or automatic Brevo contact sync
- Local sample workspace for product walkthroughs

## Load it in Chrome

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Choose **Load unpacked**.
4. Select this `groupflow-ai-extension` folder.
5. Pin GroupCue to the toolbar.

After updating files in an unpacked installation, choose **Reload** on the GroupCue card in `chrome://extensions`. Version 1.0.3 can attach the capture panel to tabs that were already open, recognizes Facebook’s current **Participant requests** cards labeled “Member · Requested,” and preserves their structured questions and answers.

To capture applications, open a Facebook Group you manage, visit its member requests page, expand the requests you want to review, and select **Capture applications**. Facebook changes its interface regularly; GroupCue uses resilient visible-text heuristics and never bypasses Facebook permissions.

## Brevo setup

Open **Settings** in the dashboard and add a Brevo API key. A list ID is optional. GroupCue will only send a contact when:

- the lead has an email address;
- the group owner has checked the explicit opt-in field; and
- a Brevo API key has been saved.

The API key and leads are stored in `chrome.storage.local`. GroupCue has no application server. Brevo attributes used by the integration are `FIRSTNAME`, `LASTNAME`, `GROUP_NAME`, `MEMBER_GOAL`, and `LEAD_SCORE`; create the custom attributes in Brevo if your account does not already have them.

## Development and checks

No compile step or runtime dependencies are required. Run:

```sh
npm run check
```

The dashboard and popup include a browser-preview fallback backed by `localStorage`, so their interface can be inspected directly during development. Real Facebook capture, Chrome storage, and Brevo sync require the unpacked extension context.

## Responsible use

Use GroupCue only for groups you administer and data members intentionally submit to that group. Review every suggestion, collect consent appropriate to your jurisdiction, restrict access to the Chrome profile, and honor access or deletion requests. GroupCue is not affiliated with Facebook or Brevo.

## Contributing

Issues and pull requests are welcome. Please run `npm run check` (syntax check plus
the `node:test` suite) before opening a pull request, and keep the extension free of
runtime dependencies and of any remote backend.

## License

MIT — see [LICENSE](LICENSE).
