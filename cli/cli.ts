#!/usr/bin/env node
/**
 * email-poster CLI — zero-dependency, hand-rolled argv.
 * @license Apache-2.0
 */
import { pathToFileURL } from 'node:url'
import { realpathSync, readFileSync } from 'node:fs'
import { runSend, parseHeaders, type SendFlags } from './send'
import { runEvent, type EventFlags } from './event'
import { runTest, type TestFlags } from './test'
import { runValidate } from './validate-cmd'
import { runInstallSkill } from './install-skill'
import { runExportInterface, runDetectInterface } from './interface-cmd'
import type { EmailImportance } from '../src/input'
import type {
  EventImportanceInput,
  EventRecurrenceInput,
  EventSensitivityInput,
  EventShowAs,
  OnlineMeetingProvider,
} from '../src/event'

/**
 * Read from package.json at runtime (one level up: cli/ → repo root, or
 * dist/ → package root — both are one directory deep) so release CI's version
 * bump is what `--version` reports — a hardcoded constant here drifted to
 * 0.3.0 while the package was already at 0.3.8.
 */
export const VERSION: string = (JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as { version: string }).version

const BOOL_FLAGS = new Set([
  '--dry-run',
  '--json',
  '--json-schema',
  '--print-schema',
  '--body-stdin',
  '--all-day',
  '--no-response-requested',
  '--no-reminder',
  '--online-meeting',
  '--verbose',
  '-v',
  '--help',
  '-h',
  '--version',
  '-V',
])

interface Parsed {
  flags: Map<string, string[]>
  bools: Set<string>
  positional: string[]
}

/** Minimal parser: `--key value` | `--key=value` | `--bool` (repeatable). */
function parseArgs(argv: string[]): Parsed {
  const flags = new Map<string, string[]>()
  const bools = new Set<string>()
  const positional: string[] = []
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i]!
    if (tok === '--') {
      positional.push(...argv.slice(i + 1))
      break
    }
    if (!tok.startsWith('-')) {
      positional.push(tok)
      continue
    }
    const eq = tok.indexOf('=')
    if (eq >= 0) {
      const key = tok.slice(0, eq)
      const val = tok.slice(eq + 1)
      pushFlag(flags, key, val)
      continue
    }
    if (BOOL_FLAGS.has(tok) || (i + 1 >= argv.length || argv[i + 1]!.startsWith('-'))) {
      bools.add(tok)
      continue
    }
    pushFlag(flags, tok, argv[++i]!)
  }
  return { flags, bools, positional }
}

function pushFlag(flags: Map<string, string[]>, key: string, val: string): void {
  const arr = flags.get(key) ?? []
  arr.push(val)
  flags.set(key, arr)
}

const one = (p: Parsed, key: string): string | undefined => p.flags.get(key)?.[0]
const many = (p: Parsed, key: string): string[] => p.flags.get(key) ?? []

function printHelp(): void {
  console.log(`email-poster v${VERSION} — schema-driven email over HTTP POST webhooks

USAGE
  email-poster <command> [options]

COMMANDS
  send               Validate + assemble + POST an email (or --dry-run to preview)
  event              Validate + assemble + POST a calendar event (Create Event V4)
  test               Send the built-in themed test email to one recipient
  validate           Zod-check a config file (exit 0 = valid, 1 = invalid)
  export-interface   Print the interface (field map) of a config as JSON
  detect-interface   Infer an interface from a sample downstream JSON
  install-skill      Copy the bundled AI-agent skill into your agent's skill directory

send OPTIONS
  --to <addr>            recipient (repeatable)
  --cc <addr>            cc recipient (repeatable)
  --bcc <addr>           bcc recipient (repeatable)
  --reply-to <addr>      Reply-To (repeatable)
  --from <addr>          override config.fromAddress
  --subject <text>       subject (required)
  --body <text>          body literal (one of body/body-file/body-stdin)
  --body-file <path>     body read from a file
  --body-stdin           body read from stdin
  --type <html|text>     body type (default html)
  --attach <fn=path>     base64-attach a file (repeatable)
  --importance <level>   low | normal | high | Low | Normal | High
  --sensitivity <val>    sensitivity enum or Purview label GUID
  --serialize <mode>     recipient serialization: comma | semicolon | array
  --header "K: V"        HTTP/auth header, e.g. "Authorization: Bearer x" (repeatable)
  --tag <name>           opaque tag (emitted only if the field map maps it)
  --preset <name>        smtogo | generic | custom_send_email_example_simple |
                         custom_send_email_example_full
  --config <path>        config file (.json/.js/.mjs/.cjs)
  --url <url>            override postUrl
  --timeout-ms <n>       per-request timeout
  --dry-run              print the resolved field map + payload, do not send
  --json                 emit JSON
  -v, --verbose          verbose debug logging to stderr: resolved config,
                         payload, redacted headers, and each retry attempt

event OPTIONS
  --subject <text>       event subject (required)
  --start <iso>          start date-time, e.g. 2026-12-21T14:00:00+08:00 (required)
  --end <iso>            end date-time (required)
  --time-zone <tz>       event time zone (default UTC)
  --calendar-id <id>     target calendar ID (omit for default calendar)
  --body <text>          HTML/text description (--body-file / --body-stdin supported)
  --location <text>      event location
  --required <addr>      required attendee (repeatable)
  --optional <addr>      optional attendee (repeatable)
  --resource <addr>      resource/room attendee (repeatable)
  --all-day              mark as all-day event (span >= 24h)
  --no-response-requested  set responseRequested=false
  --show-as <status>     free | tentative | busy | oof | workingElsewhere | unknown
  --importance <level>   low | normal | high
  --sensitivity <level>  normal | personal | private | confidential
  --category <name>      Outlook category tag (repeatable)
  --reminder <min>       reminder minutes before start
  --no-reminder          set isReminderOn=false
  --recurrence <pat>     none | daily | weekly | monthly | yearly
  --recurrence-end <d>   recurrence end date (YYYY-MM-DD)
  --occurrences <n>      number of occurrences (mutually exclusive with --recurrence-end)
  --day <weekday>        weekly recurrence day, e.g. monday (repeatable)
  --online-meeting       request online meeting link (Graph HTTP extension)
  --online-meeting-provider <p>  teamsForBusiness | skypeForBusiness | skypeForConsumer
  --preset <name>        custom_event_example_full | none
  --print-schema         print the Power Automate HTTP Trigger JSON Schema and exit
  --config <path>        event config file (.json/.js/.mjs/.cjs)
  --url <url>            override postUrl
  --header "K: V"        HTTP/auth header (repeatable)
  --timeout-ms <n>       per-request timeout
  --dry-run              print resolved field map + payload, do not send
  --json                 emit JSON
  -v, --verbose          verbose debug logging to stderr

test OPTIONS
  --to <addr>            recipient of the test email (required)
  --preset <name>        smtogo | generic | custom_send_email_example_simple |
                         custom_send_email_example_full
  --config <path>        config file (.json/.js/.mjs/.cjs)
  --url <url>            override postUrl
  --timeout-ms <n>       per-request timeout
  --header "K: V"        HTTP/auth header (repeatable)
  --dry-run              print the rendered test email HTML, do not send
  --json                 emit JSON
  -v, --verbose          verbose debug logging to stderr

validate OPTIONS
  --config <path>        config file to validate (required)
  --json                 emit JSON

export-interface OPTIONS
  --config <path>        config file to export the interface from (required)
  --json-schema          emit a standard JSON Schema (draft-07) of the downstream
                         payload instead of an email-poster InterfaceDef

detect-interface OPTIONS
  --input <path>         sample downstream JSON (instance or JSON Schema) to
                         infer a field map from (required)

install-skill OPTIONS
  [agent]                claude | codex | gemini | cursor | opencode | all
                         (omit to auto-detect installed agents; fallback: claude)

CONFIG PRECEDENCE
  send, test   .email-posterrc.json  <  EMAIL_POSTER_* env  <  --config <file>  <  CLI flags
  event        EMAIL_POSTER_EVENT_* env  <  --config <file>  <  CLI flags

EXAMPLES
  email-poster send --preset custom_send_email_example_simple --url https://x.com \\
    --to a@b.c --subject Hi --body "Hello" --header "Authorization: Bearer tok"
  email-poster send --preset custom_send_email_example_full --serialize semicolon --url https://x.com \\
    --to a@b.c --to b@b.c --cc c@b.c --subject Hi --body "<b>Hi</b>" --attach doc.pdf=./doc.pdf
  email-poster event --preset custom_event_example_full --url https://x.com \\
    --subject "Weekly Sync" --start 2026-12-21T14:00:00+08:00 --end 2026-12-21T15:00:00+08:00 \\
    --required a@b.c --recurrence weekly --day monday --occurrences 6
  email-poster event --print-schema
  email-poster test --to a@b.c --url https://x.com --preset smtogo
`)
}

export async function main(argv: string[]): Promise<number> {
  const p = parseArgs(argv)
  if (p.bools.has('--help') || p.bools.has('-h')) {
    printHelp()
    return 0
  }
  if (p.bools.has('--version') || p.bools.has('-V')) {
    console.log(VERSION)
    return 0
  }

  const command = p.positional[0]
  if (command === 'send') {
    const flags: SendFlags = {
      to: many(p, '--to'),
      cc: many(p, '--cc'),
      bcc: many(p, '--bcc'),
      replyTo: many(p, '--reply-to'),
      from: one(p, '--from'),
      subject: one(p, '--subject'),
      body: one(p, '--body'),
      bodyFile: one(p, '--body-file'),
      bodyStdin: p.bools.has('--body-stdin'),
      type: one(p, '--type') as 'html' | 'text' | undefined,
      attach: many(p, '--attach'),
      header: many(p, '--header'),
      tag: one(p, '--tag'),
      importance: one(p, '--importance') as EmailImportance | undefined,
      sensitivity: one(p, '--sensitivity'),
      serialize: one(p, '--serialize') as 'comma' | 'semicolon' | 'array' | undefined,
      preset: one(p, '--preset'),
      config: one(p, '--config'),
      url: one(p, '--url'),
      timeoutMs: one(p, '--timeout-ms') ? Number(one(p, '--timeout-ms')) : undefined,
      dryRun: p.bools.has('--dry-run'),
      json: p.bools.has('--json'),
      verbose: p.bools.has('-v') || p.bools.has('--verbose'),
    }
    return runSend(flags)
  }

  if (command === 'event') {
    const flags: EventFlags = {
      subject: one(p, '--subject'),
      start: one(p, '--start'),
      end: one(p, '--end'),
      timeZone: one(p, '--time-zone'),
      calendarId: one(p, '--calendar-id'),
      body: one(p, '--body'),
      bodyFile: one(p, '--body-file'),
      bodyStdin: p.bools.has('--body-stdin'),
      location: one(p, '--location'),
      required: many(p, '--required'),
      optional: many(p, '--optional'),
      resource: many(p, '--resource'),
      allDay: p.bools.has('--all-day'),
      noResponseRequested: p.bools.has('--no-response-requested'),
      showAs: one(p, '--show-as') as EventShowAs | undefined,
      importance: one(p, '--importance') as EventImportanceInput | undefined,
      sensitivity: one(p, '--sensitivity') as EventSensitivityInput | undefined,
      category: many(p, '--category'),
      reminder: one(p, '--reminder') !== undefined ? Number(one(p, '--reminder')) : undefined,
      noReminder: p.bools.has('--no-reminder'),
      recurrence: one(p, '--recurrence') as EventRecurrenceInput | undefined,
      recurrenceEnd: one(p, '--recurrence-end'),
      occurrences:
        one(p, '--occurrences') !== undefined ? Number(one(p, '--occurrences')) : undefined,
      day: many(p, '--day'),
      onlineMeeting: p.bools.has('--online-meeting'),
      onlineMeetingProvider: one(p, '--online-meeting-provider') as
        | OnlineMeetingProvider
        | undefined,
      header: many(p, '--header'),
      preset: one(p, '--preset'),
      config: one(p, '--config'),
      url: one(p, '--url'),
      timeoutMs: one(p, '--timeout-ms') ? Number(one(p, '--timeout-ms')) : undefined,
      dryRun: p.bools.has('--dry-run'),
      printSchema: p.bools.has('--print-schema'),
      json: p.bools.has('--json'),
      verbose: p.bools.has('-v') || p.bools.has('--verbose'),
    }
    return runEvent(flags)
  }

  if (command === 'test') {
    const to = one(p, '--to')
    if (!to) {
      console.error('error: test requires --to <addr>')
      return 1
    }
    let headers: Record<string, string>
    try {
      headers = parseHeaders(many(p, '--header'))
    } catch (e) {
      console.error(`error: ${e instanceof Error ? e.message : String(e)}`)
      return 1
    }
    const flags: TestFlags = {
      to,
      preset: one(p, '--preset'),
      config: one(p, '--config'),
      url: one(p, '--url'),
      timeoutMs: one(p, '--timeout-ms') ? Number(one(p, '--timeout-ms')) : undefined,
      headers,
      dryRun: p.bools.has('--dry-run'),
      json: p.bools.has('--json'),
      verbose: p.bools.has('-v') || p.bools.has('--verbose'),
    }
    return runTest(flags)
  }

  if (command === 'validate') {
    const config = one(p, '--config')
    if (!config) {
      console.error('error: validate requires --config <path>')
      return 1
    }
    return runValidate({ config, json: p.bools.has('--json') })
  }

  if (command === 'install-skill') {
    return runInstallSkill(p.positional[1] ?? one(p, '--to'))
  }

  if (command === 'export-interface') {
    const config = one(p, '--config')
    if (!config) {
      console.error('error: export-interface requires --config <path>')
      return 1
    }
    return runExportInterface({ config, jsonSchema: p.bools.has('--json-schema') })
  }

  if (command === 'detect-interface') {
    const input = one(p, '--input')
    if (!input) {
      console.error('error: detect-interface requires --input <sample.json>')
      return 1
    }
    return runDetectInterface({ input })
  }

  console.error(`error: unknown command "${command ?? ''}". Run "email-poster --help".`)
  return 1
}

/**
 * True when this module is the process entry script — NOT when imported (e.g.
 * by tests). Compares against the realpath of argv[1] as well, because npm/npx
 * invoke bins through a `node_modules/.bin/<name>` symlink while Node reports
 * `import.meta.url` as the symlink's target; a plain argv[1] comparison made
 * every npx invocation exit silently without running main().
 */
export function isMainEntry(argv1: string | undefined, moduleUrl: string): boolean {
  if (!argv1) return false
  if (pathToFileURL(argv1).href === moduleUrl) return true
  try {
    return pathToFileURL(realpathSync(argv1)).href === moduleUrl
  } catch {
    return false
  }
}

if (isMainEntry(process.argv[1], import.meta.url)) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code
  })
}
