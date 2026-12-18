import type { HeaderData, ParticipantRow } from "./types";

export type NominatifTemplateMode = "standar" | "dalam_kota";

export interface DalamKotaRowAmounts {
  uangHarian: number;
  transport: number;
  total: number;
}

export interface DalamKotaSummaryTotals {
  totalUangHarian: number;
  totalTransport: number;
  grandTotal: number;
}

/**
 * Resolve active Nominatif template: explicit user override wins; otherwise
 * auto-selects "dalam_kota" when Jenis Perdin is "Perdin Dalam Kota" or MAK is "524113".
 */
export function resolveNominatifTemplate(
  header: Pick<HeaderData, "nominatifTemplate" | "jenisPerdin" | "nomorMak">,
  localOverride?: NominatifTemplateMode
): NominatifTemplateMode {
  if (localOverride) return localOverride;
  if (
    header.nominatifTemplate === "dalam_kota" ||
    header.nominatifTemplate === "standar"
  ) {
    return header.nominatifTemplate;
  }
  if (
    header.jenisPerdin === "Perdin Dalam Kota" ||
    (header.nomorMak || "").trim() === "524113"
  ) {
    return "dalam_kota";
  }
  return "standar";
}

/**
 * Aggregate Uang Harian and Transport cost components for one Perdin Dalam Kota row.
 */
export function computeDalamKotaRowAmounts(
  row: ParticipantRow
): DalamKotaRowAmounts {
  const uangHarian =
    (row.biayaUhBiasa || 0) +
    (row.biayaUhBiasa60 || 0) +
    (row.biayaUhBiasa40 || 0) +
    (row.biayaUhHalfday || 0) +
    (row.biayaUhFullboard || 0) +
    (row.biayaUhDiklat || 0);

  const transport =
    (row.transportasiDarat || 0) +
    (row.dukunganTransportasi || 0) +
    (row.transportasiLokal || 0) +
    (row.transportJakartaPp || 0) +
    (row.transportDaerahPp || 0) +
    (row.tiket || 0);

  return {
    uangHarian,
    transport,
    total: uangHarian + transport,
  };
}

/**
 * Compute column totals and combined grand total across all participants.
 */
export function summarizeDalamKotaRows(
  rows: ParticipantRow[]
): DalamKotaSummaryTotals {
  return rows.reduce<DalamKotaSummaryTotals>(
    (acc, row) => {
      const amounts = computeDalamKotaRowAmounts(row);
      acc.totalUangHarian += amounts.uangHarian;
      acc.totalTransport += amounts.transport;
      acc.grandTotal += amounts.total;
      return acc;
    },
    { totalUangHarian: 0, totalTransport: 0, grandTotal: 0 }
  );
}

/**
 * Format integer Rupiah amount without space after "Rp" (e.g., Rp0, Rp170.000).
 */
export function formatDalamKotaRupiah(amount: number): string {
  return `Rp${Math.round(amount || 0).toLocaleString("id-ID")}`;
}

/**
 * Format Golongan for Dalam Kota template, leaving dash placeholder blank.
 */
export function formatDalamKotaGolongan(golongan?: string): string {
  const trimmed = (golongan || "").trim();
  return trimmed && trimmed !== "-" ? trimmed : "";
}
