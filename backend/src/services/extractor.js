import { GoogleGenAI } from "@google/genai";
import { SYSTEM_PROMPT, OUTPUT_SCHEMA, buildUserMessage } from "./prompt.js";
import { postProcessRecord } from "../utils/postProcess.js";

// gemini-2.5-flash runs on Google AI Studio's free tier (no card needed).
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const BATCH_SIZE = Number(process.env.BATCH_SIZE || 20);
const CONCURRENCY = Number(process.env.BATCH_CONCURRENCY || 3);
const BATCH_RETRIES = 2;

// Lazy so the server can boot (and /api/health respond) without a key;
// a missing key surfaces as a clear error on the first import instead.
let client;
function getClient() {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not set. Get a free key at https://aistudio.google.com and add it to backend/.env"
    );
  }
  if (!client) client = new GoogleGenAI({ apiKey });
  return client;
}

/**
 * Extract CRM records from parsed CSV rows.
 * Rows are chunked into batches; each batch is one structured-output LLM
 * call. Batches run with limited concurrency, and each is retried (with
 * backoff on rate limits — free-tier friendly). Post-processing enforces
 * the deterministic business rules (enum values, skip rule, date validity,
 * single-line values) so a misbehaving model output can never violate them.
 */
export async function extractRecords({ headers, rows, filename }) {
  const indexed = rows.map((row, i) => ({ ...row, __index: i }));
  const batches = chunk(indexed, BATCH_SIZE);

  const results = await runPool(batches, CONCURRENCY, (batch, b) =>
    extractBatchWithRetry({ filename, headers, batch, batchNumber: b + 1 })
  );

  const imported = [];
  const skipped = [];
  const failed = [];

  for (const result of results) {
    if (result.error) {
      failed.push(result.error);
      // Rows from a failed batch are reported as skipped so counts add up.
      for (const row of result.rows) {
        skipped.push({
          row_index: row.__index,
          reason: "AI extraction failed for this batch",
          original: stripIndex(row),
        });
      }
      continue;
    }
    for (const item of result.records) {
      const processed = postProcessRecord(item.record, item.original);
      if (processed.skipped) {
        skipped.push({
          row_index: item.record.row_index,
          reason: processed.reason,
          original: stripIndex(item.original),
        });
      } else {
        imported.push(processed.record);
      }
    }
  }

  imported.sort((a, b) => a.row_index - b.row_index);
  skipped.sort((a, b) => a.row_index - b.row_index);
  return { imported, skipped, failed };
}

async function extractBatchWithRetry({ filename, headers, batch, batchNumber }) {
  let lastError;
  for (let attempt = 0; attempt <= BATCH_RETRIES; attempt++) {
    try {
      const records = await extractBatch({ filename, headers, batch });
      return { records, rows: batch };
    } catch (err) {
      lastError = err;
      const rateLimited = err.status === 429;
      console.error(`[batch ${batchNumber}] attempt ${attempt + 1} failed: ${err.message}`);
      if (attempt < BATCH_RETRIES) {
        // Free-tier RPM limits recover within a minute; other errors get a short pause.
        await sleep(rateLimited ? 25000 : 2000 * (attempt + 1));
      }
    }
  }
  return {
    error: { batch: batchNumber, rows: batch.length, message: lastError.message },
    rows: batch,
  };
}

async function extractBatch({ filename, headers, batch }) {
  const response = await getClient().models.generateContent({
    model: MODEL,
    contents: buildUserMessage({ filename, headers, batch }),
    config: {
      systemInstruction: SYSTEM_PROMPT,
      responseMimeType: "application/json",
      responseSchema: OUTPUT_SCHEMA,
      maxOutputTokens: 16384,
      temperature: 0,
      // 2.5-series models "think" by default, which burns free-tier tokens
      // and latency; extraction doesn't need it.
      ...(MODEL.includes("2.5") ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
    },
  });

  const finishReason = response.candidates?.[0]?.finishReason;
  if (finishReason === "MAX_TOKENS") {
    throw new Error("Model output truncated (max tokens) — reduce BATCH_SIZE");
  }

  const text = response.text;
  if (!text) {
    throw new Error(`Model returned no content (finishReason: ${finishReason || "unknown"})`);
  }

  const parsed = JSON.parse(text);
  const byIndex = new Map(batch.map((row) => [row.__index, row]));

  return (parsed.records || [])
    .filter((rec) => byIndex.has(rec.row_index))
    .map((rec) => ({ record: rec, original: byIndex.get(rec.row_index) }));
}

/** Run `worker` over `items` with at most `limit` in flight. */
async function runPool(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  async function lane() {
    while (next < items.length) {
      const i = next++;
      results[i] = await worker(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
  return results;
}

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function stripIndex(row) {
  const { __index, ...rest } = row;
  return rest;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
