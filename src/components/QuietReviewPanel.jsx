import React, { useState } from 'react';
import {
  Clock,
  Users,
  PackageX,
  CheckCircle2,
  Trash2,
  X,
  ArrowUpRight,
  Check
} from 'lucide-react';
import { formatINR } from '../utils/cryptoVault.js';

export default function QuietReviewPanel({
  quietReviewQueue = [],
  stockAlerts = [],
  isMasked = false,
  onResolveDuplicateCustomer,
  onResolveRatePendingItem,
  onApproveRushHourEntry,
  onConfirmRateUpdate,
  onDismissReviewItem,
  onResolveStockAlert,
  onClose
}) {
  const [pendingRateInputs, setPendingRateInputs] = useState({});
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
                Quiet-Hour Review Queue
              </h2>
              <p className="text-[11px] text-slate-400">
                Resolve Rush-Hour bypassed entries, `ratePending` new items &amp; duplicate names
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
          {/* 1. Pending Queue */}
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300 flex items-center gap-1.5 mb-3">
              <Users className="w-3.5 h-3.5" />
              <span>Pending Counter Items ({quietReviewQueue.length})</span>
            </h3>

            {quietReviewQueue.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-400 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>All rush-hour and rate-pending items are resolved!</span>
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
                            : item.type === 'rate_pending'
                            ? 'Priority 3 · Rate Pending'
                            : item.type === 'rush_hour_entry'
                            ? 'Rush-Hour Bypassed Entry'
                            : item.type === 'rate_memory_confirm'
                            ? 'Spoken Rate Change'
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

                    {/* Case 1: Priority 3 Rate Pending */}
                    {item.type === 'rate_pending' && (
                      <div className="space-y-2 pt-1">
                        <p className="text-[11px] text-slate-400">
                          Logged for <strong className="text-white">{item.customerName}</strong> with{' '}
                          <code className="text-amber-300">ratePending: true</code>. Enter unit rate to update ledger &amp; save to Weekly Item Price List:
                        </p>
                        {(item.pendingItems || []).map((pi) => {
                          const inputKey = `${item.id}_${pi.key}`;
                          const val = pendingRateInputs[inputKey] ?? '';
                          return (
                            <div
                              key={inputKey}
                              className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-900 border border-slate-800"
                            >
                              <div className="text-xs text-white">
                                <span className="font-semibold">{pi.name || pi.nameEn}</span> × {pi.qty}{' '}
                                {pi.unit}
                              </div>
                              <div className="flex items-center gap-2">
                                <input
                                  type="number"
                                  step="any"
                                  min="1"
                                  placeholder={`₹ / ${pi.unit}`}
                                  value={val}
                                  onChange={(e) =>
                                    setPendingRateInputs((prev) => ({
                                      ...prev,
                                      [inputKey]: e.target.value
                                    }))
                                  }
                                  className="w-24 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono text-emerald-300 focus:outline-none focus:border-emerald-500"
                                />
                                <button
                                  type="button"
                                  disabled={!Number(val)}
                                  onClick={() =>
                                    onResolveRatePendingItem(item, pi, Number(val))
                                  }
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-semibold text-xs cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Set Rate</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Case 2: Rush-Hour Fast-Tracked Entry */}
                    {item.type === 'rush_hour_entry' && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="text-xs text-slate-300">
                          Customer: <strong className="text-white">{item.customerName || 'Walk-in'}</strong> · Total:{' '}
                          <strong className="text-emerald-400 font-mono">
                            {formatINR(item.amount, isMasked)}
                          </strong>
                        </div>
                        <button
                          type="button"
                          onClick={() => onApproveRushHourEntry(item)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Post to Ledger</span>
                        </button>
                      </div>
                    )}

                    {/* Case 3: Duplicate Neighborhood Name */}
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

                    {/* Case 4: Rate Memory Confirm */}
                    {item.type === 'rate_memory_confirm' && item.ratePrompt && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="text-xs text-slate-300">
                          Save <span className="font-semibold text-white">{item.ratePrompt.itemName || item.ratePrompt.itemNameEn}</span> at{' '}
                          <span className="text-emerald-400 font-bold">₹{item.ratePrompt.suggestedUnitRate}/{item.ratePrompt.unit}</span>?
                        </div>
                        <button
                          type="button"
                          onClick={() => onConfirmRateUpdate(item)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs cursor-pointer"
                        >
                          Save Default Rate
                        </button>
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
        </div>
      </div>
    </div>
  );
}
