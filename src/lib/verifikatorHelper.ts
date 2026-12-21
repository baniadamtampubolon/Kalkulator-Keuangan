import type { Pegawai } from "./types";

export interface VerifikatorEntry {
  id: string;
  nama: string;
  nip: string;
  jabatan: string;
  value: string;
  label: string;
  isDefault?: boolean;
}

export const STORAGE_KEY_VERIFIKATOR = "perdin_curated_verifikator_list_v1";
export const VERIFIKATOR_UPDATED_EVENT = "perdin-verifikator-updated";

/**
 * Normalize an employee's display name + NIP string stored in header.petugasVerifikasi.
 */
export function formatVerifikatorValue(nama: string, nip?: string): string {
  const cleanNama = (nama || "").trim();
  const cleanNip = (nip || "").trim();
  if (!cleanNama) return "";
  if (!cleanNip || cleanNip === "-") return cleanNama;
  if (/^NIP/i.test(cleanNip)) return `${cleanNama}, ${cleanNip}`;
  return `${cleanNama}, NIP. ${cleanNip}`;
}

/**
 * Normalize key for deduplicating Pegawai / Verifikator entries reliably.
 */
export function normalizeVerifikatorKey(nama: string, nip?: string): string {
  const cleanNipDigits = (nip || "").replace(/[^0-9]/g, "");
  if (cleanNipDigits.length >= 8) {
    return `nip:${cleanNipDigits}`;
  }
  return `nama:${(nama || "").trim().toLowerCase()}`;
}

/**
 * Convert a Pegawai record into a VerifikatorEntry used by dropdowns and storage.
 */
export function pegawaiToVerifikatorEntry(
  pegawai: Pick<Pegawai, "nama" | "nip" | "jabatan">,
  isDefault = false
): VerifikatorEntry {
  const cleanNama = (pegawai.nama || "").trim();
  const cleanNip = (pegawai.nip || "").trim();
  const cleanJabatan = (pegawai.jabatan || "").trim();
  return {
    id: normalizeVerifikatorKey(cleanNama, cleanNip),
    nama: cleanNama,
    nip: cleanNip,
    jabatan: cleanJabatan,
    value: formatVerifikatorValue(cleanNama, cleanNip),
    label: cleanJabatan ? `${cleanNama} (${cleanJabatan})` : cleanNama,
    isDefault,
  };
}

/**
 * Build default curated verifiers (Noviarty Ningsi Sumirat & Taufik Prasetyo),
 * enriched with live MASTER_PEGAWAI records when available.
 */
export function getDefaultVerifikatorEntries(
  pegawaiList: Pegawai[] = []
): VerifikatorEntry[] {
  const foundNovi = pegawaiList.find(
    (p) =>
      p.kodeNama === "Novi" ||
      (p.nama &&
        (p.nama.toLowerCase().includes("noviart") ||
          p.nama.toLowerCase().includes("noviat")))
  );
  const foundTaufik = pegawaiList.find(
    (p) => p.kodeNama === "Taufik" || (p.nama && p.nama.toLowerCase().includes("taufik"))
  );

  const noviEntry = pegawaiToVerifikatorEntry(
    {
      nama: foundNovi?.nama || "Noviarty Ningsi Sumirat, S.E",
      nip: foundNovi?.nip || "19811112201001 2 001",
      jabatan: foundNovi?.jabatan || "Penyusun Bahan Kebijakan",
    },
    true
  );

  const taufikEntry = pegawaiToVerifikatorEntry(
    {
      nama: foundTaufik?.nama || "Taufik Prasetyo, SKom",
      nip: foundTaufik?.nip || "19900826202521 1 026",
      jabatan: foundTaufik?.jabatan || "Penata Layanan Operasional",
    },
    true
  );

  return [noviEntry, taufikEntry];
}

/**
 * Read persisted curated verifikator list from localStorage, or return null if not yet customized.
 */
export function readStoredVerifikatorEntries(): VerifikatorEntry[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_VERIFIKATOR);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed
      .filter((item) => item && typeof item.nama === "string" && item.nama.trim() !== "")
      .map((item) =>
        pegawaiToVerifikatorEntry(
          {
            nama: item.nama,
            nip: item.nip || "",
            jabatan: item.jabatan || "",
          },
          Boolean(item.isDefault)
        )
      );
  } catch {
    return null;
  }
}

/**
 * Save curated verifikator list to localStorage and notify active forms in the app.
 */
export function saveCuratedVerifikatorEntries(entries: VerifikatorEntry[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY_VERIFIKATOR, JSON.stringify(entries));
    window.dispatchEvent(new Event(VERIFIKATOR_UPDATED_EVENT));
  } catch (err) {
    console.error("Gagal menyimpan daftar petugas verifikasi:", err);
  }
}

/**
 * Return effective curated verifikator entries: persisted selection if initialized,
 * otherwise default verifiers enriched from pegawaiList.
 */
export function resolveCuratedVerifikatorEntries(
  pegawaiList: Pegawai[] = [],
  storedEntries?: VerifikatorEntry[] | null
): VerifikatorEntry[] {
  if (storedEntries !== undefined && storedEntries !== null) {
    return storedEntries;
  }
  return getDefaultVerifikatorEntries(pegawaiList);
}

/**
 * Add an employee from MASTER_PEGAWAI into the curated Petugas Verifikasi list (deduplicated).
 */
export function addPegawaiToVerifikatorEntries(
  pegawai: Pegawai,
  currentEntries: VerifikatorEntry[]
): VerifikatorEntry[] {
  const candidate = pegawaiToVerifikatorEntry(pegawai, false);
  if (!candidate.nama) return currentEntries;
  const exists = currentEntries.some((entry) => entry.id === candidate.id);
  if (exists) return currentEntries;
  return [...currentEntries, candidate];
}

/**
 * Remove a verifier by id or value from the curated list.
 */
export function removeVerifikatorFromEntries(
  idOrValue: string,
  currentEntries: VerifikatorEntry[]
): VerifikatorEntry[] {
  return currentEntries.filter(
    (entry) => entry.id !== idOrValue && entry.value !== idOrValue
  );
}

/**
 * Reset curated verifiers back to default (clear localStorage override).
 */
export function resetCuratedVerifikatorEntries(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_KEY_VERIFIKATOR);
    window.dispatchEvent(new Event(VERIFIKATOR_UPDATED_EVENT));
  } catch {
    // ignore
  }
}

/**
 * Parse Petugas Verifikasi string into display Nama and NIP for printable documents (e.g., Memorandum).
 * Handles multi-comma academic titles cleanly and avoids fabricating an NIP when absent.
 */
export function parseVerifikatorDisplay(verifikatorRaw?: string): {
  nama: string;
  nip: string;
} {
  const raw = (verifikatorRaw || "").trim();
  if (!raw) {
    return {
      nama: "Noviarty Ningsi Sumirat",
      nip: "NIP 19811112201001 2 001",
    };
  }

  const lower = raw.toLowerCase();
  if (lower.includes("taufik prasetyo") || lower === "taufik") {
    return {
      nama: "Taufik Prasetyo",
      nip: "NIP 19900826202521 1 026",
    };
  }
  if (lower.includes("noviart") || lower.includes("noviat") || lower === "novi") {
    return {
      nama: "Noviarty Ningsi Sumirat",
      nip: "NIP 19811112201001 2 001",
    };
  }

  const nipMatch = raw.search(/\bNIP\.?\s*/i);
  if (nipMatch >= 0) {
    const namaPart = raw.slice(0, nipMatch).replace(/,\s*$/, "").trim();
    const nipBody = raw.slice(nipMatch).replace(/^NIP\.?\s*/i, "").trim();
    return {
      nama: namaPart || raw,
      nip: nipBody ? `NIP ${nipBody}` : "",
    };
  }

  return {
    nama: raw,
    nip: "",
  };
}

/**
 * Match current header.petugasVerifikasi against curated dropdown option values
 * so saved activities remain selected even when NIP punctuation differs slightly.
 */
export function resolveSelectedVerifikatorValue(
  currentValue: string | undefined,
  options: VerifikatorEntry[]
): string {
  const raw = (currentValue || "").trim();
  if (!raw) return "";

  const exactMatch = options.find((opt) => opt.value === raw);
  if (exactMatch) return exactMatch.value;

  const lower = raw.toLowerCase();
  if (lower.includes("taufik prasetyo") || lower === "taufik") {
    const taufikOpt = options.find((opt) =>
      opt.nama.toLowerCase().includes("taufik prasetyo")
    );
    if (taufikOpt) return taufikOpt.value;
  }
  if (lower.includes("noviart") || lower.includes("noviat")) {
    const noviOpt = options.find(
      (opt) =>
        opt.nama.toLowerCase().includes("noviart") ||
        opt.nama.toLowerCase().includes("noviat")
    );
    if (noviOpt) return noviOpt.value;
  }

  const parsedCurrent = parseVerifikatorDisplay(raw);
  const nameKey = parsedCurrent.nama.toLowerCase();
  const byName = options.find(
    (opt) => parseVerifikatorDisplay(opt.value).nama.toLowerCase() === nameKey
  );
  if (byName) return byName.value;

  return raw;
}
