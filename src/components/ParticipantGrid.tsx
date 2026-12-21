import React, { useState, useSyncExternalStore } from "react";
import {
  ParticipantRow,
  Pegawai,
  SbmRate,
  ActiveCostKey,
  ActiveUhKey,
  HeaderData,
} from "@/lib/types";
import { calculateRowTotal, findSbmByProvince } from "@/lib/calc";
import {
  getNextSpdNumber,
  getLatestRegisteredSpdNumber,
  formatSpdNumber,
  sequenceSpdNumbers,
} from "@/lib/spdHelper";
import {
  getPrimarySppdParticipant,
  shouldRecommendLampiranSppd,
} from "@/lib/lampiranSppdHelper";
import { resolveParticipantJabatan } from "@/lib/participantHelper";
import { ModalTiket, ModalHotel, ModalRiil, ModalSpjExtra } from "./Modals";
import { CurrencyInput } from "./CurrencyInput";
import { EmployeeSearchSelect } from "./EmployeeSearchSelect";
import {
  Users,
  Plus,
  Trash2,
  Plane,
  Hotel,
  DollarSign,
  FileSpreadsheet,
  Zap,
  Copy,
  CloudUpload,
  Check,
  CheckCircle2,
  RefreshCw,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  X,
  ArrowDownNarrowWide,
  ListOrdered,
} from "lucide-react";

interface ParticipantGridProps {
  rows: ParticipantRow[];
  setRows: React.Dispatch<React.SetStateAction<ParticipantRow[]>>;
  pegawaiList: Pegawai[];
  sbmList: SbmRate[];
  activeCols: Record<ActiveCostKey, boolean>;
  activeUh: Record<ActiveUhKey, boolean>;
  provinsiTujuan: string;
  header: HeaderData;
  setHeader?: React.Dispatch<React.SetStateAction<HeaderData>>;
  onOpenLampiranSppd?: () => void;
  isSaved?: boolean;
  hasChanges?: boolean;
  isSaving?: boolean;
  isCloudSynced?: boolean;
  lastCloudSyncTime?: string | null;
  saveFeedback?: { type: "success" | "error" | "info"; text: string } | null;
  onSaveOrUpdate?: () => void;
  onClearFeedback?: () => void;
}

const CURRENCY_BOX_CLASS =
  "relative flex items-center bg-[#f1f3f5] dark:bg-slate-800 focus-within:bg-white dark:focus-within:bg-slate-900 border border-slate-200 dark:border-slate-700 focus-within:border-slate-800 dark:focus-within:border-blue-500 rounded px-1.5 py-0.5 shadow-2xs transition-all";

export const ParticipantGrid: React.FC<ParticipantGridProps> = ({
  rows,
  setRows,
  pegawaiList,
  sbmList,
  activeCols,
  activeUh,
  provinsiTujuan,
  header,
  setHeader,
  onOpenLampiranSppd,
  isSaved = false,
  hasChanges = false,
  isSaving = false,
  isCloudSynced = false,
  lastCloudSyncTime = null,
  saveFeedback = null,
  onSaveOrUpdate,
  onClearFeedback,
}) => {
  const isMultiProv = Boolean(header.isMultiProvinsi && header.provinsiTujuan2);
  const currentSbm = isMultiProv ? undefined : findSbmByProvince(sbmList, provinsiTujuan);
  const sbmJakarta = findSbmByProvince(sbmList, header.berangkatDari || "DKI JAKARTA");

  // Opsi Tujuan Kota / Multi-Provinsi untuk dropdown tabel peserta
  const availableTujuanOptions = React.useMemo(() => {
    if (isMultiProv) {
      const list1 = (header.kotaTujuanList || []).filter(Boolean);
      const list2 = (header.kotaTujuanList2 || []).filter(Boolean);
      const prov1 = header.provinsiTujuan;
      const prov2 = header.provinsiTujuan2 || "";
      const opts: string[] = [];

      if (list1.length > 0 && list2.length > 0) {
        opts.push(`${list1.join(", ")} & ${list2.join(", ")}`);
        opts.push(`${list1.join(", ")} (${prov1}) & ${list2.join(", ")} (${prov2})`);
      }
      list1.forEach((k) => opts.push(`${k} (${prov1})`));
      list2.forEach((k) => opts.push(`${k} (${prov2})`));

      if (opts.length === 0) {
        opts.push(`${prov1} & ${prov2}`);
      }
      return Array.from(new Set(opts));
    }

    const list = (header.kotaTujuanList || []).filter(Boolean);
    if (list.length > 0) return list;
    return [header.provinsiTujuan];
  }, [header.provinsiTujuan, header.provinsiTujuan2, header.kotaTujuanList, header.kotaTujuanList2, isMultiProv]);

  // Modal States
  const [modalTiketRow, setModalTiketRow] = useState<ParticipantRow | null>(null);
  const [modalHotelRow, setModalHotelRow] = useState<ParticipantRow | null>(null);
  const [modalRiilRow, setModalRiilRow] = useState<ParticipantRow | null>(null);
  const [modalSpjRow, setModalSpjRow] = useState<ParticipantRow | null>(null);
  // Pantau sinkronisasi nomor SPD terakhir dari database lokal / cloud secara SSR-safe
  const latestSpdDb = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("spd-latest-updated", onStoreChange);
      window.addEventListener("storage", onStoreChange);
      return () => {
        window.removeEventListener("spd-latest-updated", onStoreChange);
        window.removeEventListener("storage", onStoreChange);
      };
    },
    () => getLatestRegisteredSpdNumber(),
    () => 0
  );

  const handleUpdateRow = (
    id: string,
    updates: Partial<ParticipantRow>,
    options?: {
      skipAutoTransport?: boolean;
      isCustomNominal?: boolean;
      forceRecalcPenginapan30?: boolean;
    }
  ) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const merged = { ...r, ...updates };
        return calculateRowTotal(merged, currentSbm, activeUh, activeCols, {
          sbmJakarta,
          skipAutoTransport: options?.skipAutoTransport,
          isCustomNominal: options?.isCustomNominal,
          forceRecalcPenginapan30: options?.forceRecalcPenginapan30,
          isMultiProvinsi: isMultiProv,
        });
      })
    );
  };

  const handleSelectPegawai = (id: string, nama: string) => {
    const existingRow = rows.find((r) => r.id === id);
    const keepUsing30 = Boolean(
      existingRow?.usePenginapan30 ?? (existingRow?.penginapan30 || 0) > 0
    );
    const found = pegawaiList.find((p) => p.nama === nama);
    if (found) {
      const resolvedJabatan = resolveParticipantJabatan({
        nama: found.nama,
        currentJabatan: existingRow?.jabatan,
        matchedPegawai: found,
        overwriteMatchedJabatan: true,
      });
      const isOfficial =
        found.jabatan?.toLowerCase().includes("inspektur") ||
        found.jabatan?.toLowerCase().includes("kepala") ||
        found.golongan?.startsWith("IV");

      let defaultSt = header.nomorStStaff || header.nomorStMaster || "";
      if (header.useDifferentStPejabat && header.nomorStPejabat && isOfficial) {
        defaultSt = header.nomorStPejabat;
      }

      handleUpdateRow(
        id,
        {
          kodeNama: found.kodeNama,
          nama: found.nama,
          nip: found.nip,
          golongan: found.golongan,
          jabatan: resolvedJabatan,
          isPejabat: isOfficial,
          nomorSt: defaultSt,
        },
        keepUsing30 ? { forceRecalcPenginapan30: true } : undefined
      );
    } else {
      const trimmedName = (nama || "").trim();
      const resolvedJabatan = resolveParticipantJabatan({
        nama: trimmedName,
        currentJabatan: existingRow?.jabatan,
      });
      handleUpdateRow(
        id,
        {
          kodeNama: "",
          nama: nama || "",
          nip: "",
          golongan: "",
          jabatan: resolvedJabatan,
          isPejabat: false,
          nomorSt: trimmedName
            ? existingRow?.nomorSt || header.nomorStStaff || header.nomorStMaster || ""
            : "",
        },
        keepUsing30 ? { forceRecalcPenginapan30: true } : undefined
      );
    }
  };

  const handleAddRow = () => {
    const nextNum = rows.length + 1;
    const newId = `row_${nextNum}`;
    const lastRow = rows.length > 0 ? rows[rows.length - 1] : undefined;
    const nextSpd = lastRow
      ? getNextSpdNumber(lastRow.nomorSpd)
      : formatSpdNumber(getLatestRegisteredSpdNumber() + 1);

    const defaultTujuanKota = isMultiProv
      ? availableTujuanOptions[0] || ""
      : (header.kotaTujuanList?.[0] || "");
    const defaultTujuanProv = isMultiProv
      ? `${header.provinsiTujuan} & ${header.provinsiTujuan2}`
      : provinsiTujuan;

    const newRow: ParticipantRow = {
      id: newId,
      kodeNama: "",
      nama: "",
      nip: "",
      golongan: "",
      jabatan: "",
      tujuanKota: defaultTujuanKota,
      tujuanProvinsi: defaultTujuanProv,
      tanggalMulai: new Date().toISOString().split("T")[0],
      tanggalSelesai: new Date().toISOString().split("T")[0],
      lamaHari: 1,
      nomorSt: "",
      nomorSpd: nextSpd,
      hariUhBiasa: activeUh.uhBiasa ? (lastRow?.hariUhBiasa ?? 1) : 0,
      biayaUhBiasa: isMultiProv ? (lastRow?.biayaUhBiasa ?? 0) : (activeUh.uhBiasa ? (lastRow?.hariUhBiasa ?? 1) * (currentSbm?.uhBiasa || 0) : 0),
      hariUhBiasa60: activeUh.uhBiasa60 ? (lastRow?.hariUhBiasa60 ?? 1) : 0,
      biayaUhBiasa60: isMultiProv ? (lastRow?.biayaUhBiasa60 ?? 0) : (activeUh.uhBiasa60 ? Math.round((lastRow?.hariUhBiasa60 ?? 1) * (currentSbm?.uhBiasa || 0) * 0.6) : 0),
      hariUhBiasa40: activeUh.uhBiasa40 ? (lastRow?.hariUhBiasa40 ?? 1) : 0,
      biayaUhBiasa40: isMultiProv ? (lastRow?.biayaUhBiasa40 ?? 0) : (activeUh.uhBiasa40 ? Math.round((lastRow?.hariUhBiasa40 ?? 1) * (currentSbm?.uhBiasa || 0) * 0.4) : 0),
      hariUhHalfday: activeUh.uhHalfday ? (lastRow?.hariUhHalfday ?? 1) : 0,
      biayaUhHalfday: isMultiProv ? (lastRow?.biayaUhHalfday ?? 0) : (activeUh.uhHalfday ? (lastRow?.hariUhHalfday ?? 1) * (currentSbm?.uhHalfday || 0) : 0),
      hariUhFullboard: activeUh.uhFullboard ? (lastRow?.hariUhFullboard ?? 1) : 0,
      biayaUhFullboard: isMultiProv ? (lastRow?.biayaUhFullboard ?? 0) : (activeUh.uhFullboard ? (lastRow?.hariUhFullboard ?? 1) * (currentSbm?.uhFullboard || 0) : 0),
      hariUhDiklat: activeUh.uhDiklat ? (lastRow?.hariUhDiklat ?? 1) : 0,
      biayaUhDiklat: activeUh.uhDiklat ? (lastRow?.biayaUhDiklat ?? 0) : 0,
      tiket: 0,
      dukunganTransportasi: 0,
      transportasiDarat: 0,
      transportasiLokal: 0,
      transportJakartaPp: 0,
      transportDaerahPp: 0,
      hotel: 0,
      penginapan30: 0,
      usePenginapan30: false,
      malamPenginapan30: 0,
      fulldayMeeting: 0,
      fullboardMeeting: 0,
      representatif: 0,
      belanjaBahan: 0,
      pengRill: 0,
      riilItems: [],
      totalJumlah: 0,
    };

    setRows((prev) => [...prev, calculateRowTotal(newRow, currentSbm, activeUh, activeCols, { sbmJakarta, isMultiProvinsi: isMultiProv })]);
  };

  const handleDuplicateLastRow = () => {
    if (rows.length === 0) return;
    const lastRow = rows[rows.length - 1];
    const nextNum = rows.length + 1;
    const newId = `row_${nextNum}`;
    const nextSpd = getNextSpdNumber(lastRow.nomorSpd);

    const newRow: ParticipantRow = {
      ...lastRow,
      id: newId,
      nomorSpd: nextSpd,
      nama: "",
      kodeNama: "",
      nip: "",
      golongan: "",
      jabatan: lastRow.jabatan || "",
      isPejabat: false,
      penginapan30: 0,
      usePenginapan30: false,
      malamPenginapan30: 0,
      hotelList: lastRow.hotelList ? JSON.parse(JSON.stringify(lastRow.hotelList)) : undefined,
    };
    setRows((prev) => [...prev, calculateRowTotal(newRow, currentSbm, activeUh, activeCols, { sbmJakarta, isMultiProvinsi: isMultiProv })]);
  };

  const isRowUsingPenginapan30 = (r: ParticipantRow): boolean =>
    Boolean(r.usePenginapan30 ?? (r.penginapan30 || 0) > 0);

  const getDefaultMalamPenginapan30 = (r: ParticipantRow): number =>
    r.malamPenginapan30 && r.malamPenginapan30 > 0
      ? r.malamPenginapan30
      : r.malamHotel && r.malamHotel > 0
      ? r.malamHotel
      : Math.max(1, (r.lamaHari || 1) - 1);

  const allUsingPenginapan30 =
    rows.length > 0 && rows.every((r) => isRowUsingPenginapan30(r));

  const handleToggleAllPenginapan30 = () => {
    const nextEnable = !allUsingPenginapan30;
    setRows((prev) =>
      prev.map((r) => {
        if (!nextEnable) {
          return calculateRowTotal(
            { ...r, usePenginapan30: false, malamPenginapan30: 0, penginapan30: 0 },
            currentSbm,
            activeUh,
            activeCols,
            { sbmJakarta, isMultiProvinsi: isMultiProv }
          );
        }
        return calculateRowTotal(
          {
            ...r,
            usePenginapan30: true,
            malamPenginapan30: getDefaultMalamPenginapan30(r),
          },
          currentSbm,
          activeUh,
          activeCols,
          { sbmJakarta, isMultiProvinsi: isMultiProv, forceRecalcPenginapan30: true }
        );
      })
    );
  };

  const handleSequenceSpdNumbers = (customStart?: string | number) => {
    if (rows.length === 0) return;
    const sequenced = sequenceSpdNumbers(rows, customStart);
    setRows(sequenced);
  };

  const handleSyncDatesAndCityToAll = () => {
    if (rows.length <= 1) return;
    const firstRow = rows[0];
    const { tanggalMulai, tanggalSelesai, tujuanKota, tujuanProvinsi } = firstRow;

    setRows((prev) =>
      prev.map((r, idx) => {
        if (idx === 0) return r;
        const merged: ParticipantRow = {
          ...r,
          tanggalMulai,
          tanggalSelesai,
          tujuanKota,
          tujuanProvinsi: tujuanProvinsi || provinsiTujuan,
        };
        return calculateRowTotal(merged, currentSbm, activeUh, activeCols, { sbmJakarta });
      })
    );
  };

  const handleRemoveRow = (id: string) => {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const grandTotal = rows.reduce((acc, r) => acc + (r.totalJumlah || 0), 0);
  const totalHari = rows.reduce((acc, r) => acc + (r.lamaHari || 0), 0);

  return (
    <section className="glass-base rounded-2xl p-5 md:p-6 space-y-5">
      {/* Section Header & Ergonomic Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-200/70 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center justify-center">
            <Users className="w-3.5 h-3.5" />
          </div>
          <div className="flex items-center gap-2">
            <h2 className="text-xs md:text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Rincian Peserta &amp; Perhitungan Biaya
            </h2>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
              {rows.length} pegawai
            </span>
          </div>
        </div>

        {/* Quick Batch Actions */}
        <div className="flex flex-wrap items-center gap-1.5">
          {rows.length > 1 && (
            <button
              type="button"
              onClick={() => handleSequenceSpdNumbers()}
              className="btn-tactile inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-800 text-xs font-medium cursor-pointer transition-all shadow-2xs"
              title="Urutkan No. SPD secara berurutan (+1) mulai dari Baris 1 ke bawah"
            >
              <ListOrdered className="w-3 h-3 text-slate-600 dark:text-slate-300" />
              <span>Urutkan No. SPD</span>
            </button>
          )}

          {rows.length > 1 && (
            <button
              type="button"
              onClick={handleSyncDatesAndCityToAll}
              className="btn-tactile inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-800 text-xs font-medium cursor-pointer transition-all shadow-2xs"
              title="Salin tanggal dan kota tujuan dari Pegawai Baris 1 ke semua baris peserta lainnya"
            >
              <Zap className="w-3 h-3 text-slate-600 dark:text-slate-300" />
              <span>Samakan Tgl & Kota</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDuplicateLastRow}
            className="btn-tactile inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-800 text-xs font-medium cursor-pointer transition-all shadow-2xs"
            title="Tambah baris baru dengan menyalin pengaturan tanggal, kota, dan transport baris sebelumnya"
          >
            <Copy className="w-3 h-3 text-slate-600 dark:text-slate-300" />
            <span>Duplikat Baris</span>
          </button>

          {setHeader && (
            <button
              type="button"
              onClick={() =>
                setHeader((prev) => ({
                  ...prev,
                  enableLampiranSppd: !prev.enableLampiranSppd,
                }))
              }
              aria-pressed={Boolean(header.enableLampiranSppd)}
              className={`btn-tactile inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer transition-all border shadow-2xs ${
                header.enableLampiranSppd
                  ? "bg-blue-50 dark:bg-blue-950/60 text-[#0071e3] dark:text-blue-300 border-blue-300 dark:border-blue-800 font-semibold"
                  : "bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-800"
              }`}
              title="Aktifkan/nonaktifkan dokumen opsional 7. Lampiran SPPD (disarankan jika peserta > 5 orang)"
            >
              {header.enableLampiranSppd ? (
                <Check className="w-3 h-3 shrink-0" />
              ) : (
                <FileSpreadsheet className="w-3 h-3 text-slate-600 dark:text-slate-300 shrink-0" />
              )}
              <span>Lampiran SPPD</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleAddRow}
            className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#0071e3] hover:bg-[#0077ed] text-white text-xs font-semibold cursor-pointer shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Pegawai</span>
          </button>

          {/* Action Simpan Data / Update Data */}
          {onSaveOrUpdate && (
            <>
              <div className="h-4 w-[1px] bg-slate-200/90 dark:bg-slate-700 mx-0.5" />
              {!isSaved ? (
                <button
                  type="button"
                  onClick={onSaveOrUpdate}
                  disabled={isSaving}
                  className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-1 rounded-lg bg-[#0071e3] hover:bg-[#0077ed] text-white text-xs font-semibold cursor-pointer shadow-2xs transition-all disabled:opacity-50"
                  title="Simpan data rincian peserta ke Rekap Perdin"
                >
                  <CloudUpload className={`w-3.5 h-3.5 ${isSaving ? "animate-bounce" : ""}`} />
                  <span>{isSaving ? "Menyimpan..." : "Simpan Data"}</span>
                </button>
              ) : hasChanges || !isCloudSynced ? (
                <button
                  type="button"
                  onClick={onSaveOrUpdate}
                  disabled={isSaving}
                  className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer shadow-2xs transition-all disabled:opacity-50"
                  title={
                    hasChanges
                      ? "Ada perubahan data! Klik untuk memperbarui Rekap Perdin & Cloud"
                      : "Data baru tersimpan di perangkat ini — klik untuk mengirim ulang ke Database Cloud"
                  }
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSaving ? "animate-spin" : ""}`} />
                  <span>
                    {isSaving
                      ? "Mengirim..."
                      : !isCloudSynced
                      ? "Kirim Ulang ke Cloud"
                      : "Update Data"}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSaveOrUpdate}
                  disabled={isSaving}
                  className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer transition-all disabled:opacity-50"
                  title="Data telah tersimpan di Rekap Perdin & Google Spreadsheet"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Data Tersimpan</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {setHeader && shouldRecommendLampiranSppd(rows) && !header.enableLampiranSppd && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-900/70 text-xs text-slate-700 dark:text-slate-200">
          <div className="flex items-center gap-2 min-w-0">
            <FileSpreadsheet className="w-4 h-4 text-[#0071e3] dark:text-blue-400 shrink-0" />
            <span>
              Peserta perjalanan dinas lebih dari 5 orang (<strong>{rows.length} pegawai</strong>). Aktifkan <strong>Lampiran SPPD</strong> jika SPPD Depan cukup 1 lembar untuk pelaksana pertama.
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              setHeader((prev) => ({
                ...prev,
                enableLampiranSppd: true,
              }))
            }
            className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0071e3] hover:bg-[#0077ed] text-white text-xs font-semibold cursor-pointer shadow-2xs shrink-0"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Aktifkan Lampiran SPPD</span>
          </button>
        </div>
      )}

      {setHeader && header.enableLampiranSppd && (() => {
        const primary = getPrimarySppdParticipant(rows);
        const primaryName = primary?.nama || primary?.namaExternal || "Pegawai Baris 1";
        return (
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/90 dark:border-slate-700/80 text-xs text-slate-700 dark:text-slate-200">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-[#0071e3] dark:text-blue-400 shrink-0" />
              <span>
                <strong>Mode Lampiran SPPD Aktif:</strong> SPPD Depan mencetak 1 lembar atas nama <strong>{primaryName}</strong>, sedangkan seluruh <strong>{rows.length} pelaksana</strong> tercantum di Lampiran SPPD.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onOpenLampiranSppd && (
                <button
                  type="button"
                  onClick={onOpenLampiranSppd}
                  className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#0071e3] hover:bg-[#0077ed] text-white text-xs font-semibold cursor-pointer"
                >
                  <span>Buka Lampiran SPPD</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setHeader((prev) => ({
                    ...prev,
                    enableLampiranSppd: false,
                  }))
                }
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer"
              >
                Nonaktifkan
              </button>
            </div>
          </div>
        );
      })()}

      {isMultiProv && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-50/90 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200 text-xs shadow-2xs">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong>Mode Penugasan Lintas 2 Provinsi Aktif ({header.provinsiTujuan} & {header.provinsiTujuan2}):</strong> Sesuai instruksi, tarif SBM tidak diinput otomatis. Anda dapat menentukan dan menginput nominal Uang Harian & Biaya Transportasi secara mandiri pada masing-masing kolom peserta.
          </span>
        </div>
      )}

      {/* Process Table Container with Smooth Horizontal Scroll & Sticky Columns */}
      <div className="overflow-x-auto rounded-xl border border-slate-200/70 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 shadow-2xs">
        <table className="w-full text-left text-xs border-collapse min-w-max">
          <thead>
            <tr className="bg-slate-50/90 dark:bg-slate-800/70 border-b border-slate-200/70 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold whitespace-nowrap text-[11px]">
              <th className="p-2.5 w-12 min-w-[48px] text-center sticky left-0 bg-slate-50 dark:bg-slate-800 z-20 shadow-[1px_0_3px_rgba(0,0,0,0.03)]">
                No
              </th>
              <th className="p-2.5 w-64 min-w-[240px] sticky left-12 bg-slate-50 dark:bg-slate-800 z-20 shadow-[2px_0_4px_rgba(0,0,0,0.04)]">
                Nama Pegawai
              </th>
              <th className="p-2.5 w-44 min-w-[170px]">Gol / Jabatan</th>
              <th className="p-2.5 w-24 min-w-[88px] text-center" title="Nomor SPD/SPPD berlaku per kepala/pelaksana dinas">
                <div className="flex items-center justify-center gap-1">
                  <span>No. SPD</span>
                  <button
                    type="button"
                    onClick={() => handleSequenceSpdNumbers()}
                    className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 dark:text-slate-500 hover:text-blue-600 transition-colors cursor-pointer"
                    title="Urutkan No. SPD berurutan (+1) dari Baris 1 ke bawah"
                  >
                    <ArrowDownNarrowWide className="w-3 h-3" />
                  </button>
                </div>
                {latestSpdDb > 0 && (
                  <div
                    className="text-[9px] font-mono text-slate-400 dark:text-slate-500 font-normal leading-tight cursor-pointer hover:text-blue-600 transition-colors"
                    title={`Nomor SPD terakhir di database: #${latestSpdDb}. Klik untuk mulai baris 1 dari #${latestSpdDb + 1}`}
                    onClick={() => handleSequenceSpdNumbers(formatSpdNumber(latestSpdDb + 1))}
                  >
                    DB: #{latestSpdDb}
                  </div>
                )}
              </th>
              <th className="p-2.5 w-48 min-w-[180px]">Nomor ST</th>
              <th className="p-2.5 w-44 min-w-[160px] text-center">Nomor Komponen</th>
              <th className="p-2.5 w-24 min-w-[95px] text-center">Kode Akun</th>
              <th className="p-2.5 w-28 min-w-[105px] text-center" title="Kode Item Detail DIPA">Item Detail</th>
              <th className="p-2.5 w-36 min-w-[135px]">Kota Tujuan</th>
              <th className="p-2.5 w-32 min-w-[130px]">Tgl Berangkat</th>
              <th className="p-2.5 w-32 min-w-[130px]">Tgl Pulang</th>
              <th className="p-2.5 w-16 min-w-[60px] text-center" title="Lama Perjalanan Dinas Kalender">Durasi</th>

              {/* Dynamic Cost & UH Columns */}
              {activeUh.uhBiasa && <th className="p-2.5 w-48 min-w-[185px] text-right">UH Biasa (Hari & Rp)</th>}
              {activeUh.uhBiasa60 && <th className="p-2.5 w-48 min-w-[185px] text-right">UH 60% (Hari & Rp)</th>}
              {activeUh.uhBiasa40 && <th className="p-2.5 w-48 min-w-[185px] text-right">UH 40% (Hari & Rp)</th>}
              {activeUh.uhHalfday && <th className="p-2.5 w-48 min-w-[185px] text-right">UH Halfday (Hari & Rp)</th>}
              {activeUh.uhFullboard && <th className="p-2.5 w-48 min-w-[185px] text-right">UH Fullboard (Hari & Rp)</th>}
              {activeUh.uhDiklat && (
                <th
                  className="p-2.5 w-48 min-w-[185px] text-right"
                  title="Uang Harian Diklat memiliki SBM tersendiri (isi hari & nominal manual)"
                >
                  UH Diklat (Hari & Rp)
                </th>
              )}

              {activeCols.tiket && <th className="p-2.5 w-28 min-w-[110px] text-center">Tiket PP</th>}
              {activeCols.dukunganTransportasi && <th className="p-2.5 w-32 min-w-[125px] text-right">Duk. Transport</th>}
              {activeCols.transportasiDarat && <th className="p-2.5 w-36 min-w-[140px] text-right">Trans. Darat (Rp)</th>}
              {activeCols.transportasiLokal && <th className="p-2.5 w-36 min-w-[140px] text-right">Trans. Lokal (Rp)</th>}
              {activeCols.transportJakartaPp && (
                <th className="p-2.5 w-36 min-w-[140px] text-right" title="Transport Taksi Jakarta Pulang-Pergi (2x Tarif SBM Taksi Bandara)">
                  <div>Jakarta PP (Rp)</div>
                  <div className="text-[9.5px] font-normal text-slate-400 font-mono">2x SBM JKT</div>
                </th>
              )}
              {activeCols.transportDaerahPp && (
                <th className="p-2.5 w-36 min-w-[140px] text-right" title={isMultiProv ? "Transport Taksi Daerah (Multi-Provinsi: Input Manual)" : `Transport Taksi Daerah Tujuan Pulang-Pergi (2x Tarif SBM Taksi Bandara ${provinsiTujuan || ""})`}>
                  <div>Daerah PP (Rp)</div>
                  <div className="text-[9.5px] font-normal text-slate-400 font-mono">
                    {isMultiProv ? "Manual" : "2x SBM Daerah"}
                  </div>
                </th>
              )}
              {activeCols.hotel && <th className="p-2.5 w-28 min-w-[110px] text-center">Hotel</th>}
              {activeCols.penginapan30 && (
                <th
                  className="p-2.5 w-56 min-w-[225px] text-right"
                  title="Diatur per pegawai (tidak otomatis untuk semua). Pegawai yang dinas ke kota asalnya dapat dibiarkan Tidak / Rp 0."
                >
                  <div className="flex items-center justify-end gap-2">
                    <span>Penginapan 30%</span>
                    {rows.length > 1 && (
                      <button
                        type="button"
                        onClick={handleToggleAllPenginapan30}
                        className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 cursor-pointer transition-colors"
                        title="Aktifkan / kosongkan Penginapan 30% untuk semua pegawai"
                      >
                        {allUsingPenginapan30 ? "Kosongkan" : "Pilih Semua"}
                      </button>
                    )}
                  </div>
                </th>
              )}
              {activeCols.pengRill && <th className="p-2.5 w-28 min-w-[110px] text-center">Peng. Riil</th>}
              {activeCols.fulldayMeeting && <th className="p-2.5 w-32 min-w-[125px] text-right">Fullday (Rp)</th>}
              {activeCols.fullboardMeeting && <th className="p-2.5 w-32 min-w-[125px] text-right">Fullboard (Rp)</th>}
              {activeCols.representatif && <th className="p-2.5 w-32 min-w-[125px] text-right">Representatif (Rp)</th>}
              {activeCols.belanjaBahan && <th className="p-2.5 w-32 min-w-[125px] text-right">Belanja Bahan</th>}

              <th className="p-2.5 w-36 min-w-[145px] text-right font-bold text-slate-800 dark:text-slate-200 bg-slate-100/70 dark:bg-slate-800">
                Total Jumlah
              </th>
              <th className="p-2.5 w-12 min-w-[48px] text-center"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/60">
            {rows.map((row, idx) => (
              <tr
                key={row.id}
                className="hover:bg-white/80 dark:hover:bg-slate-800/70 transition-colors duration-150 group"
              >
                {/* No (Sticky) */}
                <td className="p-2.5 text-center font-medium text-slate-400 dark:text-slate-500 sticky left-0 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800 z-10 shadow-[1px_0_3px_rgba(0,0,0,0.03)] text-xs">
                  {idx + 1}
                </td>

                {/* Nama Pegawai Searchable Combobox (Sticky) */}
                <td className="p-2 w-64 min-w-[240px] sticky left-12 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800 z-10 shadow-[2px_0_4px_rgba(0,0,0,0.04)]">
                  <EmployeeSearchSelect
                    value={row.nama}
                    nip={row.nip}
                    pegawaiList={pegawaiList}
                    onSelect={(selectedName) => handleSelectPegawai(row.id, selectedName)}
                  />
                </td>

                {/* Gol / Jabatan */}
                <td className="p-2 w-48 min-w-[185px]">
                  {row.nama || row.namaExternal || row.jabatan ? (
                    <div className="flex items-center gap-1.5">
                      {row.golongan && (
                        <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 shrink-0">
                          {row.golongan}
                        </span>
                      )}
                      <input
                        type="text"
                        value={row.jabatan || ""}
                        onChange={(e) => handleUpdateRow(row.id, { jabatan: e.target.value })}
                        placeholder="Staf"
                        className="input-glass w-full h-8 px-2 text-[11px] font-normal text-slate-700 dark:text-slate-200 min-w-[110px]"
                        title="Jabatan peserta (default 'Staf' jika belum terdaftar, bisa diketik/ubah bebas)"
                      />
                    </div>
                  ) : (
                    <span className="text-slate-300 dark:text-slate-600 italic text-[11px]">—</span>
                  )}
                </td>

                {/* No. SPD */}
                <td className="p-2 w-24 min-w-[85px]">
                  <input
                    type="text"
                    value={row.nomorSpd || ""}
                    onChange={(e) => handleUpdateRow(row.id, { nomorSpd: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleSequenceSpdNumbers();
                      }
                    }}
                    placeholder="01"
                    className="input-glass w-full h-8 px-1.5 text-center font-mono font-semibold text-xs"
                    title="Nomor SPD pelaksana ini (tekan Enter untuk mengurutkan ke bawah)"
                  />
                </td>

                {/* Nomor ST */}
                <td className="p-2 w-48 min-w-[180px]">
                  <div className="space-y-1">
                    <input
                      type="text"
                      value={row.nomorSt || ""}
                      onChange={(e) => handleUpdateRow(row.id, { nomorSt: e.target.value })}
                      placeholder={header.nomorStStaff || header.nomorStMaster || "ST-..."}
                      className="input-glass w-full h-8 px-2 font-mono text-[11px] font-normal"
                    />
                    {header.useDifferentStPejabat && (
                      <div className="flex items-center gap-1 text-[9px]">
                        <span className="text-slate-400 dark:text-slate-500">Pilih:</span>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateRow(row.id, {
                              isPejabat: false,
                              nomorSt: header.nomorStStaff || header.nomorStMaster || "",
                            })
                          }
                          className={`px-1.5 py-0.5 rounded transition-all cursor-pointer font-medium ${
                            !row.isPejabat
                              ? "bg-[#0071e3] text-white font-semibold"
                              : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
                          }`}
                        >
                          ST Staf
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateRow(row.id, {
                              isPejabat: true,
                              nomorSt: header.nomorStPejabat || header.nomorStStaff || header.nomorStMaster || "",
                            })
                          }
                          className={`px-1.5 py-0.5 rounded transition-all cursor-pointer font-medium ${
                            row.isPejabat
                              ? "bg-[#0071e3] text-white font-semibold"
                              : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                          }`}
                        >
                          ST Pejabat
                        </button>
                      </div>
                    )}
                  </div>
                </td>

                {/* Nomor Komponen */}
                <td className="p-2 w-44 min-w-[160px] text-center font-mono text-slate-700 dark:text-slate-300">
                  <span
                    className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-800 text-[11px] font-medium"
                    title={
                      header.nomorKomp
                        ? `${header.nomorKomp}${header.detailKomponen ? ` - ${header.detailKomponen}` : ""}`
                        : "Belum dipilih"
                    }
                  >
                    {header.nomorKomp || "-"}
                  </span>
                </td>

                {/* Kode Akun */}
                <td className="p-2 w-24 min-w-[95px] text-center font-mono text-slate-700 dark:text-slate-300">
                  <span
                    className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-800 text-[11px]"
                    title={header.nomorMak || "Belum dipilih"}
                  >
                    {header.nomorMak || "-"}
                  </span>
                </td>

                {/* Item Detail */}
                <td className="p-2 w-28 min-w-[105px] text-center font-mono text-slate-700 dark:text-slate-300">
                  <span
                    className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-800 text-[11px] font-semibold text-slate-800 dark:text-slate-200"
                    title={
                      header.itemDetail
                        ? `${header.itemDetail}${header.keteranganItemDetail ? ` - ${header.keteranganItemDetail}` : ""}`
                        : "Belum diisi"
                    }
                  >
                    {header.itemDetail || "-"}
                  </span>
                </td>

                {/* Kota Tujuan */}
                <td className="p-2 w-36 min-w-[135px]">
                  <select
                    value={row.tujuanKota || availableTujuanOptions[0] || ""}
                    onChange={(e) => handleUpdateRow(row.id, { tujuanKota: e.target.value })}
                    className="input-glass w-full h-8 px-2 text-xs font-medium cursor-pointer"
                  >
                    {availableTujuanOptions.map((k, idx) => (
                      <option key={`${k}-${idx}`} value={k}>
                        {k}
                      </option>
                    ))}
                    {row.tujuanKota && !availableTujuanOptions.includes(row.tujuanKota) && (
                      <option value={row.tujuanKota}>{row.tujuanKota}</option>
                    )}
                  </select>
                </td>

                {/* Tgl Berangkat */}
                <td className="p-2 w-32 min-w-[130px]">
                  <input
                    type="date"
                    value={row.tanggalMulai}
                    onChange={(e) => handleUpdateRow(row.id, { tanggalMulai: e.target.value })}
                    className="input-glass w-full h-8 px-1.5 text-xs cursor-pointer"
                  />
                </td>

                {/* Tgl Pulang */}
                <td className="p-2 w-32 min-w-[130px]">
                  <input
                    type="date"
                    value={row.tanggalSelesai}
                    onChange={(e) => handleUpdateRow(row.id, { tanggalSelesai: e.target.value })}
                    className="input-glass w-full h-8 px-1.5 text-xs cursor-pointer"
                  />
                </td>

                {/* Durasi Perjalanan Dinas */}
                <td className="p-2 w-16 min-w-[60px] text-center font-mono font-medium text-slate-700 dark:text-slate-300">
                  {row.lamaHari} hr
                </td>

                {/* UH Biasa */}
                {activeUh.uhBiasa && (
                  <td className="p-2 w-48 min-w-[185px] text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200/80 dark:border-slate-800 shadow-2xs" title="Jumlah hari uang harian yang dibayarkan">
                        <input
                          type="number"
                          min={0}
                          value={row.hariUhBiasa !== undefined ? row.hariUhBiasa : row.lamaHari}
                          onChange={(e) => {
                            const newHari = Math.max(0, parseInt(e.target.value) || 0);
                            const rate = currentSbm?.uhBiasa || 0;
                            handleUpdateRow(row.id, {
                              hariUhBiasa: newHari,
                              biayaUhBiasa: isMultiProv ? (row.biayaUhBiasa || 0) : newHari * rate,
                            });
                          }}
                          className="w-8 h-5 text-center font-mono font-bold text-xs bg-transparent focus:outline-none"
                        />
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">hr</span>
                      </div>
                      <div className={CURRENCY_BOX_CLASS}>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium mr-1 select-none">Rp</span>
                        <CurrencyInput
                          value={row.biayaUhBiasa}
                          onChange={(val) => handleUpdateRow(row.id, { biayaUhBiasa: val }, { isCustomNominal: true })}
                          className="w-20 text-right font-mono font-medium text-xs bg-transparent focus:outline-none text-slate-900 dark:text-slate-100"
                          placeholder="0"
                          title="Nominal Uang Harian (Editable: dapat disesuaikan bila dipotong uang makan/lainnya)"
                        />
                      </div>
                    </div>
                  </td>
                )}

                {/* UH 60% */}
                {activeUh.uhBiasa60 && (
                  <td className="p-2 w-48 min-w-[185px] text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200/80 dark:border-slate-800 shadow-2xs" title="Jumlah hari UH 60% yang dibayarkan">
                        <input
                          type="number"
                          min={0}
                          value={row.hariUhBiasa60 !== undefined ? row.hariUhBiasa60 : row.lamaHari}
                          onChange={(e) => {
                            const newHari = Math.max(0, parseInt(e.target.value) || 0);
                            const rate = currentSbm?.uhBiasa || 0;
                            handleUpdateRow(row.id, {
                              hariUhBiasa60: newHari,
                              biayaUhBiasa60: isMultiProv ? (row.biayaUhBiasa60 || 0) : Math.round(newHari * rate * 0.6),
                            });
                          }}
                          className="w-8 h-5 text-center font-mono font-bold text-xs bg-transparent focus:outline-none"
                        />
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">hr</span>
                      </div>
                      <div className={CURRENCY_BOX_CLASS}>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium mr-1 select-none">Rp</span>
                        <CurrencyInput
                          value={row.biayaUhBiasa60}
                          onChange={(val) => handleUpdateRow(row.id, { biayaUhBiasa60: val }, { isCustomNominal: true })}
                          className="w-20 text-right font-mono font-medium text-xs bg-transparent focus:outline-none text-slate-900 dark:text-slate-100"
                          placeholder="0"
                          title="Nominal UH 60% (Editable: dapat disesuaikan)"
                        />
                      </div>
                    </div>
                  </td>
                )}

                {/* UH 40% */}
                {activeUh.uhBiasa40 && (
                  <td className="p-2 w-48 min-w-[185px] text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200/80 dark:border-slate-800 shadow-2xs" title="Jumlah hari UH 40% yang dibayarkan">
                        <input
                          type="number"
                          min={0}
                          value={row.hariUhBiasa40 !== undefined ? row.hariUhBiasa40 : row.lamaHari}
                          onChange={(e) => {
                            const newHari = Math.max(0, parseInt(e.target.value) || 0);
                            const rate = currentSbm?.uhBiasa || 0;
                            handleUpdateRow(row.id, {
                              hariUhBiasa40: newHari,
                              biayaUhBiasa40: isMultiProv ? (row.biayaUhBiasa40 || 0) : Math.round(newHari * rate * 0.4),
                            });
                          }}
                          className="w-8 h-5 text-center font-mono font-bold text-xs bg-transparent focus:outline-none"
                        />
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">hr</span>
                      </div>
                      <div className={CURRENCY_BOX_CLASS}>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium mr-1 select-none">Rp</span>
                        <CurrencyInput
                          value={row.biayaUhBiasa40 || 0}
                          onChange={(val) => handleUpdateRow(row.id, { biayaUhBiasa40: val }, { isCustomNominal: true })}
                          className="w-20 text-right font-mono font-medium text-xs bg-transparent focus:outline-none text-slate-900 dark:text-slate-100"
                          placeholder="0"
                          title="Nominal UH 40% (Editable: dapat disesuaikan)"
                        />
                      </div>
                    </div>
                  </td>
                )}

                {/* UH Halfday */}
                {activeUh.uhHalfday && (
                  <td className="p-2 w-48 min-w-[185px] text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200/80 dark:border-slate-800 shadow-2xs" title="Jumlah hari UH Halfday yang dibayarkan">
                        <input
                          type="number"
                          min={0}
                          value={row.hariUhHalfday !== undefined ? row.hariUhHalfday : row.lamaHari}
                          onChange={(e) => {
                            const newHari = Math.max(0, parseInt(e.target.value) || 0);
                            const rate = currentSbm?.uhHalfday || 0;
                            handleUpdateRow(row.id, {
                              hariUhHalfday: newHari,
                              biayaUhHalfday: isMultiProv ? (row.biayaUhHalfday || 0) : newHari * rate,
                            });
                          }}
                          className="w-8 h-5 text-center font-mono font-bold text-xs bg-transparent focus:outline-none"
                        />
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">hr</span>
                      </div>
                      <div className={CURRENCY_BOX_CLASS}>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium mr-1 select-none">Rp</span>
                        <CurrencyInput
                          value={row.biayaUhHalfday}
                          onChange={(val) => handleUpdateRow(row.id, { biayaUhHalfday: val }, { isCustomNominal: true })}
                          className="w-20 text-right font-mono font-medium text-xs bg-transparent focus:outline-none text-slate-900 dark:text-slate-100"
                          placeholder="0"
                          title="Nominal UH Halfday (Editable: dapat disesuaikan)"
                        />
                      </div>
                    </div>
                  </td>
                )}

                {/* UH Fullboard */}
                {activeUh.uhFullboard && (
                  <td className="p-2 w-48 min-w-[185px] text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200/80 dark:border-slate-800 shadow-2xs" title="Jumlah hari UH Fullboard yang dibayarkan">
                        <input
                          type="number"
                          min={0}
                          value={row.hariUhFullboard !== undefined ? row.hariUhFullboard : row.lamaHari}
                          onChange={(e) => {
                            const newHari = Math.max(0, parseInt(e.target.value) || 0);
                            const rate = currentSbm?.uhFullboard || 0;
                            handleUpdateRow(row.id, {
                              hariUhFullboard: newHari,
                              biayaUhFullboard: isMultiProv ? (row.biayaUhFullboard || 0) : newHari * rate,
                            });
                          }}
                          className="w-8 h-5 text-center font-mono font-bold text-xs bg-transparent focus:outline-none"
                        />
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">hr</span>
                      </div>
                      <div className={CURRENCY_BOX_CLASS}>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium mr-1 select-none">Rp</span>
                        <CurrencyInput
                          value={row.biayaUhFullboard}
                          onChange={(val) => handleUpdateRow(row.id, { biayaUhFullboard: val }, { isCustomNominal: true })}
                          className="w-20 text-right font-mono font-medium text-xs bg-transparent focus:outline-none text-slate-900 dark:text-slate-100"
                          placeholder="0"
                          title="Nominal UH Fullboard (Editable: dapat disesuaikan)"
                        />
                      </div>
                    </div>
                  </td>
                )}

                {/* UH Diklat (Input Manual + Hari) */}
                {activeUh.uhDiklat && (
                  <td className="p-2 w-48 min-w-[185px] text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200/80 dark:border-slate-800 shadow-2xs" title="Jumlah hari UH Diklat yang dibayarkan">
                        <input
                          type="number"
                          min={0}
                          value={row.hariUhDiklat !== undefined ? row.hariUhDiklat : row.lamaHari}
                          onChange={(e) => {
                            const newHari = Math.max(0, parseInt(e.target.value) || 0);
                            handleUpdateRow(row.id, {
                              hariUhDiklat: newHari,
                            });
                          }}
                          className="w-8 h-5 text-center font-mono font-bold text-xs bg-transparent focus:outline-none"
                        />
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">hr</span>
                      </div>
                      <div className={CURRENCY_BOX_CLASS}>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium mr-1 select-none">Rp</span>
                        <CurrencyInput
                          value={row.biayaUhDiklat || 0}
                          onChange={(val) => handleUpdateRow(row.id, { biayaUhDiklat: val }, { isCustomNominal: true })}
                          className="w-20 text-right font-mono font-medium text-xs bg-transparent focus:outline-none text-slate-900 dark:text-slate-100"
                          placeholder="0"
                          title="Nominal UH Diklat (Input manual sesuai SBM Diklat)"
                        />
                      </div>
                    </div>
                  </td>
                )}

                {/* Tiket Modal Trigger */}
                {activeCols.tiket && (
                  <td className="p-2 w-28 min-w-[110px] text-center">
                    <button
                      type="button"
                      onClick={() => setModalTiketRow(row)}
                      className={`btn-tactile inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer border transition-all ${
                        row.tiket > 0
                          ? "bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-semibold"
                          : "glass-control text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          row.tiket > 0 ? "bg-[#0071e3]" : "bg-slate-300"
                        }`}
                      />
                      <Plane className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                      <span>{row.tiket > 0 ? `Rp ${(row.tiket / 1000).toFixed(0)}k` : "Input"}</span>
                    </button>
                  </td>
                )}

                {/* Dukungan Transport */}
                {activeCols.dukunganTransportasi && (
                  <td className="p-2 w-32 min-w-[125px]">
                    <CurrencyInput
                      value={row.dukunganTransportasi}
                      onChange={(val) => handleUpdateRow(row.id, { dukunganTransportasi: val })}
                      className="input-glass w-full h-8 px-2 text-right font-mono font-medium text-xs"
                      placeholder="0"
                    />
                  </td>
                )}

                {/* Trans. Darat */}
                {activeCols.transportasiDarat && (
                  <td className="p-2 w-36 min-w-[140px]">
                    <CurrencyInput
                      value={row.transportasiDarat}
                      onChange={(val) => handleUpdateRow(row.id, { transportasiDarat: val })}
                      className="input-glass w-full h-8 px-2 text-right font-mono font-medium text-xs"
                      placeholder="0"
                    />
                  </td>
                )}

                {/* Trans. Lokal */}
                {activeCols.transportasiLokal && (
                  <td className="p-2 w-36 min-w-[140px]">
                    <CurrencyInput
                      value={row.transportasiLokal}
                      onChange={(val) => handleUpdateRow(row.id, { transportasiLokal: val })}
                      className="input-glass w-full h-8 px-2 text-right font-mono font-medium text-xs"
                      placeholder="0"
                    />
                  </td>
                )}

                {/* Trans. Jakarta PP */}
                {activeCols.transportJakartaPp && (
                  <td className="p-2 w-36 min-w-[140px]">
                    <CurrencyInput
                      value={row.transportJakartaPp}
                      onChange={(val) => handleUpdateRow(row.id, { transportJakartaPp: val }, { skipAutoTransport: true })}
                      className="input-glass w-full h-8 px-2 text-right font-mono font-medium text-xs"
                      placeholder="0"
                    />
                  </td>
                )}

                {/* Trans. Daerah PP */}
                {activeCols.transportDaerahPp && (
                  <td className="p-2 w-36 min-w-[140px]">
                    <CurrencyInput
                      value={row.transportDaerahPp}
                      onChange={(val) => handleUpdateRow(row.id, { transportDaerahPp: val }, { skipAutoTransport: true })}
                      className="input-glass w-full h-8 px-2 text-right font-mono font-medium text-xs"
                      placeholder="0"
                    />
                  </td>
                )}

                {/* Hotel Modal Trigger */}
                {activeCols.hotel && (
                  <td className="p-2 w-28 min-w-[110px] text-center">
                    <button
                      type="button"
                      onClick={() => setModalHotelRow(row)}
                      title={
                        row.hotelList && row.hotelList.length > 1
                          ? `${row.hotelList.length} Hotel: ${row.hotelList.map((h) => h.namaHotel || "Hotel").join(", ")}`
                          : row.namaHotel || "Input Rincian Hotel / Penginapan"
                      }
                      className={`btn-tactile inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer border transition-all ${
                        row.hotel > 0
                          ? "bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-semibold"
                          : "glass-control text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          row.hotel > 0 ? "bg-[#0071e3]" : "bg-slate-300"
                        }`}
                      />
                      <Hotel className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                      <span>
                        {row.hotel > 0
                          ? `${row.hotelList && row.hotelList.length > 1 ? `[${row.hotelList.length} Htl] ` : ""}Rp ${(row.hotel / 1000).toFixed(0)}k`
                          : "Input"}
                      </span>
                    </button>
                  </td>
                )}

                {/* Penginapan 30% (Per Pegawai — Tidak Pukul Rata) */}
                {activeCols.penginapan30 && (() => {
                  const isUsing30 = isRowUsingPenginapan30(row);
                  const displayMalam =
                    row.malamPenginapan30 !== undefined
                      ? row.malamPenginapan30
                      : getDefaultMalamPenginapan30(row);

                  return (
                    <td className="p-2 w-56 min-w-[225px] text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <label
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[10px] font-semibold cursor-pointer select-none transition-colors shrink-0 ${
                            isUsing30
                              ? "bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100"
                              : "bg-white text-slate-500 border-slate-200 hover:border-slate-300 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-700"
                          }`}
                          title={
                            isUsing30
                              ? "Aktif untuk pegawai ini (klik untuk menonaktifkan bila tidak memakai penginapan)"
                              : "Tidak memakai Penginapan 30% (klik untuk mengaktifkan bagi pegawai ini)"
                          }
                        >
                          <input
                            type="checkbox"
                            checked={isUsing30}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              if (!checked) {
                                handleUpdateRow(row.id, {
                                  usePenginapan30: false,
                                  malamPenginapan30: 0,
                                  penginapan30: 0,
                                });
                              } else {
                                handleUpdateRow(
                                  row.id,
                                  {
                                    usePenginapan30: true,
                                    malamPenginapan30: getDefaultMalamPenginapan30(row),
                                  },
                                  { forceRecalcPenginapan30: true }
                                );
                              }
                            }}
                            className="sr-only"
                          />
                          <span>{isUsing30 ? "Pakai" : "Tidak"}</span>
                        </label>

                        {isUsing30 ? (
                          <>
                            <div
                              className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200/80 dark:border-slate-800 shadow-2xs"
                              title="Jumlah malam Penginapan 30%"
                            >
                              <input
                                type="number"
                                min={0}
                                value={displayMalam}
                                onChange={(e) => {
                                  const newMalam = Math.max(
                                    0,
                                    parseInt(e.target.value, 10) || 0
                                  );
                                  handleUpdateRow(
                                    row.id,
                                    {
                                      usePenginapan30: true,
                                      malamPenginapan30: newMalam,
                                      ...(newMalam === 0 ? { penginapan30: 0 } : {}),
                                    },
                                    { forceRecalcPenginapan30: true }
                                  );
                                }}
                                className="w-7 h-5 text-center font-mono font-bold text-xs bg-transparent focus:outline-none"
                              />
                              <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">
                                mlm
                              </span>
                            </div>

                            <div className={CURRENCY_BOX_CLASS}>
                              <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium mr-1 select-none">
                                Rp
                              </span>
                              <CurrencyInput
                                value={row.penginapan30 || 0}
                                onChange={(val) =>
                                  handleUpdateRow(
                                    row.id,
                                    {
                                      usePenginapan30: true,
                                      penginapan30: val,
                                    },
                                    { isCustomNominal: true }
                                  )
                                }
                                className="w-20 text-right font-mono font-medium text-xs bg-transparent focus:outline-none text-slate-900 dark:text-slate-100"
                                placeholder="0"
                                title="Nominal Penginapan 30% (otomatis mlm × 30% SBM, dapat diedit manual)"
                              />
                            </div>
                          </>
                        ) : (
                          <span className="text-xs font-mono text-slate-400 dark:text-slate-500 px-1.5 whitespace-nowrap">
                            Rp 0
                          </span>
                        )}
                      </div>
                    </td>
                  );
                })()}

                {/* Peng. Riil Modal Trigger */}
                {activeCols.pengRill && (
                  <td className="p-2 w-28 min-w-[110px] text-center">
                    <button
                      type="button"
                      onClick={() => setModalRiilRow(row)}
                      className={`btn-tactile inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer border transition-all ${
                        row.pengRill > 0
                          ? "bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-semibold"
                          : "glass-control text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          row.pengRill > 0 ? "bg-[#0071e3]" : "bg-slate-300"
                        }`}
                      />
                      <DollarSign className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                      <span>{row.pengRill > 0 ? `Rp ${(row.pengRill / 1000).toFixed(0)}k` : "Input"}</span>
                    </button>
                  </td>
                )}

                {/* Fullday */}
                {activeCols.fulldayMeeting && (
                  <td className="p-2 w-32 min-w-[125px]">
                    <CurrencyInput
                      value={row.fulldayMeeting}
                      onChange={(val) => handleUpdateRow(row.id, { fulldayMeeting: val })}
                      className="input-glass w-full h-8 px-2 text-right font-mono font-medium text-xs"
                      placeholder="0"
                    />
                  </td>
                )}

                {/* Fullboard */}
                {activeCols.fullboardMeeting && (
                  <td className="p-2 w-32 min-w-[125px]">
                    <CurrencyInput
                      value={row.fullboardMeeting}
                      onChange={(val) => handleUpdateRow(row.id, { fullboardMeeting: val })}
                      className="input-glass w-full h-8 px-2 text-right font-mono font-medium text-xs"
                      placeholder="0"
                    />
                  </td>
                )}

                {/* Representatif */}
                {activeCols.representatif && (
                  <td className="p-2 w-32 min-w-[125px]">
                    <CurrencyInput
                      value={row.representatif}
                      onChange={(val) => handleUpdateRow(row.id, { representatif: val })}
                      className="input-glass w-full h-8 px-2 text-right font-mono font-medium text-xs"
                      placeholder="0"
                    />
                  </td>
                )}

                {/* Belanja Bahan */}
                {activeCols.belanjaBahan && (
                  <td className="p-2 w-32 min-w-[125px]">
                    <CurrencyInput
                      value={row.belanjaBahan}
                      onChange={(val) => handleUpdateRow(row.id, { belanjaBahan: val })}
                      className="input-glass w-full h-8 px-2 text-right font-mono font-medium text-xs"
                      placeholder="0"
                    />
                  </td>
                )}

                {/* Total Jumlah Row */}
                <td className="p-2.5 w-36 min-w-[145px] text-right font-mono font-bold text-slate-900 dark:text-slate-100 bg-slate-100/50 dark:bg-slate-800 whitespace-nowrap text-xs">
                  Rp {row.totalJumlah.toLocaleString("id-ID")}
                </td>

                {/* Actions (SPJ Details & Delete) */}
                <td className="p-2 w-12 min-w-[48px] text-center">
                  <div className="flex items-center justify-center gap-1">
                    <button
                      type="button"
                      onClick={() => setModalSpjRow(row)}
                      className="p-1 rounded text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer transition-colors"
                      title="Edit Data Tambahan SPJ & Rekap Perdin"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                    </button>
                    {rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveRow(row.id)}
                        className="p-1 rounded text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer transition-colors"
                        title="Hapus Pegawai Ini"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100/80 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-xs whitespace-nowrap">
              <td colSpan={12} className="p-3 text-right">
                Total Keseluruhan ({rows.length} Pegawai): &nbsp;&nbsp;
                <span className="font-mono text-slate-900 dark:text-slate-100">{totalHari} hr</span>
              </td>
              <td colSpan={100} className="p-3 text-right font-mono font-bold text-sm text-slate-900 dark:text-slate-100">
                Rp {grandTotal.toLocaleString("id-ID")}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Save & Update Status & Action Bar */}
      {onSaveOrUpdate && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 shadow-2xs">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                !isSaved
                  ? "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                  : hasChanges || !isCloudSynced
                  ? "bg-amber-50 dark:bg-amber-950/50 text-amber-600 border border-amber-200/60"
                  : "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 border border-emerald-200/60"
              }`}
            >
              {!isSaved ? (
                <CloudUpload className="w-4 h-4" />
              ) : hasChanges || !isCloudSynced ? (
                <AlertCircle className="w-4 h-4" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {!isSaved
                    ? "Draft belum tersimpan di Rekap Perdin"
                    : hasChanges
                    ? "Terdapat perubahan belum disimpan"
                    : !isCloudSynced
                    ? "Tersimpan lokal, belum tersinkron ke Cloud"
                    : `Tersimpan & tersinkron Cloud${lastCloudSyncTime ? ` · ${lastCloudSyncTime}` : ""}`}
                </span>
                <span
                  className={`text-[10.5px] font-medium px-2 py-0.5 rounded-md ${
                    !isSaved
                      ? "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                      : hasChanges || !isCloudSynced
                      ? "bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300"
                      : "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300"
                  }`}
                >
                  {!isSaved
                    ? "Draft"
                    : hasChanges
                    ? "Perlu Update"
                    : !isCloudSynced
                    ? "Lokal Saja"
                    : "Tersinkron"}
                </span>
              </div>
            </div>
          </div>

          {/* Action Button */}
          <div className="flex items-center justify-end gap-2 shrink-0">
            {!isSaved ? (
              <button
                type="button"
                onClick={onSaveOrUpdate}
                disabled={isSaving}
                className="btn-tactile inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0071e3] hover:bg-[#0077ed] text-white text-xs font-semibold cursor-pointer shadow-2xs disabled:opacity-50 transition-all"
              >
                <CloudUpload className="w-4 h-4" />
                <span>{isSaving ? "Menyimpan..." : "Simpan Data"}</span>
              </button>
            ) : hasChanges || !isCloudSynced ? (
              <button
                type="button"
                onClick={onSaveOrUpdate}
                disabled={isSaving}
                className="btn-tactile inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer shadow-2xs disabled:opacity-50 transition-all"
              >
                <RefreshCw className={`w-4 h-4 ${isSaving ? "animate-spin" : ""}`} />
                <span>
                  {isSaving
                    ? "Mengirim..."
                    : !isCloudSynced
                    ? "Kirim Ulang ke Cloud"
                    : "Update Data"}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSaveOrUpdate}
                disabled={isSaving}
                className="btn-tactile inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer transition-all disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Data Tersimpan</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Save Feedback Banner */}
      {saveFeedback && (
        <div
          className={`flex items-center justify-between gap-2 p-3 rounded-xl border text-xs ${
            saveFeedback.type === "success"
              ? "bg-emerald-50/90 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200"
              : saveFeedback.type === "error"
              ? "bg-rose-50/90 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/70 text-rose-900 dark:text-rose-200"
              : "bg-blue-50/90 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800/70 text-blue-900 dark:text-blue-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {saveFeedback.type === "success" && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
            {saveFeedback.type === "error" && <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />}
            <span className="font-medium">{saveFeedback.text}</span>
          </div>
          {onClearFeedback && (
            <button
              type="button"
              onClick={onClearFeedback}
              className="p-1 rounded hover:bg-black/5 cursor-pointer text-slate-500 dark:text-slate-400"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Modals Container */}
      {modalTiketRow && (
        <ModalTiket
          row={modalTiketRow}
          isOpen={true}
          onClose={() => setModalTiketRow(null)}
          onSave={(total, pergi, pulang, boardingPass, pergiList, pulangList) => {
            handleUpdateRow(modalTiketRow.id, {
              tiket: total,
              tiketDetailPergi: pergi,
              tiketDetailPulang: pulang,
              tiketPergiList: pergiList,
              tiketPulangList: pulangList,
              boardingPass: boardingPass,
            });
            setModalTiketRow(null);
          }}
        />
      )}

      {modalHotelRow && (
        <ModalHotel
          row={modalHotelRow}
          isOpen={true}
          onClose={() => setModalHotelRow(null)}
          onSave={(
            total,
            namaHotel,
            rate,
            malam,
            checkIn,
            checkOut,
            kotaHotel,
            noBillFolio,
            noKamar,
            hotelList,
            applyToAll
          ) => {
            const updates = {
              hotel: total,
              namaHotel: namaHotel,
              rateHotel: rate,
              malamHotel: malam,
              checkInHotel: checkIn,
              checkOutHotel: checkOut,
              kotaHotel: kotaHotel,
              noBillFolio: noBillFolio,
              noKamar: noKamar,
              hotelList: hotelList,
            };

            if (applyToAll && rows.length > 1) {
              setRows((prev) =>
                prev.map((r) => {
                  const merged = { ...r, ...updates };
                  return calculateRowTotal(merged, currentSbm, activeUh, activeCols, {
                    sbmJakarta,
                    isMultiProvinsi: isMultiProv,
                  });
                })
              );
            } else {
              handleUpdateRow(modalHotelRow.id, updates);
            }
            setModalHotelRow(null);
          }}
        />
      )}

      {modalRiilRow && (
        <ModalRiil
          row={modalRiilRow}
          berangkatDari={header.berangkatDari}
          isOpen={true}
          onClose={() => setModalRiilRow(null)}
          onSave={(items) => {
            const totalRiil = items.reduce((acc, it) => acc + (Number(it.amount) || 0), 0);
            handleUpdateRow(modalRiilRow.id, {
              riilItems: items,
              pengRill: totalRiil,
            });
            setModalRiilRow(null);
          }}
        />
      )}

      {modalSpjRow && (
        <ModalSpjExtra
          row={modalSpjRow}
          isOpen={true}
          onClose={() => setModalSpjRow(null)}
          onSave={(data) => {
            const nextJabatan = data.namaExternal?.trim()
              ? resolveParticipantJabatan({
                  nama: data.namaExternal,
                  currentJabatan: modalSpjRow.jabatan,
                })
              : modalSpjRow.jabatan;
            handleUpdateRow(modalSpjRow.id, {
              namaExternal: data.namaExternal,
              jabatan: nextJabatan,
              sewaKendaraan: data.sewaKendaraan,
              taksiBandara: data.taksiBandara,
              biayaReschedule: data.biayaReschedule,
              kurs: data.kurs,
              pengembalian: data.pengembalian,
            });
            setModalSpjRow(null);
          }}
        />
      )}
    </section>
  );
};
