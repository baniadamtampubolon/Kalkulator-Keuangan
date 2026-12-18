export type PrintSplitDocKey =
  | "nominatif"
  | "lampiranSppd"
  | "skTim"
  | "nominatifPengadaan"
  | "memoTransfer";

export interface PrintSplitConfig {
  enabled: boolean;
  rowsPerPage: number;
}

export interface PageChunk<T> {
  pageIndex: number;
  totalPages: number;
  startIndex: number;
  items: T[];
  isFirstPage: boolean;
  isLastPage: boolean;
}

export const MIN_ROWS_PER_PAGE = 5;
export const MAX_ROWS_PER_PAGE = 100;

export const DEFAULT_PRINT_SPLIT_ROWS: Record<PrintSplitDocKey, number> = {
  nominatif: 15,
  lampiranSppd: 15,
  skTim: 20,
  nominatifPengadaan: 14,
  memoTransfer: 22,
};

export const PRINT_SPLIT_PRESETS: Record<PrintSplitDocKey, number[]> = {
  nominatif: [10, 15, 20, 25],
  lampiranSppd: [10, 15, 20, 25],
  skTim: [15, 20, 25, 30],
  nominatifPengadaan: [10, 14, 18, 24],
  memoTransfer: [15, 22, 28, 35],
};

/**
 * Clamp user-supplied rowsPerPage to a safe integer within [MIN_ROWS_PER_PAGE, MAX_ROWS_PER_PAGE].
 */
export function clampRowsPerPage(value: number, fallback = 15): number {
  if (!Number.isFinite(value)) return fallback;
  const rounded = Math.round(value);
  if (rounded < MIN_ROWS_PER_PAGE) return MIN_ROWS_PER_PAGE;
  if (rounded > MAX_ROWS_PER_PAGE) return MAX_ROWS_PER_PAGE;
  return rounded;
}

/**
 * Resolve effective split configuration from header preferences or a local fallback.
 * Defaults to Fit 1 Halaman (enabled: false) when no preference is stored.
 */
export function resolvePrintSplitConfig(
  docKey: PrintSplitDocKey,
  prefs?: Partial<Record<PrintSplitDocKey, PrintSplitConfig>>,
  localFallback?: PrintSplitConfig
): PrintSplitConfig {
  const defaultRows = DEFAULT_PRINT_SPLIT_ROWS[docKey];
  const stored = prefs?.[docKey];
  if (stored) {
    return {
      enabled: Boolean(stored.enabled),
      rowsPerPage: clampRowsPerPage(stored.rowsPerPage, defaultRows),
    };
  }
  if (localFallback) {
    return {
      enabled: Boolean(localFallback.enabled),
      rowsPerPage: clampRowsPerPage(localFallback.rowsPerPage, defaultRows),
    };
  }
  return {
    enabled: false,
    rowsPerPage: defaultRows,
  };
}

/**
 * Split items into printable page chunks. When disabled or empty, returns a single chunk
 * containing all items so Fit-1-Page rendering stays 100% intact.
 */
export function paginateItems<T>(
  items: T[],
  enabled: boolean,
  rowsPerPage: number
): PageChunk<T>[] {
  if (!enabled || items.length === 0) {
    return [
      {
        pageIndex: 0,
        totalPages: 1,
        startIndex: 0,
        items,
        isFirstPage: true,
        isLastPage: true,
      },
    ];
  }

  const safeSize = clampRowsPerPage(rowsPerPage);
  const totalPages = Math.ceil(items.length / safeSize);
  const chunks: PageChunk<T>[] = [];

  for (let i = 0; i < totalPages; i++) {
    const startIndex = i * safeSize;
    chunks.push({
      pageIndex: i,
      totalPages,
      startIndex,
      items: items.slice(startIndex, startIndex + safeSize),
      isFirstPage: i === 0,
      isLastPage: i === totalPages - 1,
    });
  }

  return chunks;
}
