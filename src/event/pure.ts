/**
 * Browser-safe, node-free calendar-event helpers (schemas, presets, payload
 * builder, validation, and JSON Schema export). Re-exported by `email-poster/pure`.
 *
 * @license Apache-2.0
 */
export {
  EventPosterConfigSchema,
  EventFieldMapSchema,
  EVENT_PRESETS,
  EVENT_PRESET_ALIASES,
  resolveEventFieldMap,
  type EventPosterConfig,
  type EventPosterConfigInput,
  type EventFieldMap,
  type EventPresetName,
} from './config'
export {
  CreateEventInputSchema,
  EventRecurrenceSchema,
  EventDayOfWeekSchema,
  EventShowAsSchema,
  EventImportanceSchema,
  EventSensitivitySchema,
  OnlineMeetingProviderSchema,
  normalizeAttendees,
  normalizeDaysOfWeek,
  type CreateEventInput,
  type ParsedCreateEvent,
  type EventRecurrence,
  type EventRecurrenceInput,
  type EventDayOfWeek,
  type EventDayOfWeekInput,
  type EventShowAs,
  type EventImportance,
  type EventImportanceInput,
  type EventSensitivity,
  type EventSensitivityInput,
  type OnlineMeetingProvider,
} from './input'
export { validateEventInput } from './validate'
export { buildEventPayload } from './payload'
export {
  EVENT_INTERFACE_DEF_VERSION,
  EventInterfaceDefSchema,
  exportEventInterface,
  importEventInterface,
  exportEventPayloadSchema,
  type EventInterfaceDef,
  type EventInterfaceDefInput,
  type ImportedEventInterface,
} from './interface'
