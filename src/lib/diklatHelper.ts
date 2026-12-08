import type { ActiveUhKey, ParticipantRow } from "./types";

/**
 * Tentukan apakah skema Uang Harian Diklat sedang aktif pada berkas SPJ Perdin.
 * Bila `activeUh` tersedia, ikuti status checkbox `uhDiklat`; bila tidak, periksa baris peserta.
 */
export function isDiklatUhActive(
  activeUh?: Partial<Record<ActiveUhKey, boolean>>,
  rows: ParticipantRow[] = []
): boolean {
  if (activeUh && typeof activeUh.uhDiklat === "boolean") {
    return activeUh.uhDiklat;
  }
  return rows.some((r) => (r.biayaUhDiklat || 0) > 0);
}

/**
 * Sesuaikan frasa "perjalanan dinas" -> "pendidikan dan pelatihan" (mempertahankan kapitalisasi)
 * ketika skema UH Diklat dipilih.
 */
export function formatPerdinOrDiklatText(text: string, isDiklat: boolean): string {
  if (!isDiklat || !text) return text;
  return text.replace(/\bperjalanan\s+dinas\b/gi, (match) => {
    if (match === match.toUpperCase()) {
      return "PENDIDIKAN DAN PELATIHAN";
    }
    if (/^[A-Z]/.test(match)) {
      const words = match.trim().split(/\s+/);
      const secondWordCap = words[1] && /^[A-Z]/.test(words[1]);
      return secondWordCap ? "Pendidikan dan Pelatihan" : "Pendidikan dan pelatihan";
    }
    return "pendidikan dan pelatihan";
  });
}
