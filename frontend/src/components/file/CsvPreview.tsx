import Papa from "papaparse";

const rowLimit = 100;
const columnLimit = 50;

function CsvPreview({ text }: { text: string }) {
  const { data: rows, errors, meta } = Papa.parse<string[]>(text, {
    header: false,
    skipEmptyLines: true,
    preview: rowLimit,
  });

  if (rows.length === 0) return <p>This file is empty.</p>;
  if (errors.some((error) => error.type === "Quotes")) {
    return <p role="alert">Could not preview this CSV because it contains invalid quotes.</p>;
  }

  const truncated = meta.truncated || rows.some((row) => row.length > columnLimit);

  return (
    <div className="min-w-0 space-y-2">
      {truncated && (
        <p className="text-muted-foreground">
          Preview shows up to {rowLimit} rows and {columnLimit} columns.
        </p>
      )}
      <div className="max-h-[65vh] overflow-auto">
        <table className="w-full text-sm">
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.slice(0, columnLimit).map((cell, columnIndex) => (
                  <td key={columnIndex} className="border px-3 py-1 whitespace-pre-wrap">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default CsvPreview;
