import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  PRESETS,
  EVENT_PRESETS,
  importInterface,
  exportEventPayloadSchema,
} from '../../src/pure'

const SCHEMA_DIR = resolve(process.cwd(), 'docs/schemas')

function readJson(name: string): Record<string, unknown> {
  return JSON.parse(readFileSync(resolve(SCHEMA_DIR, name), 'utf8')) as Record<string, unknown>
}

describe('docs/schemas Power Automate JSON Schemas', () => {
  it('email-poster-send-email-simple.schema.json matches PRESETS.email_poster_send_email_simple', () => {
    const schema = readJson('email-poster-send-email-simple.schema.json')
    const imported = importInterface(schema)
    expect(imported.fields).toEqual(PRESETS.email_poster_send_email_simple)
  })

  it('email-poster-send-email-full.schema.json matches PRESETS.email_poster_send_email_full', () => {
    const schema = readJson('email-poster-send-email-full.schema.json')
    const imported = importInterface(schema)
    expect(imported.fields).toEqual(PRESETS.email_poster_send_email_full)
  })

  it('email-poster-create-event-full.schema.json covers every key of EVENT_PRESETS.email_poster_create_event_full', () => {
    const schema = readJson('email-poster-create-event-full.schema.json')
    const generated = exportEventPayloadSchema({ preset: 'email_poster_create_event_full' })
    const docKeys = Object.keys(schema.properties as Record<string, unknown>).sort()
    const genKeys = Object.keys(generated.properties as Record<string, unknown>).sort()
    expect(docKeys).toEqual(genKeys)
    expect(docKeys).toEqual(Object.values(EVENT_PRESETS.email_poster_create_event_full).sort())
    expect(schema.required).toEqual(generated.required)
  })

  it('sample payloads are valid JSON matching required keys', () => {
    const simpleSample = readJson('email-poster-send-email-simple.sample.json')
    expect(Object.keys(simpleSample).sort()).toEqual(['content', 'email', 'subject'])

    const emailSample = readJson('email-poster-send-email-full.sample.json')
    expect(emailSample).toHaveProperty('to')
    expect(emailSample).toHaveProperty('subject')
    expect(Array.isArray(emailSample.attachments)).toBe(true)

    const eventSample = readJson('email-poster-create-event-full.sample.json')
    expect(eventSample).toHaveProperty('subject')
    expect(eventSample).toHaveProperty('start')
    expect(eventSample).toHaveProperty('end')
  })
})
