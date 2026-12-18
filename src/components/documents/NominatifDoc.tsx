"use client";

import React, { useState } from "react";
import { HeaderData, ParticipantRow, ActiveCostKey, ActiveUhKey } from "@/lib/types";
import { terbilang } from "@/lib/terbilang";
import { formatPerdinOrDiklatText, isDiklatUhActive } from "@/lib/diklatHelper";
import { Printer, Edit3, RotateCcw } from "lucide-react";
import { PrintAutoFitSheet } from "./PrintAutoFitSheet";
import { paginateItems } from "@/lib/printPaginationHelper";
import {
  PrintPaginationControl,
  usePrintSplitState,
} from "./PrintPaginationControl";
import {
  NominatifTemplateMode,
  computeDalamKotaRowAmounts,
  formatDalamKotaGolongan,
  formatDalamKotaRupiah,
  resolveNominatifTemplate,
  summarizeDalamKotaRows,
} from "@/lib/nominatifDalamKotaHelper";

interface NominatifDocProps {
  header: HeaderData;
  setHeader?: React.Dispatch<React.SetStateAction<HeaderData>>;
  rows: ParticipantRow[];
  setRows?: React.Dispatch<React.SetStateAction<ParticipantRow[]>>;
  activeCols: Record<ActiveCostKey, boolean>;
  activeUh: Record<ActiveUhKey, boolean>;
  isBundleMode?: boolean;
}

export const NominatifDoc: React.FC<NominatifDocProps> = ({
  header,
  setHeader,
  rows,
  activeCols,
  activeUh,
  isBundleMode = false,
}) => {
  const [isEditMode, setIsEditMode] = useState(false);
  const [renderKey, setRenderKey] = useState(0);
  const [localTemplateOverride, setLocalTemplateOverride] = useState<
    NominatifTemplateMode | undefined
  >(undefined);
  const { config: splitConfig, updateConfig: updateSplitConfig } = usePrintSplitState(
    "nominatif",
    header,
    setHeader
  );
  const rowChunks = paginateItems(rows, splitConfig.enabled, splitConfig.rowsPerPage);
  const templateMode = resolveNominatifTemplate(
    header,
    setHeader ? undefined : localTemplateOverride
  );
  const isDalamKotaTemplate = templateMode === "dalam_kota";

  const handleSelectTemplate = (mode: NominatifTemplateMode) => {
    setLocalTemplateOverride(mode);
    if (setHeader) {
      setHeader((prev) => ({
        ...prev,
        nominatifTemplate: mode,
      }));
    }
  };

  // Format dates helper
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

  const kotaTujuanText = (() => {
    if (header.isMultiProvinsi && header.provinsiTujuan2) {
      const k1 = (header.kotaTujuanList || []).filter(Boolean).join(", ");
      const k2 = (header.kotaTujuanList2 || []).filter(Boolean).join(", ");
      if (k1 && k2) {
        return `${k1} (${header.provinsiTujuan}) dan ${k2} (${header.provinsiTujuan2})`;
      }
      return `${k1 || header.provinsiTujuan} dan ${k2 || header.provinsiTujuan2}`;
    }
    return (header.kotaTujuanList || []).filter(Boolean).join(", ") || header.provinsiTujuan;
  })();
  const lokasiTujuanFull = header.isMultiProvinsi && header.provinsiTujuan2
    ? kotaTujuanText
    : `${kotaTujuanText}, ${header.provinsiTujuan}`;

  // Calculate Column Totals across rows (sum each component safely)
  const totalUhBiasa = rows.reduce((acc, r) => acc + (r.biayaUhBiasa || 0), 0);
  const totalUhBiasa60 = rows.reduce((acc, r) => acc + (r.biayaUhBiasa60 || 0), 0);
  const totalUhBiasa40 = rows.reduce((acc, r) => acc + (r.biayaUhBiasa40 || 0), 0);
  const totalUhHalfday = rows.reduce((acc, r) => acc + (r.biayaUhHalfday || 0), 0);
  const totalUhFullboard = rows.reduce((acc, r) => acc + (r.biayaUhFullboard || 0), 0);
  const totalUhDiklat = rows.reduce((acc, r) => acc + (r.biayaUhDiklat || 0), 0);

  const totalTiket = rows.reduce((acc, r) => acc + (r.tiket || 0), 0);
  const totalDukunganTransport = rows.reduce((acc, r) => acc + (r.dukunganTransportasi || 0), 0);
  const totalTransDarat = rows.reduce((acc, r) => acc + (r.transportasiDarat || 0), 0);
  const totalTransLokal = rows.reduce((acc, r) => acc + (r.transportasiLokal || 0), 0);
  const totalTransJakartaPp = rows.reduce((acc, r) => acc + (r.transportJakartaPp || 0), 0);
  const totalTransDaerahPp = rows.reduce((acc, r) => acc + (r.transportDaerahPp || 0), 0);
  const totalHotel = rows.reduce((acc, r) => acc + (r.hotel || 0) + (r.penginapan30 || 0), 0);
  const totalFullday = rows.reduce((acc, r) => acc + (r.fulldayMeeting || 0), 0);
  const totalFullboard = rows.reduce((acc, r) => acc + (r.fullboardMeeting || 0), 0);
  const totalRiil = rows.reduce((acc, r) => acc + (r.pengRill || 0), 0);
  const totalRepresentatif = rows.reduce((acc, r) => acc + (r.representatif || 0), 0);
  const totalBelanjaBahan = rows.reduce((acc, r) => acc + (r.belanjaBahan || 0), 0);

  const grandTotal = rows.reduce((acc, r) => acc + (r.totalJumlah || 0), 0);
  const dalamKotaTotals = summarizeDalamKotaRows(rows);

  const showUhBiasa = Boolean(activeUh?.uhBiasa || totalUhBiasa > 0);
  const showUhBiasa60 = Boolean(activeUh?.uhBiasa60 || totalUhBiasa60 > 0);
  const showUhBiasa40 = Boolean(activeUh?.uhBiasa40 || totalUhBiasa40 > 0);
  const showUhHalfday = Boolean(activeUh?.uhHalfday || totalUhHalfday > 0);
  const showUhFullboard = Boolean(activeUh?.uhFullboard || totalUhFullboard > 0);
  const showUhDiklat = Boolean(activeUh?.uhDiklat || totalUhDiklat > 0);
  const isDiklatMode = isDiklatUhActive(activeUh, rows);

  const hasMultipleUh =
    [showUhBiasa, showUhBiasa60, showUhBiasa40, showUhHalfday, showUhFullboard, showUhDiklat].filter(Boolean).length > 1;
  const uhBiasaLabel = hasMultipleUh ? "UH Biasa (100%)" : "Uang Harian";

  const showTransDarat = Boolean(activeCols?.transportasiDarat || totalTransDarat > 0);
  const showDukunganTransport = Boolean(activeCols?.dukunganTransportasi || totalDukunganTransport > 0);
  const showTransLokal = Boolean(activeCols?.transportasiLokal || totalTransLokal > 0);
  const showTransJakartaPp = Boolean(activeCols?.transportJakartaPp || totalTransJakartaPp > 0);
  const showTransDaerahPp = Boolean(activeCols?.transportDaerahPp || totalTransDaerahPp > 0);
  const showTiket = Boolean(activeCols?.tiket || totalTiket > 0);
  const showHotel = Boolean(activeCols?.hotel || activeCols?.penginapan30 || totalHotel > 0);
  const showFullday = Boolean(activeCols?.fulldayMeeting || totalFullday > 0);
  const showFullboard = Boolean(activeCols?.fullboardMeeting || totalFullboard > 0);
  const showRiil = Boolean(activeCols?.pengRill || totalRiil > 0);
  const showRepresentatif = Boolean(activeCols?.representatif || totalRepresentatif > 0);
  const showBelanjaBahan = Boolean(activeCols?.belanjaBahan || totalBelanjaBahan > 0);

  let rincianColCount = 1; // Always has Jumlah
  if (showTransDarat) rincianColCount++;
  if (showDukunganTransport) rincianColCount++;
  if (showTransLokal) rincianColCount++;
  if (showTransJakartaPp) rincianColCount++;
  if (showTransDaerahPp) rincianColCount++;
  if (showTiket) rincianColCount++;
  if (showUhBiasa) rincianColCount++;
  if (showUhBiasa60) rincianColCount++;
  if (showUhBiasa40) rincianColCount++;
  if (showUhHalfday) rincianColCount++;
  if (showUhFullboard) rincianColCount++;
  if (showUhDiklat) rincianColCount++;
  if (showHotel) rincianColCount++;
  if (showFullday) rincianColCount++;
  if (showFullboard) rincianColCount++;
  if (showRiil) rincianColCount++;
  if (showRepresentatif) rincianColCount++;
  if (showBelanjaBahan) rincianColCount++;

  const baseFixedCols = 8;
  const totalColumns = baseFixedCols + rincianColCount;

  const isDense = totalColumns > 12;
  const isVeryDense = totalColumns > 14;

  const ketKegiatanNominatif = formatPerdinOrDiklatText(
    header.keteranganKegiatan || "",
    isDiklatMode
  ).trim();
  const subtitleText = ketKegiatanNominatif
    ? ketKegiatanNominatif.toLowerCase().includes("tanggal")
      ? ketKegiatanNominatif
      : `${ketKegiatanNominatif} PADA TANGGAL ${formatDateIndo(rows[0]?.tanggalMulai || header.tanggalSpd)} DI ${lokasiTujuanFull}`
    : isDiklatMode
    ? `DAFTAR NOMINATIF PENDIDIKAN DAN PELATIHAN DI ${lokasiTujuanFull}`
    : `DAFTAR NOMINATIF PERJALANAN DINAS DI ${lokasiTujuanFull}`;

  const dalamKotaSubtitle = ketKegiatanNominatif
    ? ketKegiatanNominatif.toLowerCase().includes("tanggal")
      ? ketKegiatanNominatif
      : `${ketKegiatanNominatif} pada Tanggal ${formatDateIndo(rows[0]?.tanggalMulai || header.tanggalSpd)} di ${lokasiTujuanFull}`
    : isDiklatMode
    ? `Pendidikan dan Pelatihan di ${lokasiTujuanFull}`
    : `Perjalanan Dinas Dalam Kota di ${lokasiTujuanFull}`;

  const activeGrandTotal = isDalamKotaTemplate
    ? dalamKotaTotals.grandTotal
    : grandTotal;

  const handleResetCanvas = () => {
    setRenderKey((prev) => prev + 1);
  };

  const renderSignaturesAndTerbilang = () => {
    const bendaharaRaw = header.bendahara || "Raka Panji Wibowo, NIP. 19950408202012 1 001";
    const bendaharaNama = bendaharaRaw.includes("NIP")
      ? bendaharaRaw.substring(0, bendaharaRaw.indexOf("NIP")).replace(/,\s*$/, "").trim()
      : bendaharaRaw.split(",")[0].trim() || "Raka Panji Wibowo";
    const bendaharaNip = bendaharaRaw.includes("NIP")
      ? bendaharaRaw.substring(bendaharaRaw.indexOf("NIP")).trim()
      : "NIP. 19950408202012 1 001";

    const ppkNama = header.ppkNama || "Arif Wibowo, S.H., M.H.";
    const ppkNip = header.ppkNip
      ? header.ppkNip.startsWith("NIP")
        ? header.ppkNip
        : `NIP. ${header.ppkNip}`
      : "NIP. 19830124200801 1 006";

    const penanggungJawabNama = header.penanggungJawabNama || "Reni Sutaryo, S.Si., M.Adm.Pemb";
    const penanggungJawabNip = header.penanggungJawabNip
      ? header.penanggungJawabNip.startsWith("NIP")
        ? header.penanggungJawabNip
        : `NIP. ${header.penanggungJawabNip}`
      : "NIP. 19791126200604 2 014";

    return (
      <>
        <div className="pt-2 text-xs font-sans">
          <p className="font-semibold text-black">
            Terbilang : &nbsp;
            <span className="italic font-normal">
              {terbilang(activeGrandTotal).toLowerCase()}
            </span>
          </p>
        </div>

        <div className="pt-8 pb-4">
          <div className="grid grid-cols-3 gap-6 text-xs font-sans px-4">
            {/* Left: Pejabat Pembuat Komitmen */}
            <div className="space-y-16 text-left">
              <div className="space-y-0.5">
                <p>Mengetahui/ Menyetujui</p>
                <p className="font-semibold">Pejabat Pembuat Komitmen</p>
              </div>
              <div className="space-y-0.5">
                <p className="font-semibold">{ppkNama}</p>
                <p className="font-mono text-[11px]">{ppkNip}</p>
              </div>
            </div>

            {/* Center: Bendahara Pengeluaran */}
            <div className="space-y-16 text-left">
              <div className="space-y-0.5">
                <p>Bendahara Pengeluaran,</p>
                <p className="invisible font-semibold">-</p>
              </div>
              <div className="space-y-0.5">
                <p className="font-semibold">{bendaharaNama}</p>
                <p className="font-mono text-[11px]">{bendaharaNip}</p>
              </div>
            </div>

            {/* Right: Penanggung Jawab Kegiatan */}
            <div className="space-y-16 text-left">
              <div className="space-y-0.5">
                <p>Penanggung Jawab Kegiatan,</p>
                <p className="invisible font-semibold">-</p>
              </div>
              <div className="space-y-0.5">
                <p className="font-semibold">{penanggungJawabNama}</p>
                <p className="font-mono text-[11px]">{penanggungJawabNip}</p>
              </div>
            </div>
          </div>
        </div>
      </>
    );
  };

  return (
    <div className="space-y-6" key={renderKey}>
      {/* Scoped Landscape Print Styles */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
          @media print {
            ${isBundleMode ? "" : `@page {
              size: A4 landscape !important;
              margin: 8mm 10mm 8mm 10mm !important;
            }`}
            body {
              background: #ffffff !important;
            }
            .print-page-landscape {
              width: 100% !important;
              max-width: none !important;
              padding: 0 !important;
              margin: 0 !important;
              box-shadow: none !important;
              border: none !important;
            }
            .print-page-landscape table {
              font-family: Tahoma, 'Segoe UI', Geneva, Verdana, sans-serif !important;
              font-size: ${
                isDalamKotaTemplate
                  ? "9pt"
                  : isVeryDense
                  ? "6.5pt"
                  : isDense
                  ? "7.2pt"
                  : "8pt"
              } !important;
              line-height: 1.15 !important;
            }
            .print-page-landscape th,
            .print-page-landscape td {
              font-family: Tahoma, 'Segoe UI', Geneva, Verdana, sans-serif !important;
              padding: ${
                isDalamKotaTemplate
                  ? "4px 5px"
                  : isVeryDense
                  ? "1px 1.5px"
                  : isDense
                  ? "1.5px 2px"
                  : "2px 3px"
              } !important;
            }
            .print-page-landscape td.tabular-nums,
            .print-page-landscape td.text-right,
            .print-page-landscape .whitespace-nowrap {
              white-space: nowrap !important;
              word-break: keep-all !important;
            }
            .no-print {
              display: none !important;
            }
            [contenteditable="true"] {
              outline: none !important;
              background: transparent !important;
            }
          }
          .autofit-measurer-host .print-page-landscape table {
            font-family: Tahoma, 'Segoe UI', Geneva, Verdana, sans-serif !important;
            font-size: ${
              isDalamKotaTemplate
                ? "9pt"
                : isVeryDense
                ? "6.5pt"
                : isDense
                ? "7.2pt"
                : "8pt"
            } !important;
            line-height: 1.15 !important;
          }
          .autofit-measurer-host .print-page-landscape th,
          .autofit-measurer-host .print-page-landscape td {
            font-family: Tahoma, 'Segoe UI', Geneva, Verdana, sans-serif !important;
            padding: ${
              isDalamKotaTemplate
                ? "4px 5px"
                : isVeryDense
                ? "1px 1.5px"
                : isDense
                ? "1.5px 2px"
                : "2px 3px"
            } !important;
          }
          .autofit-measurer-host .print-page-landscape td.tabular-nums,
          .autofit-measurer-host .print-page-landscape td.text-right,
          .autofit-measurer-host .print-page-landscape .whitespace-nowrap {
            white-space: nowrap !important;
            word-break: keep-all !important;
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
              {isDalamKotaTemplate
                ? "Dokumen 3: Daftar Nominatif (Perdin Dalam Kota)"
                : "Dokumen 3: Daftar Nominatif Rencana Kegiatan"}
            </h3>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
              A4 Landscape ({isDalamKotaTemplate ? "Template Dalam Kota" : `${totalColumns} Kolom`}
              {rowChunks.length > 1 ? ` • ${rowChunks.length} Halaman` : ""})
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {splitConfig.enabled
              ? `Mode Bagi Halaman aktif (${splitConfig.rowsPerPage} baris/halaman) agar font tetap besar dan mudah dibaca saat dicetak`
              : "Tabel otomatis menyesuaikan ukuran font dan padding secara dinamis agar 100% muat pas di 1 lembar kertas A4 Landscape"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Template Mode Switcher: Standar vs Perdin Dalam Kota */}
          <div
            className="flex items-center gap-1 rounded-xl bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 p-1"
            title="Pilih format tabel Daftar Nominatif"
          >
            <button
              type="button"
              onClick={() => handleSelectTemplate("standar")}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                !isDalamKotaTemplate
                  ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm border border-slate-200 dark:border-slate-600"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Standar
            </button>
            <button
              type="button"
              onClick={() => handleSelectTemplate("dalam_kota")}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                isDalamKotaTemplate
                  ? "bg-[#0071e3] text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Dalam Kota
            </button>
          </div>

          <PrintPaginationControl
            docKey="nominatif"
            config={splitConfig}
            onChange={updateSplitConfig}
            totalItems={rows.length}
            totalPages={rowChunks.length}
          />
          {/* Edit on Canvas Toggle */}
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
              onClick={handleResetCanvas}
              className="btn-tactile flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium border border-slate-300 dark:border-slate-700 cursor-pointer"
              title="Reset kembali ke teks awal dari data input"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Teks</span>
            </button>
          )}

          <button
            onClick={() => window.print()}
            className="btn-tactile flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0071e3] hover:bg-[#0077ed] text-white text-xs font-semibold shadow-sm cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak Nominatif</span>
          </button>
        </div>
      </div>

      {isEditMode && (
        <div className="no-print p-3 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Edit3 className="w-4 h-4 shrink-0 text-slate-700 dark:text-slate-300" />
            <span>
              <strong>Mode Edit Bebas Aktif:</strong> Seluruh teks pada Nominatif (judul, narasi kegiatan, seluruh kolom & baris tabel, angka rupiah, keterangan ST, hingga tanda tangan) dapat langsung Anda klik dan edit secara bebas.
            </span>
          </div>
        </div>
      )}

      {/* Nominatif Document Sheets (Landscape Print-ready with Tahoma Font) */}
      <div className="space-y-8">
        {rowChunks.map((chunk) => (
          <PrintAutoFitSheet
            key={chunk.pageIndex}
            orientation="landscape"
            printableWidthMm={277}
            printableHeightMm={188}
            isBundleMode={isBundleMode}
            noBreakAfter={chunk.isLastPage}
          >
            <div
              style={{ fontFamily: "Tahoma, 'Segoe UI', Geneva, Verdana, sans-serif" }}
              contentEditable={isEditMode}
              suppressContentEditableWarning={true}
              className={`print-page print-page-landscape bg-white text-black p-4 md:p-6 rounded-2xl shadow-md border border-slate-200 mx-auto w-full max-w-[1240px] text-xs leading-normal space-y-3 transition-all ${
                isEditMode ? "ring-2 ring-slate-300 ring-offset-2" : ""
              }`}
            >
              {/* Document Title Header */}
              <div className="text-center space-y-1 px-2" style={{ fontFamily: "Tahoma, Geneva, sans-serif" }}>
                <h1 className="text-xs md:text-sm font-black tracking-wide uppercase text-black">
                  {isDalamKotaTemplate
                    ? "DAFTAR NOMINATIF"
                    : "DAFTAR NOMINATIF RENCANA KEGIATAN"}
                </h1>
                <p className="text-[9.5px] md:text-[10.5px] font-bold text-black max-w-4xl mx-auto leading-tight">
                  {isDalamKotaTemplate ? dalamKotaSubtitle : subtitleText}
                </p>
                {chunk.totalPages > 1 && (
                  <p className="text-[9px] font-semibold text-black">
                    Halaman {chunk.pageIndex + 1} dari {chunk.totalPages}
                  </p>
                )}
              </div>

        {/* Dynamic Auto-Fitting Table */}
        <div className="w-full overflow-x-auto pt-1">
          {isDalamKotaTemplate ? (
            <table
              className="w-full table-fixed border border-black border-collapse text-[10px] leading-snug"
              style={{ fontFamily: "Tahoma, Geneva, sans-serif" }}
            >
              <colgroup>
                <col className="w-[4%]" />
                <col className="w-[23%]" />
                <col className="w-[6%]" />
                <col className="w-[11%]" />
                <col className="w-[11%]" />
                <col className="w-[23%]" />
                <col className="w-[11%]" />
                <col className="w-[11%]" />
              </colgroup>
              <thead>
                <tr
                  className="font-bold border-b border-black text-center text-black"
                  style={{
                    backgroundColor: "#d9d9d9",
                    WebkitPrintColorAdjust: "exact",
                    printColorAdjust: "exact",
                  }}
                >
                  <th className="border border-black px-1.5 py-1.5 align-middle">No</th>
                  <th className="border border-black px-2 py-1.5 align-middle">Nama</th>
                  <th className="border border-black px-1.5 py-1.5 align-middle">Gol</th>
                  <th className="border border-black px-2 py-1.5 align-middle">Uang Harian</th>
                  <th className="border border-black px-2 py-1.5 align-middle">Transport</th>
                  <th className="border border-black px-2 py-1.5 align-middle">Keterangan</th>
                  <th colSpan={2} className="border border-black px-2 py-1.5 align-middle">
                    Tanda Tangan
                  </th>
                </tr>
              </thead>
              <tbody>
                {chunk.items.map((row, idx) => {
                  const globalNo = chunk.startIndex + idx + 1;
                  const isOddRow = globalNo % 2 === 1;
                  const amounts = computeDalamKotaRowAmounts(row);

                  return (
                    <tr key={row.id} className="border-b border-black text-black">
                      <td className="border border-black px-1.5 py-2 text-center align-middle">
                        {globalNo}
                      </td>
                      <td className="border border-black px-2 py-2 text-left align-middle">
                        {row.nama || "—"}
                      </td>
                      <td className="border border-black px-1.5 py-2 text-center align-middle">
                        {formatDalamKotaGolongan(row.golongan) || "\u00A0"}
                      </td>
                      <td className="border border-black px-2 py-2 text-center align-middle whitespace-nowrap tabular-nums">
                        {formatDalamKotaRupiah(amounts.uangHarian)}
                      </td>
                      <td className="border border-black px-2 py-2 text-center align-middle whitespace-nowrap tabular-nums">
                        {formatDalamKotaRupiah(amounts.transport)}
                      </td>
                      <td className="border border-black px-2 py-2 text-left align-middle">
                        {"\u00A0"}
                      </td>
                      <td className="border border-black px-1.5 pt-1 pb-2 text-left align-top text-[9px] leading-none">
                        {isOddRow ? globalNo : "\u00A0"}
                      </td>
                      <td className="border border-black px-1.5 pt-1 pb-2 text-left align-top text-[9px] leading-none">
                        {!isOddRow ? globalNo : "\u00A0"}
                      </td>
                    </tr>
                  );
                })}

                {chunk.isLastPage && (
                  <tr className="font-bold border-t border-black bg-white text-black">
                    <td
                      colSpan={3}
                      className="border border-black px-2 py-1.5 text-center font-bold uppercase tracking-wider"
                    >
                      JUMLAH
                    </td>
                    <td className="border border-black px-2 py-1.5 text-center whitespace-nowrap tabular-nums">
                      {formatDalamKotaRupiah(dalamKotaTotals.totalUangHarian)}
                    </td>
                    <td className="border border-black px-2 py-1.5 text-center whitespace-nowrap tabular-nums">
                      {formatDalamKotaRupiah(dalamKotaTotals.totalTransport)}
                    </td>
                    <td className="border border-black px-2 py-1.5" />
                    <td colSpan={2} className="border border-black px-2 py-1.5" />
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
          <table className="w-full border border-black border-collapse text-[8.5px] md:text-[9px] leading-tight" style={{ fontFamily: "Tahoma, Geneva, sans-serif" }}>
            <thead>
              <tr className="font-bold border-b border-black text-center bg-white text-black">
                <th rowSpan={2} className="border border-black p-0.5 w-5 align-middle">
                  No
                </th>
                <th rowSpan={2} className="border border-black p-0.5 align-middle">
                  Nama
                </th>
                <th rowSpan={2} className="border border-black p-0.5 align-middle">
                  Jabatan
                </th>
                <th rowSpan={2} className="border border-black p-0.5 w-7 align-middle">
                  Gol
                </th>
                <th rowSpan={2} className="border border-black p-0.5 align-middle">
                  Tujuan
                </th>
                <th colSpan={2} className="border border-black p-0.5 align-middle">
                  Tanggal
                </th>
                <th rowSpan={2} className="border border-black p-0.5 w-7 align-middle">
                  Lama
                </th>
                <th colSpan={rincianColCount} className="border border-black p-0.5 align-middle">
                  Rincian Biaya
                </th>
              </tr>
              <tr className="font-bold border-b border-black text-center bg-white text-black text-[9px]">
                {/* Under Tanggal */}
                <th className="border border-black p-0.5 w-16">Berangkat</th>
                <th className="border border-black p-0.5 w-16">Pulang</th>

                {/* Under Rincian Biaya */}
                {showTransDarat && <th className="border border-black p-0.5">Transport Darat PP</th>}
                {showDukunganTransport && <th className="border border-black p-0.5">Dukungan Transport</th>}
                {showTransLokal && <th className="border border-black p-0.5">Transport Lokal</th>}
                {showTransJakartaPp && <th className="border border-black p-0.5">Transport Jakarta PP</th>}
                {showTransDaerahPp && <th className="border border-black p-0.5">Transport Daerah PP</th>}
                {showTiket && <th className="border border-black p-0.5">Tiket PP</th>}
                {showUhBiasa && <th className="border border-black p-0.5">{uhBiasaLabel}</th>}
                {showUhBiasa60 && <th className="border border-black p-0.5">UH 60%</th>}
                {showUhBiasa40 && <th className="border border-black p-0.5">UH 40%</th>}
                {showUhHalfday && <th className="border border-black p-0.5">UH Halfday</th>}
                {showUhFullboard && <th className="border border-black p-0.5">UH Fullboard</th>}
                {showUhDiklat && <th className="border border-black p-0.5">UH Diklat</th>}
                {showHotel && <th className="border border-black p-0.5">Hotel</th>}
                {showFullday && <th className="border border-black p-0.5">Paket Fullday</th>}
                {showFullboard && <th className="border border-black p-0.5">Paket Fullboard</th>}
                {showRiil && <th className="border border-black p-0.5">Peng. Riil</th>}
                {showRepresentatif && <th className="border border-black p-0.5">Representatif</th>}
                {showBelanjaBahan && <th className="border border-black p-0.5">Belanja Bahan</th>}
                <th className="border border-black p-0.5 font-bold">Jumlah</th>
              </tr>
            </thead>
            <tbody>
              {chunk.items.map((row, idx) => {
                const hotelRow = (row.hotel || 0) + (row.penginapan30 || 0);
                const globalNo = chunk.startIndex + idx + 1;

                const tujuanDisplay =
                  row.tujuanKota
                    ? (header.isMultiProvinsi ? row.tujuanKota : `${row.tujuanKota}, ${row.tujuanProvinsi || header.provinsiTujuan}`)
                    : lokasiTujuanFull;

                return (
                  <tr key={row.id} className="border-b border-black text-black">
                    <td className="border border-black p-1 text-center font-bold">
                      {globalNo}
                    </td>
                    <td className="border border-black p-1 font-semibold">
                      {row.nama || "—"}
                    </td>
                    <td className="border border-black p-1 text-left">
                      {row.jabatan || "Pelaksana"}
                    </td>
                    <td className="border border-black p-1 text-center font-medium">
                      {row.golongan || "—"}
                    </td>
                    <td className="border border-black p-1 text-center">
                      {tujuanDisplay}
                    </td>
                    <td className="border border-black p-1 text-center whitespace-nowrap">
                      {formatDateIndo(row.tanggalMulai)}
                    </td>
                    <td className="border border-black p-1 text-center whitespace-nowrap">
                      {formatDateIndo(row.tanggalSelesai)}
                    </td>
                    <td className="border border-black p-1 text-center font-semibold">
                      {row.lamaHari}
                    </td>

                    {/* Cost Columns */}
                    {showTransDarat && (
                      <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                        {(row.transportasiDarat || 0).toLocaleString("id-ID")}
                      </td>
                    )}
                    {showDukunganTransport && (
                      <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                        {(row.dukunganTransportasi || 0).toLocaleString("id-ID")}
                      </td>
                    )}
                    {showTransLokal && (
                      <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                        {(row.transportasiLokal || 0).toLocaleString("id-ID")}
                      </td>
                    )}
                    {showTransJakartaPp && (
                      <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                        {(row.transportJakartaPp || 0).toLocaleString("id-ID")}
                      </td>
                    )}
                    {showTransDaerahPp && (
                      <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                        {(row.transportDaerahPp || 0).toLocaleString("id-ID")}
                      </td>
                    )}
                    {showTiket && (
                      <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                        {(row.tiket || 0).toLocaleString("id-ID")}
                      </td>
                    )}
                    {showUhBiasa && (
                      <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                        {(row.biayaUhBiasa || 0).toLocaleString("id-ID")}
                      </td>
                    )}
                    {showUhBiasa60 && (
                      <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                        {(row.biayaUhBiasa60 || 0).toLocaleString("id-ID")}
                      </td>
                    )}
                    {showUhBiasa40 && (
                      <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                        {(row.biayaUhBiasa40 || 0).toLocaleString("id-ID")}
                      </td>
                    )}
                    {showUhHalfday && (
                      <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                        {(row.biayaUhHalfday || 0).toLocaleString("id-ID")}
                      </td>
                    )}
                    {showUhFullboard && (
                      <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                        {(row.biayaUhFullboard || 0).toLocaleString("id-ID")}
                      </td>
                    )}
                    {showUhDiklat && (
                      <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                        {(row.biayaUhDiklat || 0).toLocaleString("id-ID")}
                      </td>
                    )}
                    {showHotel && (
                      <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                        {hotelRow.toLocaleString("id-ID")}
                      </td>
                    )}
                    {showFullday && (
                      <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                        {(row.fulldayMeeting || 0).toLocaleString("id-ID")}
                      </td>
                    )}
                    {showFullboard && (
                      <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                        {(row.fullboardMeeting || 0).toLocaleString("id-ID")}
                      </td>
                    )}
                    {showRiil && (
                      <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                        {(row.pengRill || 0).toLocaleString("id-ID")}
                      </td>
                    )}
                    {showRepresentatif && (
                      <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                        {(row.representatif || 0).toLocaleString("id-ID")}
                      </td>
                    )}
                    {showBelanjaBahan && (
                      <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                        {(row.belanjaBahan || 0).toLocaleString("id-ID")}
                      </td>
                    )}

                    {/* Jumlah Row Total */}
                    <td className="border border-black p-0.5 text-right font-bold whitespace-nowrap tabular-nums">
                      {row.totalJumlah.toLocaleString("id-ID")}
                    </td>
                  </tr>
                );
              })}

              {/* Total Footer Row (rendered on final page only) */}
              {chunk.isLastPage && (
              <tr className="font-bold border-t border-black bg-white text-black text-[9px]">
                <td colSpan={8} className="border border-black p-0.5 text-center font-bold uppercase tracking-wider">
                  JUMLAH
                </td>
                {showTransDarat && (
                  <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                    {totalTransDarat.toLocaleString("id-ID")}
                  </td>
                )}
                {showDukunganTransport && (
                  <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                    {totalDukunganTransport.toLocaleString("id-ID")}
                  </td>
                )}
                {showTransLokal && (
                  <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                    {totalTransLokal.toLocaleString("id-ID")}
                  </td>
                )}
                {showTransJakartaPp && (
                  <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                    {totalTransJakartaPp.toLocaleString("id-ID")}
                  </td>
                )}
                {showTransDaerahPp && (
                  <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                    {totalTransDaerahPp.toLocaleString("id-ID")}
                  </td>
                )}
                {showTiket && (
                  <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                    {totalTiket.toLocaleString("id-ID")}
                  </td>
                )}
                {showUhBiasa && (
                  <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                    {totalUhBiasa.toLocaleString("id-ID")}
                  </td>
                )}
                {showUhBiasa60 && (
                  <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                    {totalUhBiasa60.toLocaleString("id-ID")}
                  </td>
                )}
                {showUhBiasa40 && (
                  <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                    {totalUhBiasa40.toLocaleString("id-ID")}
                  </td>
                )}
                {showUhHalfday && (
                  <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                    {totalUhHalfday.toLocaleString("id-ID")}
                  </td>
                )}
                {showUhFullboard && (
                  <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                    {totalUhFullboard.toLocaleString("id-ID")}
                  </td>
                )}
                {showUhDiklat && (
                  <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                    {totalUhDiklat.toLocaleString("id-ID")}
                  </td>
                )}
                {showHotel && (
                  <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                    {totalHotel.toLocaleString("id-ID")}
                  </td>
                )}
                {showFullday && (
                  <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                    {totalFullday.toLocaleString("id-ID")}
                  </td>
                )}
                {showFullboard && (
                  <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                    {totalFullboard.toLocaleString("id-ID")}
                  </td>
                )}
                {showRiil && (
                  <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                    {totalRiil.toLocaleString("id-ID")}
                  </td>
                )}
                {showRepresentatif && (
                  <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                    {totalRepresentatif.toLocaleString("id-ID")}
                  </td>
                )}
                {showBelanjaBahan && (
                  <td className="border border-black p-0.5 text-right whitespace-nowrap tabular-nums">
                    {totalBelanjaBahan.toLocaleString("id-ID")}
                  </td>
                )}
                <td className="border border-black p-0.5 text-right font-bold whitespace-nowrap tabular-nums">
                  {grandTotal.toLocaleString("id-ID")}
                </td>
              </tr>
              )}
            </tbody>
          </table>
          )}
        </div>

        {/* Terbilang Grand Total & Signatures (rendered on final page only) */}
        {chunk.isLastPage && renderSignaturesAndTerbilang()}
            </div>
          </PrintAutoFitSheet>
        ))}
      </div>
    </div>
  );
};
