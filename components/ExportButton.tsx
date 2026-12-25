import { Download, FileSpreadsheet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

interface ExportButtonProps {
  data: any[];
  filename: string;
  headers: string[];
  columns?: { key: string; header: string }[];
  className?: string; // Added for flexible positioning
}

export const ExportButton = ({ data, filename, headers, columns, className }: ExportButtonProps) => {
  const exportToCSV = () => {
    if (data.length === 0) {
      toast.error('No data found to export');
      return;
    }

    try {
      const selectedColumns = columns || headers.map(header => ({ header, key: header.toLowerCase().replace(/[- ]/g, '') }));
      const csvCell = (value: unknown) => {
        let text = String(value ?? '');
        // Prevent spreadsheet applications from interpreting imported text as a formula.
        if (/^[\s]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
        return `"${text.replace(/"/g, '""')}"`;
      };
      const csvContent = [
        selectedColumns.map(column => csvCell(column.header)).join(','),
        ...data.map(row => selectedColumns.map(column => csvCell(row[column.key])).join(',')),
      ].join('\n');

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `${filename}_${new Date().toISOString().split('T')[0]}.csv`;
      link.click();
      URL.revokeObjectURL(link.href);
      
      toast.success('Report downloaded successfully');
    } catch (error) {
      toast.error('Failed to generate export');
    }
  };

  return (
    <Button 
      variant="ghost" 
      onClick={exportToCSV} 
      className={cn(
        "h-10 px-4 gap-2 text-muted-foreground hover:text-foreground hover:bg-muted/50 border border-transparent hover:border-border transition-all duration-200 rounded-xl",
        className
      )}
    >
      <FileSpreadsheet size={18} className="text-emerald-600/70" />
      <span className="hidden sm:inline font-medium">Export Excel</span>
      <span className="sm:hidden font-medium text-xs">Export</span>
    </Button>
  );
};