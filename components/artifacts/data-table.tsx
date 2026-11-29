import type { DataTableArtifact } from "@/lib/artifacts/types";

const alignStyles = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
};

function formatCell(value: string | number | boolean | null, format?: "text" | "number" | "boolean") {
  if (value === null) return "—";
  if (format === "boolean" || typeof value === "boolean") return value ? "Sí" : "No";
  if (format === "number" && typeof value === "number") {
    return new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(value);
  }
  return String(value);
}

export function DataTable({ artifact }: { artifact: DataTableArtifact }) {
  const { caption, columns, rows } = artifact.data;
  return (
    <section aria-labelledby={`${artifact.id}-title`} className="min-w-0 rounded-2xl border border-line bg-paper p-4 sm:p-5">
      <h3 id={`${artifact.id}-title`} className="min-w-0 break-words text-base font-bold [overflow-wrap:anywhere]">{artifact.title}</h3>
      <div className="artifact-scroll mt-4 rounded-xl border border-line" role="region" aria-label={caption} tabIndex={0}>
        <table className="w-full min-w-[640px] table-fixed border-collapse text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-canvas">
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={`min-w-0 border-b border-line px-3 py-3 font-semibold [overflow-wrap:anywhere] ${alignStyles[column.align ?? "left"]}`}
                  style={{ overflowWrap: "anywhere", minWidth: 0 }}
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-3 py-6 text-center text-muted">No hay filas para mostrar.</td>
              </tr>
            ) : (
              rows.map((row, rowIndex) => (
                <tr key={rowIndex} className="border-b border-line/70 last:border-0">
                  {columns.map((column, columnIndex) => (
                    <td
                      key={column.key}
                      className={`min-w-0 px-3 py-3 align-top [overflow-wrap:anywhere] ${alignStyles[column.align ?? "left"]} ${
                        columnIndex === 0 ? "sticky left-0 bg-paper font-medium" : ""
                      }`}
                      style={{ overflowWrap: "anywhere", minWidth: 0 }}
                    >
                      {formatCell(row[column.key], column.format)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
