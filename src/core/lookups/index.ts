export {
  ALLOWED_LOOKUP_FIELDS,
  allLookups,
  clearLookups,
  defineLookup,
  getLookup,
  runLookup,
  LookupDefinitionError,
  type LookupDefinition,
  type LookupField,
  type LookupResult,
} from "./lookups";

// Los lookups de la etapa 0 se registran acá a medida que existen sus tablas:
// roles (P14), locations y holidays (P13), staff-members (P14).
