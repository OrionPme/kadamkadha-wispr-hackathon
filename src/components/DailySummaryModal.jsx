import React, { useState } from 'react';
import {
  X,
  Download,
  Calculator,
  ShieldCheck,
  Wallet,
  CreditCard,
  TrendingUp,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { computeDailySummary, exportCAReadyCSV, validateGSTIN } from '../utils/taxEngine.js';
import { formatINR } from '../utils/cryptoVault.js';

export default function DailySummaryModal({
  entries = [],
  customers = [],
  shopProfile = {},
  vaultMeta = null,
  isMasked = false,
  onUpdateTaxSettings,
  onClose
}) {
  const [editMode, setEditMode] = useState(shopProfile?.taxMode || 'small_shop');
  const [editGstin, setEditGstin] = useState(shopProfile?.gstin || '');
  const [gstError, setGstError] = useState('');
  const [savedToast, setSavedToast] = useState(false);

  const summary = computeDailySummary(entries, customers, {
    ...shopProfile,
    taxMode: editMode,
    gstin: editGstin
  });

  const handleSaveTaxMode = (e) => {
    e.preventDefault();
    if (editMode === 'regular_gst') {
      const check = validateGSTIN(editGstin);
      if (!check.valid) {
        setGstError(check.error);
        return;
      }
    } else if (editGstin.trim()) {
      const check = validateGSTIN(editGstin);
      if (!check.valid) {
        setGstError(check.error);
        return;
      }
    }
    setGstError('');
    onUpdateTaxSettings({
      taxMode: editMode,
      gstin: editGstin.trim().toUpperCase()
    });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2200);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-wa-darkHeader border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Calculator className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white">
                End-of-Day Kanakku Closing, 2026 GST &amp; CA CSV Export
              </h2>
              <p className="text-[11px] text-slate-400">
                {shopProfile?.shopName} · {entries.length} ledger vouchers recorded
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {/* KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                <span>Gross Counter Sales</span>
              </div>
              <div className="text-lg font-bold text-white mt-1">
                {formatINR(summary.grossSales, isMasked)}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-cyan-400" />
                <span>UPI + Cash Collected</span>
              </div>
              <div className="text-lg font-bold text-emerald-400 mt-1">
                {formatINR(summary.totalCollected, isMasked)}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                UPI {formatINR(summary.upiCollected, isMasked)} · Cash {formatINR(summary.netCounterCash, isMasked)}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-amber-400" />
                <span>New Credit Today</span>
              </div>
              <div className="text-lg font-bold text-amber-300 mt-1">
                {formatINR(summary.newKadamExtended, isMasked)}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
              <div className="text-[11px] text-slate-400">Total Credit Book</div>
              <div className="text-lg font-bold text-rose-400 mt-1">
                {formatINR(summary.totalOutstandingBook, isMasked)}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                Across {customers.filter((c) => c.balance > 0).length} active accounts
              </div>
            </div>
          </div>

          {/* Live 3-Mode Tax Switcher & GSTIN Configuration */}
          <form onSubmit={handleSaveTaxMode} className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">
                Active Indian Tax Compliance Mode (2026 Slabs)
              </span>
              {savedToast && (
                <span className="inline-flex items-center gap-1 text-xs text-emerald-400 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Saved &amp; re-encrypted in vault
                </span>
              )}
            </div>

            <div className="grid sm:grid-cols-3 gap-2">
              {[
                { id: 'small_shop', title: 'Small Shop (< ₹40L)', sub: '₹0 GST · Estimate Slip' },
                { id: 'composition', title: 'Composition (Sec 10)', sub: '1% Flat · Bill of Supply' },
                { id: 'regular_gst', title: 'Regular GSTIN', sub: '0% / 5% / 18% / 40% CGST+SGST' }
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setEditMode(m.id);
                    setGstError('');
                  }}
                  className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                    editMode === m.id
                      ? 'bg-emerald-500/15 border-emerald-500 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="text-xs font-semibold">{m.title}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{m.sub}</div>
                </button>
              ))}
            </div>

            {(editMode === 'regular_gst' || editMode === 'composition') && (
              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <input
                  type="text"
                  maxLength={15}
                  value={editGstin}
                  onChange={(e) => setEditGstin(e.target.value.toUpperCase())}
                  placeholder="15-digit GSTIN (e.g. 32ABCDE1234F1Z5)"
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 font-mono text-xs uppercase text-white focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs cursor-pointer"
                >
                  Apply Tax Mode
                </button>
              </div>
            )}

            {editMode === 'small_shop' && editMode !== shopProfile?.taxMode && (
              <div className="pt-1 flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs cursor-pointer"
                >
                  Apply Small Shop Mode
                </button>
              </div>
            )}

            {gstError && (
              <div className="text-xs text-rose-400 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{gstError}</span>
              </div>
            )}
          </form>

          {/* Slab-wise Tax Breakdown */}
          {editMode === 'regular_gst' && (
            <div className="rounded-xl border border-slate-800 overflow-hidden bg-slate-950">
              <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs font-semibold text-slate-200">
                <span>2026 Intrastate GST Slab Register (50% CGST + 50% Kerala SGST)</span>
                <span className="text-emerald-400 font-mono">
                  Total GST: {formatINR(summary.totalGst, isMasked)}
                </span>
              </div>
              <div className="grid grid-cols-5 px-4 py-2 text-[11px] font-semibold text-slate-400 border-b border-slate-800/80">
                <span>GST Slab</span>
                <span className="text-right">Gross MRP</span>
                <span className="text-right">Taxable</span>
                <span className="text-right">CGST</span>
                <span className="text-right">SGST</span>
              </div>
              {[0, 5, 18, 40].map((slabKey) => {
                const row = summary.slabs[slabKey] || { gross: 0, taxable: 0, cgst: 0, sgst: 0 };
                return (
                  <div
                    key={slabKey}
                    className="grid grid-cols-5 px-4 py-2.5 text-xs border-b border-slate-800/50 last:border-b-0"
                  >
                    <span className="font-semibold text-white">{slabKey}% Slab</span>
                    <span className="text-right font-mono text-slate-300">{formatINR(row.gross, isMasked)}</span>
                    <span className="text-right font-mono text-slate-300">{formatINR(row.taxable, isMasked)}</span>
                    <span className="text-right font-mono text-emerald-300">{formatINR(row.cgst, isMasked)}</span>
                    <span className="text-right font-mono text-emerald-300">{formatINR(row.sgst, isMasked)}</span>
                  </div>
                );
              })}
            </div>
          )}

          {editMode === 'composition' && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-amber-300">
                  Sec 10 Composition Dealer Liability (1% Flat Turnover)
                </div>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  ₹0 tax collected on customer Bills of Supply; 1% internal liability tracked for quarterly CMP-08.
                </p>
              </div>
              <div className="text-lg font-bold font-mono text-amber-300">
                {formatINR(summary.compositionLiability, isMasked)}
              </div>
            </div>
          )}

          {/* Encrypted Vault Metadata Proof */}
          {vaultMeta && (
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>
                  Vault: <strong className="text-slate-200">{vaultMeta.cipher}</strong> · {vaultMeta.kdf}
                </span>
              </div>
              <span className="font-mono text-[11px] text-slate-500">
                Ciphertext: {vaultMeta.ciphertextPreview}
              </span>
            </div>
          )}
        </div>

        {/* Footer with CA CSV Export */}
        <div className="px-6 py-4 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-400">
            UTF-8 BOM CSV with Malayalam script support, HSN codes &amp; CGST/SGST columns for TallyPrime / Excel.
          </p>
          <button
            type="button"
            onClick={() =>
              exportCAReadyCSV(entries, customers, {
                ...shopProfile,
                taxMode: editMode,
                gstin: editGstin
              })
            }
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs sm:text-sm shadow-lg shadow-emerald-500/20 transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download CA-Ready CSV</span>
          </button>
        </div>
      </div>
    </div>
  );
}
