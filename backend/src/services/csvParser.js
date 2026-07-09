import { parse } from "csv-parse/sync";

/**
 * Parse a CSV string into { headers, rows } without assuming any fixed
 * column layout. Handles quoted fields, embedded newlines, BOMs, ragged
 * rows, and files with no header row at all (detected heuristically —
 * the AI maps columns by content, so generic names are fine).
 */
export function parseCsv(text) {
  const raw = parse(text, {
    bom: true,
    skip_empty_lines: true,
    relax_column_count: true,
    relax_quotes: true,
    trim: true,
  });

  if (raw.length === 0) return { headers: [], rows: [] };

  const hasHeader = looksLikeHeaderRow(raw[0]);
  const headers = hasHeader
    ? normalizeHeaders(raw[0])
    : raw[0].map((_, i) => `column_${i + 1}`);
  const dataRows = hasHeader ? raw.slice(1) : raw;

  const rows = dataRows.map((cells) => {
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = cells[i] !== undefined ? String(cells[i]) : "";
    });
    // Preserve overflow cells from ragged rows so no data is lost.
    for (let i = headers.length; i < cells.length; i++) {
      obj[`extra_${i + 1}`] = String(cells[i]);
    }
    return obj;
  });

  return { headers, rows };
}

/**
 * Heuristic: a header row is short labels — it should not contain emails,
 * phone numbers, or dates. Data-looking cells mean the file is headerless.
 */
function looksLikeHeaderRow(cells) {
  const dataLike = cells.filter((c) => {
    const v = String(c ?? "").trim();
    if (!v) return false;
    if (/@.+\./.test(v)) return true; // email
    if (/^\+?\d[\d\s\-()]{6,}$/.test(v)) return true; // phone
    if (/\d{4}-\d{2}-\d{2}/.test(v) || /\d{1,2}\/\d{1,2}\/\d{2,4}/.test(v)) return true; // date
    return false;
  });
  return dataLike.length === 0;
}

/**
 * Some exports have blank or duplicate header cells (e.g. trailing commas).
 * Give every column a usable, unique key.
 */
function normalizeHeaders(headerRow) {
  const seen = new Map();
  return headerRow.map((h, i) => {
    let name = String(h ?? "").trim() || `column_${i + 1}`;
    const count = seen.get(name) || 0;
    seen.set(name, count + 1);
    if (count > 0) name = `${name}_${count + 1}`;
    return name;
  });
}
