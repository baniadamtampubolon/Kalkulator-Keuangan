import type { ActiveCostKey, HeaderData, ParticipantRow, RiilItem } from "./types";

function toTitleCase(text: string): string {
  return text
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/**
 * Normalisasi nama kota/kabupaten agar ringkas saat ditampilkan sebagai rute perjalanan
 * (mis. "Kota Bogor" -> "Bogor", "Kab. Deli Serdang" -> "Deli Serdang", "DKI JAKARTA" -> "Jakarta").
 */
export function cleanPlaceLabel(raw?: string, fallback = "Daerah Tujuan"): string {
  const input = String(raw || "").trim();
  if (!input) return fallback;

  const segments = input
    .split(/\s*[,&]\s*/)
    .map((seg) => {
      let s = seg.replace(/\s*\([^)]*\)\s*/g, " ").trim();
      s = s.replace(/^(Kota\s+Adm\.\s+|Kota\s+|Kabupaten\s+|Kab\.\s+)/i, "").trim();
      if (!s) return "";

      const upper = s.toUpperCase();
      if (upper === "DKI JAKARTA" || upper === "JAKARTA") return "Jakarta";
      if (upper === "DI YOGYAKARTA" || upper === "D.I. YOGYAKARTA") return "Yogyakarta";
      if (s === upper && /[A-Z]/.test(s)) return toTitleCase(s);
      return s;
    })
    .filter(Boolean);

  if (segments.length === 0) return fallback;
  return segments.join(", ");
}

/**
 * Tentukan simpul transportasi utama berdasarkan moda yang dipilih (Bandara / Stasiun / Pelabuhan).
 */
export function detectTransitHub(row: ParticipantRow, header: HeaderData): string {
  const rawModa = [
    header.alatAngkut,
    row.tiketDetailPergi?.moda,
    row.tiketPergiList?.[0]?.moda,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  const hasAir = rawModa.includes("pesawat") || rawModa.includes("udara");
  if (!hasAir && (rawModa.includes("kereta") || /\bka\b/.test(rawModa))) {
    return "Stasiun";
  }
  if (!hasAir && (rawModa.includes("laut") || rawModa.includes("kapal"))) {
    return "Pelabuhan";
  }
  return "Bandara";
}

function splitTwoLegs(
  leftLabel: string,
  rightLabel: string,
  total: number
): [RiilItem, RiilItem] {
  const safeTotal = Math.max(0, Math.round(Number(total) || 0));
  const outbound = Math.floor(safeTotal / 2);
  const inbound = safeTotal - outbound;

  const sameEndpoint = leftLabel.trim().toLowerCase() === rightLabel.trim().toLowerCase();
  const outboundLabel = sameEndpoint
    ? `Transportasi Darat ${leftLabel} (Berangkat)`
    : `${leftLabel} - ${rightLabel}`;
  const inboundLabel = sameEndpoint
    ? `Transportasi Darat ${leftLabel} (Pulang)`
    : `${rightLabel} - ${leftLabel}`;

  return [
    { id: "", uraian: outboundLabel, amount: outbound },
    { id: "", uraian: inboundLabel, amount: inbound },
  ];
}

/**
 * Susun rincian baris Daftar Pengeluaran Riil tanpa menggabungkan ke label "PP" —
 * setiap rute pergi dan pulang ditulis satu per satu (mis. "Jakarta - Bandara", "Bandara - Jakarta",
 * atau "Jakarta - Bogor", "Bogor - Jakarta").
 */
export function buildRiilItemsForRow(
  activeRow: ParticipantRow,
  header: HeaderData,
  activeCols: Record<ActiveCostKey, boolean>
): RiilItem[] {
  const items: RiilItem[] = [];
  let itemCounter = 1;

  const pushItem = (uraian: string, amount: number) => {
    items.push({
      id: String(itemCounter++),
      uraian,
      amount,
    });
  };

  const pushRoundTrip = (left: string, right: string, total: number) => {
    const [leg1, leg2] = splitTwoLegs(left, right, total);
    pushItem(leg1.uraian, leg1.amount);
    pushItem(leg2.uraian, leg2.amount);
  };

  const asalLabel = cleanPlaceLabel(header.berangkatDari || "Jakarta", "Jakarta");
  const rawTujuan =
    activeRow.tujuanKota ||
    (header.kotaTujuanList || []).filter(Boolean).join(", ") ||
    activeRow.tujuanProvinsi ||
    header.provinsiTujuan ||
    "";
  const tujuanLabel = cleanPlaceLabel(rawTujuan, "Daerah Tujuan");
  const hubLabel = detectTransitHub(activeRow, header);

  const modaStr = (header.alatAngkut || "").toLowerCase();
  const hasAirRailSea =
    modaStr.includes("pesawat") ||
    modaStr.includes("udara") ||
    modaStr.includes("kereta") ||
    modaStr.includes("laut") ||
    modaStr.includes("kapal");
  const hasDarat =
    modaStr.includes("darat") || modaStr.includes("mobil") || modaStr.includes("bus");
  const isAirRailSeaPrimary =
    (hasAirRailSea && !hasDarat) ||
    (Boolean(activeCols.tiket) && (activeRow.tiket || 0) > 0 && !hasDarat);

  // 1. Transportasi Jakarta (dipecah: Asal - Hub & Hub - Asal)
  if (activeCols.transportJakartaPp && (activeRow.transportJakartaPp || 0) > 0) {
    pushRoundTrip(asalLabel, hubLabel, activeRow.transportJakartaPp);
  }

  // 2. Transportasi Daerah Tujuan (dipecah: Hub - Tujuan & Tujuan - Hub)
  if (activeCols.transportDaerahPp && (activeRow.transportDaerahPp || 0) > 0) {
    pushRoundTrip(hubLabel, tujuanLabel, activeRow.transportDaerahPp);
  }

  // 3. Transportasi Darat (dipecah satu-satu pergi & pulang)
  if (activeCols.transportasiDarat && (activeRow.transportasiDarat || 0) > 0) {
    if (!activeCols.transportJakartaPp && isAirRailSeaPrimary) {
      pushRoundTrip(asalLabel, hubLabel, activeRow.transportasiDarat);
    } else {
      pushRoundTrip(asalLabel, tujuanLabel, activeRow.transportasiDarat);
    }
  }

  // 4. Transportasi Lokal di Daerah Tujuan
  if (activeCols.transportasiLokal && (activeRow.transportasiLokal || 0) > 0) {
    if (!activeCols.transportDaerahPp && isAirRailSeaPrimary) {
      pushRoundTrip(hubLabel, tujuanLabel, activeRow.transportasiLokal);
    } else {
      pushItem(
        tujuanLabel === "Daerah Tujuan"
          ? "Transportasi Lokal Daerah Tujuan"
          : `Transportasi Lokal (${tujuanLabel})`,
        activeRow.transportasiLokal
      );
    }
  }

  // 5. Pengeluaran Riil tambahan (dari Modal Riil)
  if (activeCols.pengRill && (activeRow.pengRill || 0) > 0) {
    if (Array.isArray(activeRow.riilItems) && activeRow.riilItems.length > 0) {
      activeRow.riilItems.forEach((rit) => {
        if (Number(rit.amount) > 0) {
          pushItem(rit.uraian || "Pengeluaran Riil Lainnya", Number(rit.amount));
        }
      });
    } else {
      pushItem("Pengeluaran Riil Lainnya", activeRow.pengRill);
    }
  }

  // Fallback jika tidak ada komponen riil yang aktif
  if (items.length === 0) {
    pushItem(`${asalLabel} - ${tujuanLabel}`, activeRow.transportasiDarat || 0);
  }

  return items;
}

/**
 * Template default item untuk Modal Pengeluaran Riil manual (tanpa label PP).
 */
export function buildDefaultModalRiilItems(
  row: ParticipantRow,
  berangkatDari = "Jakarta"
): RiilItem[] {
  const asal = cleanPlaceLabel(berangkatDari, "Jakarta");
  const tujuan = cleanPlaceLabel(row.tujuanKota || row.tujuanProvinsi || "", "Daerah Tujuan");
  return [
    { id: "1", uraian: `${asal} - ${tujuan}`, amount: 150000 },
    { id: "2", uraian: `${tujuan} - ${asal}`, amount: 150000 },
  ];
}
