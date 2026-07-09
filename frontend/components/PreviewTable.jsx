"use client";

/**
 * Scrollable preview with a sticky header row and sticky first column.
 * Renders at most 500 rows to keep the DOM light on big files.
 */
const MAX_PREVIEW_ROWS = 500;

export default function PreviewTable({ headers, rows }) {
  const shown = rows.slice(0, MAX_PREVIEW_ROWS);

  return (
    <div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th className="row-num">#</th>
              {headers.map((h, i) => (
                <th key={i}>{h || `column_${i + 1}`}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row, r) => (
              <tr key={r}>
                <td className="row-num">{r + 1}</td>
                {headers.map((_, c) => (
                  <td key={c} title={row[c]}>{row[c]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > MAX_PREVIEW_ROWS && (
        <p className="muted small">
          Showing first {MAX_PREVIEW_ROWS} of {rows.length} rows — all rows will be imported.
        </p>
      )}
    </div>
  );
}
