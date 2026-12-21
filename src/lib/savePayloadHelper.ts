import type { ParticipantRow, Pegawai, SavedKegiatan } from "./types";

/**
 * Strip zero, empty-string, false, null, undefined, and empty-array default values
 * from a ParticipantRow so serialized payload_json stays ~5x smaller (well below
 * Google Sheets' 50,000-character single-cell limit even for 80-100+ participants).
 */
export function compactParticipantRow(
  row: ParticipantRow
): Record<string, unknown> {
  const compact: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(row)) {
    if (key === "id" || key === "nama") {
      if (val !== undefined && val !== null) compact[key] = val;
      continue;
    }
    if (
      val === undefined ||
      val === null ||
      val === "" ||
      val === 0 ||
      val === false
    ) {
      continue;
    }
    if (Array.isArray(val) && val.length === 0) {
      continue;
    }
    if (typeof val === "object" && !Array.isArray(val)) {
      const hasMeaningfulSubVal = Object.values(
        val as Record<string, unknown>
      ).some(
        (sv) =>
          sv !== undefined &&
          sv !== null &&
          sv !== "" &&
          sv !== 0 &&
          sv !== false
      );
      if (!hasMeaningfulSubVal) continue;
    }
    compact[key] = val;
  }
  return compact;
}

/**
 * Create a compact snapshot ready for HTTP transfer and single-cell payload_json storage.
 */
export function compactSavedKegiatanSnapshot(
  snapshot: SavedKegiatan
): SavedKegiatan {
  return {
    ...snapshot,
    rows: Array.isArray(snapshot.rows)
      ? (snapshot.rows.map(compactParticipantRow) as unknown as ParticipantRow[])
      : [],
  };
}

/**
 * Restore all ParticipantRow defaults onto a compacted/partial row parsed from payload_json.
 */
export function hydrateParticipantRowDefaults(
  raw: Partial<ParticipantRow>,
  index: number,
  fallbackDate: string,
  cleanDateFn?: (val: unknown, fallback?: string) => string
): ParticipantRow {
  const resolveDate = (val: unknown, fb?: string) => {
    if (cleanDateFn) return cleanDateFn(val, fb);
    return typeof val === "string" && val.trim() ? val.trim() : fb || "";
  };

  return {
    ...raw,
    id: String(raw.id || index + 1),
    kodeNama: raw.kodeNama || "",
    nama: raw.nama || "",
    namaExternal: raw.namaExternal,
    nip: raw.nip || "",
    golongan: raw.golongan || "",
    jabatan: raw.jabatan || "",
    tujuanKota: raw.tujuanKota || "",
    tujuanProvinsi: raw.tujuanProvinsi || "JAWA BARAT",
    tanggalMulai: resolveDate(raw.tanggalMulai, fallbackDate),
    tanggalSelesai: resolveDate(raw.tanggalSelesai, fallbackDate),
    lamaHari: Number(raw.lamaHari ?? 0) || 1,
    nomorSt: raw.nomorSt || "",
    nomorSpd: raw.nomorSpd || "",
    hariUhBiasa: Number(raw.hariUhBiasa || 0),
    biayaUhBiasa: Number(raw.biayaUhBiasa || 0),
    hariUhBiasa60: Number(raw.hariUhBiasa60 || 0),
    biayaUhBiasa60: Number(raw.biayaUhBiasa60 || 0),
    hariUhBiasa40: Number(raw.hariUhBiasa40 || 0),
    biayaUhBiasa40: Number(raw.biayaUhBiasa40 || 0),
    hariUhHalfday: Number(raw.hariUhHalfday || 0),
    biayaUhHalfday: Number(raw.biayaUhHalfday || 0),
    hariUhFullboard: Number(raw.hariUhFullboard || 0),
    biayaUhFullboard: Number(raw.biayaUhFullboard || 0),
    hariUhDiklat: Number(raw.hariUhDiklat || 0),
    biayaUhDiklat: Number(raw.biayaUhDiklat || 0),
    tiket: Number(raw.tiket || 0),
    dukunganTransportasi: Number(raw.dukunganTransportasi || 0),
    transportasiDarat: Number(raw.transportasiDarat || 0),
    transportasiLokal: Number(raw.transportasiLokal || 0),
    transportJakartaPp: Number(raw.transportJakartaPp || 0),
    transportDaerahPp: Number(raw.transportDaerahPp || 0),
    hotel: Number(raw.hotel || 0),
    penginapan30: Number(raw.penginapan30 || 0),
    fulldayMeeting: Number(raw.fulldayMeeting || 0),
    fullboardMeeting: Number(raw.fullboardMeeting || 0),
    representatif: Number(raw.representatif || 0),
    belanjaBahan: Number(raw.belanjaBahan || 0),
    pengRill: Number(raw.pengRill || 0),
    riilItems: Array.isArray(raw.riilItems) ? raw.riilItems : [],
    totalJumlah: Number(raw.totalJumlah || 0),
    checkInHotel: raw.checkInHotel
      ? resolveDate(raw.checkInHotel, fallbackDate)
      : undefined,
    checkOutHotel: raw.checkOutHotel
      ? resolveDate(raw.checkOutHotel, fallbackDate)
      : undefined,
  };
}

/**
 * Remove leaked legacy `draft_perdin_*` keys from localStorage to reclaim browser quota.
 */
export function cleanupLegacyDraftPerdinKeys(): number {
  if (typeof window === "undefined") return 0;
  let removed = 0;
  try {
    const keysToDelete: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("draft_perdin_")) {
        keysToDelete.push(k);
      }
    }
    keysToDelete.forEach((k) => {
      localStorage.removeItem(k);
      removed++;
    });
  } catch {
    // ignore storage access errors
  }
  return removed;
}

/**
 * Safe wrapper for localStorage.setItem: automatically reclaims legacy `draft_perdin_*`
 * keys and retries once if browser storage quota is exceeded, never throwing uncaught errors.
 */
export function safeSetLocalStorage(
  key: string,
  value: string
): { ok: boolean; error?: string } {
  if (typeof window === "undefined") return { ok: true };
  try {
    localStorage.setItem(key, value);
    return { ok: true };
  } catch (firstErr: unknown) {
    cleanupLegacyDraftPerdinKeys();
    try {
      localStorage.setItem(key, value);
      return { ok: true };
    } catch (retryErr: unknown) {
      const msg =
        retryErr instanceof Error
          ? retryErr.message
          : firstErr instanceof Error
          ? firstErr.message
          : String(retryErr);
      console.error(`Gagal menulis localStorage (${key}):`, msg);
      return { ok: false, error: msg };
    }
  }
}

/**
 * Merge Cloud MASTER_PEGAWAI with any locally added employees not yet replicated on Cloud,
 * deduplicating by normalized NIP (when present) or lowercase full name.
 */
export function mergePegawaiListsPreservingLocal(
  cloudList: Pegawai[],
  localExtras: Pegawai[]
): Pegawai[] {
  const result: Pegawai[] = [];
  const seenKeys = new Set<string>();

  const getKey = (p: Pegawai) => {
    const cleanNip = (p.nip || "").replace(/[^0-9]/g, "");
    if (cleanNip.length >= 8) return `nip:${cleanNip}`;
    return `nama:${(p.nama || "").trim().toLowerCase()}`;
  };

  for (const p of cloudList) {
    if (!p.nama || !p.nama.trim()) continue;
    const key = getKey(p);
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      result.push(p);
    }
  }

  for (const p of localExtras) {
    if (!p.nama || !p.nama.trim()) continue;
    const key = getKey(p);
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      result.push(p);
    }
  }

  return result;
}
