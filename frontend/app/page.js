"use client";

import { useCallback, useState } from "react";
import Papa from "papaparse";
import UploadZone from "../components/UploadZone";
import PreviewTable from "../components/PreviewTable";
import ResultsView from "../components/ResultsView";
import ThemeToggle from "../components/ThemeToggle";

// Trailing slashes are stripped so a value like "https://api.example.com/"
// can't produce a broken "//api/import" request path.
const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(/\/+$/, "");

// idle → preview → processing → results (or error)
export default function Home() {
  const [phase, setPhase] = useState("idle");
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState({ headers: [], rows: [] });
  const [results, setResults] = useState(null);
  const [error, setError] = useState("");

  const handleFile = useCallback((selected) => {
    setError("");
    if (!selected.name.toLowerCase().endsWith(".csv")) {
      setError("Please choose a .csv file.");
      return;
    }
    Papa.parse(selected, {
      skipEmptyLines: true,
      complete: ({ data }) => {
        if (!data.length) {
          setError("That CSV appears to be empty.");
          return;
        }
        setFile(selected);
        setPreview({ headers: data[0], rows: data.slice(1) });
        setPhase("preview");
      },
      error: (err) => setError(`Could not parse the CSV: ${err.message}`),
    });
  }, []);

  const startImport = useCallback(async () => {
    setPhase("processing");
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`${API_URL}/api/import`, { method: "POST", body: form });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `Import failed (HTTP ${res.status})`);
      setResults(body);
      setPhase("results");
    } catch (err) {
      setError(err.message);
      setPhase("preview");
    }
  }, [file]);

  const reset = useCallback(() => {
    setPhase("idle");
    setFile(null);
    setPreview({ headers: [], rows: [] });
    setResults(null);
    setError("");
  }, []);

  return (
    <main className="container">
      <header className="header">
        <div>
          <h1>GrowEasy AI CSV Importer</h1>
          <p className="subtitle">
            Upload leads from any source — Facebook, Google Ads, real-estate portals.
            AI maps the columns to your CRM fields.
          </p>
        </div>
        <ThemeToggle />
      </header>

      {error && <div className="alert">{error}</div>}

      {phase === "idle" && <UploadZone onFile={handleFile} />}

      {phase === "preview" && (
        <section>
          <div className="preview-bar">
            <div>
              <strong>{file.name}</strong>
              <span className="muted"> — {preview.rows.length} rows, {preview.headers.length} columns</span>
            </div>
            <div className="actions">
              <button className="btn secondary" onClick={reset}>Cancel</button>
              <button className="btn primary" onClick={startImport}>
                Confirm &amp; Import
              </button>
            </div>
          </div>
          <PreviewTable headers={preview.headers} rows={preview.rows} />
        </section>
      )}

      {phase === "processing" && (
        <section className="processing">
          <div className="spinner" aria-hidden="true" />
          <h2>Extracting CRM fields with AI…</h2>
          <p className="muted">
            Processing {preview.rows.length} rows in batches. This usually takes a few
            seconds per batch — please keep this tab open.
          </p>
        </section>
      )}

      {phase === "results" && <ResultsView results={results} onReset={reset} />}
    </main>
  );
}
