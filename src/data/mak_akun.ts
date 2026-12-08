/**
 * Master Data Kode MAK & Komponen Anggaran
 * Disarikan dari docs/KODE MAK AKUN.xlsx & kebutuhan operasional Kemenko Pangan
 */

import rawItemDetailList from "./item_detail.json";

export interface MakAkunItem {
  kode: string;
  nama: string;
  kategori?: string;
}

export interface KomponenItem {
  kode: string;
  nama: string;
  unit?: string;
}

// 13 Nomor Akun MAK standar
export const LIST_NOMOR_MAK: MakAkunItem[] = [
  { kode: "521211", nama: "Belanja Bahan", kategori: "Bahan" },
  { kode: "521213", nama: "Belanja Honor Output Kegiatan", kategori: "Honor" },
  { kode: "522141", nama: "Belanja Sewa", kategori: "Sewa" },
  { kode: "522151", nama: "Belanja Jasa Profesi", kategori: "Jasa" },
  { kode: "522191", nama: "Belanja Jasa Lainnya", kategori: "Jasa" },
  { kode: "524111", nama: "Belanja Perjalanan Dinas Biasa", kategori: "Perdin" },
  { kode: "524113", nama: "Belanja Perjalanan Dinas Dalam Kota", kategori: "Perdin" },
  { kode: "524114", nama: "Belanja Perjalanan Dinas Paket Meeting Dalam Kota", kategori: "Meeting" },
  { kode: "524119", nama: "Belanja Perjalanan Dinas Paket Meeting Luar Kota", kategori: "Meeting" },
  { kode: "522131", nama: "Belanja Jasa Konsultan", kategori: "Jasa" },
  { kode: "524211", nama: "Belanja Perjalanan Dinas Biasa - Luar Negeri", kategori: "Perdin LN" },
  { kode: "524219", nama: "Belanja Perjalanan Dinas Lainnya - Luar Negeri", kategori: "Perdin LN" },
  { kode: "521111", nama: "Belanja Keperluan Perkantoran", kategori: "Operasional" },
];

// Daftar Kode Komponen resmi dari docs/KODE MAK AKUN.xlsx & DIPA Inspektorat TA 2026
export const LIST_NOMOR_KOMPONEN: KomponenItem[] = [
  // =========================================================================
  // PROGRAM WA - INSPEKTORAT (Dukungan Manajemen Internal Kemenko Pangan)
  // =========================================================================
  { kode: "WA.7457.EBD.Z28.051.0A", nama: "Layanan Audit Kinerja (Deputi Setmenko) - Assurance" },
  { kode: "WA.7457.EBD.Z28.051.0B", nama: "Layanan Audit Internal Perkantoran Sama II - Assurance" },
  { kode: "WA.7457.EBD.Z28.052.0A", nama: "Layanan Audit Internal Perkantoran Sama - Consulting" },
  { kode: "WA.7457.EBD.Z29.051.0A", nama: "Layanan Audit Internal Dalam Kota - Assurance" },
  { kode: "WA.7457.EBD.Z29.051.0B", nama: "Layanan Audit Internal Dalam Kota II - Assurance" },
  { kode: "WA.7457.EBD.Z29.052.0A", nama: "Penyusunan PKPT & Sosialisasi SPIP/Anti Korupsi - Consulting" },
  { kode: "WA.7457.EBD.Z30.051.0A", nama: "Layanan Reviu Lap. Keuangan / Kinerja - Assurance" },
  { kode: "WA.7457.EBD.Z30.051.0B", nama: "Pemantauan Prioritas Nasional / Tindak Lanjut - Assurance" },
  { kode: "WA.7457.EBD.Z30.052.0A", nama: "Assistensi Dokumen Perencanaan (Deputi Setmenko) - Consulting" },
  { kode: "WA.7457.EBD.Z30.052.0H", nama: "Pengelolaan Ketatausahaan Inspektorat - Consulting" },
  { kode: "WA.7457.EBD.Z30.052.AP", nama: "Alokasi Perjadin Pimpinan Inspektorat" },

  // =========================================================================
  // PROGRAM CL - TATA NIAGA & DISTRIBUSI PANGAN
  // =========================================================================
  { kode: "CL.7458.ABR.006.051.0A", nama: "Koordinasi dan Evaluasi Kebijakan Tata Niaga" },
  { kode: "CL.7458.ABR.006.051.0B", nama: "Pelaksanaan Koordinasi Tata Niaga" },
  { kode: "CL.7458.ABR.006.051.0C", nama: "Penyelesaian Tunggakan TA 2025" },
  { kode: "CL.7458.ABR.006.051.AP", nama: "Alokasi Perjalanan Dinas Pimpinan" },
  { kode: "CL.7458.ABR.006.071.AA", nama: "Monev MRPN LS Koperasi Merah Putih (KDKMP)" },
  { kode: "CL.7458.ABR.006.072.BB", nama: "Monev MRPN LS Makan Bergizi Gratis (MBG)" },
  { kode: "CL.7458.ABR.006.073.CC", nama: "Monev MRPN LS Pengelolaan Persampahan" },
  { kode: "CL.7458.ABR.006.074.DD", nama: "Monev MRPN LS Ekosistem Pangan Haji" },
  { kode: "CL.7458.ABR.006.075.EE", nama: "Koordinasi Implementasi NEK Pengendalian Emisi GRK" },
  { kode: "CL.7458.ABR.006.076.AN", nama: "Monev Pendampingan Pascabencana Alam (Aceh, Sumut, Sumbar)" },
  { kode: "CL.7458.ABR.006.076.FF", nama: "Pendampingan Pascabencana Alam" },
  { kode: "CL.7458.ABR.006.077.GG", nama: "Koordinasi Kebijakan Pengendalian Emisi GRK" },
  { kode: "CL.7459.ABR.006.071.CC", nama: "Monev Direktif Presiden KSPEAN" },
  { kode: "CL.7459.ABR.006.075.AA", nama: "Sistem Informasi Manajemen Internal Terintegrasi" },
  { kode: "7459.ABR.006.075.AA", nama: "Sistem Informasi Manajemen Internal Terintegrasi" },
];

export interface ItemDetailItem {
  kode: string;
  nama: string;
  fullLabel: string;
  kodeMak: string;
  namaMak?: string;
  kodeKomponen: string;
  subKomponen?: string;
  fullMak: string;
}

export const STORAGE_KEY_CUSTOM_ITEM_DETAILS = "perdin_custom_item_details";

export const LIST_ITEM_DETAIL: ItemDetailItem[] = rawItemDetailList as ItemDetailItem[];

/**
 * Mengambil daftar item detail kustom yang pernah ditulis/disimpan oleh pengguna di sistem
 */
export function getCustomItemDetails(): ItemDetailItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CUSTOM_ITEM_DETAILS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Menggabungkan master data item detail bawaan DIPA dengan item detail kustom yang tersimpan di sistem
 */
export function getAllItemDetails(customList?: ItemDetailItem[]): ItemDetailItem[] {
  const custom = customList !== undefined ? customList : getCustomItemDetails();
  if (!custom || custom.length === 0) return LIST_ITEM_DETAIL;

  const combined = [...custom];
  const seenKodes = new Set(custom.map((c) => c.kode));

  LIST_ITEM_DETAIL.forEach((item) => {
    if (!seenKodes.has(item.kode)) {
      combined.push(item);
    }
  });

  return combined;
}

/**
 * Simpan atau perbarui item detail (beserta keterangannya) ke database sistem lokal
 */
export function saveCustomItemDetail(params: {
  kode: string;
  nama: string;
  kodeMak?: string;
  namaMak?: string;
  kodeKomponen?: string;
  subKomponen?: string;
  fullMak?: string;
}): ItemDetailItem | null {
  if (typeof window === "undefined") return null;
  const kode = (params.kode || "").trim();
  const nama = (params.nama || "").trim();
  if (!kode && !nama) return null;

  const validKode = kode || `ITM-${Date.now().toString().slice(-4)}`;
  const validNama = nama || `Item ${validKode}`;
  const fullLabel = `${validKode}. ${validNama}`;
  const kodeMak = (params.kodeMak || "524111").trim();
  const namaMak = params.namaMak || getMakAkunName(kodeMak) || "Belanja Perjalanan Dinas Biasa";
  const kodeKomponen = (params.kodeKomponen || "CL.7458.ABR.006.051.0A").trim();
  const fullMak = params.fullMak || `${kodeKomponen}.${kodeMak}`;

  const newItem: ItemDetailItem = {
    kode: validKode,
    nama: validNama,
    fullLabel,
    kodeMak,
    namaMak,
    kodeKomponen,
    subKomponen: params.subKomponen || "",
    fullMak,
  };

  try {
    const current = getCustomItemDetails();
    const existingIdx = current.findIndex(
      (c) => c.kode === validKode || (nama && c.nama.toLowerCase() === nama.toLowerCase())
    );

    let updatedList: ItemDetailItem[];
    if (existingIdx >= 0) {
      updatedList = [...current];
      updatedList[existingIdx] = { ...updatedList[existingIdx], ...newItem };
    } else {
      updatedList = [newItem, ...current];
    }

    localStorage.setItem(STORAGE_KEY_CUSTOM_ITEM_DETAILS, JSON.stringify(updatedList));
    window.dispatchEvent(
      new CustomEvent("item-detail-updated", { detail: { item: newItem, list: updatedList } })
    );
    return newItem;
  } catch (err) {
    console.error("Gagal menyimpan custom item detail:", err);
    return newItem;
  }
}

export function getMakAkunName(kode: string): string {
  const found = LIST_NOMOR_MAK.find((m) => m.kode === kode);
  return found ? found.nama : "";
}

export function normalizeKomponenCode(kode?: string): string {
  if (!kode) return "";
  const trimmed = kode.trim();
  // Normalisasi kode komponen lama seperti WA.7457.EBD.Z28.051.A -> WA.7457.EBD.Z28.051.0A
  return trimmed.replace(/^(WA\.7457\.EBD\.Z\d{2}\.\d{3})\.([ABH])$/i, "$1.0$2");
}

export function getKomponenName(kode: string, customDetail?: string): string {
  if (customDetail && customDetail.trim()) return customDetail.trim();
  const normalized = normalizeKomponenCode(kode);
  const found = LIST_NOMOR_KOMPONEN.find((k) => k.kode === normalized || k.kode === kode);
  return found ? found.nama : "";
}

/**
 * Mengambil daftar item detail yang relevan dengan nomor komponen dan/atau nomor MAK yang dipilih.
 * Mendukung pencarian fleksibel:
 * 1. Berdasarkan full MAK persis (contoh: "CL.7458.ABR.006.051.0A.521211")
 * 2. Berdasarkan kombinasi nomorKomp dan nomorMak
 * 3. Jika kombinasi spesifik belum tersedia di master JSON, fallback ke daftar item untuk MAK tersebut.
 */
export function getItemDetailsForMak(
  nomorKomp?: string,
  nomorMak?: string,
  customList?: ItemDetailItem[]
): ItemDetailItem[] {
  const cleanKomp = normalizeKomponenCode(nomorKomp);
  const cleanMak = (nomorMak || "").trim();
  const allList = getAllItemDetails(customList);

  if (!cleanKomp && !cleanMak) return allList;

  if (cleanKomp && cleanKomp.match(/\.\d{6}$/)) {
    const matchedFull = allList.filter((item) => item.fullMak === cleanKomp);
    if (matchedFull.length > 0) return matchedFull;
  }

  const matched = allList.filter((item) => {
    if (cleanMak && item.kodeMak !== cleanMak && !cleanMak.endsWith(item.kodeMak)) {
      return false;
    }

    if (cleanKomp) {
      if (item.kodeKomponen === cleanKomp) return true;
      if (item.subKomponen === cleanKomp) return true;
      if (cleanKomp.includes(item.subKomponen || "") || item.kodeKomponen.includes(cleanKomp)) return true;
      return false;
    }

    return true;
  });

  if (matched.length > 0) return matched;

  // Fallback: tampilkan seluruh item detail DIPA untuk akun MAK tersebut (deduplikasi per kode)
  if (cleanMak) {
    const seen = new Set<string>();
    return allList.filter((item) => {
      if (item.kodeMak !== cleanMak && !cleanMak.endsWith(item.kodeMak)) return false;
      if (seen.has(item.kode)) return false;
      seen.add(item.kode);
      return true;
    });
  }

  return allList;
}

export function getItemDetailByKode(kodeOrLabel: string): ItemDetailItem | undefined {
  if (!kodeOrLabel) return undefined;
  const clean = kodeOrLabel.trim();
  const allList = getAllItemDetails();
  return (
    allList.find((item) => item.kode === clean) ||
    allList.find((item) => item.fullLabel === clean) ||
    allList.find((item) => item.fullLabel.toLowerCase() === clean.toLowerCase()) ||
    allList.find((item) => item.nama.toLowerCase() === clean.toLowerCase())
  );
}

export interface MakHierarchyDetail {
  kegOutputCode: string;
  kegOutputUraian: string;
  komponenCode: string;
  komponenUraian: string;
  subKomponenCode: string;
  subKomponenUraian: string;
  akunCode: string;
  akunUraian: string;
}

const KOMP_DICT: Record<string, string> = {
  // Komponen Standar Inspektorat (WA.7457)
  "WA.051": "Assurance",
  "WA.052": "Consulting",
  // Komponen Standar Tata Niaga & Distribusi Pangan (CL.7458)
  "051": "Sinkronisasi kebijakan Bidang Koordinasi Tata Niaga dan Distribusi Pangan",
  "052": "Sinkronisasi Kebijakan Bidang Ketersediaan dan Pangan Berkelanjutan",
  "053": "Koordinasi Pelaksanaan Kebijakan Tata Niaga",
  "071": "Monev Implementasi MRLNLS Bidang Pangan Terkait KDKMP",
  "072": "Monev Implementasi MRPN LS Bidang Pangan Terkait Makan Bergizi Gratis",
  "073": "Monev Implementasi MRPN LS Bidang Pangan Terkait Pengendalian Persampahan",
  "074": "Monev Implementasi MRPN LS Bidang Pangan Terkait Ekosistem Pangan Haji",
  "075": "Monev dan Sinkronisasi, Koordinasi dan Pengendalian MRPN LS Bidang Pangan Terkait Nilai Ekonomi Karbon",
  "076": "Monev dan Sinkronisasi , Koordinasi dan Pengendalian Program MRPN LS Bidang Pangan Terkait Percepatan Rehabilitasi dan Rekonstruksi Pasca Bencana Alam",
  "077": "Monev Implementasi MRPN LS Bidang Pangan Terkait Pengendalian Emisi Gas Rumah Kaca",
  "082": "Koordinasi dan Pengendalian Tindak Lanjut Pengawasan",
  "962": "Dukungan Manajemen Kemenko Pangan",
};

const SUB_KOMP_DICT: Record<string, string> = {
  // =========================================================================
  // PROGRAM WA - INSPEKTORAT (WA.7457.EBD)
  // =========================================================================
  // RO Z28: Layanan Audit Internal dalam Perkantoran yang Sama
  "Z28.051.0A": "Layanan Audit Kinerja (Deputi Setmenko)",
  "Z28.051.0B": "Layanan Audit Internal dalam Perkantoran yang Sama II",
  "Z28.052.0A": "Layanan Audit Internal dalam Perkantoran yang Sama",

  // RO Z29: Layanan Audit Internal dalam Kota
  "Z29.051.0A": "Layanan Audit Internal dalam Kota",
  "Z29.051.0B": "Layanan Audit Internal dalam Kota II",
  "Z29.052.0A": "Penyusunan PKPT Inspektorat dan Sosialisasi Anti Korupsi/Kode Etik/MR SPIP/Conflict of Interest/Bimtek Penerapan MR",

  // RO Z30: Layanan Audit Internal Luar Provinsi
  "Z30.051.0A": "Layanan Reviu Laporan Keuangan/ Laporan Kinerja",
  "Z30.051.0B": "Pemantauan Kegiatan prioritas Nasional/Tindak Lanjut Hasil Audit, Reviu,Evaluasi/ Capaian Anggaran",
  "Z30.052.0A": "Assistensi Penyusunan dan Reviu Dokumen Perencaaan, Pengukuran dan Pelaporan Kinerja (Deputi Setmenko)",
  "Z30.052.0H": "Pengelolaan Ketatausahaan Inspektorat",
  "Z30.052.AP": "Alokasi Perjadin Pimpinan",

  // Fallbacks untuk Inspektorat
  "WA.051.0A": "Layanan Audit Internal",
  "WA.051.0B": "Pemantauan Kegiatan prioritas Nasional/Tindak Lanjut",
  "WA.052.0A": "Assistensi Dokumen Perencanaan dan Konsultasi Internal",
  "WA.052.0H": "Pengelolaan Ketatausahaan Inspektorat",
  "WA.052.AP": "Alokasi Perjadin Pimpinan",
  "052.AP": "Alokasi Perjadin Pimpinan",
  "052.0H": "Pengelolaan Ketatausahaan Inspektorat",

  // =========================================================================
  // PROGRAM CL - TATA NIAGA & DISTRIBUSI PANGAN (CL.7458 / CL.7459)
  // =========================================================================
  "051.0A": "Koordinasi dan Evaluasi Kebijakan Bidang Koordinasi Tata Niaga dan DistribusiPangan",
  "051.0B": "Pelaksanaan",
  "051.0C": "Penyelesaian Tunggakan TA 2025",
  "051.AP": "Alokasi Perjalanan Dinas Pimpinan",
  "071.AA": "Monev Implementasi MRLNLS Bidang Pangan Terkait KDKMP",
  "071.CC": "Monev Direktif Presiden KSPEAN",
  "CC": "Monev Direktif Presiden KSPEAN",
  "072.BB": "Monev Implementasi MRPN LS Bidang Pangan Terkait Makan Bergizi Gratis",
  "073.CC": "MONEV IMPLEMENTASI MRPN LS BIDANG PANGAN TERKAIT PENGELOLAAN PERSAMPAHAN",
  "074.DD": "MONEV IMPLEMENTASI MRPN LS BIDANG PANGAN TERKAIT EKOSISTEM PANGAN HAJI",
  "075.AA": "TERLAKSANANYA SISTEM INFORMASI MANAJEMEN INTERNAL TERINTEGRASI",
  "AA": "TERLAKSANANYA SISTEM INFORMASI MANAJEMEN INTERNAL TERINTEGRASI",
  "075.EE": "Koordinasi Implementasi NEK  Pengendalian Emisi GRK",
  "076.AN": "Monev MRPN Pendampingan Percepatan Rehabilitasi dan Rekonstruksi Pascabencana Alam di Provinsi Aceh, Provinsi Sumatera Utara, dan Provinsi Sumatera Barat",
  "076.FF": "Pendampingan Percepatan Rehabilitasi dan Rekonstruksi Pascabencana Alam",
  "076.MR": "Monev Implementasi MRPN LS Bidang Pangan",
  "076.AC": "Monev Pengawasan Program Prioritas",
  "077.GG": "Koordinasi Kebijakan Pengendalian Emisi GRK",
  "082.AC": "Koordinasi Tindak Lanjut Pengawasan",
  "082.FF": "Fasilitasi Pengendalian Program",
  "962.0M": "Dukungan Manajemen Operasional",
  "Z24.953.0J": "Layanan Umum dan Tata Usaha",
  "Z24.0J": "Layanan Umum dan Tata Usaha",
};

export function parseMakHierarchy(nomorKompRaw: string, nomorMakRaw: string, customDetail?: string): MakHierarchyDetail {
  const cleanKomp = (nomorKompRaw || "CL.7458.ABR.006.051.0A").trim();
  const akunCode = (nomorMakRaw || "524111").trim();
  const akunUraian = getMakAkunName(akunCode) || "Belanja Perjalanan Dinas Biasa";

  // Split tokens by "."
  const rawTokens = cleanKomp.split(".").filter(Boolean);
  // Strip leading non-numeric prefix like CL or WA if present for kegOutput
  const tokens =
    rawTokens[0] && isNaN(Number(rawTokens[0])) && !rawTokens[0].match(/^\d/)
      ? rawTokens.slice(1)
      : rawTokens;

  let kegOutputCode = "7458.ABR.006";
  let komponenCode = "051.";
  let subKomponenCode = "0A";

  if (tokens.length >= 5) {
    kegOutputCode = `${tokens[0]}.${tokens[1]}.${tokens[2]}`;
    komponenCode = `${tokens[3]}.`;
    subKomponenCode = tokens[4];
  } else if (tokens.length === 4) {
    kegOutputCode = `${tokens[0]}.${tokens[1]}`;
    komponenCode = `${tokens[2]}.`;
    subKomponenCode = tokens[3];
  } else if (tokens.length >= 2) {
    kegOutputCode = tokens.slice(0, tokens.length - 2).join(".") || tokens[0];
    komponenCode = `${tokens[tokens.length - 2]}.`;
    subKomponenCode = tokens[tokens.length - 1];
  }

  const isWA = cleanKomp.includes("WA") || cleanKomp.includes("7457") || kegOutputCode.includes("7457");

  // Determine descriptions for Baris 1 (Kegiatan & Output / RO)
  let kegOutputUraian =
    "Rekomendasi Kebijakan Program Prioritas Nasional Bidang Tata Niaga dan Distribusi Pangan";
  if (kegOutputCode.includes("Z28")) {
    kegOutputUraian = "Layanan Audit Internal dalam Perkantoran yang Sama";
  } else if (kegOutputCode.includes("Z29")) {
    kegOutputUraian = "Layanan Audit Internal dalam Kota";
  } else if (kegOutputCode.includes("Z30")) {
    kegOutputUraian = "Layanan Audit Internal Luar Provinsi";
  } else if (kegOutputCode.includes("7457")) {
    kegOutputUraian = "Dukungan Manajemen Internal Kementerian Koordinator Bidang Pangan";
  } else if (kegOutputCode.includes("7459")) {
    kegOutputUraian = "Rekomendasi Kebijakan Program Prioritas Nasional Bidang Usaha Pangan dan Pertanian";
  } else if (kegOutputCode.includes("EBA") || kegOutputCode.includes("962")) {
    kegOutputUraian = "Layanan Dukungan Manajemen Internal Kemenko Pangan";
  } else if (kegOutputCode.includes("EBD") || kegOutputCode.includes("Z24")) {
    kegOutputUraian = "Layanan Umum dan Tata Usaha Kemenko Pangan";
  }

  // Determine descriptions for Baris 2 (Komponen)
  const rawKompNum = komponenCode.replace(/\.$/, "");
  let defaultKompUraian = "";
  if (isWA) {
    if (rawKompNum === "051") defaultKompUraian = "Assurance";
    else if (rawKompNum === "052") defaultKompUraian = "Consulting";
    else defaultKompUraian = "Pengawasan Internal";
  } else if (kegOutputCode.includes("7459") && rawKompNum === "071") {
    defaultKompUraian = "Percepatan Pengawasan Swasembada Pangan, Energi, dan Air Nasional";
  } else if (kegOutputCode.includes("7459") && rawKompNum === "075") {
    defaultKompUraian = "Sistem Informasi Manajemen Internal Terintegrasi";
  } else {
    defaultKompUraian = KOMP_DICT[rawKompNum] || `Monev dan Koordinasi Bidang ${rawKompNum}`;
  }
  const komponenUraian = defaultKompUraian;

  // Determine descriptions for Baris 3 (Sub Komponen)
  const roCode = tokens.length >= 3 ? tokens[2] : "";
  const subKeyWithRo = `${roCode}.${rawKompNum}.${subKomponenCode}`;
  const subKeyWithKomp = `${rawKompNum}.${subKomponenCode}`;

  const officialSubUraian =
    SUB_KOMP_DICT[subKeyWithRo] ||
    (isWA ? SUB_KOMP_DICT[`WA.${subKeyWithKomp}`] : undefined) ||
    SUB_KOMP_DICT[subKeyWithKomp] ||
    SUB_KOMP_DICT[subKomponenCode];

  const isPresetDropdownName = LIST_NOMOR_KOMPONEN.some((k) => k.nama === customDetail);
  const subKomponenUraian =
    (!isPresetDropdownName && customDetail?.trim()) ||
    officialSubUraian ||
    customDetail?.trim() ||
    defaultKompUraian;

  return {
    kegOutputCode,
    kegOutputUraian,
    komponenCode,
    komponenUraian,
    subKomponenCode,
    subKomponenUraian,
    akunCode,
    akunUraian,
  };
}

/**
 * Daftar Pilihan Standar Perihal Memorandum (Nota Dinas) Pengajuan Pembayaran Langsung (LS)
 * Sesuai format standar operasional internal pengajuan SPJ
 */
export const OPSI_PERIHAL_MEMORANDUM: string[] = [
  "Permintaan Pembayaran Langsung (LS) Perjalanan Dinas",
  "Permintaan Pembayaran Langsung (LS) Sewa Kendaraan",
  "Permintaan Pembayaran Langsung (LS) ATK",
  "Permintaan Pembayaran Langsung (LS) Jamuan Pimpinan",
  "Permintaan Pembayaran Langsung (LS) Konsumsi",
  "Permintaan Pembayaran Langsung (LS) Honorarium",
  "Permintaan Pembayaran Langsung (LS) Honorarium SK Tim",
  "Permintaan Pembayaran Langsung (LS) Seminar Kit",
  "Permintaan Pembayaran Langsung (LS) Biaya Diklat",
  "Permintaan Pembayaran Langsung (LS) Paket Meeting",
];

