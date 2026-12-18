"use client";

import React, { useState } from "react";
import { HeaderData } from "@/lib/types";
import {
  calculateSkTimTotals,
  computeSkTimMemberRow,
  formatNominalExcel,
  getDefaultSkTimMembers,
  SK_TIM_DEFAULT_URAIAN,
} from "@/lib/pengadaanHelper";
import { Printer, Edit3, RotateCcw } from "lucide-react";
import { PrintAutoFitSheet } from "./PrintAutoFitSheet";
import { paginateItems } from "@/lib/printPaginationHelper";
import {
  PrintPaginationControl,
  usePrintSplitState,
} from "./PrintPaginationControl";

interface SkTimDocumentSheetProps {
  header: HeaderData;
  setHeader?: React.Dispatch<React.SetStateAction<HeaderData>>;
  variant: "nominatif" | "tanda-terima";
  isBundleMode?: boolean;
}

export const SkTimDocumentSheet: React.FC<SkTimDocumentSheetProps> = ({
  header,
  setHeader,
  variant,
  isBundleMode = false,
}) => {
  const [isEditMode, setIsEditMode] = useState(false);
  const [renderKey, setRenderKey] = useState(0);
  const { config: splitConfig, updateConfig: updateSplitConfig } = usePrintSplitState(
    "skTim",
    header,
    setHeader
  );

  const isTandaTerima = variant === "tanda-terima";
  const rawMembers =
    header.skTimMembers && header.skTimMembers.length > 0
      ? header.skTimMembers
      : getDefaultSkTimMembers();
  const rows = rawMembers.map(computeSkTimMemberRow);
  const calc = calculateSkTimTotals(rawMembers);
  const rowChunks = paginateItems(rows, splitConfig.enabled, splitConfig.rowsPerPage);

  const formatRpCompact = (val: number) => {
    if (!val || isNaN(val)) return "-";
    return `Rp${formatNominalExcel(val)}`;
  };

  const formatDateIndo = (dStr: string) => {
    if (!dStr) return "";
    const d = new Date(dStr);
    if (isNaN(d.getTime())) return dStr;
    return d.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  };

  const tanggalCetak = formatDateIndo(
    header.tanggalSpd || header.tanggalMemo || new Date().toISOString()
  );
  const rawKegiatan = (header.keteranganKegiatan || "").trim();
  const judulKegiatan = rawKegiatan || `${SK_TIM_DEFAULT_URAIAN} pada Tanggal ${tanggalCetak}`;

  // Signatories
  const ppkNama = header.ppkNama || "Arif Wibowo, S.H., M.H.";
  const ppkNipDisplay = header.ppkNip
    ? header.ppkNip.startsWith("NIP")
      ? header.ppkNip
      : `NIP. ${header.ppkNip}`
    : "NIP. 198301242008011006";

  const bendaharaRaw =
    header.bendahara || "Raka Panji Wibowo, S.Kom, NIP. 19950408202012 1 001";
  const bendaharaNama = bendaharaRaw.includes("NIP")
    ? bendaharaRaw.substring(0, bendaharaRaw.indexOf("NIP")).replace(/,\s*$/, "").trim()
    : bendaharaRaw.split(",")[0].trim() || "Raka Panji Wibowo, S.Kom";
  const bendaharaNipDisplay = bendaharaRaw.includes("NIP")
    ? bendaharaRaw.substring(bendaharaRaw.indexOf("NIP")).trim()
    : "NIP. 19950408202012 1 001";

  const tax = header.pengadaanTax;
  const penerimaNama =
    tax?.penerimaNama || header.penanggungJawabNama || "Reni Sutaryo, S.Si., M.Adm.Pemb.";
  const rawPenerimaNip =
    tax?.penerimaNip !== undefined
      ? tax.penerimaNip
      : header.penanggungJawabNip || "19791126 200604 2 014";
  const penerimaNipDisplay =
    rawPenerimaNip && rawPenerimaNip.trim() !== ""
      ? rawPenerimaNip.startsWith("NIP")
        ? rawPenerimaNip
        : `NIP. ${rawPenerimaNip}`
      : "";
  const penerimaJabatanLabel = tax?.penerimaJabatan || "Penanggung Jawab Kegiatan,";

  return (
    <div className="space-y-6" key={renderKey}>
      {/* Scoped Portrait Print Styles */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
          @media print {
            ${
              isBundleMode
                ? ""
                : `@page {
              size: A4 portrait !important;
              margin: 12mm 14mm 12mm 14mm !important;
            }`
            }
            body {
              background: #ffffff !important;
            }
            .print-page-sktim {
              width: 100% !important;
              max-width: none !important;
              padding: 0 !important;
              margin: 0 !important;
              box-shadow: none !important;
              border: none !important;
            }
            .no-print {
              display: none !important;
            }
            [contenteditable="true"] {
              outline: none !important;
              background: transparent !important;
            }
          }
          [contenteditable="true"]:hover {
            outline: 1px dashed rgba(59, 130, 246, 0.4);
            border-radius: 2px;
          }
          [contenteditable="true"]:focus {
            outline: 2px solid rgba(59, 130, 246, 0.8);
            background-color: rgba(239, 246, 255, 0.4);
            border-radius: 2px;
          }
        `,
        }}
      />

      {/* Action Toolbar */}
      <div className="no-print glass-floating rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isTandaTerima
                ? "Dokumen 4: Tanda Terima Honorarium SK Tim"
                : "Dokumen 3: Nominatif Honorarium SK Tim"}
            </h3>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800">
              A4 Portrait{rowChunks.length > 1 ? ` • ${rowChunks.length} Halaman` : ""}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isTandaTerima
              ? "Format daftar tanda terima penerimaan honorarium SK Tim beserta kolom paraf penerima"
              : "Format daftar nominatif honorarium SK Tim lengkap dengan tarif & potongan PPh 21 serta jumlah diterima"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PrintPaginationControl
            docKey="skTim"
            config={splitConfig}
            onChange={updateSplitConfig}
            totalItems={rows.length}
            totalPages={rowChunks.length}
          />
          <button
            type="button"
            onClick={() => setIsEditMode(!isEditMode)}
            className={`btn-tactile flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
              isEditMode
                ? "bg-[#0071e3] text-white border-[#0071e3] shadow-sm"
                : "bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700"
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{isEditMode ? "Mode Edit di Canvas: AKTIF" : "Edit di Canvas"}</span>
          </button>

          {isEditMode && (
            <button
              type="button"
              onClick={() => setRenderKey((prev) => prev + 1)}
              className="btn-tactile flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium border border-slate-300 dark:border-slate-700 cursor-pointer"
              title="Reset kembali ke teks awal dari data input"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Teks</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="btn-tactile flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0071e3] hover:bg-[#0077ed] text-white text-xs font-semibold shadow-sm cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{isTandaTerima ? "Cetak Tanda Terima" : "Cetak Nominatif"}</span>
          </button>
        </div>
      </div>

      {isEditMode && (
        <div className="no-print p-3 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs flex items-center gap-2">
          <Edit3 className="w-4 h-4 shrink-0 text-slate-700 dark:text-slate-300" />
          <span>
            <strong>Mode Edit Bebas Aktif:</strong> Seluruh teks dan angka pada dokumen{" "}
            {isTandaTerima ? "Tanda Terima" : "Nominatif SK Tim"} dapat langsung diklik dan disesuaikan.
          </span>
        </div>
      )}

      {/* Portrait Printable Sheets */}
      <div className="space-y-8">
        {rowChunks.map((chunk) => (
          <PrintAutoFitSheet
            key={chunk.pageIndex}
            orientation="portrait"
            printableWidthMm={isBundleMode ? 176 : 182}
            printableHeightMm={isBundleMode ? 264 : 268}
            isBundleMode={isBundleMode}
            noBreakAfter={chunk.isLastPage}
          >
            <div
              style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
              contentEditable={isEditMode}
              suppressContentEditableWarning={true}
              className={`print-page print-page-sktim bg-white text-black px-7 py-7 md:px-9 md:py-8 rounded-2xl shadow-md border border-slate-200 mx-auto max-w-[794px] text-[9.5px] leading-snug space-y-3 transition-all ${
                isEditMode ? "ring-2 ring-slate-300 ring-offset-2" : ""
              }`}
            >
              {/* Header Title */}
              <div className="text-center space-y-0.5 pb-1">
                <h1 className="text-[11px] font-bold uppercase tracking-normal text-black">
                  {isTandaTerima ? "TANDA TERIMA" : "NOMINATIF HONORARIUM SK TIM"}
                </h1>
                <p className="text-[11px] font-bold text-black leading-tight max-w-[92%] mx-auto">
                  {judulKegiatan}
                </p>
                {chunk.totalPages > 1 && (
                  <p className="text-[9px] font-semibold text-black pt-0.5">
                    Halaman {chunk.pageIndex + 1} dari {chunk.totalPages}
                  </p>
                )}
              </div>

          {/* Main SK Tim Table */}
          <table className="w-full border-collapse border border-black text-[9.5px]">
            <thead>
              <tr className="font-bold text-center bg-white">
                <th className="border border-black px-1 py-1.5 w-[26px]">NO</th>
                <th className="border border-black px-2 py-1.5 min-w-[140px]">NAMA</th>
                <th className="border border-black px-2 py-1.5 min-w-[155px]">JABATAN</th>
                <th className="border border-black px-1.5 py-1.5 w-[60px]">SATUAN</th>
                <th className="border border-black px-1.5 py-1.5 w-[72px]">JUMLAH</th>
                <th colSpan={2} className="border border-black px-1.5 py-1.5 w-[96px]">
                  PPH 21
                </th>
                <th className="border border-black px-1.5 py-1.5 w-[80px] leading-tight">
                  JUMLAH YANG
                  <br />
                  DITERIMA
                </th>
                {isTandaTerima && (
                  <th className="border border-black px-1.5 py-1.5 w-[86px]">
                    TANDA TERIMA
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {chunk.items.map((row, idx) => (
                <tr key={row.id || idx} className="align-middle">
                  <td className="border border-black px-1 py-[3.5px] text-center">
                    {chunk.startIndex + idx + 1}
                  </td>
                  <td className="border border-black px-1.5 py-[3.5px] text-left">
                    {row.nama || "\u00A0"}
                  </td>
                  <td className="border border-black px-1.5 py-[3.5px] text-center leading-tight">
                    {row.jabatan || "\u00A0"}
                  </td>
                  <td className="border border-black px-1.5 py-[3.5px] text-right whitespace-nowrap tabular-nums">
                    {row.satuan > 0 ? formatNominalExcel(row.satuan) : "-"}
                  </td>
                  <td className="border border-black px-1.5 py-[3.5px] text-right whitespace-nowrap tabular-nums">
                    {formatRpCompact(row.jumlah)}
                  </td>
                  <td className="border border-black px-1 py-[3.5px] text-center whitespace-nowrap w-[30px] tabular-nums">
                    {row.pphRate > 0 ? `${row.pphRate}%` : "-"}
                  </td>
                  <td className="border border-black px-1.5 py-[3.5px] text-right whitespace-nowrap w-[66px] tabular-nums">
                    {row.nilaiPph > 0 ? formatRpCompact(row.nilaiPph) : row.pphRate === 0 ? "Rp0" : "-"}
                  </td>
                  <td className="border border-black px-1.5 py-[3.5px] text-right whitespace-nowrap tabular-nums">
                    {row.jumlahDiterima > 0 ? formatRpCompact(row.jumlahDiterima) : "Rp0"}
                  </td>
                  {isTandaTerima && (
                    <td className="border border-black px-1.5 py-[3.5px]">&nbsp;</td>
                  )}
                </tr>
              ))}

              {/* Summary Footer Row (final page only) */}
              {chunk.isLastPage && (
                <tr className="font-bold">
                  <td colSpan={3} className="border border-black px-2 py-1 text-center font-bold">
                    JUMLAH
                  </td>
                  <td className="border border-black px-1.5 py-1 text-right"></td>
                  <td className="border border-black px-1.5 py-1 text-right whitespace-nowrap tabular-nums">
                    {calc.subTotalBruto > 0 ? formatRpCompact(calc.subTotalBruto) : "Rp0"}
                  </td>
                  <td className="border border-black px-1 py-1"></td>
                  <td className="border border-black px-1.5 py-1 text-right whitespace-nowrap tabular-nums">
                    {calc.nilaiPph > 0 ? formatRpCompact(calc.nilaiPph) : "Rp0"}
                  </td>
                  <td className="border border-black px-1.5 py-1 text-right whitespace-nowrap tabular-nums">
                    {calc.jumlahBersih > 0 ? formatRpCompact(calc.jumlahBersih) : "Rp0"}
                  </td>
                  {isTandaTerima && <td className="border border-black px-1.5 py-1"></td>}
                </tr>
              )}
            </tbody>
          </table>

          {/* 3-Column Signature Block (final page only) */}
          {chunk.isLastPage && (
          <div className="pt-5 pb-1">
            <div className="grid grid-cols-3 gap-4 text-left text-[9.5px] leading-snug text-black">
              {/* Left: PPK */}
              <div className="pl-2">
                <p>a.n. Kuasa Pengguna Anggaran</p>
                <p className="pl-5">Pejabat Pembuat Komitmen,</p>
                <div className="h-14" />
                <p className="font-bold">{ppkNama}</p>
                <p className="font-bold">{ppkNipDisplay}</p>
              </div>

              {/* Middle: Bendahara */}
              <div className="pl-6">
                <p className="invisible select-none">.</p>
                <p>Bendahara Pengeluaran,</p>
                <div className="h-14" />
                <p className="font-bold">{bendaharaNama}</p>
                <p className="font-bold">{bendaharaNipDisplay}</p>
              </div>

              {/* Right: Penanggung Jawab Kegiatan */}
              <div className="pl-4">
                <p className="invisible select-none">.</p>
                <p>{penerimaJabatanLabel}</p>
                <div className="h-14" />
                <p className="font-bold">{penerimaNama || "—"}</p>
                {penerimaNipDisplay && <p className="font-bold">{penerimaNipDisplay}</p>}
              </div>
            </div>
          </div>
          )}
            </div>
          </PrintAutoFitSheet>
        ))}
      </div>
    </div>
  );
};
