export function csvCell(value: string): string {
  const protectedValue = /^[\t\r ]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${protectedValue.replaceAll('"', '""')}"`;
}

export function csvRow(values: readonly unknown[]): string {
  return values.map((value) => csvCell(value == null ? "" : String(value))).join(",");
}
