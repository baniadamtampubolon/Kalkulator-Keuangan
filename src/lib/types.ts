export interface Pegawai {
  kodeNama: string;
  no: string;
  nama: string;
  nip: string;
  jenisKelamin: string;
  pangkat: string;
  golongan: string;
  jabatan: string;
  kelasJabatan?: string;
  namaBank?: string;
  nomorRekening?: string;
}

export interface SbmRate {
  no: string;
  provinsi: string;
  uhBiasa: number;
  uhHalfday: number;
  uhFullboard: number;
  hotelEselon1: number;
  hotelEselon2: number;
  hotelEselon3Gol4: number;
  hotelEselon4Kebawah: number;
  taksiBandara?: number;
}

export interface NomorMemo {
  // Format baku 9 kolom Google Sheets MASTER_MEMO
  tahun_anggaran?: number | string;
  nomor_urut?: number | string;
  format_lengkap?: string;
  tanggal_memo?: string;
  perihal: string;
  id_kegiatan_ref?: string;
  status?: string;
  nominal?: number | string;
  MAK?: string;

  // Backward compatibility / convenience aliases
  no?: string;
  prefix?: string;
  nomor?: string;
  unit?: string;
  bulanRomawi?: string;
  tahun?: string;
  noMemo?: string;
  tanggal?: string;
  mak?: string;
}

export interface RiilItem {
  id: string;
  uraian: string;
  amount: number;
  keterangan?: string;
}

export interface TicketDetail {
  noTiket?: string;
  kodeBooking?: string;
  maskapai?: string;
  noPenerbangan?: string;
  asal?: string;
  tujuan?: string;
  tanggal?: string;
  harga?: number;
  moda?: string;
}

export interface HotelDetail {
  id?: string;
  namaHotel?: string;
  kotaHotel?: string;
  checkIn?: string;
  checkOut?: string;
  malam?: number;
  rate?: number;
  noBillFolio?: string;
  noKamar?: string;
}

export interface ParticipantRow {
  id: string;
  kodeNama: string;
  nama: string;
  nip: string;
  golongan: string;
  jabatan: string;
  tujuanKota: string;
  tujuanProvinsi: string;
  tanggalMulai: string;
  tanggalSelesai: string;
  lamaHari: number;
  nomorSt: string;
  isPejabat?: boolean;
  nomorSpd: string;
  lampiranKeterangan?: string;

  // Uang Harian Fields
  hariUhBiasa: number;
  biayaUhBiasa: number;
  hariUhBiasa60: number;
  biayaUhBiasa60: number;
  hariUhBiasa40?: number;
  biayaUhBiasa40?: number;
  hariUhHalfday: number;
  biayaUhHalfday: number;
  hariUhFullboard: number;
  biayaUhFullboard: number;
  hariUhDiklat?: number;
  biayaUhDiklat?: number;

  // Biaya Transpor & Akomodasi
  tiket: number;
  dukunganTransportasi: number;
  transportasiDarat: number;
  transportasiLokal: number;
  transportJakartaPp: number;
  transportDaerahPp: number;
  
  // Tiket Rincian SPJ Pergi & Pulang (Mendukung Multi-Leg Transit & Multi-Moda)
  tiketDetailPergi?: TicketDetail;
  tiketDetailPulang?: TicketDetail;
  tiketPergiList?: TicketDetail[];
  tiketPulangList?: TicketDetail[];
  boardingPass?: "ADA" | "TIDAK";

  // Hotel & Penginapan Rincian SPJ (Mendukung Multi-Hotel)
  hotel: number;
  penginapan30: number;
  usePenginapan30?: boolean;
  malamPenginapan30?: number;
  namaHotel?: string;
  kotaHotel?: string;
  checkInHotel?: string;
  checkOutHotel?: string;
  noBillFolio?: string;
  noKamar?: string;
  malamHotel?: number;
  rateHotel?: number;
  hotelList?: HotelDetail[];

  // Meeting
  fulldayMeeting: number;
  fullboardMeeting: number;
  paxMeeting?: number;
  rateMeeting?: number;

  // Lainnya & SPJ Eksternal
  representatif: number;
  belanjaBahan: number;
  namaExternal?: string;
  sewaKendaraan?: number;
  taksiBandara?: number;
  biayaReschedule?: number;
  kurs?: number;
  pengembalian?: number;
  
  // Pengeluaran Riil
  pengRill: number;
  riilItems: RiilItem[];

  // Honorarium Narasumber
  jamNarsum?: number;
  satuanNarsum?: number;
  pphNarsum?: number;
  honorariumNarsum?: number;

  // Total
  totalJumlah: number;
}

export type SpjDocType = "PERDIN" | "KONSUMSI" | "ATK" | "SEWA" | "DIKLAT" | "MEETING";

export type NarsumSubType = "NARSUM" | "SK_TIM";

export interface SkTimMemberRow {
  id: string;
  nama: string;
  jabatan: string;
  satuan: number; // Honorarium bruto per orang
  pphPercent: number; // Tarif PPh 21 (%), umum: 15, 5, 0
  pphAmount?: number; // Override manual PPh 21; jika undefined dihitung otomatis
}

export interface PengadaanItemRow {
  id: string;
  no: number;
  uraian: string;
  tanggal?: string; // Digunakan pada Paket Meeting (misal: "3 s/d 4 Desember 2026")
  jumlahHari?: number; // Digunakan pada Paket Meeting (misal: 1, 2)
  hargaSatuan: number;
  jumlah: number;
  satuan: string; // e.g., "Pak", "pax", "Rim", "Dus", "Lusin", "Pack", "Hari", "Kali"
  subTotal: number; // (jumlahHari || 1) * hargaSatuan * jumlah
  ppnJenis: "INCLUDE" | "NONE";
}

export interface PengadaanTaxConfig {
  ppnMode: "INCLUDE_11_111" | "MANUAL" | "NONE";
  ppnManualValue: number;
  pphType: "PPH22_1_5" | "PPH23_2" | "PPH23_4" | "NONE";
  penerimaNama: string;
  penerimaNip: string;
  penerimaJabatan?: string;
  isPenerimaCustom: boolean;
  rekeningTransfer?: string;
}

export interface HeaderData {
  spjType?: SpjDocType;
  narsumMode?: NarsumSubType;
  skTimMembers?: SkTimMemberRow[];
  pengadaanItems?: PengadaanItemRow[];
  pengadaanTax?: PengadaanTaxConfig;

  keteranganKegiatan: string;
  keteranganMemo: string;
  isMultiProvinsi?: boolean;
  provinsiTujuan: string;
  kotaTujuanList: string[]; // Dynamic 1 or more destination cities
  provinsiTujuan2?: string;
  kotaTujuanList2?: string[]; // Dynamic 1 or more destination cities (Provinsi ke-2)
  unitKerja: string;
  picInisiator: string;
  bendahara: string;
  petugasVerifikasi: string;
  nomorKomp: string;
  detailKomponen?: string;
  nomorMak: string;
  itemDetail: string;
  keteranganItemDetail?: string;
  alatAngkut: string;
  tanggalSpd: string;
  tanggalMemo: string;
  nomorMemo: string;
  reservedMemo?: string;
  nomorStMaster: string;
  nomorStStaff?: string;
  useDifferentStPejabat?: boolean;
  nomorStPejabat?: string;
  ppkNama: string;
  ppkNip: string;
  ppkJabatan: string;
  penanggungJawabNama?: string;
  penanggungJawabNip?: string;
  penanggungJawabJabatan?: string;

  // SPJ & Rekap Perdin Metadata
  idKegiatan?: string; // Format: KEG-YYMM-001-A / KEG-YYMM-001-NA (e.g. KEG-2609-001-A)
  kategoriSpj?: "A" | "NA" | "B"; // A: ASN, NA/B: Non-ASN
  noKegiatanUrut?: string; // e.g. "001", "002"
  noSpby?: string;
  jenisPengajuan?: "RENCANA" | "RAMPUNG" | "MERAMPUNGKAN";
  noSpm?: string;
  jenisPerdin?: "Perdin Jabodetabekdung" | "Perdin Luar Kota" | "Perdin Dalam Kota" | "Perdin Luar Negeri";
  berangkatDari?: string;
  enableLampiranSppd?: boolean;
  nominatifTemplate?: "standar" | "dalam_kota";
  printSplitPrefs?: Partial<
    Record<
      "nominatif" | "lampiranSppd" | "skTim" | "nominatifPengadaan" | "memoTransfer",
      { enabled: boolean; rowsPerPage: number }
    >
  >;
}

export interface SavedKegiatan {
  idKegiatan: string; // e.g. "KEG-2609-001-A"
  kategori: "A" | "NA" | "B"; // A: ASN, NA/B: Non-ASN
  namaKegiatan: string;
  tanggalSpd: string;
  kotaTujuan: string;
  provinsiTujuan: string;
  jumlahPeserta: number;
  grandTotal: number;
  header: HeaderData;
  rows: ParticipantRow[];
  activeCols?: Record<ActiveCostKey, boolean>;
  activeUh?: Record<ActiveUhKey, boolean>;
  createdAt?: string;
  updatedAt?: string;
}

export type ActiveCostKey =
  | "tiket"
  | "dukunganTransportasi"
  | "transportasiDarat"
  | "transportasiLokal"
  | "transportJakartaPp"
  | "transportDaerahPp"
  | "pengRill"
  | "hotel"
  | "penginapan30"
  | "fulldayMeeting"
  | "fullboardMeeting"
  | "representatif"
  | "belanjaBahan";

export type ActiveUhKey = "uhBiasa" | "uhBiasa60" | "uhBiasa40" | "uhHalfday" | "uhFullboard" | "uhDiklat";
