import { Pegawai } from "./types";

export const DEFAULT_UNREGISTERED_JABATAN = "Staf";

/**
 * Menentukan isian jabatan default saat pengguna mengisi nama peserta (Perdin maupun SK Tim).
 * - Pegawai terdaftar: memakai jabatan master (kecuali overwriteMatchedJabatan=false dan baris sudah punya jabatan).
 * - Peserta belum terdaftar & jabatannya masih kosong: otomatis diisi "Staf".
 * - Peserta belum terdaftar yang sudah memiliki jabatan (misal hasil Duplikat Baris): tetap dipertahankan.
 */
export function resolveParticipantJabatan(params: {
  nama: string;
  currentJabatan?: string;
  matchedPegawai?: Pick<Pegawai, "jabatan"> | null;
  overwriteMatchedJabatan?: boolean;
}): string {
  const {
    nama,
    currentJabatan = "",
    matchedPegawai,
    overwriteMatchedJabatan = true,
  } = params;
  const trimmedName = nama.trim();
  const trimmedCurrent = currentJabatan.trim();

  if (matchedPegawai) {
    if (overwriteMatchedJabatan || !trimmedCurrent) {
      return (matchedPegawai.jabatan || "").trim() || trimmedCurrent || DEFAULT_UNREGISTERED_JABATAN;
    }
    return trimmedCurrent;
  }

  if (!trimmedName) {
    return "";
  }

  return trimmedCurrent || DEFAULT_UNREGISTERED_JABATAN;
}
