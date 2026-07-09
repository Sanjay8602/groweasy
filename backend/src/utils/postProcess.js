import { CRM_STATUSES, DATA_SOURCES } from "../services/prompt.js";

const FIELDS = [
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
 * Deterministic guard rails applied after AI extraction. The model is
 * instructed to follow these rules, but the pipeline must never depend on
 * it doing so:
 *  - skip records with neither email nor mobile
 *  - crm_status / data_source restricted to their allowed values
 *  - created_at must be parseable by `new Date()`
 *  - all values collapsed to a single line (CSV row integrity)
 */
export function postProcessRecord(aiRecord, original) {
  const record = { row_index: aiRecord.row_index };

  for (const field of FIELDS) {
    record[field] = singleLine(String(aiRecord[field] ?? "").trim());
  }

  // Skip rule: neither email nor mobile → record is unusable in the CRM.
  if (!record.email && !record.mobile_without_country_code) {
    return { skipped: true, reason: "No email and no mobile number", original };
  }

  // Enum enforcement — anything outside the allowed set becomes "".
  if (!CRM_STATUSES.includes(record.crm_status)) record.crm_status = "";
  if (!DATA_SOURCES.includes(record.data_source)) record.data_source = "";

  // created_at must be convertible via `new Date(created_at)`.
  if (record.created_at && Number.isNaN(new Date(record.created_at).getTime())) {
    record.crm_note = appendNote(record.crm_note, `Unparseable date: ${record.created_at}`);
    record.created_at = "";
  }

  // Normalize phone parts: digits-only mobile, "+"-prefixed country code.
  record.mobile_without_country_code = record.mobile_without_country_code.replace(/[^\d]/g, "");
  if (record.country_code && !record.country_code.startsWith("+")) {
    record.country_code = `+${record.country_code.replace(/[^\d]/g, "")}`;
  }

  // Re-check the skip rule after normalization stripped non-digits.
  if (!record.email && !record.mobile_without_country_code) {
    return { skipped: true, reason: "No email and no mobile number", original };
  }

  return { skipped: false, record };
}

export function singleLine(value) {
  return value.replace(/\s*[\r\n]+\s*/g, "; ").trim();
}

export function appendNote(note, addition) {
  return note ? `${note}; ${addition}` : addition;
}
