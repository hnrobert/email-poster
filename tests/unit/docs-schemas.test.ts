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
  it('custom-send-email-example-simple.schema.json matches PRESETS.custom_send_email_example_simple', () => {
    const schema = readJson('custom-send-email-example-simple.schema.json')
    const imported = importInterface(schema)
    expect(imported.fields).toEqual(PRESETS.custom_send_email_example_simple)
  })

  it('custom-send-email-example-full.schema.json matches PRESETS.custom_send_email_example_full', () => {
    const schema = readJson('custom-send-email-example-full.schema.json')
    const imported = importInterface(schema)
    expect(imported.fields).toEqual(PRESETS.custom_send_email_example_full)
  })

  it('custom-event-example-full.schema.json covers every key of EVENT_PRESETS.custom_event_example_full', () => {
    const schema = readJson('custom-event-example-full.schema.json')
    const generated = exportEventPayloadSchema({ preset: 'custom_event_example_full' })
    const docKeys = Object.keys(schema.properties as Record<string, unknown>).sort()
    const genKeys = Object.keys(generated.properties as Record<string, unknown>).sort()
    expect(docKeys).toEqual(genKeys)
    expect(docKeys).toEqual(Object.values(EVENT_PRESETS.custom_event_example_full).sort())
    expect(schema.required).toEqual(generated.required)
  })

  it('sample payloads are valid JSON matching required keys', () => {
    const simpleSample = readJson('custom-send-email-example-simple.sample.json')
    expect(Object.keys(simpleSample).sort()).toEqual(['content', 'email', 'subject'])

    const emailSample = readJson('custom-send-email-example-full.sample.json')
    expect(emailSample).toHaveProperty('to')
    expect(emailSample).toHaveProperty('subject')
    expect(Array.isArray(emailSample.attachments)).toBe(true)

    const eventSample = readJson('custom-event-example-full.sample.json')
    expect(eventSample).toHaveProperty('subject')
    expect(eventSample).toHaveProperty('start')
    expect(eventSample).toHaveProperty('end')
  })
})
