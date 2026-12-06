import { format } from "date-fns";

export interface ExportData {
  data: unknown[];
  filename?: string;
  headers?: Record<string, string>;
}

export const exportToCSV = ({ data, filename = 'export', headers = {} }: ExportData): void => {
  if (!data || data.length === 0) return;

  const toRecord = (value: unknown): Record<string, unknown> =>
    value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const csvHeaders = Object.keys(headers).length > 0 ? headers : Object.keys(toRecord(data[0]));
  const csvContent = [
    Object.values(csvHeaders).join(','),
    ...data.map(value => {
      const row = toRecord(value);
      return (
      Object.keys(csvHeaders).map(key => {
        const value = row[key];
        // Escape commas and quotes in CSV
        if (typeof value === 'string' && (value.includes(',') || value.includes('"'))) {
          return `"${value.replace(/"/g, '""')}"`;
        }
        return value ?? '';
      }).join(',')
      );
    })
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${filename}_${format(new Date(), 'yyyy-MM-dd_HH-mm-ss')}.csv`;
  link.click();
};

export const exportToJSON = ({ data, filename = 'export' }: ExportData): void => {
  if (!data || data.length === 0) return;

  const jsonContent = JSON.stringify(data, null, 2);
  const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${filename}_${format(new Date(), 'yyyy-MM-dd_HH-mm-ss')}.json`;
  link.click();
};

export const exportToPDF = async ({ data, filename = 'export', headers = {} }: ExportData): Promise<void> => {
  // This would require a PDF library like jsPDF
  // For now, we'll export as CSV as fallback
  console.warn('PDF export not implemented yet, falling back to CSV');
  exportToCSV({ data, filename, headers });
};

export const exportChartData = (chartData: unknown[], chartType: string, filename?: string): void => {
  const headers: Record<string, string> = {};

  if (chartData.length > 0) {
    const firstRow =
      chartData[0] && typeof chartData[0] === 'object'
        ? chartData[0] as Record<string, unknown>
        : {};
    Object.keys(firstRow).forEach(key => {
      headers[key] = key.charAt(0).toUpperCase() + key.slice(1).replace(/([A-Z])/g, ' $1');
    });
  }

  exportToCSV({
    data: chartData,
    filename: filename || `${chartType}_data`,
    headers
  });
};
