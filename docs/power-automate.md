# Power Automate HTTP POST Webhook & Schema Configuration Guide

Complete reference for designing, pasting, securing, and troubleshooting **Power Automate**
(`When a HTTP request is received`) webhooks paired with `email-poster`.

- [Quick-Start: Power Automate Designer Checklist](#quick-start-power-automate-designer-checklist)
- [1. CustomSendEmailExampleSimple — Minimal Send an email (V2)](#1-customsendemailexamplesimple--minimal-send-an-email-v2)
- [2. CustomSendEmailExampleFull — Full Send an email (V2)](#2-customsendemailexamplefull--full-send-an-email-v2)
- [3. CustomEventExampleFull — Full Create event (V4)](#3-customeventexamplefull--full-create-event-v4)
- [4. Power Automate HTTP Trigger Schema Rules & Pitfalls](#4-power-automate-http-trigger-schema-rules--pitfalls)

## Built-in Presets & Ready-to-Paste Schema Files

Every preset has a matching standalone JSON Schema file (copy directly into Power Automate's
**Request Body JSON Schema** box) and sample payload (for **Use sample payload to generate
schema** or `curl` tests):

| Preset | Display Name | Power Automate Action | Trigger JSON Schema | Sample Payload |
| --- | --- | --- | --- | --- |
| `custom_send_email_example_simple` | `CustomSendEmailExampleSimple` | `Send an email (V2)` | [`custom-send-email-example-simple.schema.json`](./schemas/custom-send-email-example-simple.schema.json) | [`custom-send-email-example-simple.sample.json`](./schemas/custom-send-email-example-simple.sample.json) |
| `custom_send_email_example_full` | `CustomSendEmailExampleFull` | `Send an email (V2)` | [`custom-send-email-example-full.schema.json`](./schemas/custom-send-email-example-full.schema.json) | [`custom-send-email-example-full.sample.json`](./schemas/custom-send-email-example-full.sample.json) |
| `custom_event_example_full` | `CustomEventExampleFull` | `Create event (V4)` | [`custom-event-example-full.schema.json`](./schemas/custom-event-example-full.schema.json) | [`custom-event-example-full.sample.json`](./schemas/custom-event-example-full.sample.json) |

You can also generate a Trigger JSON Schema dynamically from any custom `email-poster` config
via the CLI:

```bash
# Email webhook schema (works for any preset or custom `fields` map):
npx email-poster export-interface --config .email-posterrc.json --json-schema

# Calendar event webhook schema (Create Event V4):
npx email-poster event --print-schema
```

And you can go in the **reverse direction** — paste a Power Automate Trigger JSON Schema into
`email-poster` to auto-detect the `FieldMap`:

```bash
npx email-poster detect-interface --input docs/schemas/custom-send-email-example-full.schema.json
```

> **Licensing note:** `When a HTTP request is received` and `Response` require a
> **Power Automate Premium** license. If you prefer pay-per-execution billing instead of a
> per-user license, **Azure Logic Apps (Consumption)** uses the exact same trigger, JSON
> Schema, expressions, and Office 365 Outlook connector actions.

---

## Quick-Start: Power Automate Designer Checklist

Follow these universal steps for every Flow below:

1. **Create a blank Instant cloud flow** at [make.powerautomate.com](https://make.powerautomate.com):
   - Click **Create** → **Instant cloud flow** → click **Skip** at the bottom so you land on an
     empty canvas where you can pick the HTTP trigger manually.
   - Rename the Flow at the top-left (e.g. `CustomSendEmailExampleFull` or `CustomEventExampleFull`).

2. **Three Designer controls to always click before pasting expressions:**
   - **Blue `fx` icon (Expression):** Never paste `triggerBody()?['...']` directly into a plain
     input box — Power Automate will treat it as literal text. Click the blue **`fx`** icon next
     to the field, paste the expression, and click **Add / Save**.
   - **`</>` (Code View) on `Body`:** Click **`</>`** on the `Body` toolbar before inserting an
     HTML expression; otherwise the rich-text editor escapes `<` and `>` into plain text.
   - **`T` (Switch to input entire array):** Click the **`T`** icon at the top-right of
     `Attachments`, `Categories`, and `Selected days of week` before inserting an expression;
     otherwise the designer auto-wraps the action in an `Apply to each` loop.

3. **Save to generate the Webhook URL:** Click **Save** at the top-right, then re-open the first
   trigger card (`When a HTTP request is received`) to copy the generated **HTTP POST URL**.

4. **Inspect failures in Run history:** If any test fails, open the Flow's **Run history**, click
   the failed run to see exact action inputs/outputs, and check
   [Section 4.5 Troubleshooting](#45-troubleshooting-quick-reference).

---

## 1. CustomSendEmailExampleSimple — Minimal Send an email (V2)

Best when you only need `{ email, subject, content }` with minimal Flow setup.

> **Import instead of building by hand:** the packaged flow is
> [`custom-send-email-example-simple.power-automate-import.zip`](./schemas/custom-send-email-example-simple.power-automate-import.zip)
> — import steps are the same as for the full email flow in [Section 2](#2-customsendemailexamplefull--full-send-an-email-v2).

### Step 1: Trigger — `When a HTTP request is received` (simple email schema)

- **Who can trigger the flow:** `Anyone`
- **Method:** `POST`
- **Request Body JSON Schema:** copy the whole of [`docs/schemas/custom-send-email-example-simple.schema.json`](./schemas/custom-send-email-example-simple.schema.json) — three required fields: `email`, `subject`, `content`.

### Step 2: `Send an email (V2)` + `Response`

1. Add **Office 365 Outlook → Send an email (V2)**:
   - **To:** `replace(triggerBody()?['email'], ',', ';')`
   - **Subject:** `triggerBody()?['subject']`
   - **Body** (**click `</>` Code View first**): `triggerBody()?['content']`
2. Add **Request → Response** (`200`, `Content-Type: application/json`):

   ```json
   {
     "ok": true,
     "messageId": "@{workflow()?['run']?['name']}"
   }
   ```

### Matching config file: `.email-posterrc.json`

Copy [`docs/examples/.email-posterrc.json`](./examples/.email-posterrc.json) and fill in
`postUrl` with the Flow's **HTTP POST URL**; drop the `headers` entry, since Power Automate
needs no extra token (see [Section 4.1](#41-the-webhook-url-is-the-secret)). The file pins
`preset` to `custom_send_email_example_simple`.

### Verify with CLI (simple email)

```bash
npx email-poster send \
  --preset custom_send_email_example_simple \
  --url "<YOUR_FLOW_URL>" \
  --to "you@example.com" \
  --subject "Power Automate Simple Test" \
  --body "<p>It <b>works</b>.</p>"
```

---

## 2. CustomSendEmailExampleFull — Full Send an email (V2)

Covers every parameter exposed by Office 365 Outlook **Send an email (V2)** (`SendEmailV2`)
and is a strict superset of `email-poster`'s `smtogo` preset (`{ from, to, subject, html }`).

> **Import instead of building by hand:** the packaged flow is
> [`custom-send-email-example-full.power-automate-import.zip`](./schemas/custom-send-email-example-full.power-automate-import.zip).
> In Power Automate go to **Solutions → Import solution** (or the legacy **Import** on the
> **My flows** page), upload the zip, keep **Create as new** (the package default), and pick
> your Office 365 Outlook connection when prompted. It contains the trigger, `MapAttachments`,
> `Send an email (V2)` and the `200` / `502` responses. After importing, open the trigger to copy
> the new **HTTP POST URL**.

### Flow architecture

```text
[1. When a HTTP request is received]
   ↓
[2. Data Operation → Select ("MapAttachments"): filename/content → Name/ContentBytes]
   ↓
[3. Office 365 Outlook → Send an email (V2)]
   ├── Success → [Response 200: { ok: true, messageId: workflow().run.name }]
   └── Failure → [Response 502: { ok: false, runId: ... }]  (Configure run after: has failed / timed out)
```

### Step 1: Trigger — `When a HTTP request is received` (full email schema)

- **Who can trigger the flow:** `Anyone`
- **Method:** `POST`
- **Request Body JSON Schema:** copy the whole of [`docs/schemas/custom-send-email-example-full.schema.json`](./schemas/custom-send-email-example-full.schema.json). It declares `from`, `to`, `cc`, `bcc`, `replyTo`, `subject`, `html`, `text`, `importance`, `sensitivity`, and `attachments[]` (`filename`, `content`, optional `contentType` / `cid`); only `to` and `subject` are required.

### Step 2: Map attachments (`Data Operation → Select`, renamed `MapAttachments`)

Rename the action to `MapAttachments` first (click its title bar `…` → **Rename**) — later
expressions reference this exact name.

- **From:** `coalesce(triggerBody()?['attachments'], json('[]'))`
- **Map (Key → Value expression):**
   - `Name` → `coalesce(item()?['filename'], item()?['Name'], item()?['name'])`
   - `ContentBytes` → `base64ToBinary(coalesce(item()?['content'], item()?['ContentBytes'], item()?['contentBytes']))`

> **Alternative (preserve explicit `contentType`):** If you want Outlook to receive the exact
> MIME type from `attachments[].contentType`, set `ContentBytes` to:
>
> ```text
> json(concat('{"$content-type":"', coalesce(item()?['contentType'], 'application/octet-stream'), '","$content":"', coalesce(item()?['content'], item()?['ContentBytes']), '"}'))
> ```
>
> **Important:** Passing a raw base64 string directly without `base64ToBinary(...)` or the
> `$content`/`$content-type` wrapper causes Power Automate to double-encode it, resulting in
> corrupted/blank attachments. Always send pure base64 (no `data:*;base64,` prefix).

### Step 3: `Office 365 Outlook → Send an email (V2)` (all 10 parameters)

Open all **Advanced parameters** and enter the following expressions:

| Parameter | Expression | Notes |
| --- | --- | --- |
| **To** | `replace(triggerBody()?['to'], ',', ';')` | Works with both `comma` and `semicolon` serialization |
| **Subject** | `triggerBody()?['subject']` | Required |
| **Body** | `coalesce(triggerBody()?['html'], triggerBody()?['text'], '')` | Switch editor to **Code View (`</>`)** first |
| **From (Send as)** | `if(empty(triggerBody()?['from']), null, triggerBody()?['from'])` | Requires Exchange Send As / Send on behalf permission |
| **Cc** | `if(empty(triggerBody()?['cc']), null, replace(triggerBody()?['cc'], ',', ';'))` | Semicolon-separated |
| **Bcc** | `if(empty(triggerBody()?['bcc']), null, replace(triggerBody()?['bcc'], ',', ';'))` | Semicolon-separated |
| **Reply To** | `if(empty(triggerBody()?['replyTo']), null, replace(triggerBody()?['replyTo'], ',', ';'))` | Semicolon-separated |
| **Importance** | `coalesce(triggerBody()?['importance'], 'Normal')` | `Low` \| `Normal` \| `High` |
| **Sensitivity** | `if(empty(triggerBody()?['sensitivity']), null, triggerBody()?['sensitivity'])` | Classic enum or tenant Purview label GUID |
| **Attachments** | `body('MapAttachments')` | Click **T** (array mode) first. |

> **Shared Mailbox variant:** If you send from an M365 Shared Mailbox rather than Send As,
> swap Step 3 to **Send an email from a shared mailbox (V2)** (`SharedMailboxSendEmailV2`).
> Every expression above stays identical except **From (Send as)** becomes **Original Mailbox
> Address** (`triggerBody()?['from']`, required).

### Step 4: `Response` (200 OK + 502 error branch)

`Send an email (V2)` does not return a `messageId`. Echo the Flow run ID so `email-poster`
parses a traceable ID instead of synthesizing a random one. Add **Request → Response** with
Status Code `200`, Headers `Content-Type: application/json`, Body:

```json
{
  "ok": true,
  "messageId": "@{workflow()?['run']?['name']}",
  "provider": "power-automate-send-email-v2"
}
```

Add a parallel **Response** branch with **Settings → Configure run after → has failed / timed
out** returning status `502` (`{"ok":false,"runId":"@{workflow()?['run']?['name']}"}`) so
`email-poster`'s exponential-backoff retry loop automatically retries transient Outlook errors.

> **How to add the parallel branch:** hover just below `Send an email (V2)` → click **+** →
> **Add a parallel branch** → add **Request → Response** (Status `502`). Then open that
> action's **`…` → Configure run after**, uncheck **is successful**, tick **has failed** and
> **has timed out**.

### Matching config file: `.email-posterrc.full.json`

Copy [`docs/examples/.email-posterrc.full.json`](./examples/.email-posterrc.full.json) and fill
in `postUrl`; drop the `headers` entry, since Power Automate needs no extra token. It pins `preset` to
`custom_send_email_example_full` and sets `recipients.serialize` to `semicolon`, so
multi-recipient fields reach Outlook in the format it expects. `postUrl` can also come from the
`EMAIL_POSTER_POST_URL` env var instead of a file (full
list: [install.md](../.agents/skills/email-poster/install.md)).

### Verify with CLI (multi-recipient + CC + importance + attachment)

```bash
npx email-poster send \
  --preset custom_send_email_example_full \
  --serialize semicolon \
  --url "<YOUR_FLOW_URL>" \
  --to "alice@example.com" --to "bob@example.com" \
  --cc "lead@example.com" \
  --importance High \
  --subject "Power Automate Full Email Test" \
  --body "<h2>Success</h2><p>HTML body and attachment verified.</p>" \
  --attach readme.md=./README.md
```

Confirm the email arrives with rendered HTML and an intact `readme.md` attachment (which
verifies `base64ToBinary(...)` is wired correctly).

---

## 3. CustomEventExampleFull — Full Create event (V4)

Covers all **22 parameters** of Office 365 Outlook **Create event (V4)** (`V4CalendarPostItem`)
plus an optional Microsoft Graph branch for Teams online meetings (`isOnlineMeeting`).

> **Import instead of building by hand:** the packaged flow is
> [`custom-event-example-full.power-automate-import.zip`](./schemas/custom-event-example-full.power-automate-import.zip)
> — import steps are the same as for the full email flow in
> [Section 2](#2-customsendemailexamplefull--full-send-an-email-v2). It covers Steps 1–4 below
> (resolving the default calendar, creating the event, the `201` / `502` responses); it does not
> include the optional Teams branch. This package has not been import-tested yet — if the
> imported flow shows a broken action, compare it with the expressions in Step 3.

### Flow architecture (with the optional Teams branch)

```text
[1. When a HTTP request is received]
   ↓
[2. Get calendars (V2)] → [Filter array ("FilterDefaultCalendar"): isDefaultCalendar == true]
   ↓
[3. Office 365 Outlook → Create event (V4)]
   ├── Success → [Response 201: { ok: true, id, webLink, ... }]
   └── Failure → [Response 502]  (Configure run after: has failed / timed out)

Optional Step 5 — a Condition on isOnlineMeeting == true routes to
[Office 365 Outlook → Send an HTTP request (POST /v1.0/me/events)] → [Response 201 with onlineMeetingUrl]
```

### Step 1: Trigger — `When a HTTP request is received` (event schema)

- **Who can trigger the flow:** `Anyone`
- **Method:** `POST`
- **Request Body JSON Schema:** copy the whole of [`docs/schemas/custom-event-example-full.schema.json`](./schemas/custom-event-example-full.schema.json), or print it with `npx email-poster event --print-schema`. Only `subject`, `start`, and `end` are required; every other Create event (V4) field is optional.

### Step 2: Resolve default calendar (`Get calendars (V2)` + `Filter array`)

1. Add **Office 365 Outlook → Get calendars (V2)**.
2. Add **Data Operation → Filter array**, rename to **`FilterDefaultCalendar`**:
   - **From:** `outputs('Get_calendars_(V2)')?['body/value']`
   - **Condition:** `item()?['isDefaultCalendar']` `is equal to` `true` (expression `true`)

> If you only ever write to your primary calendar, you may skip this step and pick `Calendar`
> directly from the `Calendar id` dropdown.

### Step 3: `Office 365 Outlook → Create event (V4)` (all 22 parameters)

| Parameter | Expression | Allowed values / notes |
| --- | --- | --- |
| **Calendar id** | `coalesce(triggerBody()?['calendarId'], first(body('FilterDefaultCalendar'))?['id'])` | Falls back to default calendar |
| **Subject** | `triggerBody()?['subject']` | Required |
| **Start time** | `triggerBody()?['start']` | Required; ISO 8601 |
| **End time** | `triggerBody()?['end']` | Required; must be after `start` |
| **Time zone** | `coalesce(triggerBody()?['timeZone'], 'UTC')` | See [Time zone cheat sheet](#44-time-zone-cheat-sheet-for-create-event-v4) |
| **Required attendees** | `if(empty(triggerBody()?['requiredAttendees']), null, replace(triggerBody()?['requiredAttendees'], ',', ';'))` | Semicolon-separated |
| **Optional attendees** | `if(empty(triggerBody()?['optionalAttendees']), null, replace(triggerBody()?['optionalAttendees'], ',', ';'))` | Semicolon-separated |
| **Resource attendees** | `if(empty(triggerBody()?['resourceAttendees']), null, replace(triggerBody()?['resourceAttendees'], ',', ';'))` | Rooms / equipment |
| **Body** | `if(empty(triggerBody()?['body']), '', triggerBody()?['body'])` | Switch to **Code View (`</>`)** first |
| **Location** | `if(empty(triggerBody()?['location']), null, triggerBody()?['location'])` | — |
| **Importance** | `toLower(coalesce(triggerBody()?['importance'], 'normal'))` | `low` \| `normal` \| `high` |
| **Is all day event?** | `if(equals(triggerBody()?['isAllDay'], null), false, triggerBody()?['isAllDay'])` | Span must be ≥ 24h when `true` |
| **Recurrence** | `toLower(coalesce(triggerBody()?['recurrence'], 'none'))` | `none` \| `daily` \| `weekly` \| `monthly` \| `yearly` |
| **Recurrence end date** | `if(or(equals(toLower(coalesce(triggerBody()?['recurrence'], 'none')), 'none'), empty(triggerBody()?['recurrenceEnd'])), null, triggerBody()?['recurrenceEnd'])` | Mutually exclusive with `numberOfOccurrences` |
| **Number of occurrences** | `if(or(equals(toLower(coalesce(triggerBody()?['recurrence'], 'none')), 'none'), equals(triggerBody()?['numberOfOccurrences'], null)), null, triggerBody()?['numberOfOccurrences'])` | Maps to Microsoft's `numberOfOccurences` |
| **Selected days of week** | `if(or(not(equals(toLower(coalesce(triggerBody()?['recurrence'], 'none')), 'weekly')), empty(triggerBody()?['selectedDaysOfWeek'])), null, triggerBody()?['selectedDaysOfWeek'])` | Click **T** (array mode); lowercase `sunday`..`saturday` |
| **Reminder** | `if(equals(triggerBody()?['reminderMinutesBeforeStart'], null), null, triggerBody()?['reminderMinutesBeforeStart'])` | Minutes before start |
| **Is reminder on?** | `if(equals(triggerBody()?['isReminderOn'], null), true, triggerBody()?['isReminderOn'])` | Boolean |
| **Show as** | `coalesce(triggerBody()?['showAs'], 'busy')` | `free` \| `tentative` \| `busy` \| `oof` \| `workingElsewhere` \| `unknown` (case-sensitive!) |
| **Response requested** | `if(equals(triggerBody()?['responseRequested'], null), true, triggerBody()?['responseRequested'])` | Boolean |
| **Sensitivity** | `toLower(coalesce(triggerBody()?['sensitivity'], 'normal'))` | `normal` \| `personal` \| `private` \| `confidential` |
| **Categories** | `if(empty(triggerBody()?['categories']), null, triggerBody()?['categories'])` | Click **T** (array mode) |

### Step 4: `Response` (HTTP `201`)

Add **Request → Response** with Status Code `201` and Headers `Content-Type: application/json`:

```json
{
  "ok": true,
  "id": "@{outputs('Create_event_(V4)')?['body/id']}",
  "iCalUId": "@{outputs('Create_event_(V4)')?['body/iCalUId']}",
  "seriesMasterId": "@{outputs('Create_event_(V4)')?['body/seriesMasterId']}",
  "webLink": "@{outputs('Create_event_(V4)')?['body/webLink']}",
  "start": "@{outputs('Create_event_(V4)')?['body/startWithTimeZone']}",
  "end": "@{outputs('Create_event_(V4)')?['body/endWithTimeZone']}"
}
```

Add a parallel `Response` (`502`) with **Configure run after → has failed / has timed out**
exactly like the email Flow, so `EventPoster` retries transient failures.

### Optional Step 5: Teams online meetings via `Office 365 Outlook → Send an HTTP request`

`Create event (V4)` does not expose `isOnlineMeeting`. When `triggerBody()?['isOnlineMeeting']`
is `true`, branch to **Office 365 Outlook → Send an HTTP request** (part of the same standard
connector — no Azure AD app registration required):

- **Method:** `POST`
- **URI:** `https://graph.microsoft.com/v1.0/me/events` (or `https://graph.microsoft.com/v1.0/me/calendars/@{triggerBody()?['calendarId']}/events` when `calendarId` is provided)
- **Headers:** `Content-Type: application/json`
- **Body:**

```json
{
  "subject": "@{triggerBody()?['subject']}",
  "body": {
    "contentType": "HTML",
    "content": "@{coalesce(triggerBody()?['body'], '')}"
  },
  "start": {
    "dateTime": "@{triggerBody()?['start']}",
    "timeZone": "@{coalesce(triggerBody()?['timeZone'], 'UTC')}"
  },
  "end": {
    "dateTime": "@{triggerBody()?['end']}",
    "timeZone": "@{coalesce(triggerBody()?['timeZone'], 'UTC')}"
  },
  "location": {
    "displayName": "@{coalesce(triggerBody()?['location'], '')}"
  },
  "isAllDay": @{if(equals(triggerBody()?['isAllDay'], null), false, triggerBody()?['isAllDay'])},
  "showAs": "@{coalesce(triggerBody()?['showAs'], 'busy')}",
  "importance": "@{toLower(coalesce(triggerBody()?['importance'], 'normal'))}",
  "sensitivity": "@{toLower(coalesce(triggerBody()?['sensitivity'], 'normal'))}",
  "isReminderOn": @{if(equals(triggerBody()?['isReminderOn'], null), true, triggerBody()?['isReminderOn'])},
  "reminderMinutesBeforeStart": @{coalesce(triggerBody()?['reminderMinutesBeforeStart'], 15)},
  "responseRequested": @{if(equals(triggerBody()?['responseRequested'], null), true, triggerBody()?['responseRequested'])},
  "isOnlineMeeting": true,
  "onlineMeetingProvider": "@{coalesce(triggerBody()?['onlineMeetingProvider'], 'teamsForBusiness')}"
}
```

> If you also need `attendees` in the Graph branch, add a **Select** action over
> `split(replace(coalesce(triggerBody()?['requiredAttendees'], ''), ',', ';'), ';')` mapping
> each trimmed non-empty address to `{"emailAddress":{"address":trim(item())},"type":"required"}`
> and pass the array into `"attendees"`.

In the Graph branch's **Response (`201`)**, include `onlineMeetingUrl`:

```json
{
  "ok": true,
  "id": "@{body('Send_an_HTTP_request')?['id']}",
  "iCalUId": "@{body('Send_an_HTTP_request')?['iCalUId']}",
  "webLink": "@{body('Send_an_HTTP_request')?['webLink']}",
  "onlineMeetingUrl": "@{body('Send_an_HTTP_request')?['onlineMeeting']?['joinUrl']}"
}
```

`EventPoster` automatically parses `id`, `webLink`, `iCalUId`, `seriesMasterId`, and
`onlineMeetingUrl` (or `onlineMeeting.joinUrl`) into `CreateEventResult`.

### Matching config file: `event-poster.config.json`

Copy [`docs/examples/event-poster.config.json`](./examples/event-poster.config.json) and fill
in `postUrl`; drop the `headers` entry, since Power Automate needs no extra token. It pins
`preset` to `custom_event_example_full`, defaults `timeZone` to `UTC`, and serializes attendees
with `semicolon`. `postUrl` can also come from the `EMAIL_POSTER_EVENT_POST_URL` env var instead
of a file.

### Verify with CLI (event)

```bash
npx email-poster event \
  --preset custom_event_example_full \
  --url "<YOUR_EVENT_FLOW_URL>" \
  --subject "Power Automate Event Test" \
  --start "2026-12-21T14:00:00+08:00" \
  --end "2026-12-21T15:00:00+08:00" \
  --location "Room 302" \
  --required "attendee@example.com" \
  --reminder 15 \
  --category "Test" \
  --body "<p>Created via <b>email-poster</b>.</p>"
```

On success the CLI prints `eventId` and `webLink` so you can open the created event directly
in Outlook Web.

---

## 4. Power Automate HTTP Trigger Schema Rules & Pitfalls

### 4.1 The webhook URL is the secret

With **Who can trigger the flow** set to `Anyone`, the **HTTP POST URL** is the only thing that
can call the flow: it carries a signature (`sig=`) that Power Automate generates on save, and
nobody can invoke the trigger without it. The Flows in this guide therefore need no extra
password — treat the URL like a credential instead:

- Keep it in config or an env var (`postUrl`, `EMAIL_POSTER_POST_URL`), never in a committed
  file, a screenshot, or a chat log.
- If it leaks, regenerate it: open the trigger and use **Regenerate URL**, then update every
  caller.
- An extra `Authorization` header is still possible when a flow must stay open to other
  callers; in that flow add a `Condition` on `triggerOutputs()?['headers']?['Authorization']`
  that responds `401` on mismatch, and send the token through `headers` in `email-poster`.

### 4.2 Schema Validation setting & optional/nullable fields

- By default, **Settings → Schema Validation** on `When a HTTP request is received` is **Off**:
  the JSON Schema is only used to populate Dynamic Content tokens in the designer.
- If you turn **Schema Validation On**, Power Automate strictly validates incoming JSON and
  returns `400 TriggerInputSchemaMismatch` on type mismatches:
   - Keep **only truly required fields** inside `"required"` (`["to", "subject"]` for email;
     `["subject", "start", "end"]` for events).
   - **Omit absent optional fields rather than sending `null`**. Using `"type": ["string", "null"]`
     is valid JSON Schema, but Power Automate's designer often drops union-typed properties from
     the Dynamic Content picker. `email-poster`'s `buildPayload` and `buildEventPayload` already
     omit unset optional fields cleanly, matching single-type schemas out of the box.

### 4.3 Critical WDL expression rules

1. **Never call `empty(...)` on booleans or integers.**
   `empty()` only accepts `string`, `array`, `object`, or `null`. Calling `empty(triggerBody()?['isAllDay'])`
   or `empty(triggerBody()?['reminderMinutesBeforeStart'])` throws `InvalidTemplate` whenever a
   boolean or integer is passed. Always use `equals(triggerBody()?['...'], null)` or `coalesce(...)`.
2. **Switch array inputs to entire-array mode (`T` icon).**
   For `Attachments`, `Categories`, and `Selected days of week`, click the **`T`** icon at the
   top right of the field before inserting an expression. Otherwise the designer wraps the
   action inside an `Apply to each` loop.
3. **Switch `Body` to Code View (`</>`).**
   Pasting HTML expressions into the rich-text editor without clicking `</>` escapes `<` and `>`
   into literal text.
4. **Never pass `""` to optional typed inputs.**
   Pass `null` for omitted `Attachments`, `Recurrence end date`, `Number of occurrences`,
   `Selected days of week`, `From`, `Cc`, `Bcc`, `Reply To`, and `Sensitivity`.

### 4.4 Time zone cheat sheet for `Create event (V4)`

`Create event (V4)` does **not** accept IANA time zones (`Asia/Shanghai`, `America/New_York`)
or 3-letter abbreviations (`CST`, `PST`, `GMT`). Two reliable approaches:

1. **Recommended (offset in `start`/`end` + `timeZone: "UTC"`):**

   ```json
   {
     "start": "2026-12-21T14:00:00+08:00",
     "end": "2026-12-21T15:00:00+08:00",
     "timeZone": "UTC"
   }
   ```

   Outlook converts the offset cleanly for every attendee's local calendar.
2. **Explicit Outlook Windows display string (no `Z` or offset in `start`/`end`):**
   Select the desired zone manually in the `Create event (V4)` dropdown, then open `... → Peek
   code` on the action to copy the exact string Microsoft expects, e.g.:
   - `UTC`
   - `(UTC+08:00) Beijing, Chongqing, Hong Kong, Urumqi`
   - `(UTC+00:00) Dublin, Edinburgh, Lisbon, London`
   - `(UTC-05:00) Eastern Time (US & Canada)`
   - `(UTC-08:00) Pacific Time (US & Canada)`

   > If `start` or `end` ends with `Z`, Outlook ignores `timeZone` and treats it as UTC.

### 4.5 Troubleshooting quick reference

| Error / symptom | Cause | Fix |
| --- | --- | --- |
| `TriggerInputSchemaMismatch` (400) | Schema Validation is On and a field is `null` or wrong type | Omit optional keys instead of sending `null`; check integer vs string types |
| `InvalidTemplate: 'empty' expects object, array or string` | Called `empty(...)` on a `boolean` or `integer` field | Replace with `equals(triggerBody()?['...'], null)` or `coalesce(...)` |
| `'createArray' expects a comma separated list of parameters … invoked with no parameters` | Used `createArray()` as the empty-array fallback in `From` | Use `json('[]')` instead — `createArray()` needs at least one argument |
| `'from' property value in the 'select' action inputs is of type 'String'` | A stray character (usually a trailing line break) sits after the expression block in `MapAttachments` **From**, so the field is stored as a string — Peek code shows `"from": "@coalesce(…)\n"` | Put the cursor after the expression block and delete the empty line, so it is the last thing in the box; Peek code must show `"from": "@coalesce(…)"` with nothing after it |
| `Bad Request - Attachments must be an array` | Passed `null` to `Attachments` with an expression such as `if(equals(length(…), 0), null, …)` | Pass `body('MapAttachments')` — an empty array, never `null` |
| `Parameter 'Attachment Name' cannot be null or empty` | An element of the `Attachments` array has no `Name`, or the field is not in array mode | Make sure `MapAttachments` emits `Name` for every item and the field is in `T` mode |
| Attached PDF / image arrives blank or corrupted | Passed raw base64 string into `ContentBytes`, or kept `data:*;base64,` prefix | Wrap with `base64ToBinary(...)` in `Select` and send pure base64 |
| Multiple recipients rejected / sent as one broken address | Recipients separated by commas `,` instead of semicolons `;` | Set `recipients: { serialize: 'semicolon' }` in `email-poster` and/or use `replace(..., ',', ';')` in Flow |
| `duration of an event marked as all day must be 24 hrs` | `isAllDay: true` with `end - start < 24h` | Use midnight-to-midnight spanning ≥ 24h (e.g. `2026-12-21T00:00:00` → `2026-12-22T00:00:00`) |
| `ErrorSendAsDenied` / 403 on `From` | Connection account lacks Exchange Send As permission | Grant Send As in Exchange Admin Center, omit `from`, or switch to Shared Mailbox (V2) |
| `429 TooManyRequests` | Exceeded Outlook connector throttle (~300 calls/min, 500 MB/5 min) | Rely on `email-poster`'s built-in `429` retry + `createEmailLimiter` |
