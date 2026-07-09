import { Router } from "express";
import multer from "multer";
import { parseCsv } from "../services/csvParser.js";
import { extractRecords } from "../services/extractor.js";

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter: (_req, file, cb) => {
    const ok =
      file.mimetype === "text/csv" ||
      file.mimetype === "application/vnd.ms-excel" ||
      file.originalname.toLowerCase().endsWith(".csv");
    cb(ok ? null : Object.assign(new Error("Only .csv files are accepted"), { status: 400 }), ok);
  },
});

/**
 * POST /api/import
 * multipart/form-data with a `file` field containing the CSV.
 * Parses the CSV (no assumptions about column names), sends records to the
 * LLM in batches, and returns structured CRM records + skipped rows.
 */
router.post("/", upload.single("file"), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded. Send the CSV in a `file` field." });
    }

    const { headers, rows } = parseCsv(req.file.buffer.toString("utf-8"));
    if (rows.length === 0) {
      return res.status(400).json({ error: "The CSV contains no data rows." });
    }
    if (rows.length > 2000) {
      return res.status(413).json({ error: "CSV too large: maximum 2000 rows per import." });
    }

    const result = await extractRecords({
      headers,
      rows,
      filename: req.file.originalname,
    });

    res.json({
      filename: req.file.originalname,
      total: rows.length,
      imported: result.imported.length,
      skipped: result.skipped.length,
      failed: result.failed.length,
      records: result.imported,
      skippedRecords: result.skipped,
      failedBatches: result.failed,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
