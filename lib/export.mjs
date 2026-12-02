export function csvCell(value) {
  const text = String(value ?? "");
  return (
    '"' +
    (/^[\s]*[=+\-@]/.test(text) ? "'" + text : text).replaceAll('"', '""') +
    '"'
  );
}
export function resultsCsv(results) {
  return [
    [
      "Date",
      "Channel",
      "Concern score",
      "Assessment",
      "Claimed brands",
      "Message",
    ],
    ...results.map((r) => [
      r.createdAt,
      r.channel,
      r.score,
      r.level,
      r.claims.join("; "),
      r.text,
    ]),
  ]
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n");
}
export function downloadFile(name, content, type = "application/json") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
