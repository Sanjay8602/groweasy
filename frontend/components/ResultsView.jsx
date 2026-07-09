"use client";

import { useState } from "react";

const CRM_COLUMNS = [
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

export default function ResultsView({ results, onReset }) {
  const [tab, setTab] = useState("imported");

  return (
    <section>
      <div className="stats">
        <Stat label="Total rows" value={results.total} />
        <Stat label="Imported" value={results.imported} tone="good" />
        <Stat label="Skipped" value={results.skipped} tone={results.skipped ? "warn" : ""} />
      </div>

      <div className="tabs">
        <button
          className={`tab ${tab === "imported" ? "active" : ""}`}
          onClick={() => setTab("imported")}
        >
          Imported ({results.imported})
        </button>
        <button
          className={`tab ${tab === "skipped" ? "active" : ""}`}
          onClick={() => setTab("skipped")}
        >
          Skipped ({results.skipped})
        </button>
        <div className="tab-spacer" />
        <button className="btn secondary" onClick={() => downloadJson(results)}>
          Download JSON
        </button>
        <button className="btn primary" onClick={onReset}>
          Import another file
        </button>
      </div>

      {tab === "imported" && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th className="row-num">Row</th>
                {CRM_COLUMNS.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {results.records.map((rec) => (
                <tr key={rec.row_index}>
                  <td className="row-num">{rec.row_index + 1}</td>
                  {CRM_COLUMNS.map((c) => (
                    <td key={c} title={rec[c]}>
                      {c === "crm_status" && rec[c] ? (
                        <span className={`badge ${rec[c].toLowerCase()}`}>{rec[c]}</span>
                      ) : (
                        rec[c]
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "skipped" &&
        (results.skippedRecords.length === 0 ? (
          <p className="muted">No rows were skipped. 🎉</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className="row-num">Row</th>
                  <th>Reason</th>
                  <th>Original data</th>
                </tr>
              </thead>
              <tbody>
                {results.skippedRecords.map((s) => (
                  <tr key={s.row_index}>
                    <td className="row-num">{s.row_index + 1}</td>
                    <td>{s.reason}</td>
                    <td className="mono small" title={JSON.stringify(s.original)}>
                      {JSON.stringify(s.original)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {results.failedBatches?.length > 0 && (
        <div className="alert">
          {results.failedBatches.length} batch(es) failed after retries — the affected rows
          are listed under Skipped.
        </div>
      )}
    </section>
  );
}

function Stat({ label, value, tone = "" }) {
  return (
    <div className={`stat ${tone}`}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

function downloadJson(results) {
  const blob = new Blob([JSON.stringify(results.records, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "imported-records.json";
  a.click();
  URL.revokeObjectURL(url);
}
