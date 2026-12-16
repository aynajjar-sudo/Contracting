/**
 * Utility to export datasets to clean, Microsoft Excel-ready spreadsheet files
 * with proper UTF-8 BOM encoding for complete international character and formatting support.
 */

export function exportToExcelFile(
  filename: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][]
): void {
  // Format each cell with proper quotes and escaping
  const csvRows = [
    headers.map((h) => `"${String(h ?? '').replace(/"/g, '""')}"`).join(','),
    ...rows.map((row) =>
      row.map((val) => `"${String(val ?? '').replace(/"/g, '""')}"`).join(',')
    )
  ];

  // UTF-8 BOM (\uFEFF) ensures Microsoft Excel automatically detects UTF-8
  // preserving Arabic, Turkish, European accents, and symbols.
  const content = '\uFEFF' + csvRows.join('\r\n');
  const blob = new Blob([content], {
    type: 'text/csv;charset=utf-8;'
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);

  const cleanFilename = filename.toLowerCase().endsWith('.csv') || filename.toLowerCase().endsWith('.xlsx')
    ? filename
    : `${filename}.csv`;

  link.setAttribute('download', cleanFilename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
