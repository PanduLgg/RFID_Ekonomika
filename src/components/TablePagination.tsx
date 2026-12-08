import React from 'react';
import { 
  ChevronLeft, 
  ChevronRight, 
  ChevronsLeft, 
  ChevronsRight 
} from 'lucide-react';

export interface TablePaginationProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (newPage: number) => void;
  onPageSizeChange?: (newPageSize: number) => void;
  pageSizeOptions?: number[];
  itemName?: string;
  className?: string;
}

export const TablePagination: React.FC<TablePaginationProps> = ({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 25, 50, 100],
  itemName = 'data',
  className = ''
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);

  const startItem = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endItem = Math.min(safePage * pageSize, totalItems);

  // Generate visible page numbers with ellipsis windowing
  const getVisiblePages = () => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    const pages: (number | string)[] = [];
    if (safePage <= 4) {
      pages.push(1, 2, 3, 4, 5, '...', totalPages);
    } else if (safePage >= totalPages - 3) {
      pages.push(1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
    } else {
      pages.push(1, '...', safePage - 1, safePage, safePage + 1, '...', totalPages);
    }
    return pages;
  };

  const visiblePages = getVisiblePages();

  return (
    <div 
      className={`table-pagination-container flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 bg-[#18181b] border-t border-zinc-800 text-xs text-zinc-400 ${className}`}
    >
      {/* LEFT: Info & Page Size Selector */}
      <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto justify-between sm:justify-start">
        <span className="table-pagination-summary font-medium whitespace-nowrap">
          Menampilkan{' '}
          <strong className="table-pagination-number text-white font-mono tabular-nums">{startItem}</strong>
          {' – '}
          <strong className="table-pagination-number text-white font-mono tabular-nums">{endItem}</strong>
          {' dari '}
          <strong className="table-pagination-number text-white font-mono tabular-nums">{totalItems}</strong>
          {' '}{itemName}
        </span>

        {onPageSizeChange && (
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="table-pagination-label text-[11px] text-zinc-500">Baris:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                const newSize = Number(e.target.value);
                onPageSizeChange(newSize);
                onPageChange(1); // Reset to page 1 on page size change
              }}
              className="table-pagination-select bg-[#121214] border border-zinc-700 rounded-lg px-2 py-1 text-xs text-zinc-200 font-mono font-bold focus:outline-none focus:border-zinc-500 transition-colors cursor-pointer"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt} / hal
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* RIGHT: Page Navigation Buttons */}
      <div className="flex items-center gap-1 shrink-0 w-full sm:w-auto justify-center sm:justify-end">
        {/* First Page */}
        <button
          type="button"
          onClick={() => onPageChange(1)}
          disabled={safePage === 1}
          className="table-pagination-nav-btn p-1.5 rounded-lg border border-zinc-800 bg-zinc-800/60 text-zinc-300 hover:bg-zinc-700 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer"
          title="Halaman Pertama"
        >
          <ChevronsLeft className="w-4 h-4" />
        </button>

        {/* Previous Page */}
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
          disabled={safePage === 1}
          className="table-pagination-nav-btn p-1.5 rounded-lg border border-zinc-800 bg-zinc-800/60 text-zinc-300 hover:bg-zinc-700 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer"
          title="Halaman Sebelumnya"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        {/* Page Numbers */}
        <div className="flex items-center gap-1 mx-1">
          {visiblePages.map((page, index) => {
            if (page === '...') {
              return (
                <span 
                  key={`ellipsis-${index}`} 
                  className="table-pagination-ellipsis px-1.5 py-1 text-zinc-500 font-mono text-xs select-none"
                >
                  ...
                </span>
              );
            }

            const pageNum = Number(page);
            const isActive = pageNum === safePage;

            return (
              <button
                key={pageNum}
                type="button"
                onClick={() => onPageChange(pageNum)}
                className={`table-pagination-page-btn min-w-[28px] h-7 px-1.5 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer flex items-center justify-center ${
                  isActive
                    ? 'table-pagination-page-active bg-zinc-700 text-white shadow-xs border border-zinc-600'
                    : 'table-pagination-page-inactive bg-zinc-900/70 border border-zinc-800/80 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
                }`}
              >
                {pageNum}
              </button>
            );
          })}
        </div>

        {/* Next Page */}
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
          disabled={safePage === totalPages}
          className="table-pagination-nav-btn p-1.5 rounded-lg border border-zinc-800 bg-zinc-800/60 text-zinc-300 hover:bg-zinc-700 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer"
          title="Halaman Berikutnya"
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        {/* Last Page */}
        <button
          type="button"
          onClick={() => onPageChange(totalPages)}
          disabled={safePage === totalPages}
          className="table-pagination-nav-btn p-1.5 rounded-lg border border-zinc-800 bg-zinc-800/60 text-zinc-300 hover:bg-zinc-700 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer"
          title="Halaman Terakhir"
        >
          <ChevronsRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
