import React from 'react';
import {
  Clock,
  Users,
  Tag,
  PackageX,
  CheckCircle2,
  Trash2,
  X,
  ArrowUpRight
} from 'lucide-react';
import { formatINR } from '../utils/cryptoVault.js';

export default function QuietReviewPanel({
  quietReviewQueue = [],
  stockAlerts = [],
  itemRateMemory = {},
  isMasked = false,
  onResolveDuplicateCustomer,
  onConfirmRateUpdate,
  onDismissReviewItem,
  onResolveStockAlert,
  onClose
}) {
  const unresolvedStock = stockAlerts.filter((s) => !s.resolved);

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex justify-end">
      <div className="w-full max-w-xl bg-slate-900 border-l border-slate-800 h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 bg-wa-darkHeader border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="text-sm font-bold text-white">
                Quiet-Hour Review Queue &amp; Kirana Rate Memory
              </h2>
              <p className="text-[11px] text-slate-400">
                Zero rush-hour interruptions — resolve duplicate names, rate updates &amp; stock alerts calmly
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

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* 1. Ambiguous / Rate Confirm Queue */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                <span>Pending Rush-Hour Disambiguations ({quietReviewQueue.length})</span>
              </h3>
            </div>

            {quietReviewQueue.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-400 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>All rush-hour voice entries are resolved!</span>
              </div>
            ) : (
              <div className="space-y-3">
                {quietReviewQueue.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl bg-slate-950 border border-amber-500/30 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 mb-1">
                          {item.type === 'duplicate_neighborhood_name'
                            ? 'Duplicate Neighborhood Name'
                            : item.type === 'rate_memory_confirm'
                            ? 'Implied Shelf Rate Change'
                            : 'Needs Clarification'}
                        </span>
                        <p className="text-xs text-slate-200 font-medium">
                          “{item.rawTranscript}”
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDismissReviewItem(item.id)}
                        title="Dismiss"
                        className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {item.type === 'duplicate_neighborhood_name' && (
                      <div className="space-y-2">
                        <p className="text-[11px] text-slate-400">
                          Multiple customers match <span className="text-white font-semibold">“{item.spokenRootName || 'spoken name'}”</span> for{' '}
                          <span className="text-emerald-300 font-semibold">{formatINR(item.amount, isMasked)}</span>. Tap to assign:
                        </p>
                        <div className="grid sm:grid-cols-2 gap-2">
                          {(item.candidates || []).map((cand) => (
                            <button
                              key={cand.id}
                              type="button"
                              onClick={() => onResolveDuplicateCustomer(item, cand.id)}
                              className="p-2.5 rounded-xl bg-slate-900 hover:bg-emerald-500/15 border border-slate-700 hover:border-emerald-500/50 text-left transition cursor-pointer"
                            >
                              <div className="text-xs font-semibold text-white flex items-center justify-between">
                                <span>{cand.name}</span>
                                <ArrowUpRight className="w-3.5 h-3.5 text-emerald-400" />
                              </div>
                              {cand.neighborhood && (
                                <div className="text-[11px] text-slate-400 mt-0.5">{cand.neighborhood}</div>
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {item.type === 'rate_memory_confirm' && item.ratePrompt && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="text-xs text-slate-300">
                          Update <span className="font-semibold text-white">{item.ratePrompt.itemNameEn}</span> default rate from{' '}
                          <span className="line-through text-slate-500">₹{item.ratePrompt.previousRate}/{item.ratePrompt.unit}</span> to{' '}
                          <span className="text-emerald-400 font-bold">₹{item.ratePrompt.suggestedUnitRate}/{item.ratePrompt.unit}</span>?
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onConfirmRateUpdate(item)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs cursor-pointer"
                          >
                            Lock ₹{item.ratePrompt.suggestedUnitRate}/{item.ratePrompt.unit}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDismissReviewItem(item.id)}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs cursor-pointer"
                          >
                            One-Time Only
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 2. Low-Stock Voice Alerts */}
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-rose-300 flex items-center gap-1.5 mb-3">
              <PackageX className="w-3.5 h-3.5" />
              <span>Voice Stock-Out Alerts ({unresolvedStock.length})</span>
            </h3>

            {unresolvedStock.length === 0 ? (
              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-400">
                No active stock-out alerts. Say <span className="text-slate-200 font-mono">“Velichenna stock theernnu”</span> anytime to log one.
              </div>
            ) : (
              <div className="space-y-2">
                {unresolvedStock.map((stk) => (
                  <div
                    key={stk.id}
                    className="p-3.5 rounded-xl bg-slate-950 border border-rose-500/30 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-semibold text-white">
                        {stk.itemNameEn} <span className="text-slate-400 font-normal">({stk.itemNameMl})</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Spoken: “{stk.rawTranscript}”
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onResolveStockAlert(stk.id)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-medium cursor-pointer"
                    >
                      Mark Restocked
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 3. Kirana Shelf Rate Memory Table */}
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5 mb-3">
              <Tag className="w-3.5 h-3.5" />
              <span>Remembered Shelf Rates ({Object.keys(itemRateMemory).length} Staples)</span>
            </h3>
            <div className="rounded-xl border border-slate-800 overflow-hidden bg-slate-950">
              <div className="grid grid-cols-3 px-3.5 py-2 bg-slate-900 text-[11px] font-semibold text-slate-400 border-b border-slate-800">
                <span>Item Key</span>
                <span>Unit</span>
                <span className="text-right">Locked Rate</span>
              </div>
              <div className="divide-y divide-slate-800/70 max-h-56 overflow-y-auto">
                {Object.entries(itemRateMemory).map(([key, info]) => (
                  <div key={key} className="grid grid-cols-3 px-3.5 py-2 text-xs text-slate-300">
                    <span className="font-medium capitalize text-white">{key.replace('_', ' ')}</span>
                    <span className="text-slate-400">per {info.unit}</span>
                    <span className="text-right font-mono text-emerald-400">₹{info.rate}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
