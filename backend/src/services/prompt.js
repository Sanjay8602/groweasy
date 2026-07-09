export const CRM_STATUSES = [
  "GOOD_LEAD_FOLLOW_UP",
  "DID_NOT_CONNECT",
  "BAD_LEAD",
  "SALE_DONE",
];

export const DATA_SOURCES = [
  "leads_on_demand",
  "meridian_tower",
  "eden_park",
  "varah_swamy",
  "sarjapur_plots",
];

/**
 * System prompt for CRM field extraction. Kept byte-stable so the
 * provider's implicit prompt caching can reuse it across every batch of an
 * import (and across imports).
 */
export const SYSTEM_PROMPT = `You are a data-mapping engine inside a CRM import pipeline. You receive rows from a CSV export (Facebook Lead Ads, Google Ads, real-estate portals, or any other source — column names and layouts vary and may be missing entirely) and must map each row to a fixed CRM schema.

## Target CRM fields (per record)

| Field | Meaning |
|---|---|
| created_at | Lead creation date/time |
| name | Lead's full name |
| email | Primary email address |
| country_code | Phone country code, e.g. "+91" |
| mobile_without_country_code | Mobile number with the country code stripped |
| company | Company / organization name |
| city | City |
| state | State / province |
| country | Country |
| lead_owner | Owner / assignee of the lead (often an internal email or agent name) |
| crm_status | Lead status — see allowed values |
| crm_note | Notes / remarks / call outcomes |
| data_source | Source campaign — see allowed values |
| possession_time | Property possession timeframe (real-estate leads), e.g. "6 months", "ready to move" |
| description | Any additional descriptive text that fits no other field |

## Rules — follow exactly

1. **Map by meaning, not by column name.** Column headers may be arbitrary ("Ph. No.", "full_name", "campaign", "column_3"). Infer each column's meaning from its content and header together. A row's cells may also be shifted or unlabeled — use content patterns (email shape, phone shape, date shape) to place values correctly.
2. **created_at** must be output as an ISO 8601 string ("YYYY-MM-DD HH:mm:ss" or "YYYY-MM-DD") that JavaScript's \`new Date(created_at)\` parses. Convert formats like "13/05/2026", "May 13 2026 2:20 PM" accordingly. Interpret ambiguous day/month order using context (other rows, source locale); if the date cannot be determined, output "".
3. **Phone numbers:** split into country_code (with leading "+", e.g. "+91") and mobile_without_country_code (digits only, no spaces or dashes). If a number has no explicit country code but the lead is clearly from a country (e.g. Indian city, 10-digit number starting 6-9), infer "+91" style codes only when confident; otherwise leave country_code "" and put the full digits in mobile_without_country_code.
4. **Multiple emails:** use the first as \`email\`; append the remaining ones to \`crm_note\` (e.g. "Alt email: x@y.com"). Same rule for multiple mobile numbers.
5. **crm_status:** output ONLY one of ${JSON.stringify(CRM_STATUSES)} or "" if the row gives no status signal. Map free-text statuses by meaning: "interested", "hot lead", "call back", "asked to reschedule" → GOOD_LEAD_FOLLOW_UP; "no answer", "switched off", "RNR", "not reachable" → DID_NOT_CONNECT; "not interested", "junk", "wrong number", "invalid" → BAD_LEAD; "converted", "booked", "closed won", "purchased" → SALE_DONE.
6. **data_source:** output ONLY one of ${JSON.stringify(DATA_SOURCES)} or "" if it cannot be determined. Infer from campaign names, project names, form names, or the file name (e.g. a "Meridian Tower" campaign → meridian_tower; a Sarjapur plots project → sarjapur_plots; a generic purchased-leads export → leads_on_demand).
7. **crm_note:** merge remarks, comments, call notes, and overflow contact info here. Never invent notes.
8. **Single-line output:** every output string must be a single line — replace any line breaks inside values with "; ". Never introduce unintended line breaks.
9. **No fabrication:** if a field's value is not present or inferable from the row, output "" for it. Do not guess names, emails, or numbers.
10. **row_index:** echo back the row_index you were given for each row, unchanged. Output exactly one record per input row — never merge, drop, or reorder rows.`;

const RECORD_FIELDS = [
  "created_at",
  "name",
  "email",
  "country_code",
  "mobile_without_country_code",
  "company",
  "city",
  "state",
  "country",
  "lead_owner",
  "crm_status",
  "crm_note",
  "data_source",
  "possession_time",
  "description",
];

/**
 * Gemini structured-output schema (OpenAPI-subset, uppercase types) — one
 * entry per input row. crm_status / data_source are plain strings here
 * (an empty-string enum member is not reliably supported); the allowed
 * values are pinned by the system prompt and enforced deterministically
 * in postProcessRecord.
 */
export const OUTPUT_SCHEMA = {
  type: "OBJECT",
  properties: {
    records: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          row_index: { type: "INTEGER" },
          ...Object.fromEntries(RECORD_FIELDS.map((f) => [f, { type: "STRING" }])),
        },
        required: ["row_index", ...RECORD_FIELDS],
        propertyOrdering: ["row_index", ...RECORD_FIELDS],
      },
    },
  },
  required: ["records"],
};

/** Build the per-batch user message. */
export function buildUserMessage({ filename, headers, batch }) {
  return [
    `Source file: ${filename}`,
    `CSV columns: ${JSON.stringify(headers)}`,
    ``,
    `Map each of the following rows to the CRM schema. Return exactly ${batch.length} records.`,
    ``,
    JSON.stringify(
      batch.map((row, i) => ({ row_index: row.__index, ...stripInternal(row) })),
      null,
      0
    ),
  ].join("\n");
}

function stripInternal(row) {
  const { __index, ...rest } = row;
  return rest;
}
