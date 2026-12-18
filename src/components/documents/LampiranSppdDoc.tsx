"use client";

import React, { useState } from "react";
import { ActiveUhKey, HeaderData, ParticipantRow } from "@/lib/types";
import {
  buildLampiranSppdRows,
  formatLampiranSppdNarrative,
} from "@/lib/lampiranSppdHelper";
import { Printer, Edit3, RotateCcw } from "lucide-react";
import { PrintAutoFitSheet } from "./PrintAutoFitSheet";
import { paginateItems } from "@/lib/printPaginationHelper";
import {
  PrintPaginationControl,
  usePrintSplitState,
} from "./PrintPaginationControl";

interface LampiranSppdDocProps {
  header: HeaderData;
  setHeader?: React.Dispatch<React.SetStateAction<HeaderData>>;
  rows: ParticipantRow[];
  activeUh?: Record<ActiveUhKey, boolean>;
  isBundleMode?: boolean;
}

export const LampiranSppdDoc: React.FC<LampiranSppdDocProps> = ({
  header,
  setHeader,
  rows,
  activeUh,
  isBundleMode = false,
}) => {
  const [isEditMode, setIsEditMode] = useState(false);
  const [renderKey, setRenderKey] = useState(0);
  const { config: splitConfig, updateConfig: updateSplitConfig } = usePrintSplitState(
    "lampiranSppd",
    header,
    setHeader
  );

  if (!rows || rows.length === 0) {
    return (
      <div className="p-8 text-center text-slate-400">
        Belum ada data peserta untuk mencetak Lampiran SPPD.
      </div>
    );
  }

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

  const lampiranRows = buildLampiranSppdRows(rows, header);
  const pageChunks = paginateItems(
    lampiranRows,
    splitConfig.enabled,
    splitConfig.rowsPerPage
  );
  const narrativeText = formatLampiranSppdNarrative(header, rows, activeUh);

  const ppkNama = header.ppkNama || "Arif Wibowo, S.H., M.H.";
  const rawPpkNip = header.ppkNip || "198301242008011006";
  const ppkNipDisplay = rawPpkNip.trim().toUpperCase().startsWith("NIP")
    ? rawPpkNip.trim()
    : `NIP. ${rawPpkNip.trim()}`;
  const unitKerjaUpper = (header.unitKerja || "INSPEKTORAT").trim().toUpperCase();
  const kodeNoMemo = (header.nomorMemo || "").trim();

  return (
    <div className="space-y-6" key={renderKey}>
      {/* Scoped Landscape Print Styles */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
          @media print {
            ${
              isBundleMode
                ? ""
                : `@page {
              size: A4 landscape !important;
              margin: 10mm 12mm 10mm 12mm !important;
            }`
            }
            body {
              background: #ffffff !important;
              background-color: #ffffff !important;
            }
            .print-page-lampiran-sppd {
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
              Dokumen 7: Lampiran SPPD (Lampiran IV PER-22/PB/2013)
            </h3>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
              A4 Landscape ({lampiranRows.length} Pelaksana
              {pageChunks.length > 1 ? ` • ${pageChunks.length} Halaman` : ""})
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Daftar kolektif pelaksana SPD (orang ke-1 s.d. ke-{lampiranRows.length}); Kode No otomatis mengikuti Nomor Memorandum dan Tanggal ST mengikuti Tanggal Perjalanan Dinas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PrintPaginationControl
            docKey="lampiranSppd"
            config={splitConfig}
            onChange={updateSplitConfig}
            totalItems={lampiranRows.length}
            totalPages={pageChunks.length}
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
            <span>Cetak Lampiran SPPD</span>
          </button>
        </div>
      </div>

      {isEditMode && (
        <div className="no-print p-3 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs flex items-center gap-2">
          <Edit3 className="w-4 h-4 shrink-0 text-slate-700 dark:text-slate-300" />
          <span>
            <strong>Mode Edit Bebas Aktif:</strong> Seluruh teks pada Lampiran SPPD (narasi, Kode No, Nomor, tabel pelaksana, keterangan, dan tanda tangan PPK) dapat langsung diklik untuk disesuaikan.
          </span>
        </div>
      )}

      {/* Landscape Printable Sheets */}
      <div className="space-y-8">
        {pageChunks.map((chunk) => (
          <PrintAutoFitSheet
            key={chunk.pageIndex}
            orientation="landscape"
            printableWidthMm={277}
            printableHeightMm={188}
            isBundleMode={isBundleMode}
            noBreakAfter={chunk.isLastPage}
          >
            <div
              style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
              contentEditable={isEditMode}
              suppressContentEditableWarning={true}
              className={`print-page print-page-lampiran-sppd bg-white text-black px-6 py-6 md:px-8 md:py-7 rounded-2xl shadow-md border border-slate-200 mx-auto max-w-[1140px] text-[9.5px] leading-snug space-y-2.5 transition-all ${
                isEditMode ? "ring-2 ring-slate-300 ring-offset-2" : ""
              }`}
            >
          {/* Top Header Grid (Left Agency + Narrative vs Right Regulation + Meta) */}
          <div className="flex justify-between items-start gap-6">
            {/* Left Block */}
            <div className="flex-1 min-w-0 pr-4 space-y-3">
              <div className="text-center leading-tight">
                <div className="text-[11px] font-bold uppercase tracking-normal">
                  KEMENTERIAN KOORDINATOR BIDANG PANGAN
                </div>
                <div className="text-[11px] font-bold uppercase tracking-normal">
                  REPUBLIK INDONESIA
                </div>
                <div className="text-[8.5px] uppercase mt-0.5">
                  SATUAN KERJA KEMENTERIAN KOORDINATOR BIDANG PANGAN
                </div>
              </div>

              <p className="text-[9.5px] leading-snug text-left pt-1">
                {narrativeText}
              </p>

              <div className="pt-2 text-[8.5px] leading-tight">
                <div>..........................................</div>
                <div>KEMENTERIAN KOORDINATOR BIDANG PANGAN</div>
              </div>
            </div>

            {/* Right Block: Regulation & Lembar Ke / Kode No / Nomor */}
            <div className="w-[310px] shrink-0 text-[8px] leading-tight space-y-3">
              <div className="space-y-1.5">
                <div>LAMPIRAN IV</div>
                <div className="uppercase">
                  PERATURAN DIREKTUR JENDERAL PERBENDAHARAAN NOMOR 22/PB/2013 TENTANG KETENTUAN LEBIH LANJUT PELAKSANAAN PERJALANAN DINAS DALAM NEGERI BAGI PEJABAT NEGARA , PEGAWAI NEGERI DAN PEGAWAI TIDAK TETAP
                </div>
              </div>

              <table className="w-full border-collapse text-[9.5px] leading-snug">
                <tbody>
                  <tr>
                    <td className="w-[84px] py-[1px]">Lembar Ke</td>
                    <td className="w-[14px] text-center py-[1px]">:</td>
                    <td className="py-[1px]">
                      {chunk.totalPages > 1 ? `${chunk.pageIndex + 1} / ${chunk.totalPages}` : "1"}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-[1px]">Kode No</td>
                    <td className="text-center py-[1px]">:</td>
                    <td className="py-[1px]">{kodeNoMemo}</td>
                  </tr>
                  <tr>
                    <td className="py-[1px]">Nomor</td>
                    <td className="text-center py-[1px]">:</td>
                    <td className="py-[1px]">&nbsp;</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Main 11-Column Table */}
          <table className="w-full border-collapse border border-black text-[9.5px]">
            <thead>
              <tr className="text-center font-normal bg-white align-middle">
                <th rowSpan={2} className="border border-black px-1 py-1 w-[46px] font-normal leading-tight">
                  Kode
                  <br />
                  Nomor
                </th>
                <th rowSpan={2} className="border border-black px-1 py-1 w-[26px] font-normal">
                  NO
                </th>
                <th rowSpan={2} className="border border-black px-2 py-1 min-w-[145px] font-normal">
                  Nama Pelaksana SPD
                </th>
                <th rowSpan={2} className="border border-black px-2 py-1 min-w-[160px] font-normal">
                  Jabatan
                </th>
                <th rowSpan={2} className="border border-black px-1.5 py-1 w-[86px] font-normal leading-tight">
                  Tempat Kedudukan
                  <br />
                  Asal
                </th>
                <th colSpan={2} className="border border-black px-1.5 py-1 font-normal">
                  Surat Tugas
                </th>
                <th colSpan={2} className="border border-black px-1.5 py-1 font-normal">
                  Tanggal
                </th>
                <th rowSpan={2} className="border border-black px-1.5 py-1 w-[64px] font-normal leading-tight">
                  Lamanya
                  <br />
                  Perjalanan
                  <br />
                  Dinas
                </th>
                <th rowSpan={2} className="border border-black px-1.5 py-1 w-[74px] font-normal">
                  Keterangan
                </th>
              </tr>
              <tr className="text-center font-normal bg-white align-middle">
                <th className="border border-black px-1.5 py-1 w-[108px] font-normal">
                  Nomor
                </th>
                <th className="border border-black px-1.5 py-1 w-[92px] font-normal">
                  Tanggal
                </th>
                <th className="border border-black px-1.5 py-1 w-[98px] font-normal leading-tight">
                  Keberangkatan Dari
                  <br />
                  Tempat Kedudukan
                  <br />
                  Asal
                </th>
                <th className="border border-black px-1.5 py-1 w-[96px] font-normal leading-tight">
                  Tiba Kembali
                  <br />
                  Kedudukan Asal
                </th>
              </tr>
              {/* Column Number Row (1..10 starting from NO column) */}
              <tr className="text-center font-normal bg-white">
                <th className="border border-black px-1 py-[2px] font-normal">&nbsp;</th>
                <th className="border border-black px-1 py-[2px] font-normal">1</th>
                <th className="border border-black px-1 py-[2px] font-normal">2</th>
                <th className="border border-black px-1 py-[2px] font-normal">3</th>
                <th className="border border-black px-1 py-[2px] font-normal">4</th>
                <th className="border border-black px-1 py-[2px] font-normal">5</th>
                <th className="border border-black px-1 py-[2px] font-normal">6</th>
                <th className="border border-black px-1 py-[2px] font-normal">7</th>
                <th className="border border-black px-1 py-[2px] font-normal">8</th>
                <th className="border border-black px-1 py-[2px] font-normal">9</th>
                <th className="border border-black px-1 py-[2px] font-normal">10</th>
              </tr>
            </thead>
            <tbody>
              {chunk.items.map((row) => (
                <tr key={row.id} className="align-middle">
                  <td className="border border-black px-1 py-[2.5px] text-center whitespace-nowrap">
                    {row.kodeNomor}
                  </td>
                  <td className="border border-black px-1 py-[2.5px] text-center">
                    {row.no}
                  </td>
                  <td className="border border-black px-1.5 py-[2.5px] text-left">
                    {row.nama}
                  </td>
                  <td className="border border-black px-1.5 py-[2.5px] text-left">
                    {row.jabatan}
                  </td>
                  <td className="border border-black px-1.5 py-[2.5px] text-center">
                    {row.tempatAsal}
                  </td>
                  <td className="border border-black px-1.5 py-[2.5px] text-center whitespace-nowrap">
                    {row.nomorSt}
                  </td>
                  <td className="border border-black px-1.5 py-[2.5px] text-center whitespace-nowrap">
                    {formatDateIndo(row.tanggalSt)}
                  </td>
                  <td className="border border-black px-1.5 py-[2.5px] text-center whitespace-nowrap">
                    {formatDateIndo(row.tanggalBerangkat)}
                  </td>
                  <td className="border border-black px-1.5 py-[2.5px] text-center whitespace-nowrap">
                    {formatDateIndo(row.tanggalKembali)}
                  </td>
                  <td className="border border-black px-1.5 py-[2.5px] text-center whitespace-nowrap">
                    {row.lamaHari} &nbsp;&nbsp;Hari
                  </td>
                  <td className="border border-black px-1.5 py-[2.5px] text-left">
                    {row.keterangan || "\u00A0"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Bottom-Right PPK Signature Block (final page only) */}
          {chunk.isLastPage && (
            <div className="pt-5 pb-1 flex justify-end">
              <div className="w-[260px] text-left text-[9.5px] leading-snug text-black">
                <p className="font-bold">Pejabat Pembuat Komitmen</p>
                <p className="font-bold">{unitKerjaUpper}</p>
                <div className="h-14" />
                <p className="font-bold underline">{ppkNama}</p>
                <p className="font-bold">{ppkNipDisplay}</p>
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
