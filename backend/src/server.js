import "dotenv/config";
import express from "express";
import cors from "cors";
import importRouter from "./routes/import.js";

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors({ origin: process.env.CORS_ORIGIN || "*" }));
app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "groweasy-csv-importer" });
});

app.use("/api/import", importRouter);

// Central error handler — multer and route errors land here.
app.use((err, _req, res, _next) => {
  console.error("[error]", err.message);
  const status = err.status || (err.code === "LIMIT_FILE_SIZE" ? 413 : 500);
  res.status(status).json({ error: err.message || "Internal server error" });
});

app.listen(PORT, () => {
  console.log(`GrowEasy CSV Importer API listening on http://localhost:${PORT}`);
});
