# Presets — exact JSON each emits

> These are **post-schema presets** — webhook payload field maps. They have nothing to do with the preset HTML **email body templates** (`card`/`code`/`welcome`/…) in `email-poster/template`; see `reference.md`, "HTML email templates".

Email presets are shown for `send({ to: 'a@b.c', subject: 'Hi', body: '<b>X</b>' })` with `fromAddress: 'f@x.com'` where the preset maps `from`. Optional keys appear only when you pass them.

## `smtogo` (default)

Field map: `{ from: 'from', to: 'to', subject: 'subject', bodyHtml: 'html' }`

```json
{ "from": "f@x.com", "to": "a@b.c", "subject": "Hi", "html": "<b>X</b>" }
```

Matches the smtogo gateway and the `sendViaPost` "smtogo" branch. Single HTML body; a `type: 'text'` send throws `VALIDATION_FAILED` (no `bodyText` key).

## `generic`

Field map: `{ from: 'from', to: 'to', subject: 'subject', bodyHtml: 'html', bodyText: 'text' }`

```json
{ "from": "f@x.com", "to": "a@b.c", "subject": "Hi", "html": "<b>X</b>" }
```

With `type: 'text'` it instead emits `{ ..., "text": "<body>" }` (no `html` key). Resend-like dual-body gateways.

## `email_poster_send_email_simple` (`Email Poster · Send Email (Simple)`)

Field map: `{ to: 'email', subject: 'subject', body: 'content' }`

```json
{ "email": "a@b.c", "subject": "Hi", "content": "<b>X</b>" }
```

Single `body` key, so both `text` and `html` go into `content`; no `from` by default.

## `email_poster_send_email_full` (`Email Poster · Send Email (Full)`)

Field map: `{ from: 'from', to: 'to', cc: 'cc', bcc: 'bcc', replyTo: 'replyTo', subject: 'subject', bodyHtml: 'html', bodyText: 'text', attachments: 'attachments', importance: 'importance', sensitivity: 'sensitivity' }`

Superset of `smtogo` covering every Power Automate **Send an email (V2)** parameter. With `recipients: { serialize: 'semicolon' }`, `to: ['a@b.c', 'd@e.f']`, `cc`, `bcc`, `replyTo`, `importance: 'High'`, `sensitivity: 'Normal'`, and one attachment, it emits:

```json
{
  "from": "f@x.com",
  "to": "a@b.c; d@e.f",
  "cc": "lead@x.com",
  "bcc": "audit@x.com",
  "replyTo": "support@x.com",
  "subject": "Hi",
  "html": "<b>X</b>",
  "attachments": [{ "filename": "doc.pdf", "content": "<base64>" }],
  "importance": "High",
  "sensitivity": "Normal"
}
```

## `email_poster_create_event_full` (`Email Poster · Create Event`)

Used with `EventPoster` (`email-poster` / `email-poster/event`). Maps all 22 Power Automate **Create event (V4)** fields plus optional `isOnlineMeeting` / `onlineMeetingProvider`. Unset fields are omitted; enums are lowercased and weekdays deduped. For the `create()` call in `SKILL.md`, section 4, it emits:

```json
{
  "subject": "Weekly Sync",
  "start": "2026-12-21T14:00:00+08:00",
  "end": "2026-12-21T15:00:00+08:00",
  "timeZone": "UTC",
  "requiredAttendees": "alice@example.com; bob@example.com",
  "recurrence": "weekly",
  "selectedDaysOfWeek": ["monday", "thursday"],
  "numberOfOccurrences": 6
}
```

## Custom (no preset)

```ts
new EmailPoster({
  postUrl,
  fields: { to: 'recipient', subject: 'title', body: 'message', type: 'format' },
})
// → { "recipient": "a@b.c", "title": "Hi", "message": "<b>X</b>", "format": "html" }
```

With `extra: { source: 'app' }`, every payload starts with `{ "source": "app", ... }`.
