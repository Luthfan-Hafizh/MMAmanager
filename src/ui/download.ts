// Handing the player a file: built in the page, saved by the browser.

/** Save text as a file. CSV gets a byte-order mark so spreadsheets read accented names right. */
export function downloadText(name: string, text: string, type = "text/csv"): void {
  const body = type === "text/csv" ? `\uFEFF${text}` : text;
  const blob = new Blob([body], { type: `${type};charset=utf-8` });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
