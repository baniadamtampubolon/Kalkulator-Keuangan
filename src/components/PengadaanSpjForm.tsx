"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  HeaderData,
  NarsumSubType,
  NomorMemo,
  Pegawai,
  PengadaanItemRow,
  PengadaanTaxConfig,
  SkTimMemberRow,
} from "@/lib/types";
import {
  LIST_NOMOR_KOMPONEN,
  LIST_NOMOR_MAK,
  OPSI_PERIHAL_MEMORANDUM,
  getItemDetailsForMak,
  getCustomItemDetails,
  getItemDetailByKode,
  saveCustomItemDetail,
  normalizeKomponenCode,
  ItemDetailItem,
} from "@/data/mak_akun";
import { CurrencyInput } from "./CurrencyInput";
import {
  calculatePengadaanTotals,
  calculateSkTimTotals,
  computeSkTimMemberRow,
  formatNominalExcel,
  formatPegawaiBankRekening,
  getDefaultPengadaanItems,
  getDefaultSkTimMembers,
  getNarsumMode,
  getPengadaanExampleItems,
  getPengadaanItemSubTotal,
  getDefaultPengadaanTax,
  getPengadaanScenarioPresets,
  getSkTimExampleMembers,
  getSpjTypeMeta,
  isSkTimHeader,
  PengadaanScenarioPreset,
  SK_TIM_DEFAULT_MAK,
  SK_TIM_DEFAULT_PERIHAL,
  SK_TIM_DEFAULT_URAIAN,
} from "@/lib/pengadaanHelper";
import {
  getDefaultMemoNumber,
  getMonthRoman,
  parseMemoNumberParts,
  updateMemoNumberWithDate,
} from "@/lib/calc";
import { getMemoAssignStatus } from "@/lib/memoHelper";
import {
  DEFAULT_UNREGISTERED_JABATAN,
  resolveParticipantJabatan,
} from "@/lib/participantHelper";
import { terbilang } from "@/lib/terbilang";
import {
  ClipboardPaste,
  FileText,
  Landmark,
  Users2,
  Plus,
  Copy,
  Trash2,
  Check,
  Loader2,
  Clock,
  AlertTriangle,
  BookmarkCheck,
  FolderKanban,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Save,
  CloudUpload,
  RefreshCw,
  Receipt,
  FileSpreadsheet,
} from "lucide-react";

interface PengadaanSpjFormProps {
  header: HeaderData;
  setHeader: React.Dispatch<React.SetStateAction<HeaderData>>;
  memoList: NomorMemo[];
  pegawaiList: Pegawai[];
  onGenerateMemoNumber: () => void | Promise<void>;
  isReservingMemo?: boolean;
  memoReserveFeedback?: { type: "success" | "error" | "info"; text: string } | null;
  onClearMemoFeedback?: () => void;
  onOpenDaftarKegiatan?: () => void;
  onOpenDaftarMemo?: () => void;
  editingOriginalId?: string | null;
  isSaved: boolean;
  hasChanges: boolean;
  isSaving: boolean;
  isCloudSynced?: boolean;
  lastCloudSyncTime?: string | null;
  saveFeedback: { type: "success" | "error" | "info"; text: string } | null;
  onSaveOrUpdate: () => void;
  onClearFeedback: () => void;
  onNavigateTab: (tab: "kwitansi" | "memorandum" | "nominatif" | "tanda-terima") => void;
}

export const PengadaanSpjForm: React.FC<PengadaanSpjFormProps> = ({
  header,
  setHeader,
  memoList,
  pegawaiList,
  onGenerateMemoNumber,
  isReservingMemo = false,
  memoReserveFeedback = null,
  onClearMemoFeedback,
  onOpenDaftarKegiatan,
  onOpenDaftarMemo,
  editingOriginalId,
  isSaved,
  hasChanges,
  isSaving,
  isCloudSynced = false,
  lastCloudSyncTime = null,
  saveFeedback,
  onSaveOrUpdate,
  onClearFeedback,
  onNavigateTab,
}) => {
  const spjType = header.spjType || "KONSUMSI";
  const isMeeting = spjType === "MEETING";
  const isDiklatSpj = spjType === "DIKLAT";
  const narsumMode = getNarsumMode(header);
  const isSkTim = isSkTimHeader(header);
  const spjMeta = getSpjTypeMeta(spjType);
  const targetRekapSheetName =
    spjType === "KONSUMSI"
      ? "REKAP_SPJ_KONSUMSI"
      : spjType === "SEWA"
        ? "REKAP_SPJ_SEWA_KENDARAAN"
        : spjType === "DIKLAT"
          ? "REKAP_SPJ_NARSUM"
          : spjType === "MEETING"
            ? "REKAP_SPJ_PAKET_MEETING"
            : "REKAP_SPJ_ATK_SEMKIT";
  const scenarioPresets = useMemo(() => getPengadaanScenarioPresets(spjType), [spjType]);

  const [customItems, setCustomItems] = useState<ItemDetailItem[]>([]);
  const [isMounted, setIsMounted] = useState(false);
  const [isManualKomponen, setIsManualKomponen] = useState(false);
  const [isCustomPerihalMemo, setIsCustomPerihalMemo] = useState(false);
  const [uniformSatuan, setUniformSatuan] = useState<number>(500000);
  const [uniformPphPercent, setUniformPphPercent] = useState<number>(15);
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkPasteText, setBulkPasteText] = useState("");
  const [bulkPasteFeedback, setBulkPasteFeedback] = useState<string | null>(null);

  const normalizedKomp = useMemo(() => {
    const raw = normalizeKomponenCode(header.nomorKomp);
    if (raw && LIST_NOMOR_KOMPONEN.some((k) => k.kode === raw)) {
      return raw;
    }
    return raw || "";
  }, [header.nomorKomp]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setIsMounted(true);
      try {
        setCustomItems(getCustomItemDetails());
      } catch {
        // ignore
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Ensure pengadaanItems and pengadaanTax exist
  const items: PengadaanItemRow[] = useMemo(() => {
    if (header.pengadaanItems && header.pengadaanItems.length > 0) {
      return header.pengadaanItems;
    }
    return getDefaultPengadaanItems(spjType);
  }, [header.pengadaanItems, spjType]);

  const tax: PengadaanTaxConfig = useMemo(() => {
    if (header.pengadaanTax) {
      return header.pengadaanTax;
    }
    const defaultNama = header.penanggungJawabNama || "Reni Sutaryo, S.Si., M.Adm.Pemb";
    const foundPeg = pegawaiList.find(
      (p) => p.nama.toLowerCase() === defaultNama.toLowerCase()
    );
    return getDefaultPengadaanTax(
      spjType,
      defaultNama,
      header.penanggungJawabNip || foundPeg?.nip || "19791126200604 2 014",
      formatPegawaiBankRekening(foundPeg)
    );
  }, [header.pengadaanTax, spjType, header.penanggungJawabNama, header.penanggungJawabNip, pegawaiList]);

  const skTimMembers: SkTimMemberRow[] = useMemo(() => {
    if (header.skTimMembers && header.skTimMembers.length > 0) {
      return header.skTimMembers;
    }
    return getDefaultSkTimMembers();
  }, [header.skTimMembers]);

  const computedSkTimMembers = useMemo(
    () => skTimMembers.map(computeSkTimMemberRow),
    [skTimMembers]
  );

  const calc = useMemo(
    () => (isSkTim ? calculateSkTimTotals(skTimMembers) : calculatePengadaanTotals(items, tax)),
    [isSkTim, skTimMembers, items, tax]
  );

  const availableItemDetails = useMemo(() => {
    return getItemDetailsForMak(
      normalizedKomp,
      header.nomorMak || spjMeta.defaultMak,
      isMounted ? customItems : []
    );
  }, [normalizedKomp, header.nomorMak, spjMeta.defaultMak, isMounted, customItems]);

  const memoParts = useMemo(() => {
    return parseMemoNumberParts(header.nomorMemo, header.tanggalMemo);
  }, [header.nomorMemo, header.tanggalMemo]);

  const currentMemoRomanMonth = useMemo(() => {
    return getMonthRoman(header.tanggalMemo) || getMonthRoman(new Date()) || "XI";
  }, [header.tanggalMemo]);

  const currentMemoYear = useMemo(() => {
    if (header.tanggalMemo) {
      const d = new Date(header.tanggalMemo);
      if (!isNaN(d.getTime())) return String(d.getFullYear());
    }
    return String(new Date().getFullYear());
  }, [header.tanggalMemo]);

  const memoAssignState = useMemo(
    () =>
      getMemoAssignStatus({
        memoList,
        seqNumber: memoParts.seqNumber,
        nomorMemo: header.nomorMemo,
        reservedMemo: header.reservedMemo,
        idKegiatan: header.idKegiatan,
        romanMonth: currentMemoRomanMonth,
        year: currentMemoYear,
      }),
    [memoList, memoParts.seqNumber, header.nomorMemo, header.reservedMemo, header.idKegiatan, currentMemoRomanMonth, currentMemoYear]
  );

  const handleChangeHeader = <K extends keyof HeaderData>(field: K, value: HeaderData[K]) => {
    if (field === "tanggalMemo" && typeof value === "string") {
      setHeader((prev) => {
        const next = { ...prev, [field]: value };
        const currentMemo = prev.nomorMemo || getDefaultMemoNumber(value, "xxx");
        next.nomorMemo = updateMemoNumberWithDate(currentMemo, value);
        return next;
      });
      return;
    }
    setHeader((prev) => ({ ...prev, [field]: value }));
  };

  const handleUpdateItems = (nextItems: PengadaanItemRow[]) => {
    const normalized = nextItems.map((it, idx) => ({
      ...it,
      id: it.id || `${spjType.toLowerCase()}-${idx + 1}`,
      no: idx + 1,
      subTotal: getPengadaanItemSubTotal(it),
    }));
    setHeader((prev) => ({
      ...prev,
      pengadaanItems: normalized,
    }));
  };

  const handleItemFieldChange = (
    index: number,
    field: keyof PengadaanItemRow,
    value: string | number
  ) => {
    const updated = [...items];
    const current = { ...updated[index], [field]: value };
    current.subTotal = getPengadaanItemSubTotal(current);
    updated[index] = current;
    handleUpdateItems(updated);
  };

  const handleAddRow = () => {
    const nextNo = items.length + 1;
    const last = items[items.length - 1];
    const newRow: PengadaanItemRow = {
      id: `${spjType.toLowerCase()}-${nextNo}`,
      no: nextNo,
      uraian: "",
      ...(isMeeting
        ? {
          tanggal: last?.tanggal || "",
          jumlahHari: last?.jumlahHari !== undefined ? last.jumlahHari : 1,
        }
        : {}),
      hargaSatuan: 0,
      jumlah: 1,
      satuan: spjMeta.defaultSatuan,
      subTotal: 0,
      ppnJenis: tax.ppnMode !== "NONE" ? "INCLUDE" : "NONE",
    };
    handleUpdateItems([...items, newRow]);
  };

  const handleDuplicateLastRow = () => {
    if (items.length === 0) {
      handleAddRow();
      return;
    }
    const last = items[items.length - 1];
    const nextNo = items.length + 1;
    const duplicated: PengadaanItemRow = {
      ...last,
      id: `${spjType.toLowerCase()}-${nextNo}`,
      no: nextNo,
      subTotal: getPengadaanItemSubTotal(last),
    };
    handleUpdateItems([...items, duplicated]);
  };

  const handleRemoveRow = (index: number) => {
    if (items.length <= 1) return;
    const filtered = items.filter((_, i) => i !== index);
    handleUpdateItems(filtered);
  };

  const handleApplyScenarioPreset = (preset: PengadaanScenarioPreset) => {
    const nextTax: PengadaanTaxConfig = {
      ...tax,
      ppnMode: preset.ppnMode,
      pphType: preset.pphType,
    };
    setHeader((prev) => ({
      ...prev,
      pengadaanItems: preset.items.map((it, idx) => ({
        ...it,
        id: `${spjType.toLowerCase()}-${idx + 1}`,
        no: idx + 1,
        subTotal: getPengadaanItemSubTotal(it),
      })),
      pengadaanTax: nextTax,
    }));
  };

  const handleResetDefaultItems = () => {
    const defItems = getDefaultPengadaanItems(spjType);
    const defTax = getDefaultPengadaanTax(
      spjType,
      tax.penerimaNama || header.penanggungJawabNama,
      tax.penerimaNip || header.penanggungJawabNip,
      tax.rekeningTransfer
    );
    setHeader((prev) => ({
      ...prev,
      keteranganKegiatan: "",
      nomorKomp: "",
      detailKomponen: "",
      itemDetail: "",
      keteranganItemDetail: "",
      pengadaanItems: defItems,
      pengadaanTax: defTax,
    }));
  };

  const handleLoadExampleItems = () => {
    const exItems = getPengadaanExampleItems(spjType);
    setHeader((prev) => ({
      ...prev,
      keteranganKegiatan: prev.keteranganKegiatan || spjMeta.defaultUraianKegiatan,
      pengadaanItems: exItems,
    }));
  };

  const handleSwitchNarsumMode = (mode: NarsumSubType) => {
    if (mode === narsumMode) return;
    setHeader((prev) => {
      const prevPerihal = (prev.keteranganMemo || "").trim();
      const nextPerihal =
        mode === "SK_TIM"
          ? !prevPerihal || prevPerihal === spjMeta.defaultPerihalMemo
            ? SK_TIM_DEFAULT_PERIHAL
            : prevPerihal
          : !prevPerihal || prevPerihal === SK_TIM_DEFAULT_PERIHAL
            ? spjMeta.defaultPerihalMemo
            : prevPerihal;

      const nextMak =
        mode === "SK_TIM"
          ? !prev.nomorMak || prev.nomorMak === spjMeta.defaultMak
            ? SK_TIM_DEFAULT_MAK
            : prev.nomorMak
          : !prev.nomorMak || prev.nomorMak === SK_TIM_DEFAULT_MAK
            ? spjMeta.defaultMak
            : prev.nomorMak;

      return {
        ...prev,
        narsumMode: mode,
        keteranganMemo: nextPerihal,
        nomorMak: nextMak,
        skTimMembers:
          prev.skTimMembers && prev.skTimMembers.length > 0
            ? prev.skTimMembers
            : getDefaultSkTimMembers(),
      };
    });
  };

  const handleUpdateSkTimMembers = (newMembers: SkTimMemberRow[]) => {
    setHeader((prev) => ({
      ...prev,
      skTimMembers: newMembers,
    }));
  };

  const handleSkTimNameChange = (index: number, nama: string) => {
    const updated = [...skTimMembers];
    const current = { ...updated[index], nama };
    const matchedPegawai = pegawaiList.find(
      (p) => p.nama.trim().toLowerCase() === nama.trim().toLowerCase()
    );
    if (nama.trim() !== "") {
      current.jabatan = resolveParticipantJabatan({
        nama,
        currentJabatan: current.jabatan,
        matchedPegawai,
        overwriteMatchedJabatan:
          current.jabatan.trim() === "" ||
          current.jabatan.trim() === DEFAULT_UNREGISTERED_JABATAN,
      });
    }
    if (matchedPegawai) {
      if (matchedPegawai.golongan?.startsWith("IV")) {
        current.pphPercent = 15;
        delete current.pphAmount;
      } else if (
        matchedPegawai.golongan?.startsWith("III") ||
        matchedPegawai.golongan?.startsWith("II")
      ) {
        current.pphPercent = 5;
        delete current.pphAmount;
      }
    }
    updated[index] = current;
    handleUpdateSkTimMembers(updated);
  };

  const handleSkTimFieldChange = (
    index: number,
    field: keyof SkTimMemberRow,
    value: string | number | undefined
  ) => {
    const updated = [...skTimMembers];
    const nextRow: SkTimMemberRow = { ...updated[index], [field]: value };
    if (field === "satuan" || field === "pphPercent") {
      delete nextRow.pphAmount;
    }
    updated[index] = nextRow;
    handleUpdateSkTimMembers(updated);
  };

  const handleAddSkTimRow = () => {
    const last = skTimMembers[skTimMembers.length - 1];
    const nextNo = skTimMembers.length + 1;
    const newRow: SkTimMemberRow = {
      id: `sktim-${Date.now()}-${nextNo}`,
      nama: "",
      jabatan: "",
      satuan: last?.satuan || uniformSatuan || 0,
      pphPercent: last?.pphPercent !== undefined ? last.pphPercent : 15,
    };
    handleUpdateSkTimMembers([...skTimMembers, newRow]);
  };

  const handleDuplicateLastSkTimRow = () => {
    if (skTimMembers.length === 0) {
      handleAddSkTimRow();
      return;
    }
    const last = skTimMembers[skTimMembers.length - 1];
    const duplicated: SkTimMemberRow = {
      ...last,
      id: `sktim-${Date.now()}-${skTimMembers.length + 1}`,
      nama: "",
    };
    handleUpdateSkTimMembers([...skTimMembers, duplicated]);
  };

  const handleRemoveSkTimRow = (index: number) => {
    if (skTimMembers.length <= 1) return;
    handleUpdateSkTimMembers(skTimMembers.filter((_, i) => i !== index));
  };

  const handleResetSkTimMembers = () => {
    setBulkPasteFeedback(null);
    handleUpdateSkTimMembers(getDefaultSkTimMembers());
  };

  const handleLoadSkTimExample = () => {
    setBulkPasteFeedback(null);
    const exMembers = getSkTimExampleMembers();
    setHeader((prev) => ({
      ...prev,
      keteranganKegiatan:
        prev.keteranganKegiatan ||
        "Pembayaran Honorarium Gugus Tugas Optimalisasi Manajemen Risiko Pembangunan Nasional Lintas Sektor Atas Koperasi Desa/Kelurahan Merah Putih Bulan September 2026",
      skTimMembers: exMembers,
    }));
  };

  const handleApplyUniformSatuan = () => {
    const cleanSatuan = Math.max(0, Number(uniformSatuan) || 0);
    const updated = skTimMembers.map((m) => {
      const next: SkTimMemberRow = { ...m, satuan: cleanSatuan };
      delete next.pphAmount;
      return next;
    });
    handleUpdateSkTimMembers(updated);
  };

  const handleApplyUniformPph = () => {
    const cleanPph = Math.max(0, Number(uniformPphPercent) || 0);
    const updated = skTimMembers.map((m) => {
      const next: SkTimMemberRow = { ...m, pphPercent: cleanPph };
      delete next.pphAmount;
      return next;
    });
    handleUpdateSkTimMembers(updated);
  };

  const handleParseBulkSkTimPaste = (replaceExisting: boolean) => {
    const lines = bulkPasteText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setBulkPasteFeedback("Tempel minimal satu baris data terlebih dahulu.");
      return;
    }

    const parsed: SkTimMemberRow[] = lines.map((line, i) => {
      const parts = line
        .split(/\t|\||;/)
        .map((s) => s.trim())
        .filter((s, idx, arr) => !(idx === 0 && /^\d+[.)]?$/.test(s) && arr.length > 1));

      const nama = parts[0] || "";
      const jabatan = parts[1] || "";
      let satuan = uniformSatuan || 0;
      let pphPercent = uniformPphPercent;

      if (parts[2]) {
        const num = Number(parts[2].replace(/[^\d]/g, ""));
        if (!isNaN(num) && num > 0) satuan = num;
      }
      if (parts[3]) {
        const pct = Number(parts[3].replace(/[^0-9.,]/g, "").replace(",", "."));
        if (!isNaN(pct) && pct >= 0 && pct <= 100) pphPercent = pct;
      }

      return {
        id: `sktim-paste-${Date.now()}-${i + 1}`,
        nama,
        jabatan,
        satuan,
        pphPercent,
      };
    });

    const hasRealExisting = skTimMembers.some((m) => m.nama.trim() || m.jabatan.trim() || m.satuan > 0);
    const nextList =
      replaceExisting || !hasRealExisting ? parsed : [...skTimMembers, ...parsed];
    handleUpdateSkTimMembers(nextList);
    setBulkPasteText("");
    setShowBulkPaste(false);
    setBulkPasteFeedback(`${parsed.length} baris anggota SK Tim berhasil ditambahkan.`);
  };

  const handleUpdateTax = (partial: Partial<PengadaanTaxConfig>) => {
    const nextTax: PengadaanTaxConfig = {
      ...tax,
      ...partial,
    };
    setHeader((prev) => {
      // Only sync internal Penanggung Jawab Kegiatan on Memorandum Page 2 if recipient is an internal ASN (!isPenerimaCustom)
      const shouldSyncInternalPj = !nextTax.isPenerimaCustom;
      return {
        ...prev,
        pengadaanTax: nextTax,
        penanggungJawabNama:
          shouldSyncInternalPj && partial.penerimaNama !== undefined
            ? partial.penerimaNama
            : prev.penanggungJawabNama,
        penanggungJawabNip:
          shouldSyncInternalPj && partial.penerimaNip !== undefined
            ? partial.penerimaNip
            : prev.penanggungJawabNip,
      };
    });
  };

  // Signatory helpers
  const handleSelectPpk = (nama: string) => {
    const found = pegawaiList.find((p) => p.nama === nama);
    if (found) {
      setHeader((prev) => ({
        ...prev,
        ppkNama: found.nama,
        ppkNip: found.nip,
        ppkJabatan: found.jabatan,
      }));
    } else {
      setHeader((prev) => ({ ...prev, ppkNama: nama }));
    }
  };

  const handleSelectPenerimaDropdown = (nama: string) => {
    const found = pegawaiList.find((p) => p.nama === nama);
    if (found) {
      const autoRek = formatPegawaiBankRekening(found);
      handleUpdateTax({
        penerimaNama: found.nama,
        penerimaNip: found.nip,
        isPenerimaCustom: false,
        rekeningTransfer: autoRek || tax.rekeningTransfer,
      });
    } else {
      handleUpdateTax({
        penerimaNama: nama,
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* =====================================================================
          SECTION 1: IDENTITAS KEGIATAN, NOMOR MEMORANDUM & PEMBEBANAN ANGGARAN
         ===================================================================== */}
      <section className="form-card p-5 sm:p-6 space-y-5">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-semibold text-xs">
              1
            </div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Identitas Kegiatan &amp; Memorandum ({isSkTim ? "SPJ SK Tim" : spjMeta.label})
              </h2>
              {header.idKegiatan && (
                <>
                  <span className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="text-xs font-mono font-semibold text-[#0071e3] dark:text-blue-400">
                    {header.idKegiatan}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenDaftarKegiatan && (
              <button
                type="button"
                onClick={onOpenDaftarKegiatan}
                className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-300 text-xs font-medium border border-slate-200/90 dark:border-slate-700 cursor-pointer"
              >
                <FolderKanban className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>Daftar Kegiatan</span>
              </button>
            )}
            {onOpenDaftarMemo && (
              <button
                type="button"
                onClick={onOpenDaftarMemo}
                className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-300 text-xs font-medium border border-slate-200/90 dark:border-slate-700 cursor-pointer"
              >
                <BookmarkCheck className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>Daftar Memo ({memoList.length})</span>
              </button>
            )}
          </div>
        </div>

        {/* Sub-mode Selector khusus SPJ Narsum: SPJ Narsum (Existing) vs SPJ SK Tim */}
        {isDiklatSpj && (
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/90 dark:border-slate-700/80">
            <div>
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 block">
                Sub-Jenis SPJ Narasumber / Honorarium
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Pilih SPJ Narsum standar atau SPJ SK Tim (Nominatif Honorarium SK Tim Portrait &amp; Tanda Terima).
              </span>
            </div>
            <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-700 shadow-2xs">
              <button
                type="button"
                onClick={() => handleSwitchNarsumMode("NARSUM")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${!isSkTim
                  ? "bg-[#0071e3] text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
              >
                SPJ Narsum
              </button>
              <button
                type="button"
                onClick={() => handleSwitchNarsumMode("SK_TIM")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${isSkTim
                  ? "bg-[#0071e3] text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
              >
                SPJ SK Tim
              </button>
            </div>
          </div>
        )}

        {/* Sub-grid 1A: Uraian Kegiatan + Tanggal & Nomor Memo */}
        <div className="p-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Uraian Pembayaran / Kegiatan */}
            <div className="lg:col-span-7 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                  <span>Uraian Kegiatan / Untuk Pembayaran</span>
                  <span className="text-red-500 font-bold">*</span>
                </label>
                <button
                  type="button"
                  onClick={() =>
                    handleChangeHeader(
                      "keteranganKegiatan",
                      isSkTim ? SK_TIM_DEFAULT_URAIAN : spjMeta.defaultUraianKegiatan
                    )
                  }
                  className="text-[11px] font-medium text-[#0071e3] hover:underline cursor-pointer"
                  title="Isi dengan contoh kalimat baku"
                >
                  Isi Kalimat Baku
                </button>
              </div>
              <textarea
                rows={4}
                value={header.keteranganKegiatan}
                onChange={(e) => handleChangeHeader("keteranganKegiatan", e.target.value)}
                placeholder={isSkTim ? SK_TIM_DEFAULT_URAIAN : spjMeta.defaultUraianKegiatan}
                className="input-clean w-full p-3 text-xs leading-relaxed resize-none"
              />
            </div>

            {/* Tanggal & Nomor Memorandum */}
            <div className="lg:col-span-5 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                    <span>Tanggal Kegiatan / Kuitansi</span>
                    <span className="text-red-500 font-bold">*</span>
                  </label>
                  <input
                    type="date"
                    value={header.tanggalSpd}
                    onChange={(e) => handleChangeHeader("tanggalSpd", e.target.value)}
                    className="input-clean w-full h-9.5 px-3 text-xs font-medium cursor-pointer"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                    <span>Tanggal Memorandum</span>
                    <span className="text-red-500 font-bold">*</span>
                  </label>
                  <input
                    type="date"
                    value={header.tanggalMemo}
                    onChange={(e) => handleChangeHeader("tanggalMemo", e.target.value)}
                    className="input-clean w-full h-9.5 px-3 text-xs font-medium cursor-pointer"
                  />
                </div>
              </div>

              {/* Nomor Memorandum Segmented Input (Consistent with HeaderForm) */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Nomor Memorandum
                  </label>
                  {memoAssignState.lastUsedMemoStr && (
                    <span className="text-[10.5px] text-slate-400 dark:text-slate-500 font-mono truncate">
                      Terakhir: {memoAssignState.lastUsedMemoStr}
                    </span>
                  )}
                </div>
                <div className="flex gap-1.5 items-stretch">
                  <div className="flex-1 flex items-stretch h-9.5 rounded-xl border border-slate-300 dark:border-slate-700 focus-within:ring-2 focus-within:ring-slate-900/15 focus-within:border-slate-900 overflow-hidden bg-white dark:bg-slate-900 shadow-2xs transition-all min-w-0">
                    <span className="px-2.5 text-xs font-mono font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-r border-slate-300 dark:border-slate-700 flex items-center select-none">
                      M.
                    </span>
                    <input
                      type="text"
                      value={memoParts.seqNumber === "xxx" ? "" : memoParts.seqNumber}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => {
                        if (onClearMemoFeedback) onClearMemoFeedback();
                        const num = e.target.value.trim() || "xxx";
                        const newMemo = `M.${num}/INS/PPK/${currentMemoRomanMonth}/${currentMemoYear}`;
                        handleChangeHeader("nomorMemo", newMemo);
                      }}
                      placeholder="xxx"
                      className="w-16 sm:w-20 px-2 text-xs font-mono font-bold text-center text-[#0071e3] dark:text-blue-400 bg-[#f1f3f5] dark:bg-slate-900 focus:bg-white dark:focus:bg-slate-800 focus:outline-none transition-colors"
                      title="Ketik nomor urut memorandum lalu klik Gunakan Nomor"
                    />
                    <span className="px-2.5 text-xs font-mono text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-l border-slate-300 dark:border-slate-700 flex items-center flex-1 truncate select-none min-w-0">
                      /INS/PPK/<strong className="text-slate-800 dark:text-slate-200 font-semibold">{currentMemoRomanMonth}</strong>/{currentMemoYear}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={isReservingMemo}
                    onClick={onGenerateMemoNumber}
                    className={`btn-tactile px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 shadow-2xs transition-all disabled:opacity-60 ${memoAssignState.isLockedSelf
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                      : "bg-[#0071e3] hover:bg-[#0077ed] text-white"
                      }`}
                    title="Gunakan & kunci nomor memorandum ini langsung ke database Cloud"
                  >
                    {isReservingMemo ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isReservingMemo
                        ? "Menyimpan..."
                        : memoAssignState.isLockedSelf
                          ? "Digunakan"
                          : "Gunakan Nomor"}
                    </span>
                  </button>
                </div>

                {/* Status Ketersediaan & Konfirmasi Database Real-time */}
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-0.5 text-[10.5px]">
                  {memoReserveFeedback ? (
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${memoReserveFeedback.type === "error"
                        ? "text-red-600 dark:text-red-400"
                        : memoReserveFeedback.type === "info"
                          ? "text-blue-600 dark:text-blue-400"
                          : "text-emerald-700 dark:text-emerald-400"
                        }`}
                    >
                      {memoReserveFeedback.type === "error" ? (
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                      )}
                      <span>{memoReserveFeedback.text}</span>
                    </span>
                  ) : memoAssignState.conflictOwner ? (
                    <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      <span>No. {memoParts.seqNumber} sudah dipakai ({memoAssignState.conflictOwner}). Klik Gunakan Nomor.</span>
                    </span>
                  ) : memoAssignState.isLockedSelf ? (
                    <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                      <span>Tercatat terpakai untuk SPJ ini</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-slate-400 dark:text-slate-500">
                      <Clock className="w-3 h-3 shrink-0" />
                      <span>Belum dikunci di database</span>
                    </span>
                  )}

                  <span className="text-slate-500 dark:text-slate-400 font-mono">
                    Tersedia berikutnya:{" "}
                    <button
                      type="button"
                      onClick={() => {
                        if (onClearMemoFeedback) onClearMemoFeedback();
                        handleChangeHeader("nomorMemo", memoAssignState.nextAvailStr);
                      }}
                      className="font-semibold text-[#0071e3] dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      M.{memoAssignState.nextAvailNum}
                    </button>
                  </span>
                </div>
              </div>

              {/* Perihal Memorandum */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Perihal Memorandum (Hal)
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsCustomPerihalMemo((prev) => !prev)}
                    className="text-[11px] font-semibold text-[#0071e3] hover:underline cursor-pointer"
                  >
                    {isCustomPerihalMemo ? "Pilih dari Daftar Baku" : "Ketik Manual"}
                  </button>
                </div>
                {isCustomPerihalMemo ? (
                  <input
                    type="text"
                    value={header.keteranganMemo}
                    onChange={(e) => handleChangeHeader("keteranganMemo", e.target.value)}
                    placeholder={spjMeta.defaultPerihalMemo}
                    className="input-clean w-full h-9.5 px-3 text-xs font-medium"
                  />
                ) : (
                  <select
                    value={
                      OPSI_PERIHAL_MEMORANDUM.includes(header.keteranganMemo)
                        ? header.keteranganMemo
                        : spjMeta.defaultPerihalMemo
                    }
                    onChange={(e) => handleChangeHeader("keteranganMemo", e.target.value)}
                    className="input-clean w-full h-9.5 px-3 text-xs font-semibold cursor-pointer"
                  >
                    {OPSI_PERIHAL_MEMORANDUM.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Sub-grid 1B: Pembebanan Anggaran DIPA */}
        <div className="p-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <Landmark className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Pembebanan Anggaran DIPA
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Nomor Komponen / Sub Keg */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Kode Sub Kegiatan / Komponen
                </label>
                <button
                  type="button"
                  onClick={() => setIsManualKomponen((prev) => !prev)}
                  className="text-[11px] font-semibold text-[#0071e3] hover:underline cursor-pointer"
                >
                  {isManualKomponen ? "Pilih Preset DIPA" : "Input Manual"}
                </button>
              </div>
              {isManualKomponen ? (
                <input
                  type="text"
                  value={header.nomorKomp || normalizedKomp}
                  onChange={(e) => handleChangeHeader("nomorKomp", e.target.value)}
                  placeholder="Contoh: WA.7457.EBD.Z28.051.0B"
                  className="input-clean w-full h-9.5 px-3 text-xs font-mono font-semibold"
                />
              ) : (
                <select
                  value={normalizedKomp}
                  onChange={(e) => {
                    const val = e.target.value;
                    const found = LIST_NOMOR_KOMPONEN.find((k) => k.kode === val);
                    setHeader((prev) => ({
                      ...prev,
                      nomorKomp: val,
                      detailKomponen: found ? found.nama : prev.detailKomponen,
                    }));
                  }}
                  className="input-clean w-full h-9.5 px-3 text-xs font-mono font-semibold cursor-pointer"
                >
                  <option value="">-- Pilih Kode Komponen --</option>
                  {LIST_NOMOR_KOMPONEN.map((k) => (
                    <option key={k.kode} value={k.kode}>
                      {k.kode} — {k.nama}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Nomor Akun MAK */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                Nomor Akun MAK
              </label>
              <select
                value={header.nomorMak || spjMeta.defaultMak}
                onChange={(e) => handleChangeHeader("nomorMak", e.target.value)}
                className="input-clean w-full h-9.5 px-3 text-xs font-mono font-semibold cursor-pointer"
              >
                {LIST_NOMOR_MAK.map((m) => (
                  <option key={m.kode} value={m.kode}>
                    {m.kode} — {m.nama}
                  </option>
                ))}
              </select>
            </div>

            {/* Pilih Cepat Item Detail */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                Pilih Cepat Item Detail DIPA ({availableItemDetails.length} tersedia)
              </label>
              <select
                value={
                  availableItemDetails.some((it) => it.kode === header.itemDetail)
                    ? header.itemDetail
                    : ""
                }
                onChange={(e) => {
                  const kode = e.target.value;
                  if (!kode) return;
                  const found =
                    availableItemDetails.find((it) => it.kode === kode) ||
                    getItemDetailByKode(kode);
                  setHeader((prev) => ({
                    ...prev,
                    nomorKomp: normalizeKomponenCode(prev.nomorKomp) || spjMeta.defaultKomp,
                    itemDetail: kode,
                    keteranganItemDetail: found ? found.nama : prev.keteranganItemDetail,
                  }));
                  if (found) {
                    saveCustomItemDetail(found);
                  }
                }}
                className="input-clean w-full h-9.5 px-3 text-xs font-medium cursor-pointer"
              >
                <option value="">-- Pilih dari DIPA ({availableItemDetails.length} item) --</option>
                {availableItemDetails.map((item) => (
                  <option key={`${item.fullMak}-${item.kode}`} value={item.kode}>
                    [{item.kode}] {item.nama}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Baris 2 Pembebanan: Kode Item Detail & Keterangan Item Detail */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-1">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                Kode Item Detail (POK)
              </label>
              <input
                type="text"
                value={header.itemDetail || ""}
                onChange={(e) => {
                  const kodeVal = e.target.value;
                  const found = getItemDetailByKode(kodeVal);
                  setHeader((prev) => ({
                    ...prev,
                    itemDetail: kodeVal,
                    keteranganItemDetail:
                      found && (!prev.keteranganItemDetail || prev.keteranganItemDetail.trim() === "")
                        ? found.nama
                        : prev.keteranganItemDetail,
                  }));
                }}
                placeholder={spjMeta.defaultItemDetail}
                className="input-clean w-full h-10 px-3 text-xs font-mono font-semibold"
              />
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                Uraian Item Detail DIPA
              </label>
              <input
                type="text"
                value={header.keteranganItemDetail || ""}
                onChange={(e) => handleChangeHeader("keteranganItemDetail", e.target.value)}
                placeholder={spjMeta.defaultKeteranganItemDetail}
                className="input-clean w-full h-10 px-3 text-xs font-medium"
              />
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: TABEL RINCIAN ITEM NOMINATIF & KALKULATOR PAJAK (PPN & PPh)
         ===================================================================== */}
      {isSkTim ? (
        <section className="form-card p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-semibold text-xs">
                2
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Daftar Penerima Honorarium SK Tim ({skTimMembers.length} Orang)
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Ketik nama dan jabatan langsung pada tabel tanpa harus mendaftar ke Tambah Pegawai.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleResetSkTimMembers}
                className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-600 dark:text-slate-300 text-xs font-medium border border-slate-200/90 dark:border-slate-800 shadow-2xs cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Kosongkan</span>
              </button>
              <button
                type="button"
                onClick={handleLoadSkTimExample}
                className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-blue-600 dark:text-blue-400 text-xs font-semibold border border-blue-200 dark:border-blue-900/60 shadow-2xs cursor-pointer"
                title="Muat contoh 24 anggota Honorarium SK Tim"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Contoh Data</span>
              </button>
              <button
                type="button"
                onClick={() => setShowBulkPaste((v) => !v)}
                className={`btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border shadow-2xs cursor-pointer transition-colors ${showBulkPaste
                  ? "bg-blue-50 dark:bg-blue-950/60 text-[#0071e3] dark:text-blue-300 border-blue-300 dark:border-blue-800"
                  : "bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200/90 dark:border-slate-800"
                  }`}
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>Tempel Daftar</span>
              </button>
              <button
                type="button"
                onClick={handleDuplicateLastSkTimRow}
                className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-300 text-xs font-semibold border border-slate-200/90 dark:border-slate-800 shadow-2xs cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>Duplikat Baris</span>
              </button>
              <button
                type="button"
                onClick={handleAddSkTimRow}
                className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0071e3] hover:bg-[#0077ed] text-white text-xs font-semibold shadow-2xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Baris</span>
              </button>

              <div className="h-4 w-[1px] bg-slate-200/90 dark:bg-slate-700 mx-0.5 hidden sm:block" />

              {!isSaved ? (
                <button
                  type="button"
                  onClick={onSaveOrUpdate}
                  disabled={isSaving}
                  className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0071e3] hover:bg-[#0077ed] text-white text-xs font-semibold cursor-pointer shadow-2xs transition-all disabled:opacity-50"
                >
                  <CloudUpload className={`w-3.5 h-3.5 ${isSaving ? "animate-bounce" : ""}`} />
                  <span>{isSaving ? "Menyimpan..." : "Simpan Data"}</span>
                </button>
              ) : hasChanges ? (
                <button
                  type="button"
                  onClick={onSaveOrUpdate}
                  disabled={isSaving}
                  className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer shadow-md transition-all animate-pulse disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSaving ? "animate-spin" : ""}`} />
                  <span>{isSaving ? "Memperbarui..." : "Update Data"}</span>
                </button>
              ) : !isCloudSynced ? (
                <button
                  type="button"
                  onClick={onSaveOrUpdate}
                  disabled={isSaving}
                  className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 text-xs font-semibold cursor-pointer shadow-2xs transition-all"
                >
                  <CloudUpload className={`w-3.5 h-3.5 ${isSaving ? "animate-bounce" : ""}`} />
                  <span>{isSaving ? "Menyinkronkan..." : "Kirim ke Cloud"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSaveOrUpdate}
                  disabled={isSaving}
                  className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 border border-emerald-300/80 dark:border-emerald-700 text-xs font-semibold cursor-pointer shadow-2xs transition-all"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Tersinkron Cloud</span>
                </button>
              )}
            </div>
          </div>

          {/* Bulk Uniform Controls: Seragamkan Satuan & PPh 21 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/90 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                Seragamkan Satuan (Rp):
              </span>
              <div className="w-36">
                <CurrencyInput
                  value={uniformSatuan}
                  onChange={setUniformSatuan}
                  placeholder="500.000"
                  className="input-clean w-full h-8.5 px-2.5 text-xs font-mono font-semibold text-right"
                />
              </div>
              <button
                type="button"
                onClick={handleApplyUniformSatuan}
                className="btn-tactile px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-blue-50 dark:hover:bg-blue-950/50 text-[#0071e3] dark:text-blue-400 border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer shadow-2xs"
              >
                Terapkan ke Semua
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                Seragamkan PPh 21:
              </span>
              <select
                value={uniformPphPercent}
                onChange={(e) => setUniformPphPercent(Number(e.target.value) || 0)}
                className="input-clean h-8.5 px-2.5 text-xs font-semibold cursor-pointer"
              >
                <option value={15}>15% (Gol. IV)</option>
                <option value={5}>5% (Gol. III / II)</option>
                <option value={0}>0% (Bebas Pajak)</option>
              </select>
              <button
                type="button"
                onClick={handleApplyUniformPph}
                className="btn-tactile px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-blue-50 dark:hover:bg-blue-950/50 text-[#0071e3] dark:text-blue-400 border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer shadow-2xs"
              >
                Terapkan ke Semua
              </button>
            </div>
          </div>

          {/* Toggleable Bulk Paste Importer (copy-paste langsung dari Excel / Word / SK) */}
          {showBulkPaste && (
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900/70 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Tempel Daftar Penerima dari Excel / Tabel SK (1 baris = 1 orang)
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Format: Nama [Tab / ;] Jabatan [Tab] Nominal [Tab] PPh%
                </span>
              </div>
              <textarea
                rows={4}
                value={bulkPasteText}
                onChange={(e) => setBulkPasteText(e.target.value)}
                placeholder={"Dr. Ir. Kasan, M.M\tSekretaris Kementerian Koordinator\t750000\t15\nTatang Yuliono\tDeputi Bidang Koordinasi\t700000\t15"}
                className="input-clean w-full p-3 text-xs font-mono leading-relaxed"
              />
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowBulkPaste(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={() => handleParseBulkSkTimPaste(false)}
                  className="btn-tactile px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Tambahkan ke Daftar
                </button>
                <button
                  type="button"
                  onClick={() => handleParseBulkSkTimPaste(true)}
                  className="btn-tactile px-3.5 py-1.5 rounded-lg bg-[#0071e3] hover:bg-[#0077ed] text-white text-xs font-semibold cursor-pointer"
                >
                  Ganti Seluruh Daftar
                </button>
              </div>
            </div>
          )}

          {bulkPasteFeedback && (
            <div className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs flex items-center justify-between">
              <span>{bulkPasteFeedback}</span>
              <button
                type="button"
                onClick={() => setBulkPasteFeedback(null)}
                className="text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}

          <datalist id="sktim-pegawai-datalist">
            {pegawaiList.map((p, idx) => (
              <option key={`${p.nama}-${idx}`} value={p.nama}>
                {p.jabatan}
              </option>
            ))}
          </datalist>

          {/* Tabel Input Anggota SK Tim */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100/80 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-bold">
                  <th className="p-2.5 text-center w-10 border-r border-slate-200 dark:border-slate-800">No</th>
                  <th className="p-2.5 text-left min-w-[200px] border-r border-slate-200 dark:border-slate-800">
                    Nama Penerima (Ketik Bebas)
                  </th>
                  <th className="p-2.5 text-left min-w-[210px] border-r border-slate-200 dark:border-slate-800">
                    Jabatan
                  </th>
                  <th className="p-2.5 text-right w-36 border-r border-slate-200 dark:border-slate-800">
                    Satuan / Jumlah (Rp)
                  </th>
                  <th className="p-2.5 text-center w-24 border-r border-slate-200 dark:border-slate-800">
                    PPh 21 (%)
                  </th>
                  <th className="p-2.5 text-right w-32 border-r border-slate-200 dark:border-slate-800">
                    PPh 21 (Rp)
                  </th>
                  <th className="p-2.5 text-right w-36 border-r border-slate-200 dark:border-slate-800">
                    Diterima (Rp)
                  </th>
                  <th className="p-2.5 text-center w-12">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800 bg-white dark:bg-slate-900">
                {computedSkTimMembers.map((row, idx) => {
                  const presetRates = Array.from(new Set([15, 5, 0, row.pphRate])).sort(
                    (a, b) => b - a
                  );
                  return (
                    <tr key={row.id || idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="p-2 text-center font-mono text-slate-500 dark:text-slate-400 border-r border-slate-200 dark:border-slate-800">
                        {idx + 1}
                      </td>
                      <td className="p-2 border-r border-slate-200 dark:border-slate-800">
                        <input
                          type="text"
                          list="sktim-pegawai-datalist"
                          value={row.nama}
                          onChange={(e) => handleSkTimNameChange(idx, e.target.value)}
                          placeholder="Ketik nama lengkap penerima..."
                          className="input-clean w-full h-9 px-2.5 text-xs font-medium"
                        />
                      </td>
                      <td className="p-2 border-r border-slate-200 dark:border-slate-800">
                        <input
                          type="text"
                          value={row.jabatan}
                          onChange={(e) => handleSkTimFieldChange(idx, "jabatan", e.target.value)}
                          placeholder="Jabatan / peran dalam SK Tim"
                          className="input-clean w-full h-9 px-2.5 text-xs"
                        />
                      </td>
                      <td className="p-2 border-r border-slate-200 dark:border-slate-800">
                        <CurrencyInput
                          value={row.satuan}
                          onChange={(val) => handleSkTimFieldChange(idx, "satuan", val)}
                          placeholder="0"
                          className="input-clean w-full h-9 px-2.5 text-xs font-mono font-semibold text-right"
                        />
                      </td>
                      <td className="p-2 border-r border-slate-200 dark:border-slate-800">
                        <select
                          value={row.pphRate}
                          onChange={(e) =>
                            handleSkTimFieldChange(idx, "pphPercent", Number(e.target.value) || 0)
                          }
                          className="input-clean w-full h-9 px-2 text-xs font-semibold text-center cursor-pointer"
                        >
                          {presetRates.map((rate) => (
                            <option key={rate} value={rate}>
                              {rate}%
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-2 border-r border-slate-200 dark:border-slate-800">
                        <CurrencyInput
                          value={row.nilaiPph}
                          onChange={(val) => handleSkTimFieldChange(idx, "pphAmount", val)}
                          placeholder="0"
                          className="input-clean w-full h-9 px-2.5 text-xs font-mono text-rose-700 dark:text-rose-300 font-semibold text-right"
                          title="Dihitung otomatis dari Satuan × PPh %, dapat disesuaikan manual"
                        />
                      </td>
                      <td className="p-2.5 text-right font-mono font-bold text-slate-900 dark:text-slate-100 border-r border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/70 whitespace-nowrap">
                        Rp {formatNominalExcel(row.jumlahDiterima)}
                      </td>
                      <td className="p-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveSkTimRow(idx)}
                          disabled={skTimMembers.length <= 1}
                          className="p-1.5 rounded-lg text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 disabled:opacity-30 transition-colors cursor-pointer"
                          title="Hapus baris"
                        >
                          <Trash2 className="w-3.5 h-3.5 mx-auto" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100/90 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-800 font-bold text-slate-800 dark:text-slate-200">
                  <td colSpan={3} className="p-2.5 text-right border-r border-slate-200 dark:border-slate-800">
                    Total Honorarium SK Tim ({skTimMembers.length} Orang):
                  </td>
                  <td className="p-2.5 text-right font-mono text-slate-900 dark:text-slate-100 border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                    Rp {formatNominalExcel(calc.subTotalBruto)}
                  </td>
                  <td className="p-2.5 border-r border-slate-200 dark:border-slate-800" />
                  <td className="p-2.5 text-right font-mono text-rose-700 dark:text-rose-300 border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                    Rp {formatNominalExcel(calc.nilaiPph)}
                  </td>
                  <td className="p-2.5 text-right font-mono text-[#0071e3] dark:text-blue-400 border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                    Rp {formatNominalExcel(calc.jumlahBersih)}
                  </td>
                  <td className="p-2.5" />
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Ringkasan Kalkulasi Honorarium SK Tim */}
          <div className="p-4 sm:p-5 bg-slate-50/80 dark:bg-slate-800/60 rounded-xl border border-slate-200/90 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                Ringkasan Pembayaran Honorarium SK Tim
              </span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                Terbilang Netto: {terbilang(calc.jumlahBersihRounded)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-5 text-xs">
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[11px]">
                  Jumlah Bruto (Kuitansi)
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                  Rp {formatNominalExcel(calc.subTotalBruto)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[11px]">
                  Total Potongan PPh 21
                </span>
                <span className="font-mono font-bold text-rose-700 dark:text-rose-300">
                  - Rp {formatNominalExcel(calc.nilaiPph)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[11px]">
                  Jumlah Yang Diterima (Bersih)
                </span>
                <span className="font-mono font-extrabold text-sm text-[#0071e3] dark:text-blue-400">
                  Rp {formatNominalExcel(calc.jumlahBersih)}
                </span>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section className="form-card p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-semibold text-xs">
                2
              </div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Rincian Item &amp; Perhitungan Pajak ({spjMeta.shortLabel})
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleResetDefaultItems}
                className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-600 dark:text-slate-300 text-xs font-medium border border-slate-200/90 dark:border-slate-800 shadow-2xs cursor-pointer"
                title="Kosongkan seluruh isian tabel dan mulai input bersih"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Kosongkan Tabel</span>
              </button>
              <button
                type="button"
                onClick={handleLoadExampleItems}
                className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-blue-600 dark:text-blue-400 text-xs font-semibold border border-blue-200 dark:border-blue-900/60 shadow-2xs cursor-pointer"
                title="Isi contoh data standar Excel SPJ 2026 sebagai referensi"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Contoh Data</span>
              </button>
              <button
                type="button"
                onClick={handleDuplicateLastRow}
                className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-300 text-xs font-semibold border border-slate-200/90 dark:border-slate-800 shadow-2xs cursor-pointer"
                title="Gandakan baris terakhir untuk mempercepat input"
              >
                <Copy className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>Duplikat Baris</span>
              </button>
              <button
                type="button"
                onClick={handleAddRow}
                className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0071e3] hover:bg-[#0077ed] text-white text-xs font-semibold shadow-2xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Baris</span>
              </button>

              <div className="h-4 w-[1px] bg-slate-200/90 dark:bg-slate-700 mx-0.5 hidden sm:block" />

              {!isSaved ? (
                <button
                  type="button"
                  onClick={onSaveOrUpdate}
                  disabled={isSaving}
                  className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0071e3] hover:bg-[#0077ed] text-white text-xs font-semibold cursor-pointer shadow-2xs transition-all disabled:opacity-50"
                  title={`Simpan data ${spjMeta.shortLabel} ke ${targetRekapSheetName} (Database Cloud)`}
                >
                  <CloudUpload className={`w-3.5 h-3.5 ${isSaving ? "animate-bounce" : ""}`} />
                  <span>{isSaving ? "Menyimpan..." : "Simpan Data"}</span>
                </button>
              ) : hasChanges ? (
                <button
                  type="button"
                  onClick={onSaveOrUpdate}
                  disabled={isSaving}
                  className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer shadow-md transition-all animate-pulse disabled:opacity-50"
                  title={`Ada perubahan data! Klik untuk update ke ${targetRekapSheetName}`}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSaving ? "animate-spin" : ""}`} />
                  <span>{isSaving ? "Memperbarui..." : "Update Data"}</span>
                </button>
              ) : !isCloudSynced ? (
                <button
                  type="button"
                  onClick={onSaveOrUpdate}
                  disabled={isSaving}
                  className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 text-xs font-semibold cursor-pointer shadow-2xs transition-all"
                  title="Data baru tersimpan di lokal, klik untuk kirim ulang ke Database Cloud"
                >
                  <CloudUpload className={`w-3.5 h-3.5 ${isSaving ? "animate-bounce" : ""}`} />
                  <span>{isSaving ? "Menyinkronkan..." : "Kirim ke Cloud"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSaveOrUpdate}
                  disabled={isSaving}
                  className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 border border-emerald-300/80 dark:border-emerald-700 text-xs font-semibold cursor-pointer shadow-2xs transition-all"
                  title={`Data telah tersinkron di ${targetRekapSheetName} (Database Cloud)`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Tersinkron Cloud</span>
                </button>
              )}
            </div>
          </div>

          {/* 1-Click Scenario Presets Bar (Minimum Click Principle) */}
          <div className="flex flex-wrap items-center gap-2 bg-slate-50 dark:bg-slate-800/70 px-3.5 py-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mr-1">
              Preset Skenario Cepat:
            </span>
            {scenarioPresets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleApplyScenarioPreset(preset)}
                title={preset.description}
                className="btn-tactile px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-blue-50/70 dark:hover:bg-blue-950/40 text-slate-700 dark:text-slate-300 hover:text-[#0071e3] dark:hover:text-blue-400 border border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-800 text-xs font-medium cursor-pointer shadow-2xs transition-colors"
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Tabel Input Rincian Item */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100/80 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-bold">
                  <th className="p-2.5 text-center w-12 border-r border-slate-200 dark:border-slate-800">No</th>
                  <th className="p-2.5 text-left min-w-[220px] border-r border-slate-200 dark:border-slate-800">
                    Uraian Item / Barang / Jasa
                  </th>
                  {isMeeting && (
                    <>
                      <th className="p-2.5 text-left min-w-[175px] border-r border-slate-200 dark:border-slate-800">
                        Tanggal Pelaksanaan
                      </th>
                      <th className="p-2.5 text-center w-28 border-r border-slate-200 dark:border-slate-800">
                        Jumlah Hari
                      </th>
                    </>
                  )}
                  <th className="p-2.5 text-right w-44 border-r border-slate-200 dark:border-slate-800">
                    {spjMeta.colHargaLabel} (Rp)
                  </th>
                  <th className="p-2.5 text-center w-28 border-r border-slate-200 dark:border-slate-800">
                    {spjMeta.colJumlahLabel}
                  </th>
                  <th className="p-2.5 text-center w-32 border-r border-slate-200 dark:border-slate-800">
                    Satuan
                  </th>
                  <th className="p-2.5 text-right w-44 border-r border-slate-200 dark:border-slate-800">
                    Sub Total (Rp)
                  </th>
                  <th className="p-2.5 text-center w-14">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
                {items.map((item, idx) => {
                  const rowSub = getPengadaanItemSubTotal(item);
                  return (
                    <tr key={item.id || `${spjType}-${idx}`} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/60 transition-colors">
                      <td className="p-2 text-center font-mono font-bold text-slate-500 dark:text-slate-400 border-r border-slate-200 dark:border-slate-800">
                        {idx + 1}
                      </td>
                      <td className="p-2 border-r border-slate-200 dark:border-slate-800">
                        <input
                          type="text"
                          value={item.uraian}
                          onChange={(e) => handleItemFieldChange(idx, "uraian", e.target.value)}
                          placeholder={
                            isMeeting
                              ? "Misal: Fullboard Single, Fullboard Twin..."
                              : "Ketik uraian item (misal: Makan Siang, Kertas A4, Sewa Mobil)..."
                          }
                          className="input-clean w-full h-9 px-3 text-xs font-medium"
                        />
                      </td>
                      {isMeeting && (
                        <>
                          <td className="p-2 border-r border-slate-200 dark:border-slate-800">
                            <input
                              type="text"
                              value={item.tanggal || ""}
                              onChange={(e) => handleItemFieldChange(idx, "tanggal", e.target.value)}
                              placeholder="Misal: 3 s/d 4 Desember 2026"
                              className="input-clean w-full h-9 px-3 text-xs font-medium"
                            />
                          </td>
                          <td className="p-2 border-r border-slate-200 dark:border-slate-800">
                            <input
                              type="number"
                              min={0}
                              step={1}
                              value={item.jumlahHari !== undefined ? item.jumlahHari : 1}
                              onChange={(e) =>
                                handleItemFieldChange(
                                  idx,
                                  "jumlahHari",
                                  Math.max(0, Number(e.target.value) || 0)
                                )
                              }
                              placeholder="1"
                              className="input-clean w-full h-9 px-2.5 text-xs font-mono font-semibold text-center"
                            />
                          </td>
                        </>
                      )}
                      <td className="p-2 border-r border-slate-200 dark:border-slate-800">
                        <CurrencyInput
                          value={item.hargaSatuan}
                          onChange={(val) => handleItemFieldChange(idx, "hargaSatuan", val)}
                          placeholder="0"
                          className="input-clean w-full h-9 px-3 text-xs font-mono font-semibold text-right"
                          title="Harga satuan dalam Rupiah"
                        />
                      </td>
                      <td className="p-2 border-r border-slate-200 dark:border-slate-800">
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={item.jumlah || ""}
                          onChange={(e) =>
                            handleItemFieldChange(idx, "jumlah", Number(e.target.value) || 0)
                          }
                          placeholder="1"
                          className="input-clean w-full h-9 px-2.5 text-xs font-mono font-semibold text-center"
                        />
                      </td>
                      <td className="p-2 border-r border-slate-200 dark:border-slate-800">
                        <input
                          type="text"
                          list={`satuan-list-${spjType}`}
                          value={item.satuan}
                          onChange={(e) => handleItemFieldChange(idx, "satuan", e.target.value)}
                          placeholder={spjMeta.defaultSatuan}
                          className="input-clean w-full h-9 px-2.5 text-xs font-medium text-center"
                        />
                        <datalist id={`satuan-list-${spjType}`}>
                          {spjMeta.satuanOptions.map((s) => (
                            <option key={s} value={s} />
                          ))}
                        </datalist>
                      </td>
                      <td className="p-2.5 text-right font-mono font-bold text-slate-900 dark:text-slate-100 border-r border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/70">
                        Rp {rowSub.toLocaleString("id-ID")}
                      </td>
                      <td className="p-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(idx)}
                          disabled={items.length <= 1}
                          className="p-1.5 rounded-lg text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 disabled:opacity-30 transition-colors cursor-pointer"
                          title="Hapus baris"
                        >
                          <Trash2 className="w-3.5 h-3.5 mx-auto" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100/90 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-800 font-bold text-slate-800 dark:text-slate-200">
                  <td colSpan={isMeeting ? 7 : 5} className="p-2.5 text-right border-r border-slate-200 dark:border-slate-800">
                    Total Bruto Rincian ({items.length} Item):
                  </td>
                  <td className="p-2.5 text-right font-mono text-slate-900 dark:text-slate-100 border-r border-slate-200 dark:border-slate-800">
                    Rp {formatNominalExcel(calc.subTotalBruto)}
                  </td>
                  <td className="p-2.5" />
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Panel Konfigurasi Pajak (PPN & PPh) + Live Preview Ringkasan Nominatif */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-1">
            {/* Kiri: Pengaturan PPN & PPh + Panduan Dasar Pajak */}
            <div className="lg:col-span-7 p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-2xs space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Pilihan PPN */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                    Perhitungan PPN (Kolom H &amp; I Nominatif)
                  </label>
                  <select
                    value={tax.ppnMode}
                    onChange={(e) =>
                      handleUpdateTax({
                        ppnMode: e.target.value as PengadaanTaxConfig["ppnMode"],
                      })
                    }
                    className="input-clean w-full h-9.5 px-3 text-xs font-semibold cursor-pointer"
                  >
                    <option value="INCLUDE_11_111">
                      INCLUDE — Rumus Otomatis (Sub Total × 11/111)
                    </option>
                    <option value="MANUAL">
                      INCLUDE — Input Manual Sesuai Faktur Pajak
                    </option>
                    <option value="NONE">
                      Tanpa PPN (-) — Non-PKP / Tidak Kena PPN
                    </option>
                  </select>

                  {tax.ppnMode === "MANUAL" && (
                    <div className="pt-1.5 space-y-1">
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                        Nominal PPN di Faktur Pajak (Rp):
                      </label>
                      <CurrencyInput
                        value={tax.ppnManualValue}
                        onChange={(val) => handleUpdateTax({ ppnManualValue: val })}
                        placeholder="Masukkan nilai PPN dari Faktur Pajak..."
                        className="input-clean w-full h-9 px-3 text-xs font-mono font-semibold"
                      />
                    </div>
                  )}
                </div>

                {/* Pilihan PPh */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                    Jenis Potongan PPh (Kolom K &amp; L Nominatif)
                  </label>
                  <select
                    value={tax.pphType}
                    onChange={(e) =>
                      handleUpdateTax({
                        pphType: e.target.value as PengadaanTaxConfig["pphType"],
                      })
                    }
                    className="input-clean w-full h-9.5 px-3 text-xs font-semibold cursor-pointer"
                  >
                    <option value="PPH23_2">
                      PPh Pasal 23 (2%) — Katering / Jasa / Sewa Mobil Ber-NPWP
                    </option>
                    <option value="PPH22_1_5">
                      PPh Pasal 22 (1,5%) — Belanja Barang ATK &amp; Semkit / Bon &gt; 2 Jt
                    </option>
                    <option value="PPH23_4">
                      PPh Pasal 23 (4%) — Sewa Kendaraan Tanpa NPWP
                    </option>
                    <option value="NONE">
                      Tanpa PPh (0%) — Diklat PNBP / Bon Konsumsi &le; 2 Jt
                    </option>
                  </select>
                </div>
              </div>
            </div>

            {/* Kanan: Ringkasan Kalkulasi Real-Time */}
            <div className="lg:col-span-5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between space-y-3 shadow-2xs">
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                  <span className="text-slate-700 dark:text-slate-300 font-semibold">
                    Sub Total Bruto (Nilai Kuitansi &amp; Memo)
                  </span>
                  <span className="font-mono font-bold text-sm text-slate-900 dark:text-slate-100">
                    Rp {formatNominalExcel(calc.subTotalBruto)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>
                    Potongan PPN ({tax.ppnMode === "INCLUDE_11_111" ? "11/111" : tax.ppnMode === "MANUAL" ? "Faktur" : "-"})
                  </span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">
                    - Rp {formatNominalExcel(calc.nilaiPpn)}
                  </span>
                </div>

                <div className="flex items-center justify-between border-t border-slate-200/80 dark:border-slate-800 pt-1.5 text-slate-800 dark:text-slate-200 font-semibold">
                  <span>Sub Total Setelah PPN (DPP)</span>
                  <span className="font-mono">Rp {formatNominalExcel(calc.dpp)}</span>
                </div>

                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Potongan {calc.pphLabel}</span>
                  <span className="font-mono text-rose-700 dark:text-rose-300 font-semibold">
                    - Rp {formatNominalExcel(calc.nilaiPph)}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Jumlah Bersih Diterima (Transfer)
                  </span>
                  <span className="text-base sm:text-lg font-mono font-extrabold text-[#0071e3]">
                    Rp {formatNominalExcel(calc.jumlahBersih)}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 italic truncate">
                  Terbilang: {terbilang(calc.jumlahBersihRounded)}
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* =====================================================================
          SECTION 3: PEJABAT PENANDATANGAN & YANG MENERIMA (DROPDOWN + CUSTOM)
         ===================================================================== */}
      <section className="form-card p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200/90 dark:border-slate-800 flex items-center justify-center font-bold text-xs shadow-2xs">
              3
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Pejabat Penandatangan &amp; Penerima Pembayaran
              </h2>
            </div>
          </div>
          <Users2 className="w-4 h-4 text-slate-400 dark:text-slate-500 hidden sm:block" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Kolom 1: PPK */}
          <div className="p-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 space-y-3.5">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 block">
                Pejabat Pembuat Komitmen (PPK)
              </span>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">Nama PPK</label>
              <select
                value={header.ppkNama}
                onChange={(e) => handleSelectPpk(e.target.value)}
                className="input-clean w-full h-10 px-3 text-xs font-medium cursor-pointer"
              >
                {pegawaiList.map((p, idx) => (
                  <option key={`${p.nama}-${idx}`} value={p.nama}>
                    {p.nama}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">NIP PPK</label>
              <input
                type="text"
                value={header.ppkNip}
                onChange={(e) => handleChangeHeader("ppkNip", e.target.value)}
                className="input-clean w-full h-10 px-3 text-xs font-mono font-medium"
              />
            </div>
          </div>

          {/* Kolom 2: Bendahara & Verifikator */}
          <div className="p-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 space-y-3.5">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 block">
                Bendahara &amp; Petugas Verifikasi
              </span>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                Bendahara Pengeluaran
              </label>
              <input
                type="text"
                value={header.bendahara}
                onChange={(e) => handleChangeHeader("bendahara", e.target.value)}
                className="input-clean w-full h-10 px-3 text-xs font-medium"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                Petugas Verifikasi
              </label>
              <select
                value={header.petugasVerifikasi}
                onChange={(e) => handleChangeHeader("petugasVerifikasi", e.target.value)}
                className="input-clean w-full h-10 px-3 text-xs font-medium cursor-pointer"
              >
                <option value="Noviarty Ningsi Sumirat, S.E, NIP. 19811112201001 2 001">
                  Noviarty Ningsi Sumirat, S.E
                </option>
                <option value="Taufik Prasetyo, SKom, NIP. 19900826202521 1 026">
                  Taufik Prasetyo, S.Kom
                </option>
              </select>
            </div>
          </div>

          {/* Kolom 3: Penanggung Jawab Kegiatan / Yang Menerima */}
          <div className="p-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 space-y-3.5">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 block">
                Penerima / Penanggung Jawab
              </span>
              <button
                type="button"
                onClick={() => handleUpdateTax({ isPenerimaCustom: !tax.isPenerimaCustom })}
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-colors cursor-pointer shrink-0 ${tax.isPenerimaCustom
                  ? "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200/70 dark:hover:bg-slate-700"
                  }`}
              >
                {tax.isPenerimaCustom ? "Mode: Pihak Ketiga" : "Ubah ke Pihak Ketiga"}
              </button>
            </div>

            {tax.isPenerimaCustom ? (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                  Nama Penerima / Penyedia / Pihak Ketiga
                </label>
                <input
                  type="text"
                  value={tax.penerimaNama}
                  onChange={(e) => handleUpdateTax({ penerimaNama: e.target.value })}
                  placeholder="Ketik nama penerima / CV / PT / Rekanan..."
                  className="input-clean w-full h-9.5 px-3 text-xs font-semibold"
                />
              </div>
            ) : (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                  Pilih Nama Pegawai (Database)
                </label>
                <select
                  value={tax.penerimaNama}
                  onChange={(e) => handleSelectPenerimaDropdown(e.target.value)}
                  className="input-clean w-full h-9.5 px-3 text-xs font-semibold cursor-pointer"
                >
                  {pegawaiList.map((p, idx) => (
                    <option key={`${p.nama}-${idx}`} value={p.nama}>
                      {p.nama}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                  NIP (Kosongkan jika Vendor)
                </label>
                <input
                  type="text"
                  value={tax.penerimaNip}
                  onChange={(e) => handleUpdateTax({ penerimaNip: e.target.value })}
                  placeholder="Kosongkan jika non-ASN"
                  className="input-clean w-full h-9 px-2.5 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                  Jabatan TTD Kanan
                </label>
                <select
                  value={tax.penerimaJabatan || "Penanggung Jawab Kegiatan,"}
                  onChange={(e) => handleUpdateTax({ penerimaJabatan: e.target.value })}
                  className="input-clean w-full h-9 px-2 text-xs font-medium cursor-pointer"
                >
                  <option value="Penanggung Jawab Kegiatan,">Penanggung Jawab Kegiatan,</option>
                  <option value="Yang menerima,">Yang menerima,</option>
                  <option value="Penyedia / Pihak Ketiga,">Penyedia / Pihak Ketiga,</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                Rekening / Keterangan Transfer (Hal. 3 Memorandum)
              </label>
              <input
                type="text"
                value={tax.rekeningTransfer || ""}
                onChange={(e) => handleUpdateTax({ rekeningTransfer: e.target.value })}
                placeholder="Contoh: BRI - 202001000249506 / Rekening Rekanan"
                className="input-clean w-full h-9 px-3 text-xs font-medium"
              />
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 4: ACTION BAR SIMPAN & LIHAT DOKUMEN CETAK
         ===================================================================== */}
      {saveFeedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs flex items-center justify-between gap-3 ${saveFeedback.type === "error"
            ? "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/70 text-rose-800 dark:text-rose-300"
            : saveFeedback.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200"
              : "bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800/70 text-blue-900 dark:text-blue-200"
            }`}
        >
          <div className="flex items-center gap-2 font-medium">
            {saveFeedback.type === "error" ? (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
            <span>{saveFeedback.text}</span>
          </div>
          <button
            type="button"
            onClick={onClearFeedback}
            className="text-xs font-bold underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Save & Update Status Card (Unambiguous Cloud Sync Status) */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 shadow-2xs">
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${!isSaved
              ? "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
              : hasChanges
                ? "bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200/60 dark:border-amber-800/70"
                : !isCloudSynced
                  ? "bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200/60 dark:border-amber-800/70"
                  : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/70"
              }`}
          >
            {!isSaved ? (
              <CloudUpload className="w-5 h-5" />
            ) : hasChanges || !isCloudSynced ? (
              <AlertCircle className="w-5 h-5" />
            ) : (
              <CheckCircle2 className="w-5 h-5" />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              {!isSaved
                ? `Draft ${spjMeta.shortLabel} belum tersimpan di Cloud`
                : hasChanges
                  ? "Terdapat perubahan belum diupdate"
                  : !isCloudSynced
                    ? "Tersimpan lokal, belum tersinkron Cloud"
                    : `Terupdate di Cloud (${targetRekapSheetName})${lastCloudSyncTime ? ` · ${lastCloudSyncTime}` : ""}`}
            </span>
            <span
              className={`text-[10.5px] font-medium px-2 py-0.5 rounded-md ${!isSaved
                ? "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                : hasChanges || !isCloudSynced
                  ? "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border border-amber-200"
                  : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-200 border border-emerald-200"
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

        {/* Action Button */}
        <div className="flex items-center justify-end gap-2 shrink-0">
          {!isSaved ? (
            <button
              type="button"
              onClick={onSaveOrUpdate}
              disabled={isSaving}
              className="btn-tactile inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0071e3] hover:bg-[#0077ed] text-white text-xs font-semibold cursor-pointer shadow-sm disabled:opacity-50 transition-all"
            >
              <CloudUpload className={`w-4 h-4 ${isSaving ? "animate-bounce" : ""}`} />
              <span>{isSaving ? "Menyimpan ke Cloud..." : "Simpan ke Cloud"}</span>
            </button>
          ) : hasChanges ? (
            <button
              type="button"
              onClick={onSaveOrUpdate}
              disabled={isSaving}
              className="btn-tactile inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer shadow-md disabled:opacity-50 transition-all animate-pulse"
            >
              <RefreshCw className={`w-4 h-4 ${isSaving ? "animate-spin" : ""}`} />
              <span>{isSaving ? "Memperbarui Cloud..." : "Update Data Cloud"}</span>
            </button>
          ) : !isCloudSynced ? (
            <button
              type="button"
              onClick={onSaveOrUpdate}
              disabled={isSaving}
              className="btn-tactile inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer shadow-sm disabled:opacity-50 transition-all"
            >
              <CloudUpload className={`w-4 h-4 ${isSaving ? "animate-bounce" : ""}`} />
              <span>{isSaving ? "Mengirim ke Cloud..." : "Kirim Ulang ke Cloud"}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSaveOrUpdate}
              disabled={isSaving}
              className="btn-tactile inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 border border-emerald-300/80 dark:border-emerald-700 text-xs font-semibold cursor-pointer shadow-2xs transition-all"
              title="Klik jika ingin melakukan sinkronisasi ulang ke Google Sheets"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>{isSaving ? "Menyinkronkan..." : "Tersimpan di Cloud"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Document Preview Shortcuts */}
      <div className="glass-floating rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4 border border-slate-200/90 dark:border-slate-800">
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <Save className="w-4 h-4 text-slate-400" />
          <span>
            {editingOriginalId
              ? `ID Berkas Aktif: ${editingOriginalId}`
              : "ID Berkas dibuat otomatis saat Simpan ke Cloud"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
            Pratinjau &amp; Cetak Dokumen:
          </span>
          <button
            type="button"
            onClick={() => onNavigateTab("kwitansi")}
            className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-800 dark:text-slate-200 text-xs font-semibold border border-slate-200 dark:border-slate-800 cursor-pointer"
          >
            <Receipt className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>1. Kuitansi</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab("memorandum")}
            className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-800 dark:text-slate-200 text-xs font-semibold border border-slate-200 dark:border-slate-800 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>2. Memorandum (3 Hal)</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab("nominatif")}
            className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-800 dark:text-slate-200 text-xs font-semibold border border-slate-200 dark:border-slate-800 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>{isSkTim ? "3. Nominatif SK Tim" : "3. Daftar Nominatif"}</span>
          </button>
          {isSkTim && (
            <button
              type="button"
              onClick={() => onNavigateTab("tanda-terima")}
              className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-800 dark:text-slate-200 text-xs font-semibold border border-slate-200 dark:border-slate-800 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>4. Tanda Terima</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
