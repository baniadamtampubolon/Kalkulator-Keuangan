import { ActiveUhKey, HeaderData, ParticipantRow } from "./types";
import { formatPerdinOrDiklatText, isDiklatUhActive } from "./diklatHelper";

export const LAMPIRAN_SPPD_RECOMMENDED_MIN_PARTICIPANTS = 6;

export interface LampiranSppdDisplayRow {
  id: string;
  kodeNomor: string;
  no: number;
  nama: string;
  jabatan: string;
  tempatAsal: string;
  nomorSt: string;
  tanggalSt: string;
  tanggalBerangkat: string;
  tanggalKembali: string;
  lamaHari: number;
  keterangan: string;
}

/**
 * Mengembalikan true jika jumlah peserta melebihi 5 orang (disarankan memakai Lampiran SPPD).
 */
export function shouldRecommendLampiranSppd(rows: ParticipantRow[]): boolean {
  return Array.isArray(rows) && rows.length >= LAMPIRAN_SPPD_RECOMMENDED_MIN_PARTICIPANTS;
}

/**
 * Mengambil pelaksana pertama yang akan mengisi SPPD Depan (lembar ke-1) saat mode Lampiran SPPD aktif.
 */
export function getPrimarySppdParticipant(rows: ParticipantRow[]): ParticipantRow | undefined {
  if (!Array.isArray(rows) || rows.length === 0) return undefined;
  return (
    rows.find(
      (r) =>
        Boolean(r.nama && r.nama.trim() !== "") ||
        Boolean(r.namaExternal && r.namaExternal.trim() !== "")
    ) || rows[0]
  );
}

/**
 * Membangun baris tabel Lampiran SPPD untuk seluruh pelaksana perjalanan dinas (orang ke-1 s.d. ke-N).
 */
export function buildLampiranSppdRows(
  rows: ParticipantRow[],
  header: HeaderData
): LampiranSppdDisplayRow[] {
  if (!Array.isArray(rows) || rows.length === 0) return [];

  const namedRows = rows.filter(
    (r) =>
      Boolean(r.nama && r.nama.trim() !== "") ||
      Boolean(r.namaExternal && r.namaExternal.trim() !== "")
  );
  const sourceRows = namedRows.length > 0 ? namedRows : rows;

  const defaultOrigin = (header.berangkatDari || "Jakarta").trim() || "Jakarta";
  const defaultSt = (header.nomorStStaff || header.nomorStMaster || "").trim();
  const fallbackDate = header.tanggalSpd || new Date().toISOString().split("T")[0];

  return sourceRows.map((r, index) => {
    const tanggalMulai = (r.tanggalMulai || fallbackDate).trim();
    const tanggalSelesai = (r.tanggalSelesai || tanggalMulai || fallbackDate).trim();
    return {
      id: r.id || `lampiran_${index + 1}`,
      kodeNomor: (r.nomorSpd || String(index + 1)).trim(),
      no: index + 1,
      nama: (r.namaExternal || r.nama || "-").trim() || "-",
      jabatan: (r.jabatan || "-").trim() || "-",
      tempatAsal: defaultOrigin,
      nomorSt: (r.nomorSt || defaultSt || "-").trim() || "-",
      tanggalSt: tanggalMulai,
      tanggalBerangkat: tanggalMulai,
      tanggalKembali: tanggalSelesai,
      lamaHari: Math.max(1, Number(r.lamaHari) || 1),
      keterangan: (r.lampiranKeterangan || "").trim(),
    };
  });
}

/**
 * Merangkai teks narasi uraian kegiatan pada kiri atas Lampiran SPPD.
 */
export function formatLampiranSppdNarrative(
  header: HeaderData,
  rows: ParticipantRow[],
  activeUh?: Record<ActiveUhKey, boolean>
): string {
  const isDiklatMode = isDiklatUhActive(activeUh, rows);
  const raw = formatPerdinOrDiklatText(
    (header.keteranganKegiatan || "").trim(),
    isDiklatMode
  );
  if (raw) return raw;
  return isDiklatMode
    ? "Melaksanakan Pendidikan dan Pelatihan Kedinasan"
    : "Melakukan Perjalanan Dinas Jabatan";
}

/**
 * Mengembalikan jumlah pengikut (selain pelaksana utama ke-1) saat Lampiran SPPD aktif.
 */
export function getLampiranSppdFollowerCount(
  rows: ParticipantRow[],
  header: HeaderData
): number {
  const allRows = buildLampiranSppdRows(rows, header);
  return Math.max(0, allRows.length - 1);
}

/**
 * Menghasilkan teks poin nomor 8 (Pengikut) pada SPPD Depan saat Lampiran SPPD aktif.
 * Contoh: total 11 pelaksana (1 utama + 10 pengikut) -> "Terlampir 10 orang dkk".
 */
export function formatLampiranSppdPengikutText(
  rows: ParticipantRow[],
  header: HeaderData
): string {
  if (!header.enableLampiranSppd) return "";
  const followerCount = getLampiranSppdFollowerCount(rows, header);
  if (followerCount <= 0) return "";
  return `Terlampir ${followerCount} orang dkk`;
}
