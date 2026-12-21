"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { Pegawai } from "@/lib/types";
import {
  VERIFIKATOR_UPDATED_EVENT,
  VerifikatorEntry,
  addPegawaiToVerifikatorEntries,
  normalizeVerifikatorKey,
  pegawaiToVerifikatorEntry,
  readStoredVerifikatorEntries,
  removeVerifikatorFromEntries,
  resetCuratedVerifikatorEntries,
  resolveCuratedVerifikatorEntries,
  resolveSelectedVerifikatorValue,
  saveCuratedVerifikatorEntries,
} from "@/lib/verifikatorHelper";

interface PetugasVerifikasiFieldProps {
  value: string;
  onChange: (nextValue: string) => void;
  pegawaiList: Pegawai[];
  selectClassName?: string;
  labelClassName?: string;
}

/**
 * Curated Petugas Verifikasi dropdown with modal to add/remove verifiers
 * directly from MASTER_PEGAWAI without cluttering the select list with every employee.
 */
export const PetugasVerifikasiField: React.FC<PetugasVerifikasiFieldProps> = ({
  value,
  onChange,
  pegawaiList,
  selectClassName = "input-human w-full h-10 px-3 font-medium cursor-pointer",
  labelClassName = "font-semibold text-slate-800 dark:text-slate-200",
}) => {
  const [storedVerifikators, setStoredVerifikators] = useState<
    VerifikatorEntry[] | null
  >(null);
  const [isManageOpen, setIsManageOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const refreshList = () => {
      setStoredVerifikators(readStoredVerifikatorEntries());
    };
    Promise.resolve().then(refreshList);
    window.addEventListener("storage", refreshList);
    window.addEventListener(VERIFIKATOR_UPDATED_EVENT, refreshList);
    return () => {
      window.removeEventListener("storage", refreshList);
      window.removeEventListener(VERIFIKATOR_UPDATED_EVENT, refreshList);
    };
  }, []);

  const verifikatorOptions = useMemo(
    () => resolveCuratedVerifikatorEntries(pegawaiList, storedVerifikators),
    [pegawaiList, storedVerifikators]
  );

  const selectedValue = useMemo(
    () => resolveSelectedVerifikatorValue(value, verifikatorOptions),
    [value, verifikatorOptions]
  );

  const hasExternalUnlistedValue =
    Boolean(selectedValue) &&
    !verifikatorOptions.some((opt) => opt.value === selectedValue);

  const curatedIdSet = useMemo(
    () => new Set(verifikatorOptions.map((opt) => opt.id)),
    [verifikatorOptions]
  );

  const availableCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pegawaiList.filter((peg) => {
      if (!peg.nama) return false;
      const candidateKey = normalizeVerifikatorKey(peg.nama, peg.nip);
      if (curatedIdSet.has(candidateKey)) return false;
      if (!q) return true;
      return (
        peg.nama.toLowerCase().includes(q) ||
        (peg.nip || "").toLowerCase().includes(q) ||
        (peg.jabatan || "").toLowerCase().includes(q)
      );
    });
  }, [pegawaiList, curatedIdSet, searchQuery]);

  const handleAddPegawai = (peg: Pegawai) => {
    const next = addPegawaiToVerifikatorEntries(peg, verifikatorOptions);
    saveCuratedVerifikatorEntries(next);
    setStoredVerifikators(next);
    const addedEntry = pegawaiToVerifikatorEntry(peg, false);
    if (addedEntry.value) {
      onChange(addedEntry.value);
    }
  };

  const handleRemoveEntry = (entry: VerifikatorEntry) => {
    if (verifikatorOptions.length <= 1) return;
    const next = removeVerifikatorFromEntries(entry.id, verifikatorOptions);
    saveCuratedVerifikatorEntries(next);
    setStoredVerifikators(next);
    if (selectedValue === entry.value && next.length > 0) {
      onChange(next[0].value);
    }
  };

  const handleResetDefault = () => {
    resetCuratedVerifikatorEntries();
    setStoredVerifikators(null);
  };

  return (
    <>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label className={labelClassName}>Petugas Verifikasi</label>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setIsManageOpen(true);
            }}
            className="text-[11px] font-semibold text-[#0071e3] dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
            title="Tambah atau kelola daftar khusus Petugas Verifikasi dari Daftar Pegawai"
          >
            <UserPlus className="w-3 h-3" />
            <span>Tambah / Kelola</span>
          </button>
        </div>

        <select
          value={selectedValue}
          onChange={(e) => onChange(e.target.value)}
          className={selectClassName}
        >
          <option value="">-- Pilih Petugas Verifikasi --</option>
          {verifikatorOptions.map((v) => (
            <option key={v.id || v.value} value={v.value}>
              {v.label}
            </option>
          ))}
          {hasExternalUnlistedValue && (
            <option value={selectedValue}>{selectedValue}</option>
          )}
        </select>
      </div>

      {isManageOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden text-xs">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-950/60">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200/80 dark:border-blue-800 text-[#0071e3] dark:text-blue-400 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                    Kelola Daftar Petugas Verifikasi
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    Tambahkan dari Daftar Pegawai agar pilihan dropdown tetap ringkas &amp; terjaga.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsManageOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* Active Curated List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Daftar Petugas Verifikasi Aktif ({verifikatorOptions.length})
                  </span>
                  {storedVerifikators !== null && (
                    <button
                      type="button"
                      onClick={handleResetDefault}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset Default</span>
                    </button>
                  )}
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
                  {verifikatorOptions.map((entry) => {
                    const isSelected = selectedValue === entry.value;
                    return (
                      <div
                        key={entry.id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {entry.nama}
                            </p>
                            {isSelected && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded-full bg-blue-100 dark:bg-blue-950/70 text-[#0071e3] dark:text-blue-300 border border-blue-200 dark:border-blue-800 shrink-0">
                                Dipilih
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {entry.nip ? `NIP. ${entry.nip.replace(/^NIP\.?\s*/i, "")}` : "Tanpa NIP"}
                            {entry.jabatan ? ` · ${entry.jabatan}` : ""}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {!isSelected && (
                            <button
                              type="button"
                              onClick={() => {
                                onChange(entry.value);
                                setIsManageOpen(false);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-blue-50 dark:hover:bg-blue-950/50 text-[#0071e3] dark:text-blue-400 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"
                            >
                              <Check className="w-3 h-3" />
                              <span>Pilih</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={verifikatorOptions.length <= 1}
                            onClick={() => handleRemoveEntry(entry)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                            title={
                              verifikatorOptions.length <= 1
                                ? "Minimal sisakan 1 petugas verifikasi"
                                : "Keluarkan dari daftar verifikator"
                            }
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Add from Daftar Pegawai */}
              <div className="space-y-2 pt-1">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                  Tambahkan dari Daftar Pegawai ({pegawaiList.length} Pegawai)
                </label>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama, NIP, atau jabatan pegawai..."
                    className="input-default w-full h-9 pl-8 pr-3 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40">
                  {availableCandidates.length === 0 ? (
                    <div className="px-4 py-6 text-center text-[11px] text-slate-400 dark:text-slate-500">
                      {searchQuery.trim()
                        ? "Tidak ada pegawai yang cocok dengan pencarian."
                        : "Seluruh pegawai pada daftar sudah masuk sebagai petugas verifikasi."}
                    </div>
                  ) : (
                    availableCandidates.map((peg, idx) => (
                      <div
                        key={`cand-${peg.nip || peg.kodeNama || peg.nama}-${idx}`}
                        className="px-3.5 py-2 flex items-center justify-between gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                            {peg.nama}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {peg.nip ? `NIP. ${peg.nip}` : "Non-PNS / Tanpa NIP"}
                            {peg.jabatan ? ` · ${peg.jabatan}` : ""}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleAddPegawai(peg)}
                          className="btn-tactile px-2.5 py-1.5 rounded-lg bg-[#0071e3] hover:bg-[#0077ed] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <UserPlus className="w-3 h-3" />
                          <span>Jadikan Verifikator</span>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3 bg-slate-50/70 dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setIsManageOpen(false)}
                className="btn-tactile px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
