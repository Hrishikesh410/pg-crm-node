import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Download } from 'lucide-react';
import { exportRowsToCsv } from '@/utils';
import { Button, Card } from '@/components/ui';
import { SearchBar } from '../SearchBar/SearchBar';
import { Pagination } from '../Pagination/Pagination';

export interface Column<T> {
  key: string;
  header: string;
  sortable?: boolean;
  align?: 'left' | 'right';
  sortValue?: (row: T) => string | number;
  csvValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
}

export interface DataTableProps<T> {
  data: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  searchPlaceholder?: string;
  searchFilter?: (row: T, query: string) => boolean;
  csvFilename?: string;
  pageSize?: number;
  renderMobileCard: (row: T) => React.ReactNode;
  extraToolbar?: React.ReactNode;
}

export function DataTable<T>({
  data,
  columns,
  rowKey,
  searchPlaceholder = 'Search...',
  searchFilter,
  csvFilename,
  pageSize = 10,
  renderMobileCard,
  extraToolbar,
}: DataTableProps<T>) {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q || !searchFilter) return data;
    return data.filter((r) => searchFilter(r, q));
  }, [data, search, searchFilter]);

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return filtered;
    return [...filtered].sort((a, b) => {
      const av = col.sortValue!(a);
      const bv = col.sortValue!(b);
      const cmp =
        typeof av === 'number' && typeof bv === 'number'
          ? av - bv
          : String(av ?? '').localeCompare(String(bv ?? ''));
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [filtered, sortKey, sortDir, columns]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = sorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (key: string) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const handleExport = () => {
    if (!csvFilename) return;
    const csvRows = sorted.map((r) => {
      const obj: Record<string, unknown> = {};
      columns.forEach((c) => {
        if (c.csvValue) obj[c.header] = c.csvValue(r);
      });
      return obj;
    });
    exportRowsToCsv(csvFilename, csvRows);
  };

  return (
    <div className="space-y-4">
      <Card
        padding="sm"
        className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
      >
        <div className="flex min-w-0 flex-1 flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          {searchFilter && (
            <SearchBar
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder={searchPlaceholder}
              className="w-full sm:min-w-[200px] sm:max-w-sm sm:flex-1"
            />
          )}
          {extraToolbar}
        </div>
        {csvFilename && sorted.length > 0 && (
          <Button
            variant="secondary"
            size="sm"
            onClick={handleExport}
            leftIcon={<Download className="h-4 w-4" />}
            className="w-full sm:w-auto"
          >
            Export CSV
          </Button>
        )}
      </Card>

      {/* Desktop Table */}
      <Card className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-theme-border bg-surface-muted text-xs uppercase tracking-wide text-slate-600 dark:text-slate-300">
            <tr>
              {columns.map((c) => {
                const isSortable = Boolean(c.sortable && c.sortValue);
                const ariaSort = isSortable
                  ? sortKey === c.key
                    ? sortDir === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : 'none'
                  : undefined;

                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={ariaSort}
                    className={`px-4 py-3 font-semibold ${c.align === 'right' ? 'text-right' : ''}`}
                  >
                    {isSortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(c.key)}
                        className="inline-flex items-center gap-1.5 rounded-md px-1 py-0.5 transition hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:hover:text-white"
                      >
                        <span>{c.header}</span>
                        <ArrowUpDown className="h-3.5 w-3.5 opacity-65" aria-hidden="true" />
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-theme-border">
            {pageRows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  role="status"
                  className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                >
                  No matching records found.
                </td>
              </tr>
            ) : (
              pageRows.map((row) => (
                <tr key={rowKey(row)} className="hover:bg-surface-muted/60">
                  {columns.map((c) => (
                    <td
                      key={c.key}
                      className={`px-4 py-3.5 ${c.align === 'right' ? 'text-right' : ''}`}
                    >
                      {c.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      {/* Mobile Cards */}
      <div className="space-y-3 md:hidden">
        {pageRows.length === 0 ? (
          <Card
            role="status"
            className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400"
          >
            No matching records found.
          </Card>
        ) : (
          pageRows.map((row) => <div key={rowKey(row)}>{renderMobileCard(row)}</div>)
        )}
      </div>

      <Pagination
        page={safePage}
        pageSize={pageSize}
        totalItems={sorted.length}
        onPageChange={setPage}
      />
    </div>
  );
}
