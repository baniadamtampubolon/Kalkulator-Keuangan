import { HeaderData, ParticipantRow, Pegawai, SbmRate, NomorMemo, SavedKegiatan, RiilItem, TicketDetail, HotelDetail, SpjDocType } from "./types";
import { generateIdKegiatan, getSavedKegiatanList, sortKegiatanByNewest } from "./kegiatanHelper";
import { buildRekapFromSavedKegiatanList, buildRekapPengadaanFromSavedKegiatanList, deduplicateRekapRows, isSameRekapRow } from "./rekapHelper";
import { getMonthRoman } from "./calc";
import { parseSpdNumber, saveLatestRegisteredSpdNumber } from "./spdHelper";
import {
  calculateHeaderPengadaanTotals,
  isSkTimHeader,
  skTimMembersToPengadaanItems,
} from "./pengadaanHelper";
import { saveCustomMemo, deleteCustomMemo, extractMemoSeqNumber } from "./memoHelper";
import { ItemDetailItem, LIST_ITEM_DETAIL, getItemDetailByKode, getKomponenName } from "@/data/mak_akun";
import {
  AnggaranData,
  AnggaranRow,
  ANGGARAN_CLOUD_SEEDED_KEY,
  STORAGE_KEY as ANGGARAN_STORAGE_KEY,
  TRX_LOCAL_STORAGE_KEY,
  applyCloudAnggaranRows,
  applyLocalSpjToAnggaran,
  loadAnggaranData,
  refundLocalSpjFromAnggaran,
} from "./anggaranHelper";
import {
  cleanupLegacyDraftPerdinKeys,
  compactSavedKegiatanSnapshot,
  hydrateParticipantRowDefaults,
  safeSetLocalStorage,
} from "./savePayloadHelper";

export interface GasApiResponse<T = unknown> {
  status: "success" | "error";
  message?: string;
  data?: T;
  idKegiatan?: string;
}

export interface MasterSyncData {
  pegawai?: Pegawai[];
  sbm?: SbmRate[];
  memo?: NomorMemo[];
  mak?: ItemDetailItem[];
}

export const DEFAULT_GAS_API_URL =
  "https://script.google.com/macros/s/AKfycbyHhSy4j0a3W0doKZ5JB_579IqkC5Cqjux7nuemnlbWUnTnVCKWGqlpcLXCYhrB6DuXcQ/exec";

const STORAGE_KEY_URL = "perdin_gas_api_url";
const STORAGE_KEY_MASTER_CACHE = "perdin_cached_master_data";

export function getDefaultGasApiUrl(): string {
  return process.env.NEXT_PUBLIC_GAS_API_URL || DEFAULT_GAS_API_URL;
}

export function getGasApiUrl(): string {
  if (typeof window !== "undefined") {
    const saved = localStorage.getItem(STORAGE_KEY_URL);
    if (saved && saved.trim() !== "") return saved.trim();
  }
  return getDefaultGasApiUrl();
}

export function setGasApiUrl(url: string): void {
  if (typeof window !== "undefined") {
    localStorage.setItem(STORAGE_KEY_URL, url.trim());
  }
}

export function resetGasApiUrl(): string {
  if (typeof window !== "undefined") {
    localStorage.removeItem(STORAGE_KEY_URL);
  }
  return getDefaultGasApiUrl();
}

export function getCachedMasterData(): MasterSyncData | null {
  if (typeof window !== "undefined") {
    const cached = localStorage.getItem(STORAGE_KEY_MASTER_CACHE);
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch {
        return null;
      }
    }
  }
  return null;
}

export const APP_SCHEMA_VERSION = "2026.10.06-v2";

/**
 * Otomatis periksa versi aplikasi di background saat aplikasi dibuka.
 * Jika browser user masih menyimpan data/URL dari versi lama yang berpotensi menyebabkan desync,
 * fungsi ini secara mandiri membersihkan data lama tanpa memerlukan tindakan teknis dari user.
 */
export function checkAndAutoMigrateCache(): void {
  if (typeof window === "undefined") return;
  try {
    // Selalu bersihkan legacy key draft_perdin_* yang menyebabkan QuotaExceededError
    cleanupLegacyDraftPerdinKeys();
    const savedVersion = localStorage.getItem("perdin_app_version");
    if (savedVersion !== APP_SCHEMA_VERSION) {
      // Bersihkan URL kustom lama jika ada agar selalu memakai URL deployment production resmi
      localStorage.removeItem(STORAGE_KEY_URL);
      localStorage.removeItem(STORAGE_KEY_MASTER_CACHE);
      localStorage.removeItem("perdin_latest_spd_number");
      localStorage.setItem("perdin_app_version", APP_SCHEMA_VERSION);
    }
  } catch (err) {
    console.error("Gagal menjalankan migrasi cache otomatis:", err);
  }
}

/**
 * Bersihkan seluruh cache lokal browser (localStorage) dan paksa sinkronisasi ulang data terbaru dari cloud
 */
export function purgeLocalBrowserCache(): void {
  if (typeof window === "undefined") return;
  try {
    cleanupLegacyDraftPerdinKeys();
    localStorage.removeItem(STORAGE_KEY_URL);
    localStorage.removeItem(STORAGE_KEY_MASTER_CACHE);
    localStorage.removeItem("perdin_latest_spd_number");
    localStorage.removeItem("perdin_saved_kegiatan_list");
    localStorage.removeItem("perdin_cached_rekap_data");
    localStorage.removeItem("perdin_custom_item_details");
    localStorage.removeItem(ANGGARAN_STORAGE_KEY);
    localStorage.removeItem(TRX_LOCAL_STORAGE_KEY);
    localStorage.removeItem(ANGGARAN_CLOUD_SEEDED_KEY);
    localStorage.setItem("perdin_app_version", APP_SCHEMA_VERSION);
  } catch (err) {
    console.error("Gagal membersihkan cache lokal:", err);
  }
}


const CLIENT_GAS_TIMEOUT_MS = 58_000;

async function fetchGasWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = CLIENT_GAS_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}


/**
 * Executor terpadu request Google Apps Script:
 * - Menggunakan proxy internal Next.js `/api/gas` saat di browser untuk menghindari issue CORS & HTTP 302 redirect.
 * - Fallback ke direct fetch jika proxy tidak tersedia atau di luar lingkungan Next.js.
 */
export async function executeGasRequest<T = unknown>(
  method: "GET" | "POST",
  payloadOrParams: Record<string, unknown>,
  customUrl?: string
): Promise<GasApiResponse<T>> {
  const targetUrl = customUrl || getGasApiUrl();

  // 1. Coba lewat internal Next.js API Proxy di client browser
  if (typeof window !== "undefined") {
    let shouldFallbackDirect = false;
    try {
      if (method === "GET") {
        const query = new URLSearchParams();
        Object.entries(payloadOrParams).forEach(([k, v]) => {
          if (v !== undefined && v !== null) query.set(k, String(v));
        });
        if (targetUrl) query.set("gasUrl", targetUrl);
        // Cache-buster: paksa browser (terutama Safari) untuk tidak menggunakan response lama
        query.set("_t", String(Date.now()));
        const res = await fetchGasWithTimeout(`/api/gas?${query.toString()}`, {
          method: "GET",
          headers: { Accept: "application/json" },
          cache: "no-store",
        });
        if (res.ok) {
          return (await res.json()) as GasApiResponse<T>;
        }
        if (res.status === 404) {
          shouldFallbackDirect = true;
        } else {
          const errJson = (await res.json().catch(() => null)) as GasApiResponse<T> | null;
          return (
            errJson || {
              status: "error",
              message: `Server proxy mengembalikan status HTTP ${res.status}.`,
            }
          );
        }
      } else {
        const res = await fetchGasWithTimeout("/api/gas", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payloadOrParams, customUrl: targetUrl }),
          cache: "no-store",
        });
        if (res.ok) {
          return (await res.json()) as GasApiResponse<T>;
        }
        if (res.status === 404) {
          shouldFallbackDirect = true;
        } else {
          const errJson = (await res.json().catch(() => null)) as GasApiResponse<T> | null;
          return (
            errJson || {
              status: "error",
              message: `Gagal menyimpan via proxy server (HTTP ${res.status}).`,
            }
          );
        }
      }
    } catch (proxyErr) {
      const isAbort = proxyErr instanceof Error && proxyErr.name === "AbortError";
      // Untuk GET yang idempotent boleh fallback ke direct fetch; untuk POST mutating hentikan agar tidak memicu double-write
      if (method === "GET" && !isAbort) {
        shouldFallbackDirect = true;
      } else if (!shouldFallbackDirect) {
        const errMsg = isAbort
          ? "Batas waktu tunggu penyimpanan (58 detik) habis. Server Google Sheets mungkin sedang lambat — silakan periksa Daftar Kegiatan sebelum mengirim ulang."
          : `Koneksi ke server proxy terputus saat mengirim data: ${proxyErr instanceof Error ? proxyErr.message : String(proxyErr)}`;
        return {
          status: "error",
          message: errMsg,
        };
      }
    }
    if (!shouldFallbackDirect && window.location.protocol.startsWith("http")) {
      return {
        status: "error",
        message: "Permintaan ke Google Apps Script tidak dapat diproses oleh proxy.",
      };
    }
  }

  // 2. Fallback: direct fetch ke Google Apps Script
  if (!targetUrl) {
    throw new Error("URL Google Apps Script belum dikonfigurasi.");
  }

  if (method === "GET") {
    const query = new URLSearchParams();
    Object.entries(payloadOrParams).forEach(([k, v]) => {
      if (v !== undefined && v !== null) query.set(k, String(v));
    });
    // Cache-buster untuk direct fetch
    query.set("_t", String(Date.now()));
    const qs = query.toString();
    const fetchUrl = qs
      ? (targetUrl.includes("?") ? `${targetUrl}&${qs}` : `${targetUrl}?${qs}`)
      : targetUrl;
    const res = await fetch(fetchUrl, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    return (await res.json()) as GasApiResponse<T>;
  } else {
    const res = await fetch(targetUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payloadOrParams),
      cache: "no-store",
    });
    return (await res.json()) as GasApiResponse<T>;
  }
}

/**
 * Uji koneksi ke endpoint Google Apps Script Web App
 */
export async function testGasConnection(customUrl?: string): Promise<{ success: boolean; message: string }> {
  const url = customUrl || getGasApiUrl();
  if (!url) {
    return { success: false, message: "URL Web App Google Apps Script belum diisi." };
  }

  try {
    const json = await executeGasRequest<MasterSyncData>("GET", { action: "GET_MASTERS" }, url);
    if (json.status === "success") {
      return {
        success: true,
        message: "Berhasil terhubung ke Google Spreadsheet! Tab master data terdeteksi.",
      };
    } else {
      return { success: false, message: json.message || "Gagal membaca response dari spreadsheet." };
    }
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      message: `Gagal menghubungi API: ${errMsg}. Pastikan Web App di-deploy dengan akses 'Anyone'.`,
    };
  }
}

/**
 * Tarik Master Data (Pegawai, SBM, Memo) dari Google Spreadsheet
 */
/**
 * Normalisasi baris mentah MASTER_MEMO dari Google Apps Script menjadi daftar NomorMemo kanonik.
 */
export function normalizeMemoRows(rawMemo: Array<Record<string, unknown>>): NomorMemo[] {
  return rawMemo
    .map((m, idx) => {
      const tahunAnggaran = (m.tahun_anggaran as string | number) || (m.tahun as string | number) || 2026;
      const nomorUrut = String(m.nomor_urut || m.nomor || m["No."] || m["No"] || idx + 1).trim();
      const formatLengkap = String(
        m.format_lengkap || m["No Memo"] || m["No. Memo"] || m.noMemo || m.nomor_memo || ""
      ).trim();
      const tanggalMemo = String(m.tanggal_memo || m.Tanggal || m.tanggal || "").trim();
      const perihal = String(m.perihal || m.Perihal || "").trim();
      const idKegiatanRef = String(m.id_kegiatan_ref || m.id_kegiatan || "").trim();
      const status = String(m.status || (perihal ? "TERPAKAI" : "")).trim();
      const nominal = String(m.nominal || m.Nominal || "").trim();
      const mak = String(m.MAK || m.mak || "").trim();

      const headerNoMemoVal = String(m["No. Memo"] || "").trim();
      let parsedPrefix = "M.";
      let parsedNomor = nomorUrut;
      let parsedUnit = "/INS/PPK/";
      let parsedBulan = "XI";
      let parsedTahun = String(tahunAnggaran);

      const candidateStr = formatLengkap || (headerNoMemoVal.includes("/") ? headerNoMemoVal : "");
      if (candidateStr) {
        const match =
          candidateStr.match(/^([A-Za-z]+\.)?\s*(\d+)\s*(\/.*?\/)([IVXLCDM]+)\/(\d{4})/i) ||
          candidateStr.match(/^([A-Za-z]+\.)?\s*(\d+)\s*(\/[^\/]+\/)?([A-Za-z]+)?(\/\d{4})?/);
        if (match) {
          if (match[1]) parsedPrefix = match[1];
          if (match[2]) parsedNomor = match[2];
          if (match[3]) parsedUnit = match[3];
          if (match[4]) parsedBulan = match[4];
          if (match[5]) parsedTahun = match[5].replace(/\//g, "").trim();
        }
      }

      const rawNomor = String(
        m.nomor || m.nomor_urut || m["_col_2"] || m["col_2"] || (!headerNoMemoVal.includes("/") && headerNoMemoVal !== "M." ? headerNoMemoVal : "")
      ).trim();

      const finalNomor = parsedNomor || (rawNomor.match(/^\d+$/) ? rawNomor : "");
      const finalPrefix = String(m.prefix || (headerNoMemoVal === "M." ? "M." : "") || parsedPrefix || "M.");
      const finalUnit = String(m.unit || m["_col_3"] || m["col_3"] || parsedUnit || "/INS/PPK/");
      const finalBulan = String(m.bulanRomawi || m.bulan_romawi || m["_col_4"] || m["col_4"] || parsedBulan || "XI");
      const finalTahun = String(m.tahun || m["_col_5"] || m["col_5"] || parsedTahun || "/2026");

      const cleanUnit = finalUnit.startsWith("/") ? finalUnit : `/${finalUnit}/`;
      const cleanTahun = finalTahun.startsWith("/") ? finalTahun : `/${finalTahun}`;
      const constructedFull = candidateStr || (finalNomor ? `${finalPrefix}${finalNomor}${cleanUnit}${finalBulan}${cleanTahun}` : "");

      return {
        tahun_anggaran: tahunAnggaran,
        nomor_urut: finalNomor || nomorUrut,
        format_lengkap: constructedFull,
        tanggal_memo: tanggalMemo,
        perihal,
        id_kegiatan_ref: idKegiatanRef,
        status,
        nominal,
        MAK: mak,
        no: nomorUrut,
        prefix: finalPrefix,
        nomor: finalNomor || nomorUrut,
        unit: cleanUnit,
        bulanRomawi: finalBulan,
        tahun: cleanTahun,
        noMemo: constructedFull,
        tanggal: tanggalMemo,
        mak,
      };
    })
    .filter((m) => m.nomor !== "" || m.noMemo !== "" || m.perihal !== "");
}

export async function fetchMasterDataFromSheet(
  customUrl?: string
): Promise<{ success: boolean; data?: MasterSyncData; message?: string }> {
  const url = customUrl || getGasApiUrl();
  if (!url) {
    return { success: false, message: "URL Web App belum dikonfigurasi." };
  }

  try {
    const json = await executeGasRequest<Record<string, unknown[]>>("GET", { action: "GET_MASTERS" }, url);
    if (json.status === "success" && json.data) {
      const rawPegawai = (json.data.pegawai as Array<Record<string, unknown>>) || [];
      const rawSbm = (json.data.sbm as Array<Record<string, unknown>>) || [];
      const rawMemo = (json.data.memo as Array<Record<string, unknown>>) || [];

      const normalizedPegawai: Pegawai[] = rawPegawai
        .map((p, idx) => ({
          kodeNama: String(p.kodeNama || p.kode_nama || `PEG${idx + 1}`),
          no: String(p.no || p.no_urut || idx + 1),
          nama: String(p.nama || p.nama_lengkap || "").trim(),
          nip: String(p.nip || ""),
          jenisKelamin: String(p.jenisKelamin || p.jenis_kelamin || "Laki-laki"),
          pangkat: String(p.pangkat || ""),
          golongan: String(p.golongan || ""),
          jabatan: String(p.jabatan || ""),
          kelasJabatan: String(p.kelasJabatan || p.kelas_jabatan || ""),
          namaBank: String(p.namaBank || p.nama_bank || ""),
          nomorRekening: String(p.nomorRekening || p.nomor_rekening || ""),
        }))
        .filter((p) => p.nama !== "");

      const normalizedSbm: SbmRate[] = rawSbm
        .map((s, idx) => ({
          no: String(s.no || idx + 1),
          provinsi: String(s.provinsi || s.nama_provinsi || "").toUpperCase().trim(),
          uhBiasa: Number(s.uhBiasa ?? s.uh_biasa ?? 0),
          uhHalfday: Number(s.uhHalfday ?? s.uh_halfday ?? 0),
          uhFullboard: Number(s.uhFullboard ?? s.uh_fullboard ?? 0),
          hotelEselon1: Number(s.hotelEselon1 ?? s.hotel_eselon1 ?? 0),
          hotelEselon2: Number(s.hotelEselon2 ?? s.hotel_eselon2 ?? 0),
          hotelEselon3Gol4: Number(s.hotelEselon3Gol4 ?? s.hotel_eselon3_gol4 ?? 0),
          hotelEselon4Kebawah: Number(s.hotelEselon4Kebawah ?? s.hotel_eselon4_kebawah ?? 0),
          taksiBandara: Number(
            s.taksiBandara ??
            s.taksi_bandara ??
            s["taksi bandara"] ??
            s["Taksi Bandara"] ??
            s["TAKSI BANDARA"] ??
            s["Taksi Bandara (Terminal/Stasiun)"] ??
            0
          ),
        }))
        .filter((s) => s.provinsi !== "");

      const normalizedMemo: NomorMemo[] = normalizeMemoRows(rawMemo);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const normalizedMak: ItemDetailItem[] = ((json.data as any).mak || [])
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .map((m: any) => ({
          kode: String(m.kode_item || m.kode || ""),
          nama: String(m.nama_item || m.nama || ""),
          fullLabel: String(m.full_label || m.fullLabel || ""),
          kodeMak: String(m.kode_mak || m.kodeMak || ""),
          namaMak: String(m.nama_mak || m.namaMak || ""),
          kodeKomponen: String(m.kode_komponen || m.kodeKomponen || ""),
          fullMak: String(m.full_mak || m.fullMak || ""),
        }))
        .filter((m: ItemDetailItem) => m.kode !== "");

      const normalizedData: MasterSyncData = {
        pegawai: normalizedPegawai.length > 0 ? normalizedPegawai : undefined,
        sbm: normalizedSbm.length > 0 ? normalizedSbm : undefined,
        memo: normalizedMemo.length > 0 ? normalizedMemo : undefined,
        mak: normalizedMak.length > 0 ? normalizedMak : undefined,
      };

      // Sinkronkan nomor SPD terakhir dari spreadsheet jika tersedia
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if (json.data && (json.data as any).latestSpdNumber) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const cloudSpd = Number((json.data as any).latestSpdNumber);
        if (!isNaN(cloudSpd) && cloudSpd > 0) {
          saveLatestRegisteredSpdNumber(cloudSpd);
        }
      }

      if (typeof window !== "undefined") {
        safeSetLocalStorage(STORAGE_KEY_MASTER_CACHE, JSON.stringify(normalizedData));
      }
      return { success: true, data: normalizedData, message: "Data master berhasil disinkronkan." };
    } else {
      return { success: false, message: json.message || "Data master tidak valid." };
    }
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return { success: false, message: `Gagal sinkronisasi: ${errMsg}` };
  }
}

/**
 * Simpan / Update Pegawai Baru ke tab MASTER_PEGAWAI di Google Spreadsheet
 */
export async function savePegawaiToGoogleSheet(
  pegawai: Pegawai,
  customUrl?: string
): Promise<{ success: boolean; message: string; idPegawai?: string }> {
  const url = customUrl || getGasApiUrl();

  const idPegawai = pegawai.kodeNama
    ? `PEG-${pegawai.kodeNama.toUpperCase().replace(/\s+/g, "_")}-${Date.now().toString().slice(-4)}`
    : `PEG-${Date.now()}`;

  const payload = {
    action: "SAVE_PEGAWAI",
    pegawai: {
      idPegawai,
      id_pegawai: idPegawai,
      kodeNama: pegawai.kodeNama,
      kode_nama: pegawai.kodeNama,
      no: pegawai.no || Date.now().toString(),
      no_urut: pegawai.no || Date.now().toString(),
      nama: pegawai.nama,
      nama_lengkap: pegawai.nama,
      nip: pegawai.nip || "",
      jenisKelamin: pegawai.jenisKelamin || "Laki-laki",
      jenis_kelamin: pegawai.jenisKelamin || "Laki-laki",
      pangkat: pegawai.pangkat || "",
      golongan: pegawai.golongan || "III/a",
      jabatan: pegawai.jabatan || "Pelaksana",
      kelasJabatan: pegawai.kelasJabatan || "",
      kelas_jabatan: pegawai.kelasJabatan || "",
      namaBank: pegawai.namaBank || "",
      nama_bank: pegawai.namaBank || "",
      nomorRekening: pegawai.nomorRekening || "",
      nomor_rekening: pegawai.nomorRekening || "",
      isActive: true,
      is_active: true,
    },
  };

  try {
    const json = await executeGasRequest("POST", payload, url);
    if (json.status === "success") {
      // Simpan ke cache browser setelah berhasil simpan ke database
      if (typeof window !== "undefined") {
        try {
          const cached = getCachedMasterData() || {};
          const currentList = cached.pegawai || [];
          const updatedList = [...currentList.filter((p) => p.nama !== pegawai.nama), { ...pegawai, idPegawai }];
          cached.pegawai = updatedList;
          safeSetLocalStorage(STORAGE_KEY_MASTER_CACHE, JSON.stringify(cached));
        } catch {
          // ignore
        }
      }

      return {
        success: true,
        message: json.message || `Pegawai ${pegawai.nama} berhasil disimpan ke MASTER_PEGAWAI Google Spreadsheet.`,
        idPegawai,
      };
    } else {
      return { success: false, message: json.message || "Gagal menyimpan pegawai ke spreadsheet." };
    }
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    // Cadangkan ke local cache jika terjadi kegagalan koneksi
    if (typeof window !== "undefined") {
      try {
        const cached = getCachedMasterData() || {};
        const currentList = cached.pegawai || [];
        const updatedList = [...currentList.filter((p) => p.nama !== pegawai.nama), { ...pegawai, idPegawai }];
        cached.pegawai = updatedList;
        safeSetLocalStorage(STORAGE_KEY_MASTER_CACHE, JSON.stringify(cached));
      } catch {
        // ignore
      }
    }
    return {
      success: false,
      message: `Gagal mengirim ke Google Sheets: ${errMsg}. Data tersimpan sementara di memori browser lokal.`,
    };
  }
}


/**
 * Tarik seluruh baris data dari tab REKAP_PERDIN_48KOLOM di Google Spreadsheet
 */
export async function fetchRekapFromSheet(
  customUrl?: string
): Promise<{ success: boolean; data?: Array<Record<string, unknown>>; message?: string }> {
  const url = customUrl || getGasApiUrl();
  if (!url) {
    return { success: false, message: "URL Web App belum dikonfigurasi." };
  }

  try {
    const json = await executeGasRequest<Array<Record<string, unknown>>>("GET", { action: "GET_REKAP" }, url);
    if (json.status === "success" && Array.isArray(json.data)) {
      // Filter anti-hantu & bersihkan key dari zero-width space
      const cleanedData = json.data.map(cleanObjectKeys);
      const validData = cleanedData
        .filter((r) => {
          const nama = String(r["NAMA PEGAWAI INTERNAL INSPEKTORAT"] || r["NAMA EXTERNAL"] || "").trim();
          const keg = String(r["Nama Kegiatan"] || "").trim();
          return nama !== "" || keg !== "";
        })
        .map((r) => {
          const idKeg = String(r["id_kegiatan"] || r["ID Kegiatan"] || r["_spjBatchId"] || "").trim();
          const noMemo = String(r["nomor_memo"] || r["Nomor Memo"] || r["No Memo"] || "").trim();
          return {
            ...r,
            _spjBatchId: idKeg || (r._spjBatchId as string) || "",
            id_kegiatan: idKeg || (r.id_kegiatan as string) || "",
            nomor_memo: noMemo || (r.nomor_memo as string) || "",
          };
        });

      // Gabungkan dengan baris rekap dari daftar kegiatan tersimpan di lokal tanpa duplikasi
      const localRekapRows = buildRekapFromSavedKegiatanList();

      let combinedData: Array<Record<string, unknown>>;
      if (localRekapRows.length > 0) {
        // Ambil baris dari cloud yang TIDAK ada di local activities
        const extraCloudRows = validData.filter((cr) => {
          const isMatched = localRekapRows.some((lr) => isSameRekapRow(cr, lr));
          return !isMatched;
        });
        const dedupedExtra = deduplicateRekapRows(extraCloudRows);
        combinedData = [...localRekapRows, ...dedupedExtra];
      } else {
        combinedData = deduplicateRekapRows(validData);
      }

      if (typeof window !== "undefined") {
        safeSetLocalStorage("perdin_cached_rekap_data", JSON.stringify(combinedData));
      }
      return {
        success: true,
        data: combinedData,
        message: `Berhasil memuat ${combinedData.length} baris data rekap perdin.`,
      };
    } else {
      return { success: false, message: json.message || "Data rekap tidak valid." };
    }
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return { success: false, message: `Gagal memuat rekap: ${errMsg}` };
  }
}

/**
 * Tarik baris data Rekap SPJ Pengadaan (KONSUMSI, SEWA, DIKLAT/NARSUM, ATK) dari Google Spreadsheet
 */
export async function fetchRekapPengadaanFromSheet(
  spjType: SpjDocType,
  customUrl?: string
): Promise<{ success: boolean; data?: Array<Record<string, unknown>>; message?: string }> {
  const localRows = buildRekapPengadaanFromSavedKegiatanList(spjType);
  const url = customUrl || getGasApiUrl();
  if (!url) {
    return {
      success: true,
      data: localRows,
      message: "Memuat data rekap dari memori lokal.",
    };
  }

  try {
    const json = await executeGasRequest<Array<Record<string, unknown>>>(
      "GET",
      { action: "GET_REKAP_PENGADAAN", spjType },
      url
    );
    if (json.status === "success" && Array.isArray(json.data)) {
      const cleanedCloud = json.data
        .map(cleanObjectKeys)
        .filter((r) => Boolean(r["id_kegiatan"] || r["Nama Kegiatan / Uraian Pembayaran"] || r["Uraian Rincian Item"]));

      const localIds = new Set(localRows.map((lr) => String(lr["id_kegiatan"] || "").trim()));
      const extraCloud = cleanedCloud.filter((cr) => {
        const cid = String(cr["id_kegiatan"] || "").trim();
        return !cid || !localIds.has(cid);
      });
      const merged = [...localRows, ...extraCloud];
      return {
        success: true,
        data: merged,
        message: `Berhasil memuat ${merged.length} baris data rekap.`,
      };
    }
    return {
      success: true,
      data: localRows,
      message: `Memuat ${localRows.length} baris data rekap.`,
    };
  } catch {
    return {
      success: true,
      data: localRows,
      message: `Memuat ${localRows.length} baris data rekap lokal.`,
    };
  }
}

export function cleanIsoDate(val: unknown, fallback: string = new Date().toISOString().split("T")[0]): string {
  if (!val) return fallback;
  if (val instanceof Date && !isNaN(val.getTime())) {
    const year = val.getFullYear();
    const month = String(val.getMonth() + 1).padStart(2, "0");
    const day = String(val.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  const str = String(val).trim();
  if (!str) return fallback;

  // If plain YYYY-MM-DD format (no time), keep it exactly as-is
  if (str.match(/^\d{4}-\d{2}-\d{2}$/)) return str;

  // If ISO string with T (e.g. 2026-09-14T17:00:00.000Z or local time), parse using local Date components
  if (str.includes("T")) {
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }
    const part = str.split("T")[0];
    if (part.match(/^\d{4}-\d{2}-\d{2}$/)) return part;
  }

  // Format DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY
  const dmyMatch = str.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, "0");
    const month = dmyMatch[2].padStart(2, "0");
    const year = dmyMatch[3];
    return `${year}-${month}-${day}`;
  }

  // Format YYYY/MM/DD or YYYY.MM.DD
  const ymdMatch = str.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/);
  if (ymdMatch) {
    const year = ymdMatch[1];
    const month = ymdMatch[2].padStart(2, "0");
    const day = ymdMatch[3].padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  // Format Text Bulan Indonesia: "15 September 2026" / "15 Sep 2026"
  const indoMonths: Record<string, string> = {
    jan: "01", januari: "01",
    feb: "02", februari: "02",
    mar: "03", maret: "03",
    apr: "04", april: "04",
    mei: "05", may: "05",
    jun: "06", juni: "06",
    jul: "07", juli: "07",
    agu: "08", agustus: "08", aug: "08",
    sep: "09", september: "09",
    okt: "10", oktober: "10", oct: "10",
    nov: "11", november: "11",
    des: "12", desember: "12", dec: "12"
  };
  const textMatch = str.match(/^(\d{1,2})\s+([a-zA-Z]+)\s+(\d{4})/);
  if (textMatch) {
    const day = textMatch[1].padStart(2, "0");
    const mKey = textMatch[2].toLowerCase();
    const month = indoMonths[mKey];
    const year = textMatch[3];
    if (month) return `${year}-${month}-${day}`;
  }

  const d = new Date(str);
  if (!isNaN(d.getTime())) {
    try {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    } catch {
      return fallback;
    }
  }

  return fallback;
}

/**
 * Helper pembersih seluruh key object dari karakter tersembunyi Zero-Width Space (\u200B-\u200D, \uFEFF, \u00A0)
 */
export function cleanObjectKeys<T extends Record<string, unknown>>(rawObj: T): T {
  if (!rawObj || typeof rawObj !== "object") return rawObj;
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(rawObj)) {
    const cleanKey = key.replace(/[\u200B-\u200D\uFEFF\u00A0]/g, "").trim();
    result[cleanKey] = value;
  }
  return result as T;
}

function pesertaRowToParticipant(rawP: Record<string, unknown>, idx: number): ParticipantRow {
  const p = cleanObjectKeys(rawP);
  const namaSnapshot = String(p["nama_snapshot"] || p["nama"] || "").trim();
  const namaExt = String(p["spj_nama_external"] || p["namaExternal"] || p["NAMA EXTERNAL"] || "").trim();
  const nama = namaSnapshot || (namaExt ? "" : `Peserta ${idx + 1}`);
  const isExternal = Boolean(namaExt);

  // Parse riil_items_json
  let riilItems: RiilItem[] = [];
  const rawRiil = p["riil_items_json"] || p["riilItems"] || p["riil_items"];
  if (typeof rawRiil === "string" && rawRiil.trim() !== "") {
    try {
      const parsed = JSON.parse(rawRiil);
      if (Array.isArray(parsed)) {
        riilItems = parsed.map((it: Record<string, unknown>, itIdx: number) => ({
          id: String(it.id || itIdx + 1),
          uraian: String(it.uraian || "Pengeluaran Riil"),
          amount: Number(it.amount || 0),
          keterangan: it.keterangan ? String(it.keterangan) : undefined,
        }));
      }
    } catch {
      riilItems = [];
    }
  } else if (Array.isArray(rawRiil)) {
    riilItems = rawRiil as RiilItem[];
  }

  const biayaRiil = Number(p["biaya_riil"] || p["pengRill"] || p["Riil ()"] || 0);
  if (riilItems.length === 0 && biayaRiil > 0) {
    riilItems = [
      { id: "1", uraian: "Pengeluaran Riil Lainnya", amount: biayaRiil }
    ];
  }

  const tiketDetailPergi: TicketDetail = {
    noTiket: String(p["tiket_pergi_no"] || ""),
    kodeBooking: String(p["tiket_pergi_booking"] || ""),
    maskapai: String(p["tiket_pergi_maskapai"] || ""),
    harga: Number(p["tiket_pergi_fare"] || 0),
  };

  const tiketDetailPulang: TicketDetail = {
    noTiket: String(p["tiket_pulang_no"] || ""),
    kodeBooking: String(p["tiket_pulang_booking"] || ""),
    maskapai: String(p["tiket_pulang_maskapai"] || ""),
    harga: Number(p["tiket_pulang_fare"] || 0),
  };

  const tglMulai = cleanIsoDate(p["tanggal_mulai"] || p["Tgl Berangkat"]);
  const tglSelesai = cleanIsoDate(p["tanggal_selesai"] || p["Tgl Kembali"]);

  const rawSpdVal = p["nomor_spd"] || p["nomorSpd"] || p["No. SPD"] || p["No SPD"] || idx + 1;

  // Parse hotel_list_json / hotelList
  let hotelList: HotelDetail[] | undefined = undefined;
  const rawHotelList = p["hotel_list_json"] || p["hotelList"] || p["hotel_list"];
  if (typeof rawHotelList === "string" && rawHotelList.trim() !== "") {
    try {
      const parsed = JSON.parse(rawHotelList);
      if (Array.isArray(parsed)) {
        hotelList = parsed.map((h: Record<string, unknown>, hIdx: number) => ({
          id: String(h.id || `htl_${hIdx + 1}`),
          namaHotel: String(h.namaHotel || h.nama_hotel || ""),
          kotaHotel: String(h.kotaHotel || h.kota_hotel || ""),
          checkIn: cleanIsoDate(h.checkIn || h.check_in || ""),
          checkOut: cleanIsoDate(h.checkOut || h.check_out || ""),
          malam: Number(h.malam || 1),
          rate: Number(h.rate || 0),
          noBillFolio: String(h.noBillFolio || h.no_bill_folio || ""),
          noKamar: String(h.noKamar || h.no_kamar || ""),
        }));
      }
    } catch {
      hotelList = undefined;
    }
  } else if (Array.isArray(rawHotelList)) {
    hotelList = rawHotelList as HotelDetail[];
  }

  return {
    id: String(p["id_peserta"] || idx + 1),
    kodeNama: String(p["id_pegawai"] || p["kode_nama"] || ""),
    nama,
    namaExternal: isExternal ? namaExt : undefined,
    nip: String(p["nip_snapshot"] || p["nip"] || p["NIP"] || ""),
    golongan: String(p["golongan_snapshot"] || p["golongan"] || p["Gol"] || ""),
    jabatan: String(p["jabatan_snapshot"] || p["jabatan"] || p["Jabatan"] || ""),
    tujuanKota: String(p["tujuan_kota"] || p["Tujuan ke-"] || ""),
    tujuanProvinsi: String(p["tujuan_provinsi"] || "JAWA BARAT"),
    tanggalMulai: tglMulai,
    tanggalSelesai: tglSelesai,
    lamaHari: Number(p["lama_hari"] || p["Total Hari"] || 1),
    nomorSt: String(p["nomor_st_assigned"] || p["nomor_st"] || p["No Surat Tugas"] || ""),
    nomorSpd: String(rawSpdVal).padStart(2, "0"),
    isPejabat: Boolean(p["is_pejabat"]),
    hariUhBiasa: Number(p["hari_uh_biasa"] || p["Lama Hari 100%"] || 0),
    biayaUhBiasa: Number(p["biaya_uh_biasa"] || p["UH 100% ()"] || 0),
    hariUhBiasa60: Number(p["hari_uh_60"] || 0),
    biayaUhBiasa60: Number(p["biaya_uh_60"] || 0),
    hariUhBiasa40: Number(p["hari_uh_40"] || p["Lama Hari 40%"] || 0),
    biayaUhBiasa40: Number(p["biaya_uh_40"] || p["UH 40% ()"] || 0),
    hariUhHalfday: Number(p["hari_uh_halfday"] || 0),
    biayaUhHalfday: Number(p["biaya_uh_halfday"] || 0),
    hariUhFullboard: Number(p["hari_uh_fullboard"] || 0),
    biayaUhFullboard: Number(p["biaya_uh_fullboard"] || p["UH Fullboard/Fullday/Halfday/Diklat"] || 0),
    hariUhDiklat: Number(p["hari_uh_diklat"] || 0),
    biayaUhDiklat: Number(p["biaya_uh_diklat"] || 0),
    tiket: Number(p["biaya_tiket"] || p["tiket"] || 0),
    dukunganTransportasi: 0,
    transportasiDarat: Number(p["biaya_trans_darat"] || p["Biaya Transport ()"] || 0),
    transportasiLokal: Number(p["biaya_trans_lokal"] || 0),
    transportJakartaPp: Number(p["biaya_trans_jakarta_pp"] || p["Transport Jakarta PP"] || 0),
    transportDaerahPp: Number(p["biaya_trans_daerah_pp"] || p["Transport Daerah PP"] || 0),
    hotel: Number(p["biaya_hotel"] || p["Biaya Penginapan Biasa (Hotel)"] || 0),
    penginapan30: Number(p["biaya_penginapan_30"] || p["Penginapan 30%"] || 0),
    fulldayMeeting: 0,
    fullboardMeeting: Number(p["biaya_meeting"] || p["Biaya Fullboard/Fullday/Halfday ()"] || 0),
    representatif: Number(p["biaya_representatif"] || p["Representatif ()"] || 0),
    belanjaBahan: 0,
    pengRill: biayaRiil,
    riilItems,
    totalJumlah: Number(p["total_biaya"] || p["Total"] || 0),
    boardingPass:
      String(p["tiket_boarding_pass"] || "").toUpperCase() === "ADA"
        ? "ADA"
        : String(p["tiket_boarding_pass"] || "").toUpperCase() === "TIDAK"
          ? "TIDAK"
          : undefined,
    tiketDetailPergi,
    tiketDetailPulang,
    namaHotel: String(p["hotel_nama"] || p["Nama Penginapan"] || ""),
    checkInHotel: cleanIsoDate(p["hotel_checkin"] || p["Tanggal Check In"]),
    checkOutHotel: cleanIsoDate(p["hotel_checkout"] || p["Tanggal Check Out"]),
    malamHotel: Number(p["hotel_malam"] || p["Jumlah Hari Menginap"] || 1),
    rateHotel: Number(p["hotel_rate"] || p["rateHotel"] || 0),
    noBillFolio: String(p["hotel_bill_folio"] || ""),
    noKamar: String(p["hotel_no_kamar"] || ""),
    hotelList,
    sewaKendaraan: Number(p["spj_sewa_kendaraan"] || p["Sewa kendaraan ()"] || 0),
    taksiBandara: Number(p["spj_taksi_bandara"] || p["Taksi Bandara"] || 0),
    biayaReschedule: Number(p["spj_biaya_reschedule"] || p["Biaya Reschedule ()"] || 0),
    kurs: Number(p["spj_kurs_valuta"] || p["Kurs ()"] || 0),
    pengembalian: Number(p["spj_pengembalian_kas"] || 0),
  };
}

function rekapRowToParticipant(rekap: Record<string, unknown>, idx: number): ParticipantRow {
  const namaInternal = String(rekap["NAMA PEGAWAI INTERNAL INSPEKTORAT"] || "").trim();
  const namaExternal = String(rekap["NAMA EXTERNAL"] || "").trim();
  const nama = namaInternal || namaExternal || `Peserta ${idx + 1}`;
  const isExternal = Boolean(namaExternal);
  const totalJumlah = Number(rekap["Total"] || rekap["Nilai Nominal di Daftar Nominatif"] || 0);

  const tglMulai = cleanIsoDate(rekap["Tgl Berangkat"]);
  const tglSelesai = cleanIsoDate(rekap["Tgl Kembali"]);

  const biayaRiil = Number(rekap["Riil ()"] || 0);
  const riilItems: RiilItem[] = biayaRiil > 0 ? [{ id: "1", uraian: "Pengeluaran Riil Lainnya", amount: biayaRiil }] : [];

  return {
    id: String(idx + 1),
    kodeNama: "",
    nama,
    namaExternal: isExternal ? namaExternal : undefined,
    nip: String(rekap["NIP"] || ""),
    golongan: String(rekap["Gol"] || ""),
    jabatan: String(rekap["Jabatan"] || ""),
    tujuanKota: String(rekap["Tujuan ke-"] || ""),
    tujuanProvinsi: String(rekap["Tujuan ke-"] || "JAWA BARAT"),
    tanggalMulai: tglMulai,
    tanggalSelesai: tglSelesai,
    lamaHari: Number(rekap["Total Hari"] || 1),
    nomorSt: String(rekap["No Surat Tugas"] || ""),
    nomorSpd: String(idx + 1).padStart(2, "0"),
    hariUhBiasa: Number(rekap["Lama Hari 100%"] || 1),
    biayaUhBiasa: Number(rekap["UH 100% ()"] || 0),
    hariUhBiasa60: 0,
    biayaUhBiasa60: 0,
    hariUhBiasa40: Number(rekap["Lama Hari 40%"] || 0),
    biayaUhBiasa40: Number(rekap["UH 40% ()"] || 0),
    hariUhHalfday: 0,
    biayaUhHalfday: 0,
    hariUhFullboard: 0,
    biayaUhFullboard: /\b(diklat|pendidikan\s+dan\s+pelatihan)\b/i.test(String(rekap["Nama Kegiatan"] || ""))
      ? 0
      : Number(rekap["UH Fullboard/Fullday/Halfday/Diklat"] || 0),
    hariUhDiklat: 0,
    biayaUhDiklat: /\b(diklat|pendidikan\s+dan\s+pelatihan)\b/i.test(String(rekap["Nama Kegiatan"] || ""))
      ? Number(rekap["UH Fullboard/Fullday/Halfday/Diklat"] || 0)
      : 0,
    tiket: Number(rekap["Harga Fare Tiket Pergi ()"] || 0) + Number(rekap["Harga FareTiket Pulang ()"] || 0),
    dukunganTransportasi: 0,
    transportasiDarat: Number(rekap["Biaya Transport ()"] || 0),
    transportasiLokal: 0,
    transportJakartaPp: Number(rekap["Transport Jakarta PP"] || 0),
    transportDaerahPp: Number(rekap["Transport Daerah PP"] || 0),
    hotel: Number(rekap["Biaya Penginapan Biasa (Hotel)"] || 0),
    penginapan30: Number(rekap["Penginapan 30%"] || 0),
    namaHotel: String(rekap["Nama Penginapan"] || ""),
    checkInHotel: cleanIsoDate(rekap["Tanggal Check In"]),
    checkOutHotel: cleanIsoDate(rekap["Tanggal Check Out"]),
    malamHotel: Number(rekap["Jumlah Hari Menginap"] || (Number(rekap["Biaya Penginapan Biasa (Hotel)"]) > 0 ? 1 : 0)),
    rateHotel:
      Number(rekap["Jumlah Hari Menginap"]) > 0
        ? Math.round(Number(rekap["Biaya Penginapan Biasa (Hotel)"] || 0) / Number(rekap["Jumlah Hari Menginap"]))
        : Number(rekap["Biaya Penginapan Biasa (Hotel)"] || 0),
    fulldayMeeting: 0,
    fullboardMeeting: Number(rekap["Biaya Fullboard/Fullday/Halfday ()"] || 0),
    representatif: Number(rekap["Representatif ()"] || 0),
    belanjaBahan: 0,
    pengRill: biayaRiil,
    riilItems,
    totalJumlah,
  };
}

/**
 * Tarik seluruh daftar kegiatan dari tab DB_KEGIATAN, DB_PESERTA & REKAP_PERDIN_48KOLOM di Google Spreadsheet
 */
export async function fetchKegiatanFromSheet(
  customUrl?: string
): Promise<{ success: boolean; data?: SavedKegiatan[]; message?: string }> {
  const url = customUrl || getGasApiUrl();
  if (!url) {
    return { success: false, message: "URL Web App belum dikonfigurasi." };
  }

  try {
    const [jsonKegiatan, jsonRekap, jsonPeserta, jsonMasters] = await Promise.all([
      executeGasRequest<Array<Record<string, unknown>>>("GET", { action: "GET_KEGIATAN_LIST" }, url),
      executeGasRequest<Array<Record<string, unknown>>>("GET", { action: "GET_REKAP" }, url).catch(() => ({
        status: "error" as const,
        data: [] as Array<Record<string, unknown>>,
      })),
      executeGasRequest<Array<Record<string, unknown>>>("GET", { action: "GET_PESERTA" }, url).catch(() => ({
        status: "error" as const,
        data: [] as Array<Record<string, unknown>>,
      })),
      executeGasRequest<MasterSyncData>("GET", { action: "GET_MASTERS" }, url).catch(() => ({
        status: "error" as const,
        data: {} as MasterSyncData,
      })),
    ]);

    if (jsonKegiatan.status !== "success" || !Array.isArray(jsonKegiatan.data)) {
      return { success: false, message: jsonKegiatan.message || "Data kegiatan tidak valid." };
    }

    const cloudKegiatanList: Array<Record<string, unknown>> = (jsonKegiatan.data || []).map(cleanObjectKeys);
    const rekapRows: Array<Record<string, unknown>> = (Array.isArray(jsonRekap.data) ? jsonRekap.data : []).map(cleanObjectKeys);
    const pesertaRows: Array<Record<string, unknown>> = (Array.isArray(jsonPeserta.data) ? jsonPeserta.data : []).map(cleanObjectKeys);
    const rawMasterMemo = (jsonMasters.data as unknown as Record<string, unknown> | undefined)?.memo;
    const memoRows: Array<Record<string, unknown>> =
      Array.isArray(rawMasterMemo)
        ? (rawMasterMemo as Array<Record<string, unknown>>).map(cleanObjectKeys)
        : [];

    // Ambil data lokal yang sudah tersimpan untuk merge
    const localList = typeof window !== "undefined" ? getSavedKegiatanList() : [];
    const localMap = new Map<string, SavedKegiatan>();
    localList.forEach((item) => {
      if (item.idKegiatan) localMap.set(item.idKegiatan, item);
    });

    // Helper pencocokan cerdas antara kegiatan di cloud dan lokal (utamakan ID persis; fallback nama hanya untuk migrasi ID legacy K-...)
    const findMatchingLocal = (cloudId: string, cloudNama: string, cloudTgl: string) => {
      // 1. Cocokkan ID persis
      if (cloudId && localMap.has(cloudId)) {
        return localMap.get(cloudId);
      }

      // 2. Cocokkan Nama Kegiatan HANYA untuk migrasi format ID lama (K-ddmmyy-...), jangan menimpa sesama ID KEG-... yang berbeda
      const cleanNama = cloudNama.trim().toLowerCase();
      if (cleanNama) {
        const found = localList.find((l) => {
          const isLegacyPair =
            !cloudId.toUpperCase().startsWith("KEG-") ||
            !String(l.idKegiatan || "").toUpperCase().startsWith("KEG-");
          if (!isLegacyPair) return false;
          const lNama = String(l.namaKegiatan || "").trim().toLowerCase();
          const lTgl = cleanIsoDate(l.tanggalSpd);
          return lNama === cleanNama && (!cloudTgl || !lTgl || lTgl === cloudTgl);
        });
        if (found) return found;
      }

      return undefined;
    };

    const parsedList: SavedKegiatan[] = cloudKegiatanList.map((item) => {
      const idKegiatan = String(item.id_kegiatan || "").trim();
      const namaKegiatan = String(item.nama_kegiatan || "Kegiatan Dinas").trim();
      const rawTanggalSpd = cleanIsoDate(item.tanggal_spd || item.tanggal_mulai);
      const existingLocal = findMatchingLocal(idKegiatan, namaKegiatan, rawTanggalSpd);

      // Cari baris DB_PESERTA yang cocok dengan id_kegiatan
      const matchingPeserta = pesertaRows.filter((p) => {
        const pIdKgt = String(p.id_kegiatan || "").trim();
        return pIdKgt === idKegiatan || (pIdKgt && pIdKgt === String(item.kode_kegiatan || "").trim());
      });

      // Cari baris rekap yang memiliki nama kegiatan yang sama
      const matchingRekap = rekapRows.filter((r) => {
        const rowKgt = String(r["Nama Kegiatan"] || "").trim();
        return rowKgt === namaKegiatan;
      });

      // Cari baris memo yang mencatat kegiatan ini
      const matchingMemo = memoRows.find(
        (m) =>
          (idKegiatan && String(m.id_kegiatan_ref || m.id_kegiatan || "").trim() === idKegiatan) ||
          (namaKegiatan && String(m.perihal || m.Perihal || "").trim().toLowerCase() === namaKegiatan.toLowerCase())
      );

      // 1. PRIORITAS UTAMA: Jika baris DB_KEGIATAN memiliki payload_json yang lengkap dan utuh
      const rawPayload = item.payload_json || item.payloadJson || item.PAYLOAD_JSON;
      if (rawPayload && typeof rawPayload === "string" && rawPayload.trim().startsWith("{")) {
        try {
          const parsed = JSON.parse(rawPayload);
          if (parsed && (parsed.idKegiatan || parsed.header) && Array.isArray(parsed.rows)) {
            const cleanTglSpd = cleanIsoDate(parsed.tanggalSpd || parsed.header?.tanggalSpd || item.tanggal_spd || rawTanggalSpd);
            const cleanTglMemo = cleanIsoDate(parsed.header?.tanggalMemo || item.tanggal_memo || cleanTglSpd, cleanTglSpd);

            // Periksa perihal memo: jangan biarkan terisi judul kegiatan yang panjang
            let ketMemo = String(
              parsed.header?.keteranganMemo ||
              (item.perihal && item.perihal !== namaKegiatan ? item.perihal : "") ||
              item.keterangan_memo ||
              existingLocal?.header?.keteranganMemo ||
              ""
            ).trim();
            if (!ketMemo || ketMemo.toLowerCase() === namaKegiatan.toLowerCase() || ketMemo.toLowerCase() === "rampung") {
              ketMemo = "Permintaan Pembayaran Langsung (LS) Perjalanan Dinas";
            }

            // Periksa nomor memo: jika kosong, ambil dari peserta atau master memo
            let noMemo = String(
              parsed.header?.nomorMemo ||
              item.nomor_memo ||
              matchingPeserta[0]?.nomor_memo ||
              (matchingPeserta[0] as unknown as { nomor_memo?: string })?.nomor_memo ||
              existingLocal?.header?.nomorMemo ||
              ""
            ).trim();
            if ((!noMemo || noMemo.includes("xxx")) && matchingMemo) {
              noMemo = String(matchingMemo.format_lengkap || matchingMemo["No. Memo"] || matchingMemo.noMemo || noMemo);
            }

            // Periksa item detail & komponen
            const itmDetail = String(parsed.header?.itemDetail || item.item_detail || existingLocal?.header?.itemDetail || "001").trim();
            const itmObj = getItemDetailByKode(itmDetail);
            const noKomp = String(parsed.header?.nomorKomp || item.kode_komponen || existingLocal?.header?.nomorKomp || itmObj?.kodeKomponen || "CL.7458.ABR.006.075.EE").trim();
            const detKomp = String(parsed.header?.detailKomponen || item.detail_komponen || existingLocal?.header?.detailKomponen || itmObj?.nama || getKomponenName(noKomp) || "").trim();
            const noMak = String(parsed.header?.nomorMak || item.kode_mak || matchingMemo?.MAK || matchingMemo?.mak || existingLocal?.header?.nomorMak || itmObj?.kodeMak || "524111").trim();
            const ketItmDetail = String(parsed.header?.keteranganItemDetail || item.keterangan_item_detail || existingLocal?.header?.keteranganItemDetail || itmObj?.nama || "").trim();

            // Periksa nomor Surat Tugas
            const stMaster = String(
              parsed.header?.nomorStMaster ||
              parsed.header?.nomorStStaff ||
              item.nomor_st_master ||
              item.nomor_st_staf ||
              matchingPeserta[0]?.nomor_st_assigned ||
              matchingRekap[0]?.["No Surat Tugas"] ||
              existingLocal?.header?.nomorStMaster ||
              ""
            ).trim();
            const stStaff = String(parsed.header?.nomorStStaff || stMaster || existingLocal?.header?.nomorStStaff || "").trim();

            const normalizedHeader: HeaderData = {
              spjType: parsed.header?.spjType || existingLocal?.header?.spjType || "PERDIN",
              idKegiatan: parsed.idKegiatan || idKegiatan,
              kategoriSpj: parsed.header?.kategoriSpj || parsed.kategori || "A",
              noKegiatanUrut: parsed.header?.noKegiatanUrut || idKegiatan.split("-")[2] || "001",
              keteranganKegiatan: parsed.header?.keteranganKegiatan || parsed.namaKegiatan || namaKegiatan,
              keteranganMemo: ketMemo,
              provinsiTujuan: parsed.header?.provinsiTujuan || parsed.provinsiTujuan || String(item.provinsi_tujuan || "JAWA BARAT"),
              kotaTujuanList: Array.isArray(parsed.header?.kotaTujuanList) && parsed.header.kotaTujuanList.length > 0
                ? parsed.header.kotaTujuanList
                : [parsed.kotaTujuan || ""],
              isMultiProvinsi: Boolean(parsed.header?.isMultiProvinsi ?? existingLocal?.header?.isMultiProvinsi),
              provinsiTujuan2: parsed.header?.provinsiTujuan2 || existingLocal?.header?.provinsiTujuan2,
              kotaTujuanList2: parsed.header?.kotaTujuanList2 || existingLocal?.header?.kotaTujuanList2,
              unitKerja: parsed.header?.unitKerja || String(item.unit_kerja || "INSPEKTORAT"),
              picInisiator: parsed.header?.picInisiator || String(item.ppk_nama || "Arif Wibowo, S.H., M.H."),
              bendahara: parsed.header?.bendahara || String(item.bendahara_nama || "Raka Panji Wibowo, S.Kom, NIP. 19950408202012 1 001"),
              petugasVerifikasi: parsed.header?.petugasVerifikasi || String(item.verifikator_nama || "Noviarty Ningsi Sumirat, S.E, NIP. 19811112201001 2 001"),
              nomorKomp: noKomp,
              detailKomponen: detKomp,
              nomorMak: noMak,
              itemDetail: itmDetail,
              keteranganItemDetail: ketItmDetail,
              alatAngkut: parsed.header?.alatAngkut || String(item.alat_angkut || "Angkutan Darat"),
              tanggalSpd: cleanTglSpd,
              tanggalMemo: cleanTglMemo,
              nomorMemo: noMemo,
              nomorStMaster: stMaster,
              nomorStStaff: stStaff,
              nomorStPejabat: parsed.header?.nomorStPejabat || stMaster,
              useDifferentStPejabat: Boolean(parsed.header?.useDifferentStPejabat ?? item.use_different_st_pejabat),
              ppkNama: parsed.header?.ppkNama || String(item.ppk_nama || "Arif Wibowo, S.H., M.H."),
              ppkNip: parsed.header?.ppkNip || String(item.ppk_nip || "19830124200801 1 006"),
              ppkJabatan: parsed.header?.ppkJabatan || "Kepala Bagian Tata Usaha Inspektorat",
              penanggungJawabNama: parsed.header?.penanggungJawabNama || String(item.penanggung_jawab_nama || "Reni Sutaryo, S.Si., M.Adm.Pemb"),
              penanggungJawabNip: parsed.header?.penanggungJawabNip || String(item.penanggung_jawab_nip || "19791126200604 2 014"),
              penanggungJawabJabatan: parsed.header?.penanggungJawabJabatan || String(item.penanggung_jawab_jabatan || "Inspektur"),
              jenisPengajuan: (parsed.header?.jenisPengajuan || item.jenis_pengajuan || "RENCANA") as HeaderData["jenisPengajuan"],
              noSpm: parsed.header?.noSpm || String(item.no_spm || ""),
              noSpby: parsed.header?.noSpby || String(item.no_spby || ""),
              jenisPerdin: (parsed.header?.jenisPerdin || item.jenis_perdin || "Perdin Luar Kota") as HeaderData["jenisPerdin"],
              berangkatDari: parsed.header?.berangkatDari || String(item.berangkat_dari || "Jakarta"),
              enableLampiranSppd: Boolean(
                parsed.header?.enableLampiranSppd ?? existingLocal?.header?.enableLampiranSppd
              ),
              nominatifTemplate:
                parsed.header?.nominatifTemplate || existingLocal?.header?.nominatifTemplate,
              printSplitPrefs:
                parsed.header?.printSplitPrefs || existingLocal?.header?.printSplitPrefs,
              narsumMode: parsed.header?.narsumMode || existingLocal?.header?.narsumMode,
              skTimMembers: parsed.header?.skTimMembers || existingLocal?.header?.skTimMembers,
              pengadaanItems: parsed.header?.pengadaanItems || existingLocal?.header?.pengadaanItems,
              pengadaanTax: parsed.header?.pengadaanTax || existingLocal?.header?.pengadaanTax,
            };

            const isPerdinSplitRows =
              Boolean(parsed.rowsInPesertaSheet) ||
              ((!normalizedHeader.spjType || normalizedHeader.spjType === "PERDIN") &&
                parsed.rows.length === 0 &&
                matchingPeserta.length > 0);

            const normalizedRows: ParticipantRow[] = isPerdinSplitRows
              ? matchingPeserta.map((p, idx) => pesertaRowToParticipant(p, idx))
              : (parsed.rows as Partial<ParticipantRow>[]).map((r, rIdx) =>
                  hydrateParticipantRowDefaults(r, rIdx, cleanTglSpd, cleanIsoDate)
                );

            return {
              idKegiatan: parsed.idKegiatan || idKegiatan,
              kategori: parsed.kategori || normalizedHeader.kategoriSpj || "A",
              namaKegiatan: parsed.namaKegiatan || namaKegiatan,
              tanggalSpd: cleanTglSpd,
              kotaTujuan: parsed.kotaTujuan || (normalizedHeader.kotaTujuanList?.[0] || ""),
              provinsiTujuan: parsed.provinsiTujuan || normalizedHeader.provinsiTujuan || "JAWA BARAT",
              jumlahPeserta:
                normalizedHeader.spjType && normalizedHeader.spjType !== "PERDIN"
                  ? isSkTimHeader(normalizedHeader)
                    ? normalizedHeader.skTimMembers?.length || parsed.jumlahPeserta || normalizedRows.length
                    : normalizedHeader.pengadaanItems?.length || parsed.jumlahPeserta || normalizedRows.length
                  : normalizedRows.length,
              grandTotal: parsed.grandTotal || normalizedRows.reduce((acc, r) => acc + (r.totalJumlah || 0), 0),
              header: normalizedHeader,
              rows: normalizedRows,
              activeCols: parsed.activeCols,
              activeUh: parsed.activeUh,
              updatedAt: parsed.updatedAt || new Date().toISOString(),
            };
          }
        } catch {
          // ignore parsing error and proceed to fallback
        }
      }

      // 2. FALLBACK RECONSTRUCTION (Jika baris belum memiliki payload_json / data lama):
      let kategori: "A" | "NA" | "B" = "A";
      if (idKegiatan.endsWith("-NA") || idKegiatan.endsWith("-B")) {
        kategori = "NA";
      } else if (idKegiatan.endsWith("-A")) {
        kategori = "A";
      } else {
        const hasExternal = matchingRekap.some((r) => Boolean(r["NAMA EXTERNAL"])) || matchingPeserta.some((p) => Boolean(p.spj_nama_external || p.namaExternal));
        kategori = hasExternal ? "NA" : "A";
      }

      const tanggalSpd = cleanIsoDate(item.tanggal_spd || item.tanggal_mulai || matchingPeserta[0]?.tanggal_mulai || matchingRekap[0]?.["Tgl Berangkat"] || rawTanggalSpd);
      let kotaTujuan = "";
      try {
        const rawKota = item.kota_tujuan_list;
        if (typeof rawKota === "string" && rawKota.startsWith("[")) {
          const parsed = JSON.parse(rawKota);
          kotaTujuan = Array.isArray(parsed) && parsed.length > 0 ? String(parsed[0]) : "";
        } else if (typeof rawKota === "string") {
          kotaTujuan = rawKota;
        }
      } catch {
        kotaTujuan = "";
      }

      const provinsiTujuan = String(item.provinsi_tujuan_list || item.provinsi_tujuan || "JAWA BARAT");
      const grandTotal = Number(item.grand_total) || 0;
      const jumlahPeserta = matchingPeserta.length > 0 ? matchingPeserta.length : (matchingRekap.length > 0 ? matchingRekap.length : 1);

      // Reconstruct rows dari DB_PESERTA (yang menyimpan detail riilItems lengkap), atau fallback ke REKAP
      const reconstructedRows: ParticipantRow[] =
        matchingPeserta.length > 0
          ? matchingPeserta.map((p, idx) => pesertaRowToParticipant(p, idx))
          : matchingRekap.length > 0
            ? matchingRekap.map((r, idx) => rekapRowToParticipant(r, idx))
            : [
              {
                id: "1",
                kodeNama: "",
                nama: "Peserta Dinas",
                nip: "",
                golongan: "",
                jabatan: "",
                tujuanKota: kotaTujuan,
                tujuanProvinsi: provinsiTujuan,
                tanggalMulai: tanggalSpd,
                tanggalSelesai: tanggalSpd,
                lamaHari: 1,
                nomorSt: String(item.nomor_st_master || item.nomor_st_staf || ""),
                nomorSpd: "01",
                hariUhBiasa: 1,
                biayaUhBiasa: 0,
                hariUhBiasa60: 0,
                biayaUhBiasa60: 0,
                hariUhHalfday: 0,
                biayaUhHalfday: 0,
                hariUhFullboard: 0,
                biayaUhFullboard: 0,
                hariUhDiklat: 0,
                biayaUhDiklat: 0,
                tiket: 0,
                dukunganTransportasi: 0,
                transportasiDarat: 0,
                transportasiLokal: 0,
                transportJakartaPp: 0,
                transportDaerahPp: 0,
                hotel: 0,
                penginapan30: 0,
                fulldayMeeting: 0,
                fullboardMeeting: 0,
                representatif: 0,
                belanjaBahan: 0,
                pengRill: 0,
                riilItems: [],
                totalJumlah: grandTotal,
              },
            ];

      // Reconstruct ST, Memo, dan DIPA
      const nomorStRecovered = String(
        item.nomor_st_master ||
        item.nomor_st_staf ||
        matchingPeserta[0]?.nomor_st_assigned ||
        matchingRekap[0]?.["No Surat Tugas"] ||
        existingLocal?.header?.nomorStMaster ||
        ""
      );

      const nomorMemoRecovered = String(
        item.nomor_memo && item.nomor_memo !== "xxx"
          ? item.nomor_memo
          : matchingMemo?.format_lengkap || matchingMemo?.["No. Memo"] || matchingMemo?.noMemo || existingLocal?.header?.nomorMemo || ""
      );

      let itemDetailCode = String(item.item_detail || existingLocal?.header?.itemDetail || "").trim();
      if (!itemDetailCode || itemDetailCode === "001") {
        const firstPesertaItemDetail = matchingPeserta[0]
          ? String((matchingPeserta[0] as Record<string, unknown>).item_detail || "").trim()
          : "";
        if (firstPesertaItemDetail && firstPesertaItemDetail !== "001") {
          itemDetailCode = firstPesertaItemDetail;
        }
      }
      if (!itemDetailCode) itemDetailCode = "001";

      const itDetailObj = getItemDetailByKode(itemDetailCode);

      const kodeMak = String(
        (item.kode_mak && item.kode_mak !== "524111" ? item.kode_mak : "") ||
        matchingMemo?.MAK ||
        matchingMemo?.mak ||
        item.kode_mak ||
        existingLocal?.header?.nomorMak ||
        itDetailObj?.kodeMak ||
        "524111"
      ).trim();

      const kodeKomponen = String(
        item.kode_komponen ||
        existingLocal?.header?.nomorKomp ||
        itDetailObj?.kodeKomponen ||
        "CL.7458.ABR.006.075.EE"
      ).trim();

      const detailKomponen = String(
        item.detail_komponen ||
        existingLocal?.header?.detailKomponen ||
        itDetailObj?.nama ||
        getKomponenName(kodeKomponen) ||
        ""
      ).trim();

      const keteranganItemDetail = String(
        item.keterangan_item_detail ||
        existingLocal?.header?.keteranganItemDetail ||
        itDetailObj?.nama ||
        ""
      ).trim();

      let keteranganMemo = String(
        (item.perihal && item.perihal !== namaKegiatan ? item.perihal : "") ||
        item.keterangan_memo ||
        item.keteranganMemo ||
        (existingLocal && existingLocal.header?.keteranganMemo) ||
        ""
      ).trim();
      if (!keteranganMemo || keteranganMemo.toLowerCase() === namaKegiatan.toLowerCase() || keteranganMemo.toLowerCase() === "rampung") {
        keteranganMemo = "Permintaan Pembayaran Langsung (LS) Perjalanan Dinas";
      }

      const inferredSpjType: HeaderData["spjType"] =
        existingLocal?.header?.spjType ||
        (kotaTujuan === "Paket Meeting" ||
          keteranganMemo.toLowerCase().includes("paket meeting") ||
          namaKegiatan.toLowerCase().includes("fullboard") ||
          namaKegiatan.toLowerCase().includes("paket meeting")
          ? "MEETING"
          : kotaTujuan === "Konsumsi" || keteranganMemo.toLowerCase().includes("konsumsi")
            ? "KONSUMSI"
            : kotaTujuan === "Semkit & ATK" || keteranganMemo.toLowerCase().includes("atk")
              ? "ATK"
              : kotaTujuan === "Sewa Mobil" || keteranganMemo.toLowerCase().includes("sewa kendaraan")
                ? "SEWA"
                : kotaTujuan === "Diklat" || keteranganMemo.toLowerCase().includes("diklat")
                  ? "DIKLAT"
                  : "PERDIN");

      // Reconstruct HeaderData
      const reconstructedHeader: HeaderData = {
        spjType: inferredSpjType,
        idKegiatan,
        kategoriSpj: kategori,
        noKegiatanUrut: idKegiatan.split("-")[2] || "001",
        keteranganKegiatan: namaKegiatan,
        keteranganMemo,
        provinsiTujuan,
        kotaTujuanList: kotaTujuan ? [kotaTujuan] : [""],
        isMultiProvinsi: existingLocal?.header?.isMultiProvinsi,
        provinsiTujuan2: existingLocal?.header?.provinsiTujuan2,
        kotaTujuanList2: existingLocal?.header?.kotaTujuanList2,
        unitKerja: String(item.unit_kerja || "INSPEKTORAT"),
        picInisiator: String(item.ppk_nama || "Arif Wibowo, S.H., M.H."),
        bendahara: String(item.bendahara_nama || "Raka Panji Wibowo, S.Kom, NIP. 19950408202012 1 001"),
        petugasVerifikasi: String(item.verifikator_nama || "Noviarty Ningsi Sumirat, S.E, NIP. 19811112201001 2 001"),
        nomorKomp: kodeKomponen,
        detailKomponen,
        nomorMak: kodeMak,
        itemDetail: itemDetailCode,
        keteranganItemDetail,
        alatAngkut: String(item.alat_angkut || "Angkutan Darat"),
        tanggalSpd,
        tanggalMemo: cleanIsoDate(item.tanggal_memo || matchingMemo?.tanggal_memo || matchingMemo?.tanggal || item.tanggal_spd, tanggalSpd),
        nomorMemo: nomorMemoRecovered,
        nomorStMaster: nomorStRecovered,
        nomorStStaff: nomorStRecovered,
        nomorStPejabat: String(item.nomor_st_pejabat || nomorStRecovered),
        useDifferentStPejabat: Boolean(item.use_different_st_pejabat),
        ppkNama: String(item.ppk_nama || "Arif Wibowo, S.H., M.H."),
        ppkNip: String(item.ppkNip || item.ppk_nip || "19830124200801 1 006"),
        ppkJabatan: "Kepala Bagian Tata Usaha Inspektorat",
        penanggungJawabNama: String(item.penanggung_jawab_nama || "Reni Sutaryo, S.Si., M.Adm.Pemb"),
        penanggungJawabNip: String(item.penanggung_jawab_nip || "19791126200604 2 014"),
        penanggungJawabJabatan: String(item.penanggung_jawab_jabatan || "Inspektur"),
        jenisPengajuan: (item.jenis_pengajuan || "RENCANA") as HeaderData["jenisPengajuan"],
        noSpm: String(item.no_spm || ""),
        noSpby: String(item.no_spby || ""),
        jenisPerdin: (item.jenis_perdin || "Perdin Luar Kota") as HeaderData["jenisPerdin"],
        berangkatDari: String(item.berangkat_dari || "Jakarta"),
        enableLampiranSppd: Boolean(existingLocal?.header?.enableLampiranSppd),
        nominatifTemplate: existingLocal?.header?.nominatifTemplate,
        printSplitPrefs: existingLocal?.header?.printSplitPrefs,
        narsumMode: existingLocal?.header?.narsumMode,
        skTimMembers: existingLocal?.header?.skTimMembers,
        pengadaanItems: existingLocal?.header?.pengadaanItems,
        pengadaanTax: existingLocal?.header?.pengadaanTax,
      };

      const hasRiil = reconstructedRows.some((r) => (r.pengRill || 0) > 0 || (Array.isArray(r.riilItems) && r.riilItems.length > 0));
      const hasTiket = reconstructedRows.some((r) => (r.tiket || 0) > 0);
      const hasHotel = reconstructedRows.some((r) => (r.hotel || 0) > 0);
      const hasPenginapan30 = reconstructedRows.some((r) => (r.penginapan30 || 0) > 0);
      const hasTransDarat = reconstructedRows.some((r) => (r.transportasiDarat || 0) > 0);
      const hasTransLokal = reconstructedRows.some((r) => (r.transportasiLokal || 0) > 0);
      const hasTransJkt = reconstructedRows.some((r) => (r.transportJakartaPp || 0) > 0);
      const hasTransDaerah = reconstructedRows.some((r) => (r.transportDaerahPp || 0) > 0);
      const hasMeeting = reconstructedRows.some((r) => (r.fullboardMeeting || 0) > 0 || (r.fulldayMeeting || 0) > 0);
      const hasRepresentatif = reconstructedRows.some((r) => (r.representatif || 0) > 0);

      const hasUhBiasa = reconstructedRows.some((r) => (r.hariUhBiasa || 0) > 0 || (r.biayaUhBiasa || 0) > 0);
      const hasUh60 = reconstructedRows.some((r) => (r.hariUhBiasa60 || 0) > 0 || (r.biayaUhBiasa60 || 0) > 0);
      const hasUh40 = reconstructedRows.some((r) => (r.hariUhBiasa40 || 0) > 0 || (r.biayaUhBiasa40 || 0) > 0);
      const hasUhHalfday = reconstructedRows.some((r) => (r.hariUhHalfday || 0) > 0 || (r.biayaUhHalfday || 0) > 0);
      const hasUhFullboard = reconstructedRows.some((r) => (r.hariUhFullboard || 0) > 0 || (r.biayaUhFullboard || 0) > 0);
      const hasUhDiklat = reconstructedRows.some((r) => (r.hariUhDiklat || 0) > 0 || (r.biayaUhDiklat || 0) > 0);

      return {
        idKegiatan,
        kategori,
        namaKegiatan,
        tanggalSpd,
        kotaTujuan,
        provinsiTujuan,
        jumlahPeserta,
        grandTotal,
        header: reconstructedHeader,
        rows: reconstructedRows,
        activeCols: {
          tiket: hasTiket,
          dukunganTransportasi: false,
          transportasiDarat: hasTransDarat,
          transportasiLokal: hasTransLokal,
          transportJakartaPp: hasTransJkt,
          transportDaerahPp: hasTransDaerah,
          pengRill: hasRiil,
          hotel: hasHotel,
          penginapan30: hasPenginapan30,
          fulldayMeeting: false,
          fullboardMeeting: hasMeeting,
          representatif: hasRepresentatif,
          belanjaBahan: false,
        },
        activeUh: {
          uhBiasa: hasUhBiasa || (!hasUh60 && !hasUh40 && !hasUhHalfday && !hasUhFullboard && !hasUhDiklat),
          uhBiasa60: hasUh60,
          uhBiasa40: hasUh40,
          uhHalfday: hasUhHalfday,
          uhFullboard: hasUhFullboard,
          uhDiklat: hasUhDiklat,
        },
      };
    });

    // parsedList adalah daftar kegiatan resmi dari Google Spreadsheet yang sudah menyerap detail lokal.
    // Pertahankan draft/kegiatan lokal yang belum tersinkron ke cloud berdasarkan idKegiatan (jangan pernah buang hanya karena judul sama).
    const cloudIds = new Set(parsedList.map((p) => String(p.idKegiatan || "").trim().toLowerCase()));

    const trulyNewLocalDrafts = localList.filter((l) => {
      const lId = String(l.idKegiatan || "").trim().toLowerCase();
      if (lId && cloudIds.has(lId)) return false;
      return true;
    });

    const mergedKegiatanList = sortKegiatanByNewest([...parsedList, ...trulyNewLocalDrafts]);

    // Simpan ke localStorage dengan safe quota guard agar sync tidak gagal saat browser penuh
    if (typeof window !== "undefined") {
      safeSetLocalStorage("perdin_saved_kegiatan_list", JSON.stringify(mergedKegiatanList));
      window.dispatchEvent(new CustomEvent("kegiatan-list-updated", { detail: { updatedList: mergedKegiatanList } }));
    }

    // Pindai nomor SPD tertinggi dari seluruh database cloud (DB_PESERTA, DB_KEGIATAN, REKAP, & API Response)
    try {
      let maxSpdFound = 0;
      // 1. Dari respons langsung endpoint API
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const apiSpd = Number((jsonKegiatan as any).latestSpdNumber || (jsonPeserta as any).latestSpdNumber || (jsonMasters.data as any)?.latestSpdNumber);
      if (!isNaN(apiSpd) && apiSpd > maxSpdFound) {
        maxSpdFound = apiSpd;
      }
      // 2. Dari seluruh baris di DB_PESERTA (periksa key nomor_spd dan key apapun yang mengandung spd)
      pesertaRows.forEach((p) => {
        for (const [k, v] of Object.entries(p)) {
          const cleanK = k.replace(/[\u200B-\u200D\uFEFF\u00A0]/g, "").trim().toLowerCase();
          if (cleanK === "nomor_spd" || cleanK === "nomorspd" || cleanK === "spd") {
            const parsed = parseSpdNumber(v as string | number);
            if (parsed.num > maxSpdFound && parsed.num < 100000) {
              maxSpdFound = parsed.num;
            }
          }
        }
      });
      // 3. Dari seluruh baris di mergedKegiatanList
      mergedKegiatanList.forEach((keg) => {
        if (keg.rows && Array.isArray(keg.rows)) {
          keg.rows.forEach((r) => {
            if (r.nomorSpd) {
              const parsed = parseSpdNumber(r.nomorSpd);
              if (parsed.num > maxSpdFound && parsed.num < 100000) {
                maxSpdFound = parsed.num;
              }
            }
          });
        }
      });
      // 4. Dari seluruh baris di rekapRows
      rekapRows.forEach((r) => {
        for (const [k, v] of Object.entries(r)) {
          const cleanK = k.replace(/[\u200B-\u200D\uFEFF\u00A0]/g, "").trim().toLowerCase();
          if (cleanK.includes("spd")) {
            const parsed = parseSpdNumber(v as string | number);
            if (parsed.num > maxSpdFound && parsed.num < 100000) {
              maxSpdFound = parsed.num;
            }
          }
        }
      });

      if (maxSpdFound > 0) {
        saveLatestRegisteredSpdNumber(maxSpdFound);
      }
    } catch {
      // ignore
    }

    return {
      success: true,
      data: mergedKegiatanList,
      message: `Berhasil memuat ${mergedKegiatanList.length} paket kegiatan dari Google Spreadsheet.`,
    };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return { success: false, message: `Gagal memuat kegiatan: ${errMsg}` };
  }
}

/**
 * Simpan Transaksi Perjalanan Dinas & Rekap 48 Kolom ke Google Spreadsheet
 */
export async function savePerdinToGoogleSheet(
  header: HeaderData,
  participants: ParticipantRow[],
  customUrl?: string,
  oldIdKegiatan?: string,
  options?: {
    activeCols?: Record<string, boolean>;
    activeUh?: Record<string, boolean>;
    oldNamaKegiatan?: string;
    oldNomorMemo?: string;
    isNewRecord?: boolean;
    prevGrandTotal?: number;
  }
): Promise<{
  success: boolean;
  message: string;
  idKegiatan?: string;
  assignedNomorMemo?: string;
  assignedSpdNumbers?: string[];
  wasAutoReassigned?: boolean;
}> {
  const url = customUrl || getGasApiUrl();

  const idKegiatan =
    header.idKegiatan ||
    generateIdKegiatan(
      header.tanggalSpd,
      header.noKegiatanUrut || "001",
      header.kategoriSpj || "A"
    );

  const validParticipants = participants.filter(
    (p) => Boolean((p.nama && p.nama.trim() !== "") || (p.namaExternal && p.namaExternal.trim() !== ""))
  );

  const spjType = header.spjType || "PERDIN";
  const isPengadaan = spjType !== "PERDIN";
  const isSkTim = isSkTimHeader(header);
  const effectivePengadaanItems = isSkTim
    ? skTimMembersToPengadaanItems(header.skTimMembers || [])
    : header.pengadaanItems || [];
  const pengadaanCalc =
    isPengadaan && effectivePengadaanItems.length > 0
      ? calculateHeaderPengadaanTotals(header)
      : null;

  const grandTotal =
    isPengadaan && pengadaanCalc && pengadaanCalc.subTotalBruto > 0
      ? pengadaanCalc.subTotalBruto
      : validParticipants.reduce((sum, p) => sum + (p.totalJumlah || 0), 0);

  const cleanTglSpd = cleanIsoDate(header.tanggalSpd);
  const cleanTglMemo = cleanIsoDate(header.tanggalMemo || cleanTglSpd, cleanTglSpd);

  const memoPerihalVal = header.keteranganMemo || "Permintaan Pembayaran Langsung (LS) Perjalanan Dinas";

  const fullSnapshot: SavedKegiatan = {
    idKegiatan,
    kategori: (header.kategoriSpj === "NA" || (header.kategoriSpj as string) === "B" ? "NA" : "A") as "A" | "NA" | "B",
    namaKegiatan: header.keteranganKegiatan || "Kegiatan Dinas",
    tanggalSpd: cleanTglSpd,
    kotaTujuan: header.kotaTujuanList?.[0] || "",
    provinsiTujuan: header.provinsiTujuan || "JAWA BARAT",
    jumlahPeserta: isSkTim
      ? header.skTimMembers?.length || validParticipants.length
      : isPengadaan
        ? header.pengadaanItems?.length || validParticipants.length
        : validParticipants.length,
    grandTotal,
    header: {
      ...header,
      spjType,
      idKegiatan,
      tanggalSpd: cleanTglSpd,
      tanggalMemo: cleanTglMemo,
      keteranganMemo: memoPerihalVal,
    },
    rows: validParticipants.map((p) => ({
      ...p,
      tanggalMulai: cleanIsoDate(p.tanggalMulai, cleanTglSpd),
      tanggalSelesai: cleanIsoDate(p.tanggalSelesai, cleanTglSpd),
      checkInHotel: p.checkInHotel ? cleanIsoDate(p.checkInHotel, cleanTglSpd) : undefined,
      checkOutHotel: p.checkOutHotel ? cleanIsoDate(p.checkOutHotel, cleanTglSpd) : undefined,
    })),
    activeCols: options?.activeCols,
    activeUh: options?.activeUh,
    updatedAt: new Date().toISOString(),
  };

  const isNewRecord = options?.isNewRecord ?? !oldIdKegiatan;
  const prevSavedGrandTotal =
    !isNewRecord && options?.prevGrandTotal !== undefined
      ? Number(options.prevGrandTotal) || 0
      : !isNewRecord && typeof window !== "undefined"
        ? Number(
          getSavedKegiatanList().find(
            (k) => k.idKegiatan === (oldIdKegiatan || idKegiatan)
          )?.grandTotal
        ) || 0
        : 0;

  const isAnggaranCloudSeeded =
    typeof window !== "undefined" &&
    localStorage.getItem(ANGGARAN_CLOUD_SEEDED_KEY) === "1";
  const initialAnggaranSeed =
    !isAnggaranCloudSeeded && typeof window !== "undefined"
      ? loadAnggaranData()
      : null;

  const compactSnapshot = compactSavedKegiatanSnapshot(fullSnapshot);

  const payload = {
    action: "SAVE_PERDIN",
    isNewRecord,
    reservedMemo: header.reservedMemo || "",
    spjType,
    initialAnggaranRows: initialAnggaranSeed ? initialAnggaranSeed.rows : undefined,
    anggaranPeriode: initialAnggaranSeed ? initialAnggaranSeed.meta.periode : undefined,
    pengadaan: isPengadaan
      ? {
        items: effectivePengadaanItems,
        tax: header.pengadaanTax || null,
        calc: pengadaanCalc,
      }
      : undefined,
    header: {
      spjType,
      idKegiatan,
      oldIdKegiatan: oldIdKegiatan || idKegiatan,
      oldNamaKegiatan: options?.oldNamaKegiatan || "",
      oldNomorMemo: options?.oldNomorMemo || "",
      kodeKegiatan: header.nomorKomp || "PRD-" + Date.now(),
      namaKegiatan: header.keteranganKegiatan || "Perjalanan Dinas Inspektorat",
      jenisPengajuan: header.jenisPengajuan || "RENCANA",
      noSpm: header.noSpm || "",
      noSpby: header.noSpby || "",
      jenisPerdin: header.jenisPerdin || "Perdin Luar Kota",
      berangkatDari: header.berangkatDari || "Jakarta",
      provinsiTujuan: header.provinsiTujuan || "JAWA BARAT",
      kotaTujuanList: header.kotaTujuanList || [],
      tanggalMulai: validParticipants[0]?.tanggalMulai ? cleanIsoDate(validParticipants[0].tanggalMulai, cleanTglSpd) : cleanTglSpd,
      tanggalSelesai: validParticipants[0]?.tanggalSelesai ? cleanIsoDate(validParticipants[0].tanggalSelesai, cleanTglSpd) : cleanTglSpd,
      alatAngkut: header.alatAngkut || "Angkutan Darat",
      nomorStMaster: header.nomorStMaster || "",
      nomorStStaff: header.nomorStStaff || header.nomorStMaster || "",
      nomorStPejabat: header.nomorStPejabat || header.nomorStMaster || "",
      useDifferentStPejabat: header.useDifferentStPejabat || false,
      nomorMemo: header.nomorMemo || "",
      tanggalMemo: cleanTglMemo,
      perihal: memoPerihalVal,
      keteranganMemo: memoPerihalVal,
      tanggalSpd: cleanTglSpd,
      kodeMak: header.nomorMak || "524111",
      kodeKomponen: header.nomorKomp || "CL.7458.ABR.006.075.EE",
      detailKomponen: header.detailKomponen || "",
      itemDetail: header.itemDetail || "001",
      keteranganItemDetail: header.keteranganItemDetail || "",
      unitKerja: header.unitKerja || "INSPEKTORAT",
      ppkNama: header.ppkNama || "",
      ppkNip: header.ppkNip || "",
      ppkJabatan: header.ppkJabatan || "",
      bendaharaNama: header.bendahara || "",
      verifikatorNama: header.petugasVerifikasi || "",
      penanggungJawabNama: header.penanggungJawabNama || "",
      penanggungJawabNip: header.penanggungJawabNip || "",
      penanggungJawabJabatan: header.penanggungJawabJabatan || "",
      grandTotal,
      statusDokumen: "FINAL",
      narsumMode: header.narsumMode || "NARSUM",
      skTimMembers: header.skTimMembers || [],
      pengadaanItems: effectivePengadaanItems,
      pengadaanTax: header.pengadaanTax || null,
    },
    fullSnapshot: compactSnapshot,
    participants: validParticipants.map((p) => ({
      pegawaiId: p.kodeNama || "",
      nomorSpd: p.nomorSpd || "01",
      nomorStAssigned: p.nomorSt || header.nomorStMaster || "",
      isPejabat: p.isPejabat || false,
      nama: p.nama,
      nip: p.nip,
      golongan: p.golongan,
      jabatan: p.jabatan,
      tujuanKota: p.tujuanKota || header.provinsiTujuan,
      tujuanProvinsi: p.tujuanProvinsi || header.provinsiTujuan || "JAWA BARAT",
      tanggalMulai: p.tanggalMulai,
      tanggalSelesai: p.tanggalSelesai,
      lamaHari: p.lamaHari,
      hariUhBiasa: p.hariUhBiasa || 0,
      biayaUhBiasa: p.biayaUhBiasa || 0,
      hariUh60: p.hariUhBiasa60 || 0,
      biayaUh60: p.biayaUhBiasa60 || 0,
      hariUh40: p.hariUhBiasa40 || 0,
      biayaUh40: p.biayaUhBiasa40 || 0,
      hariUhHalfday: p.hariUhHalfday || 0,
      biayaUhHalfday: p.biayaUhHalfday || 0,
      hariUhFullboard: p.hariUhFullboard || 0,
      biayaUhFullboard: p.biayaUhFullboard || 0,
      hariUhDiklat: p.hariUhDiklat || 0,
      biayaUhDiklat: p.biayaUhDiklat || 0,
      biayaTiket: p.tiket || 0,
      biayaHotel: p.hotel || 0,
      biayaPenginapan30: p.penginapan30 || 0,
      biayaTransDarat: p.transportasiDarat || 0,
      biayaTransLokal: p.transportasiLokal || 0,
      biayaTransJakartaPp: p.transportJakartaPp || 0,
      biayaTransDaerahPp: p.transportDaerahPp || 0,
      biayaRiil: p.pengRill || 0,
      biayaMeeting: (p.fulldayMeeting || 0) + (p.fullboardMeeting || 0),
      biayaRepresentatif: p.representatif || 0,
      totalBiaya: p.totalJumlah || 0,
      ticketDetail: {
        boardingPassStatus: p.boardingPass || (p.tiket > 0 ? "ADA" : ""),
        pergiNoTiket: p.tiketPergiList && p.tiketPergiList.length > 0
          ? p.tiketPergiList.map((t) => t.noTiket).filter(Boolean).join(" / ")
          : p.tiketDetailPergi?.noTiket || "",
        pergiKodeBooking: p.tiketPergiList && p.tiketPergiList.length > 0
          ? p.tiketPergiList.map((t) => t.kodeBooking).filter(Boolean).join(" / ")
          : p.tiketDetailPergi?.kodeBooking || "",
        pergiMaskapai: p.tiketPergiList && p.tiketPergiList.length > 0
          ? p.tiketPergiList.map((t) => t.maskapai).filter(Boolean).join(" + ")
          : p.tiketDetailPergi?.maskapai || "",
        pergiHargaFare: p.tiketPergiList && p.tiketPergiList.length > 0
          ? p.tiketPergiList.reduce((sum, t) => sum + (Number(t.harga) || 0), 0)
          : p.tiketDetailPergi?.harga || 0,
        pulangNoTiket: p.tiketPulangList && p.tiketPulangList.length > 0
          ? p.tiketPulangList.map((t) => t.noTiket).filter(Boolean).join(" / ")
          : p.tiketDetailPulang?.noTiket || "",
        pulangKodeBooking: p.tiketPulangList && p.tiketPulangList.length > 0
          ? p.tiketPulangList.map((t) => t.kodeBooking).filter(Boolean).join(" / ")
          : p.tiketDetailPulang?.kodeBooking || "",
        pulangMaskapai: p.tiketPulangList && p.tiketPulangList.length > 0
          ? p.tiketPulangList.map((t) => t.maskapai).filter(Boolean).join(" + ")
          : p.tiketDetailPulang?.maskapai || "",
        pulangHargaFare: p.tiketPulangList && p.tiketPulangList.length > 0
          ? p.tiketPulangList.reduce((sum, t) => sum + (Number(t.harga) || 0), 0)
          : p.tiketDetailPulang?.harga || 0,
      },
      hotelDetail: {
        namaHotel:
          p.hotelList && p.hotelList.length > 0
            ? p.hotelList.map((h) => h.namaHotel).filter(Boolean).join(" / ") || p.namaHotel || ""
            : p.namaHotel || "",
        tanggalCheckin:
          p.hotelList && p.hotelList.length > 0 && p.hotelList[0].checkIn
            ? p.hotelList[0].checkIn
            : p.checkInHotel || p.tanggalMulai,
        tanggalCheckout:
          p.hotelList && p.hotelList.length > 0 && p.hotelList[p.hotelList.length - 1].checkOut
            ? p.hotelList[p.hotelList.length - 1].checkOut
            : p.checkOutHotel || p.tanggalSelesai,
        jumlahMalam:
          p.hotelList && p.hotelList.length > 0
            ? p.hotelList.reduce((sum, h) => sum + (Number(h.malam) || 0), 0) || p.malamHotel || 1
            : p.malamHotel || 1,
        noBillFolio:
          p.hotelList && p.hotelList.length > 0
            ? p.hotelList.map((h) => h.noBillFolio).filter(Boolean).join(" / ") || p.noBillFolio || ""
            : p.noBillFolio || "",
        noKamar:
          p.hotelList && p.hotelList.length > 0
            ? p.hotelList.map((h) => h.noKamar).filter(Boolean).join(" / ") || p.noKamar || ""
            : p.noKamar || "",
        ratePerMalam: p.rateHotel || 0,
        hotelList: p.hotelList || [],
      },
      riilItems: p.riilItems || [],
      spjExtra: {
        namaExternal: p.namaExternal || "",
        sewaKendaraan: p.sewaKendaraan || 0,
        taksiBandara: p.taksiBandara || 0,
        biayaReschedule: p.biayaReschedule || 0,
        kursValuta: p.kurs || 0,
        pengembalianKas: p.pengembalian || 0,
      },
    })),
  };

  // Helper untuk sinkronisasi cadangan offline browser dengan ID/Memo final (authoritative dari Server bila online)
  const persistLocalBackup = (
    finalId: string,
    finalMemo: string,
    finalSpdNumbers?: string[],
    markMemoUsed = true
  ) => {
    if (typeof window === "undefined") return;
    try {
      const reconciledParticipants =
        finalSpdNumbers && finalSpdNumbers.length === validParticipants.length
          ? validParticipants.map((p, idx) => ({ ...p, nomorSpd: finalSpdNumbers[idx] || p.nomorSpd }))
          : validParticipants;

      // Bersihkan sisa legacy draft_perdin_* untuk mencegah kebocoran kuota localStorage
      cleanupLegacyDraftPerdinKeys();

      // Jika simpan ke Cloud sukses & nomor memo diisi, perbarui statusnya ke TERPAKAI di Master Memo lokal (selalu gunakan Perihal Memo, bukan uraian)
      if (markMemoUsed && finalMemo) {
        const memoNumMatch = finalMemo.match(/\bM\.?(\d+)/i) || finalMemo.match(/(\d+)/);
        const numStr = memoNumMatch ? memoNumMatch[1] : "";
        const memoRomanMonth = getMonthRoman(header.tanggalMemo) || "XI";
        const memoYear = Number(header.tanggalMemo ? new Date(header.tanggalMemo).getFullYear() : 2026) || 2026;
        const memoEntry: NomorMemo = {
          tahun_anggaran: memoYear,
          nomor_urut: numStr,
          format_lengkap: finalMemo,
          tanggal_memo: cleanTglMemo,
          perihal: memoPerihalVal,
          id_kegiatan_ref: finalId,
          status: "TERPAKAI",
          nominal: grandTotal,
          MAK: header.nomorMak || "524111",
          noMemo: finalMemo,
          tanggal: cleanTglMemo,
          mak: header.nomorMak || "524111",
          bulanRomawi: memoRomanMonth,
        };

        saveCustomMemo(memoEntry);

        const rawCache = localStorage.getItem(STORAGE_KEY_MASTER_CACHE);
        if (rawCache) {
          const cached = JSON.parse(rawCache) as MasterSyncData;
          if (cached && Array.isArray(cached.memo)) {
            const existingIdx = cached.memo.findIndex(
              (m) =>
                (m.format_lengkap && m.format_lengkap === finalMemo) ||
                (m.noMemo && m.noMemo === finalMemo) ||
                (numStr && (m.nomor_urut === numStr || m.nomor === numStr))
            );

            if (existingIdx >= 0) {
              cached.memo[existingIdx] = { ...cached.memo[existingIdx], ...memoEntry };
            } else {
              cached.memo.push(memoEntry);
            }
            safeSetLocalStorage(STORAGE_KEY_MASTER_CACHE, JSON.stringify(cached));
          }
        }
      }

      // Perbarui nomor SPD tertinggi ke storage lokal dari peserta yang valid
      const maxSpd = reconciledParticipants.reduce((max, p) => {
        const parsed = parseSpdNumber(p.nomorSpd);
        return Math.max(max, parsed.num);
      }, 0);
      if (maxSpd > 0) {
        saveLatestRegisteredSpdNumber(maxSpd);
      }
    } catch {
      // ignore
    }
  };

  if (!url) {
    persistLocalBackup(idKegiatan, header.nomorMemo || "");
    applyLocalSpjToAnggaran({
      idKegiatan,
      oldIdKegiatan,
      isNewRecord,
      nomorKomp: header.nomorKomp,
      nomorMak: header.nomorMak,
      itemDetail: header.itemDetail,
      keteranganItem: header.keteranganItemDetail,
      grandTotal,
      prevGrandTotal: prevSavedGrandTotal,
    });
    return {
      success: true,
      message: "Data disimpan di memori lokal browser (URL Google Apps Script belum diset).",
      idKegiatan,
      assignedNomorMemo: header.nomorMemo || "",
    };
  }

  try {
    const json = await executeGasRequest("POST", payload, url);
    if (json.status === "success") {
      const jsonObj = json as unknown as Record<string, unknown>;
      const jsonDataObj = (json.data as unknown as Record<string, unknown> | undefined);

      const serverIdKegiatan = String(
        jsonObj.assignedIdKegiatan || jsonObj.idKegiatan || jsonDataObj?.assignedIdKegiatan || jsonDataObj?.idKegiatan || idKegiatan
      ).trim();
      const serverNomorMemo = String(
        jsonObj.assignedNomorMemo || jsonDataObj?.assignedNomorMemo || header.nomorMemo || ""
      ).trim();
      const rawSpdArr = jsonObj.assignedSpdNumbers || jsonDataObj?.assignedSpdNumbers;
      const serverSpdNumbers = Array.isArray(rawSpdArr)
        ? rawSpdArr.map((x) => String(x || ""))
        : undefined;
      const wasAutoReassigned = Boolean(
        jsonObj.wasAutoReassigned ||
        jsonDataObj?.wasAutoReassigned ||
        (serverIdKegiatan && serverIdKegiatan !== idKegiatan) ||
        (serverNomorMemo && header.nomorMemo && serverNomorMemo !== header.nomorMemo)
      );

      persistLocalBackup(serverIdKegiatan, serverNomorMemo, serverSpdNumbers);

      const cloudAnggaranRows = jsonObj.updatedAnggaranRows || jsonDataObj?.updatedAnggaranRows;
      const cloudAnggaranPeriode =
        typeof jsonObj.anggaranPeriode === "string"
          ? jsonObj.anggaranPeriode
          : typeof jsonDataObj?.anggaranPeriode === "string"
            ? jsonDataObj.anggaranPeriode
            : undefined;
      if (Array.isArray(cloudAnggaranRows) && cloudAnggaranRows.length > 0) {
        applyCloudAnggaranRows(cloudAnggaranRows as AnggaranRow[], cloudAnggaranPeriode);
      } else {
        applyLocalSpjToAnggaran({
          idKegiatan: serverIdKegiatan || idKegiatan,
          oldIdKegiatan,
          isNewRecord,
          nomorKomp: header.nomorKomp,
          nomorMak: header.nomorMak,
          itemDetail: header.itemDetail,
          keteranganItem: header.keteranganItemDetail,
          grandTotal,
          prevGrandTotal: prevSavedGrandTotal,
        });
      }

      const cloudSpd = Number(jsonObj.latestSpdNumber || jsonDataObj?.latestSpdNumber);
      if (!isNaN(cloudSpd) && cloudSpd > 0) {
        saveLatestRegisteredSpdNumber(cloudSpd);
      }
      return {
        success: true,
        message: json.message || "Data transaksi dan 48 kolom rekap berhasil disimpan ke Google Spreadsheet.",
        idKegiatan: serverIdKegiatan,
        assignedNomorMemo: serverNomorMemo,
        assignedSpdNumbers: serverSpdNumbers,
        wasAutoReassigned,
      };
    } else {
      persistLocalBackup(idKegiatan, header.nomorMemo || "", undefined, false);
      return { success: false, message: json.message || "Terjadi kesalahan saat menyimpan ke spreadsheet." };
    }
  } catch (err: unknown) {
    persistLocalBackup(idKegiatan, header.nomorMemo || "", undefined, false);
    const errMsg = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      message: `Gagal mengirim ke Google Sheets: ${errMsg}. Periksa izin deploy Web App (Who has access: Anyone).`,
    };
  }
}

/**
 * Sinkronisasi Pembaruan Seluruh Baris Rekap 48 Kolom ke Google Spreadsheet
 */
export async function syncAllRekapToGoogleSheet(
  rekapRows: Array<Record<string, unknown>>,
  customUrl?: string
): Promise<{ success: boolean; message: string }> {
  const url = customUrl || getGasApiUrl();

  // Filter anti-hantu & deduplikasi sebelum simpan ke local dan cloud
  const validRows = deduplicateRekapRows(
    rekapRows.filter((r) => {
      const nama = String(r["NAMA PEGAWAI INTERNAL INSPEKTORAT"] || r["NAMA EXTERNAL"] || "").trim();
      const keg = String(r["Nama Kegiatan"] || "").trim();
      return nama !== "" || keg !== "";
    })
  );

  // Simpan selalu ke localStorage secara aman
  if (typeof window !== "undefined") {
    safeSetLocalStorage("perdin_cached_rekap_data", JSON.stringify(validRows));
  }

  if (!url) {
    return {
      success: true,
      message: `Pembaruan ${validRows.length} baris rekap tersimpan di memori browser lokal (URL Web App belum diisi).`,
    };
  }

  try {
    const payload = {
      action: "SYNC_REKAP",
      rekapRows: validRows,
    };

    const json = await executeGasRequest("POST", payload, url);
    if (json.status === "success") {
      return {
        success: true,
        message: json.message || `Berhasil menyinkronkan ${validRows.length} baris rekap ke Google Spreadsheet.`,
      };
    } else {
      return {
        success: false,
        message: `Data tersimpan lokal, namun sinkronisasi ke Cloud gagal: ${json.message || "Spreadsheet sync gagal."}`,
      };
    }
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      message: `Data tersimpan lokal, gagal sync ke cloud: ${errMsg}`,
    };
  }
}

function removeMemoFromMasterCache(nomorMemo?: string, idKegiatanRef?: string): void {
  if (typeof window === "undefined") return;
  try {
    const rawCache = localStorage.getItem(STORAGE_KEY_MASTER_CACHE);
    if (!rawCache) return;
    const cached = JSON.parse(rawCache) as MasterSyncData;
    if (!cached || !Array.isArray(cached.memo)) return;

    const targetMemo = (nomorMemo || "").trim().toLowerCase();
    const targetSeq = targetMemo ? extractMemoSeqNumber(targetMemo) : 0;
    const targetRef = (idKegiatanRef || "").trim().toLowerCase();

    cached.memo = cached.memo.filter((m) => {
      const mFmt = (m.format_lengkap || m.noMemo || "").trim().toLowerCase();
      const mSeq = extractMemoSeqNumber(m);
      const mRef = (m.id_kegiatan_ref || "").trim().toLowerCase();
      if (targetMemo && mFmt && mFmt === targetMemo) return false;
      if (targetSeq > 0 && mSeq === targetSeq) return false;
      if (targetRef && mRef && mRef === targetRef) return false;
      return true;
    });

    safeSetLocalStorage(STORAGE_KEY_MASTER_CACHE, JSON.stringify(cached));
  } catch {
    // ignore
  }
}

/**
 * Hapus sebuah nomor memorandum dari localStorage & tab MASTER_MEMO di Google Spreadsheet
 */
export async function deleteMemoFromGoogleSheet(
  nomorMemo: string,
  idKegiatanRef?: string,
  customUrl?: string
): Promise<{ success: boolean; message: string }> {
  // 1. Bersihkan langsung dari local storage & master cache
  if (nomorMemo) {
    deleteCustomMemo(nomorMemo);
  }
  removeMemoFromMasterCache(nomorMemo, idKegiatanRef);

  const url = customUrl || getGasApiUrl();
  if (!url) {
    return {
      success: true,
      message: "Nomor memorandum berhasil dihapus dari penyimpanan lokal.",
    };
  }

  try {
    const seq = nomorMemo ? extractMemoSeqNumber(nomorMemo) : 0;
    const payload = {
      action: "DELETE_MEMO",
      nomorMemo: nomorMemo || "",
      nomorUrut: seq > 0 ? String(seq) : "",
      idKegiatanRef: idKegiatanRef || "",
    };

    const json = await executeGasRequest("POST", payload, url);
    return {
      success: json.status === "success",
      message: json.message || `Nomor memorandum ${nomorMemo} berhasil dihapus dari Google Spreadsheet.`,
    };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      message: `Dihapus dari lokal, gagal hapus dari cloud: ${errMsg}`,
    };
  }
}

export interface ReserveMemoResult {
  success: boolean;
  offlineFallback?: boolean;
  assignedNomorMemo: string;
  assignedIdKegiatan: string;
  nextAvailableMemo?: string;
  wasReassigned?: boolean;
  memoList?: NomorMemo[];
  message: string;
}

/**
 * Reservasi / assign langsung nomor memorandum ke MASTER_MEMO di Cloud (LockService atomik)
 * agar status langsung TERPAKAI dan nomor berikutnya langsung terupdate bagi semua user.
 */
export async function reserveMemoInGoogleSheet(params: {
  nomorMemo: string;
  idKegiatan: string;
  oldIdKegiatan?: string;
  oldNomorMemo?: string;
  reservedMemo?: string;
  tanggalMemo: string;
  perihal: string;
  nominal: number;
  mak: string;
  isNewRecord: boolean;
  customUrl?: string;
}): Promise<ReserveMemoResult> {
  const url = params.customUrl || getGasApiUrl();
  const cleanTglMemo = cleanIsoDate(params.tanggalMemo);

  const persistLocalMemoReservation = (
    finalMemo: string,
    finalId: string,
    serverMemos?: NomorMemo[]
  ) => {
    if (typeof window === "undefined") return;
    try {
      const numMatch = finalMemo.match(/\bM\.?\s*(\d+)/i) || finalMemo.match(/(\d+)/);
      const numStr = numMatch ? numMatch[1] : "";
      const romanMonth = getMonthRoman(cleanTglMemo) || "XI";
      const memoYear = Number(cleanTglMemo.slice(0, 4)) || 2026;
      const entry: NomorMemo = {
        tahun_anggaran: memoYear,
        nomor_urut: numStr,
        format_lengkap: finalMemo,
        tanggal_memo: cleanTglMemo,
        perihal: params.perihal || "Permintaan Pembayaran Langsung (LS) Perjalanan Dinas",
        id_kegiatan_ref: finalId,
        status: "DIKUNCI (DRAFT)",
        nominal: params.nominal || 0,
        MAK: params.mak || "524111",
        noMemo: finalMemo,
        tanggal: cleanTglMemo,
        mak: params.mak || "524111",
        bulanRomawi: romanMonth,
      };
      saveCustomMemo(entry);

      const rawCache = localStorage.getItem(STORAGE_KEY_MASTER_CACHE);
      const cached: MasterSyncData = rawCache ? JSON.parse(rawCache) : {};
      if (serverMemos && serverMemos.length > 0) {
        cached.memo = serverMemos;
      } else {
        const list = Array.isArray(cached.memo) ? [...cached.memo] : [];
        const existingIdx = list.findIndex(
          (m) =>
            (m.format_lengkap && m.format_lengkap === finalMemo) ||
            (numStr && String(m.nomor_urut || m.nomor || "").trim() === numStr)
        );
        if (existingIdx >= 0) {
          list[existingIdx] = { ...list[existingIdx], ...entry };
        } else {
          list.push(entry);
        }
        cached.memo = list;
      }
      safeSetLocalStorage(STORAGE_KEY_MASTER_CACHE, JSON.stringify(cached));
      window.dispatchEvent(new CustomEvent("memo-list-updated"));
    } catch {
      // ignore local storage errors
    }
  };

  if (!url) {
    persistLocalMemoReservation(params.nomorMemo, params.idKegiatan);
    return {
      success: true,
      offlineFallback: true,
      assignedNomorMemo: params.nomorMemo,
      assignedIdKegiatan: params.idKegiatan,
      message: `Nomor ${params.nomorMemo} dicatat di memori lokal (URL Cloud belum diset).`,
    };
  }

  try {
    const json = await executeGasRequest<unknown>(
      "POST",
      {
        action: "RESERVE_MEMO",
        nomorMemo: params.nomorMemo,
        idKegiatan: params.idKegiatan,
        oldIdKegiatan: params.oldIdKegiatan || "",
        oldNomorMemo: params.oldNomorMemo || "",
        reservedMemo: params.reservedMemo || "",
        tanggalMemo: cleanTglMemo,
        perihal: params.perihal || "Permintaan Pembayaran Langsung (LS) Perjalanan Dinas",
        nominal: params.nominal || 0,
        mak: params.mak || "524111",
        isNewRecord: params.isNewRecord,
      },
      url
    );

    const jsonObj = json as unknown as Record<string, unknown>;
    if (json.status === "success") {
      const assignedMemo = String(jsonObj.assignedNomorMemo || params.nomorMemo).trim();
      const assignedId = String(jsonObj.assignedIdKegiatan || params.idKegiatan).trim();
      const nextAvailableMemo = jsonObj.nextAvailableMemo ? String(jsonObj.nextAvailableMemo).trim() : undefined;
      const wasReassigned = Boolean(jsonObj.wasReassigned);
      const rawServerMemos = Array.isArray(jsonObj.memo)
        ? (jsonObj.memo as Array<Record<string, unknown>>).map(cleanObjectKeys)
        : undefined;
      const normalizedServerMemos = rawServerMemos ? normalizeMemoRows(rawServerMemos) : undefined;

      persistLocalMemoReservation(assignedMemo, assignedId, normalizedServerMemos);

      return {
        success: true,
        assignedNomorMemo: assignedMemo,
        assignedIdKegiatan: assignedId,
        nextAvailableMemo,
        wasReassigned,
        memoList: normalizedServerMemos,
        message:
          json.message ||
          `Nomor memorandum ${assignedMemo} resmi dipakai & tercatat di database.`,
      };
    }

    return {
      success: false,
      assignedNomorMemo: params.nomorMemo,
      assignedIdKegiatan: params.idKegiatan,
      message: json.message || "Gagal mengunci nomor memorandum di database Cloud.",
    };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      assignedNomorMemo: params.nomorMemo,
      assignedIdKegiatan: params.idKegiatan,
      message: `Gagal terhubung ke Cloud saat mengunci nomor memorandum: ${errMsg}`,
    };
  }
}

/**
 * Perbarui metadata sebaris memorandum di MASTER_MEMO Google Spreadsheet (dipakai dari modal edit Daftar Memorandum)
 */
export async function updateMemoInGoogleSheet(params: {
  oldNomorMemo?: string;
  nomorMemo: string;
  nomorUrut: string | number;
  tahunAnggaran?: string | number;
  tanggalMemo: string;
  perihal: string;
  idKegiatanRef: string;
  status: string;
  nominal?: number | string;
  mak?: string;
  customUrl?: string;
}): Promise<{ success: boolean; message: string; memoList?: NomorMemo[] }> {
  const url = params.customUrl || getGasApiUrl();
  const cleanTglMemo = params.tanggalMemo ? cleanIsoDate(params.tanggalMemo) : "";
  const numericNominal =
    params.nominal !== undefined && params.nominal !== null && params.nominal !== ""
      ? Number(String(params.nominal).replace(/\D/g, "")) || 0
      : "";

  if (!url) {
    return {
      success: false,
      message: "URL Google Apps Script belum diset; perubahan hanya tersimpan secara lokal.",
    };
  }

  try {
    const json = await executeGasRequest<unknown>(
      "POST",
      {
        action: "UPDATE_MEMO",
        oldNomorMemo: params.oldNomorMemo || "",
        nomorMemo: params.nomorMemo,
        nomorUrut: String(params.nomorUrut || ""),
        tahunAnggaran: Number(params.tahunAnggaran) || 2026,
        tanggalMemo: cleanTglMemo,
        perihal: params.perihal || "",
        idKegiatanRef: params.idKegiatanRef || "",
        status: params.status || "TERPAKAI",
        nominal: numericNominal,
        mak: params.mak || "",
      },
      url
    );

    const jsonObj = json as unknown as Record<string, unknown>;
    if (json.status === "success") {
      const rawServerMemos = Array.isArray(jsonObj.memo)
        ? (jsonObj.memo as Array<Record<string, unknown>>).map(cleanObjectKeys)
        : undefined;
      const normalizedServerMemos = rawServerMemos ? normalizeMemoRows(rawServerMemos) : undefined;

      if (normalizedServerMemos && typeof window !== "undefined") {
        try {
          const rawCache = localStorage.getItem(STORAGE_KEY_MASTER_CACHE);
          const cached: MasterSyncData = rawCache ? JSON.parse(rawCache) : {};
          cached.memo = normalizedServerMemos;
          safeSetLocalStorage(STORAGE_KEY_MASTER_CACHE, JSON.stringify(cached));
        } catch {
          // ignore
        }
      }

      return {
        success: true,
        message: json.message || `Data memorandum ${params.nomorMemo} berhasil diperbarui di Cloud.`,
        memoList: normalizedServerMemos,
      };
    }

    return {
      success: false,
      message: json.message || "Gagal memperbarui data memorandum di Cloud.",
    };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      message: `Gagal terhubung ke Cloud saat memperbarui memorandum: ${errMsg}`,
    };
  }
}

/**
 * Hapus seluruh data sebuah paket kegiatan dari Google Spreadsheet (DB_KEGIATAN, DB_PESERTA, REKAP_PERDIN_48KOLOM, & opsional MASTER_MEMO)
 */
export async function deleteKegiatanFromGoogleSheet(
  idKegiatan: string,
  namaKegiatan?: string,
  customUrl?: string,
  nomorMemo?: string,
  deleteMemo = true
): Promise<{ success: boolean; message: string }> {
  if (deleteMemo) {
    if (nomorMemo) {
      deleteCustomMemo(nomorMemo);
    }
    removeMemoFromMasterCache(nomorMemo, idKegiatan);
  }

  const url = customUrl || getGasApiUrl();
  if (!url) {
    refundLocalSpjFromAnggaran(idKegiatan);
    return { success: false, message: "URL Web App Google Apps Script belum diset." };
  }

  try {
    const payload = {
      action: "DELETE_KEGIATAN",
      idKegiatan,
      namaKegiatan: namaKegiatan || "",
      nomorMemo: nomorMemo || "",
      deleteMemo,
    };

    const json = await executeGasRequest("POST", payload, url);
    if (json.status === "success") {
      const jsonObj = json as unknown as Record<string, unknown>;
      const updatedRows = jsonObj.updatedAnggaranRows;
      const periode =
        typeof jsonObj.anggaranPeriode === "string"
          ? jsonObj.anggaranPeriode
          : undefined;
      if (Array.isArray(updatedRows) && updatedRows.length > 0) {
        applyCloudAnggaranRows(updatedRows as AnggaranRow[], periode);
      } else {
        refundLocalSpjFromAnggaran(idKegiatan);
      }
    }
    return {
      success: json.status === "success",
      message: json.message || `Kegiatan ${idKegiatan} berhasil dihapus dari cloud.`,
    };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return { success: false, message: `Gagal menghapus kegiatan di cloud: ${errMsg}` };
  }
}

/**
 * Kosongkan seluruh data transaksi uji coba dari Google Spreadsheet (DB_KEGIATAN, DB_PESERTA, REKAP_PERDIN_48KOLOM)
 * Master data (Pegawai, SBM, Memo) tetap aman terjaga.
 */
export async function resetTransaksiInGoogleSheet(
  customUrl?: string
): Promise<{ success: boolean; message: string }> {
  const url = customUrl || getGasApiUrl();
  if (!url) {
    return { success: false, message: "URL Web App Google Apps Script belum diset." };
  }

  try {
    const payload = {
      action: "RESET_TRANSAKSI",
    };

    const json = await executeGasRequest("POST", payload, url);
    if (json.status === "success") {
      // Bersihkan juga seluruh memori browser lokal seketika
      if (typeof window !== "undefined") {
        localStorage.removeItem("perdin_cached_rekap_data");
        localStorage.removeItem("perdin_saved_kegiatan_list");
        window.dispatchEvent(new CustomEvent("rekap-perdin-updated", { detail: { updatedRekap: [] } }));
        window.dispatchEvent(new CustomEvent("kegiatan-list-updated", { detail: { updatedList: [] } }));
      }
      return {
        success: true,
        message: json.message || "Seluruh data transaksi uji coba berhasil dikosongkan secara bersih.",
      };
    } else {
      return { success: false, message: json.message || "Gagal mengosongkan transaksi di cloud." };
    }
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return { success: false, message: `Gagal mengosongkan transaksi: ${errMsg}` };
  }
}

/**
 * Jalankan pembersihan baris hantu di cloud spreadsheet (DB_PESERTA, REKAP_PERDIN_48KOLOM, DB_KEGIATAN)
 */
export async function pruneGhostRowsInGoogleSheet(
  customUrl?: string
): Promise<{ success: boolean; message: string }> {
  const url = customUrl || getGasApiUrl();
  try {
    const json = await executeGasRequest("POST", { action: "PRUNE_GHOST_ROWS" }, url);
    return {
      success: json.status === "success",
      message: json.message || "Pembersihan baris hantu berhasil.",
    };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return { success: false, message: `Gagal membersihkan baris hantu: ${errMsg}` };
  }
}

/**
 * Sinkronisasi Master MAK & Item Detail ke Google Spreadsheet
 */
export async function syncMasterMakToGoogleSheet(
  customUrl?: string
): Promise<{ success: boolean; message: string }> {
  const url = customUrl || getGasApiUrl();
  try {
    const json = await executeGasRequest<{ status: string; message?: string }>(
      "POST",
      { action: "SYNC_MASTER_MAK", items: LIST_ITEM_DETAIL },
      url
    );
    return {
      success: json.status === "success",
      message: json.message || "Master MAK & Item Detail berhasil disinkronkan ke Spreadsheet.",
    };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      message: `Gagal menyinkronkan Master MAK: ${errMsg}`,
    };
  }
}

export interface FetchAnggaranResult {
  success: boolean;
  needsSeed: boolean;
  periode: string;
  rows: AnggaranRow[];
  transactions?: Record<string, unknown>[];
  message?: string;
}

/**
 * Tarik state Monitoring Anggaran & daftar transaksi ledger terbaru dari Google Spreadsheet.
 */
export async function fetchAnggaranFromSheet(
  customUrl?: string
): Promise<FetchAnggaranResult | null> {
  const url = customUrl || getGasApiUrl();
  if (!url) return null;
  try {
    const json = await executeGasRequest<AnggaranRow[]>(
      "GET",
      { action: "GET_ANGGARAN" },
      url
    );
    const jsonObj = json as unknown as Record<string, unknown>;
    if (json.status === "success") {
      const needsSeed = Boolean(jsonObj.needsSeed);
      const rows = Array.isArray(jsonObj.rows)
        ? (jsonObj.rows as AnggaranRow[])
        : Array.isArray(json.data)
          ? (json.data as AnggaranRow[])
          : [];
      const periode =
        typeof jsonObj.periode === "string" && jsonObj.periode.trim() !== ""
          ? jsonObj.periode.trim()
          : "November 2026";
      const transactions = Array.isArray(jsonObj.transactions)
        ? (jsonObj.transactions as Record<string, unknown>[])
        : [];

      if (!needsSeed && rows.length > 0) {
        applyCloudAnggaranRows(rows, periode);
      }

      return {
        success: true,
        needsSeed,
        periode,
        rows,
        transactions,
      };
    }

    return {
      success: false,
      needsSeed: false,
      periode: "November 2026",
      rows: [],
      message: json.message || "Gagal mengambil data Monitoring Anggaran.",
    };
  } catch (err: unknown) {
    return {
      success: false,
      needsSeed: false,
      periode: "November 2026",
      rows: [],
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Simpan / inisialisasi / reset Monitoring Anggaran ke Google Spreadsheet (MONITORING_ANGGARAN).
 */
export async function saveAnggaranToGoogleSheet(
  data: AnggaranData,
  options?: {
    onlyIfEmpty?: boolean;
    clearTransactions?: boolean;
    customUrl?: string;
  }
): Promise<{
  success: boolean;
  rows?: AnggaranRow[];
  periode?: string;
  message?: string;
}> {
  const url = options?.customUrl || getGasApiUrl();
  if (!url) {
    return { success: false, message: "URL Web App Google Apps Script belum diset." };
  }

  try {
    const json = await executeGasRequest<AnggaranRow[]>(
      "POST",
      {
        action: "SAVE_ANGGARAN",
        rows: data.rows,
        periode: data.meta?.periode || "November 2026",
        onlyIfEmpty: Boolean(options?.onlyIfEmpty),
        clearTransactions: Boolean(options?.clearTransactions),
      },
      url
    );
    const jsonObj = json as unknown as Record<string, unknown>;
    if (json.status === "success") {
      const rows = Array.isArray(jsonObj.rows)
        ? (jsonObj.rows as AnggaranRow[])
        : undefined;
      const periode =
        typeof jsonObj.periode === "string"
          ? jsonObj.periode
          : data.meta?.periode;
      if (rows && rows.length > 0) {
        applyCloudAnggaranRows(rows, periode);
      } else if (typeof window !== "undefined") {
        localStorage.setItem(ANGGARAN_CLOUD_SEEDED_KEY, "1");
      }
      return {
        success: true,
        rows,
        periode,
        message: json.message || "Monitoring Anggaran berhasil disimpan ke Spreadsheet.",
      };
    }

    return {
      success: false,
      message: json.message || "Gagal menyimpan Monitoring Anggaran ke Spreadsheet.",
    };
  } catch (err: unknown) {
    return {
      success: false,
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

