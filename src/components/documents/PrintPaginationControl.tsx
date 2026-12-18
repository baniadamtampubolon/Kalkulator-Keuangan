"use client";

import React, { useState } from "react";
import { Layers, Maximize2 } from "lucide-react";
import { HeaderData } from "@/lib/types";
import {
  DEFAULT_PRINT_SPLIT_ROWS,
  MAX_ROWS_PER_PAGE,
  MIN_ROWS_PER_PAGE,
  PRINT_SPLIT_PRESETS,
  PrintSplitConfig,
  PrintSplitDocKey,
  clampRowsPerPage,
  resolvePrintSplitConfig,
} from "@/lib/printPaginationHelper";

/**
 * Manages Fit-1-Page vs Multi-Page split state, persisting to header.printSplitPrefs
 * when setHeader is provided and falling back to component-local state otherwise.
 */
export function usePrintSplitState(
  docKey: PrintSplitDocKey,
  header?: HeaderData,
  setHeader?: React.Dispatch<React.SetStateAction<HeaderData>>
) {
  const defaultRows = DEFAULT_PRINT_SPLIT_ROWS[docKey];
  const [localConfig, setLocalConfig] = useState<PrintSplitConfig>({
    enabled: false,
    rowsPerPage: defaultRows,
  });

  const config = resolvePrintSplitConfig(
    docKey,
    header?.printSplitPrefs,
    localConfig
  );

  const updateConfig = (next: Partial<PrintSplitConfig>) => {
    const merged: PrintSplitConfig = {
      enabled: next.enabled !== undefined ? next.enabled : config.enabled,
      rowsPerPage: clampRowsPerPage(
        next.rowsPerPage !== undefined ? next.rowsPerPage : config.rowsPerPage,
        defaultRows
      ),
    };
    setLocalConfig(merged);
    if (setHeader) {
      setHeader((prev) => ({
        ...prev,
        printSplitPrefs: {
          ...(prev.printSplitPrefs || {}),
          [docKey]: merged,
        },
      }));
    }
  };

  return { config, updateConfig };
}

interface PrintPaginationControlProps {
  docKey: PrintSplitDocKey;
  config: PrintSplitConfig;
  onChange: (next: Partial<PrintSplitConfig>) => void;
  totalItems: number;
  totalPages: number;
}

/**
 * Compact toolbar control allowing users to switch between Fit 1 Halaman (default)
 * and Bagi Beberapa Halaman with a configurable rows-per-page limit.
 */
export const PrintPaginationControl: React.FC<PrintPaginationControlProps> = ({
  docKey,
  config,
  onChange,
  totalItems,
  totalPages,
}) => {
  const [editingText, setEditingText] = useState<string | null>(null);
  const presets = PRINT_SPLIT_PRESETS[docKey];

  const commitDraft = (raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isNaN(parsed)) {
      onChange({ rowsPerPage: clampRowsPerPage(parsed, config.rowsPerPage) });
    }
    setEditingText(null);
  };

  return (
    <div
      className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 p-1"
      title={`Total ${totalItems} baris`}
    >
      <button
        type="button"
        onClick={() => onChange({ enabled: false })}
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
          !config.enabled
            ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm border border-slate-200 dark:border-slate-600"
            : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
        }`}
      >
        <Maximize2 className="w-3.5 h-3.5" />
        <span>Fit 1 Halaman</span>
      </button>

      <button
        type="button"
        onClick={() => onChange({ enabled: true })}
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
          config.enabled
            ? "bg-[#0071e3] text-white shadow-sm"
            : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
        }`}
      >
        <Layers className="w-3.5 h-3.5" />
        <span>Bagi Halaman</span>
        {config.enabled && (
          <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-white/20 text-white tabular-nums">
            {totalPages} hal
          </span>
        )}
      </button>

      {config.enabled && (
        <div className="flex items-center gap-1.5 pl-1.5 pr-1 border-l border-slate-200 dark:border-slate-700">
          <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
            Baris/hal:
          </label>
          <input
            type="number"
            min={MIN_ROWS_PER_PAGE}
            max={MAX_ROWS_PER_PAGE}
            value={editingText !== null ? editingText : String(config.rowsPerPage)}
            onFocus={(e) => {
              setEditingText(String(config.rowsPerPage));
              e.target.select();
            }}
            onChange={(e) => {
              const val = e.target.value;
              setEditingText(val);
              const parsed = Number.parseInt(val, 10);
              if (
                !Number.isNaN(parsed) &&
                parsed >= MIN_ROWS_PER_PAGE &&
                parsed <= MAX_ROWS_PER_PAGE
              ) {
                onChange({ rowsPerPage: parsed });
              }
            }}
            onBlur={(e) => commitDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                commitDraft((e.target as HTMLInputElement).value);
                (e.target as HTMLInputElement).blur();
              }
            }}
            className="w-12 px-1.5 py-1 rounded-md text-xs font-semibold text-center tabular-nums bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
          />
          <div className="hidden sm:flex items-center gap-1">
            {presets.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setEditingText(null);
                  onChange({ rowsPerPage: preset });
                }}
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold tabular-nums transition-colors cursor-pointer ${
                  config.rowsPerPage === preset
                    ? "bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 border border-blue-300 dark:border-blue-700"
                    : "bg-white/70 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800"
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
