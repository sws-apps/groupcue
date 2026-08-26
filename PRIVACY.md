# GroupCue privacy summary

GroupCue processes the text of Facebook Group membership applications that is already visible to the signed-in group owner. It does not bypass permissions, crawl hidden pages, or operate a remote application server.

Lead records, settings, and activity history are stored locally in the user’s Chrome profile. Smart structuring uses Chrome’s on-device language model when available and otherwise uses local deterministic extraction. GroupCue does not send application text to a GroupCue service.

Brevo synchronization is optional. A contact is eligible only after the group owner verifies explicit email opt-in and the record contains an email address. When sync is requested, the contact’s name, email, group name, goal, and lead score are sent directly from the extension to Brevo using the user-provided API key.

Users can edit or delete individual leads, export their inventory as CSV, or clear all locally stored workspace data from Settings.
