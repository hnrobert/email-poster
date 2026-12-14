/**
 * Full Power Automate Create Event (V4) example using `EventPoster` and
 * `custom_event_example_full`.
 * Run: npx tsx docs/examples/create-event-full.ts
 */
import { EventPoster } from '../../src/index'

async function main(): Promise<void> {
  const calendar = new EventPoster({
    postUrl: process.env.EVENT_WEBHOOK_URL ?? 'https://httpbin.org/post',
    preset: 'custom_event_example_full',
    timeZone: 'UTC',
    headers: { Authorization: 'Bearer ' + (process.env.EVENT_TOKEN ?? 'token') },
  })

  const res = await calendar.create({
    subject: 'Architecture Review',
    start: '2026-12-21T14:00:00+08:00',
    end: '2026-12-21T15:00:00+08:00',
    body: '<p>Agenda: <b>Power Automate</b> webhook integration.</p>',
    location: 'Room 302',
    requiredAttendees: ['alice@example.com', 'bob@example.com'],
    optionalAttendees: ['pm@example.com'],
    resourceAttendees: ['room302@example.com'],
    responseRequested: true,
    isAllDay: false,
    showAs: 'busy',
    importance: 'high',
    sensitivity: 'normal',
    categories: ['Project'],
    isReminderOn: true,
    reminderMinutesBeforeStart: 15,
    recurrence: 'weekly',
    selectedDaysOfWeek: ['monday', 'thursday'],
    numberOfOccurrences: 6,
  })

  console.log('created:', res.eventId, res.webLink ?? '', '(status', res.status + ')')
}

main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
