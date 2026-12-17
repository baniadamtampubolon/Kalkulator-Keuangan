"use client";

import React from "react";
import { HeaderData, ParticipantRow } from "@/lib/types";
import { ActiveTab } from "./Navbar";
import {
  calculateHeaderPengadaanTotals,
  getSpjTypeMeta,
  isSkTimHeader,
} from "@/lib/pengadaanHelper";
import {
  CheckCircle2,
  Printer,
  Plus,
  FolderKanban,
  FileText,
  Receipt,
  FileSpreadsheet,
  ListOrdered,
  FileCheck,
  ArrowRight,
  X,
  MapPin,
  Calendar,
  Users,
} from "lucide-react";

interface ModalSelesaiSpjProps {
  isOpen: boolean;
  onClose: () => void;
  header: HeaderData;
  rows: ParticipantRow[];
  isCloudSynced?: boolean;
  lastCloudSyncTime?: string | null;
  onNavigateToTab: (tab: ActiveTab) => void;
  onPrintAll: () => void;
  onCreateNewKegiatan: () => void;
}

export const ModalSelesaiSpj: React.FC<ModalSelesaiSpjProps> = ({
  isOpen,
  onClose,
  header,
  rows,
  isCloudSynced = false,
  lastCloudSyncTime = null,
  onNavigateToTab,
  onPrintAll,
  onCreateNewKegiatan,
}) => {
  if (!isOpen) return null;

  const isPengadaan = Boolean(header.spjType && header.spjType !== "PERDIN");
  const isSkTim = isSkTimHeader(header);
  const spjMeta = getSpjTypeMeta(header.spjType);
  const spjLabelShort = isSkTim ? "SK Tim" : spjMeta.shortLabel;
  const pengadaanCalc = calculateHeaderPengadaanTotals(header);

  const validRows = rows.filter(
    (r) => Boolean((r.nama && r.nama.trim() !== "") || (r.namaExternal && r.namaExternal.trim() !== ""))
  );
  const totalBiaya = isPengadaan
    ? pengadaanCalc.subTotalBruto
    : validRows.reduce((acc, r) => acc + (r.totalJumlah || 0), 0);
  const kotaTujuan = isPengadaan
    ? isSkTim
      ? "SPJ Honorarium SK Tim"
      : spjMeta.label
    : header.isMultiProvinsi && header.provinsiTujuan2
    ? `${(header.kotaTujuanList || []).filter(Boolean).join(", ")} (${header.provinsiTujuan}) & ${(header.kotaTujuanList2 || []).filter(Boolean).join(", ")} (${header.provinsiTujuan2})`
    : (header.kotaTujuanList || []).filter(Boolean).join(", ") || header.provinsiTujuan || "Indonesia";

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

  const documentItems = isPengadaan
    ? [
        { id: "kwitansi", label: "Kuitansi SPJ", icon: Receipt, desc: `Format resmi ${spjLabelShort}` },
        { id: "memorandum", label: "Memorandum (3 Halaman)", icon: FileText, desc: "Nota dinas & lampiran anggaran" },
        {
          id: "nominatif",
          label: isSkTim ? "Nominatif SK Tim" : "Daftar Nominatif",
          icon: FileSpreadsheet,
          desc: isSkTim ? "Honorarium, PPh 21 & jumlah diterima" : "Tabel item, PPN, PPh & bersih",
        },
        ...(isSkTim
          ? [{ id: "tanda-terima", label: "Tanda Terima SK Tim", icon: FileCheck, desc: "Daftar tanda terima & kolom paraf" }]
          : []),
        { id: "daftar-memo", label: "Daftar Memorandum", icon: FolderKanban, desc: "Buku kendali nomor memorandum" },
      ]
    : [
        { id: "kwitansi", label: "Kwitansi Pembayaran", icon: Receipt, desc: "Format rangkap 3 resmi" },
        { id: "memorandum", label: "Memorandum Permohonan", icon: FileText, desc: "Nota dinas pembebanan anggaran" },
        { id: "nominatif", label: "Daftar Nominatif", icon: FileSpreadsheet, desc: "Tabel rekapitulasi peserta" },
        { id: "rincian", label: "Rincian Biaya", icon: ListOrdered, desc: "Perhitungan detail per personil" },
        { id: "riil", label: "Pengeluaran Riil", icon: FileCheck, desc: "Pernyataan biaya riil tanpa bukti" },
        {
          id: "spd",
          label: "SPPD Depan",
          icon: FileText,
          desc: header.enableLampiranSppd
            ? "1 lembar pelaksana ke-1 (mode Lampiran SPPD)"
            : "Surat Perjalanan Dinas lembar depan resmi",
        },
        ...(header.enableLampiranSppd
          ? [
              {
                id: "lampiran-spd",
                label: "Lampiran SPPD",
                icon: FileSpreadsheet,
                desc: "Daftar kolektif pelaksana (Lampiran IV)",
              },
            ]
          : []),
        { id: "rekap", label: "Rekap Perdin (48 Kolom)", icon: FileSpreadsheet, desc: "Database lengkap & ekspor Excel" },
      ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fade-in no-print overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-white/95 dark:bg-slate-900/95 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-2xl p-6 sm:p-8 space-y-6 my-8 backdrop-blur-xl">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-full text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-all cursor-pointer"
          title="Tutup & Tetap di Halaman Ini"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Milestone Header */}
        <div className="text-center space-y-2.5 pt-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-emerald-600 dark:text-emerald-400 mb-1">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {isCloudSynced
              ? `SPJ ${spjLabelShort} Tersimpan ke Cloud`
              : `SPJ ${spjLabelShort} Tersimpan Lokal`}
          </h2>
          {lastCloudSyncTime && isCloudSynced && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Disinkronkan pukul {lastCloudSyncTime}
            </p>
          )}
        </div>

        {/* SPJ Summary Card (Stage Summary) */}
        <div className="bg-slate-50/80 dark:bg-slate-800/60 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/60 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-800 dark:bg-slate-700 text-white font-mono">
                {header.idKegiatan || "KEG-BARU"}
              </span>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                Kategori {header.kategoriSpj || "A"}
              </span>
            </div>
            <div
              className={`flex items-center gap-1.5 text-xs font-medium px-2.5 py-0.5 rounded-md ${
                isCloudSynced
                  ? "text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80"
                  : "text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border border-amber-200/80"
              }`}
            >
              <CheckCircle2 className={`w-3.5 h-3.5 ${isCloudSynced ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}`} />
              <span>{isCloudSynced ? "Tersinkron Cloud" : "Tersimpan Lokal"}</span>
            </div>
          </div>

          <div className="space-y-1">
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Nama / Perihal Kegiatan:</p>
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100 line-clamp-2">
              {header.keteranganKegiatan || "Perjalanan Dinas Jabatan Inspektorat"}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1 text-xs">
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <MapPin className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
              <span className="truncate font-medium">{kotaTujuan}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <Calendar className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
              <span className="truncate font-medium">{formatDateIndo(header.tanggalSpd)}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <Users className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
              <span className="font-medium">
                {isSkTim
                  ? `${(header.skTimMembers || []).length} Penerima`
                  : isPengadaan
                  ? `${(header.pengadaanItems || []).length} Item`
                  : `${validRows.length} Personil`}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-200/60 dark:border-slate-800">
            <span className="text-xs text-slate-600 dark:text-slate-300 font-medium">Total Anggaran SPJ:</span>
            <span className="text-base font-extrabold text-slate-900 dark:text-slate-100 font-mono">
              Rp {totalBiaya.toLocaleString("id-ID")}
            </span>
          </div>
        </div>

        {/* Ready Documents Checklist */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-slate-900 dark:text-slate-100 tracking-wide uppercase">
              Dokumen Lengkap Siap Digunakan ({documentItems.length})
            </p>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Klik untuk langsung membuka</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {documentItems.map((doc) => {
              const Icon = doc.icon;
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateToTab(doc.id as ActiveTab);
                  }}
                  className="btn-tactile flex items-center justify-between p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-left transition-all group cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 group-hover:bg-blue-50 dark:group-hover:bg-blue-950/60 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="truncate">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate group-hover:text-blue-600 transition-colors">
                        {doc.label}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{doc.desc}</p>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Clear Action Buttons (The Game Loop Next Step) */}
        <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {/* Action 1: Cetak Seluruh Dokumen */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onPrintAll();
              }}
              className="btn-tactile flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-[#0071e3] hover:bg-[#0077ed] text-white text-xs font-bold shadow-md shadow-blue-500/20 transition-all cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Seluruh Dokumen SPJ</span>
            </button>

            {/* Action 2: Selesai & Buat SPJ Baru */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onCreateNewKegiatan();
              }}
              className="btn-tactile flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Selesai & Buat SPJ Baru</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {/* Action 3: Buka Daftar Kegiatan */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateToTab("kegiatan");
              }}
              className="btn-tactile flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-all cursor-pointer border border-slate-200 dark:border-slate-800"
            >
              <FolderKanban className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              <span>Buka Daftar Kegiatan (Menu Utama)</span>
            </button>

            {/* Action 4: Tetap di Halaman Ini */}
            <button
              type="button"
              onClick={onClose}
              className="btn-tactile flex items-center justify-center gap-1 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white text-xs font-medium transition-all cursor-pointer border border-slate-200 dark:border-slate-800"
            >
              <span>Tetap di Halaman Ini (Lanjut Edit)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
