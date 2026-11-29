import React, { useState } from 'react';
import { X, Copy, Check, ExternalLink, Printer, FileText } from 'lucide-react';
import { generateEstimateSlip } from '../utils/slipGenerator.js';

export default function WhatsAppSlipModal({
  customer,
  shopProfile,
  entries = [],
  singleEntry = null,
  onClose
}) {
  const [copied, setCopied] = useState(false);

  if (!customer) return null;

  const slip = generateEstimateSlip({
    customer,
    shopProfile,
    entries,
    singleEntry
  });

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(slip.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = slip.text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-wa-darkHeader border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-bold text-white">WhatsApp Estimate Slip</h3>
              <p className="text-[11px] text-slate-400">
                {slip.slipNumber} · {customer.name}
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

        {/* Clean Customer-Facing Estimate Slip Preview */}
        <div className="p-5 overflow-y-auto flex-1 kanakku-chat-bg">
          <div className="bg-wa-darkBubbleOut/95 border border-emerald-500/30 rounded-2xl rounded-tr-none p-4 shadow-lg text-xs sm:text-sm text-emerald-50 whitespace-pre-wrap font-mono leading-relaxed">
            {slip.text}
          </div>
        </div>

        {/* Action Footer */}
        <div className="px-5 py-3.5 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copied Estimate!' : 'Copy Text'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print</span>
            </button>
          </div>

          <a
            href={slip.waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs shadow-lg shadow-emerald-500/20 transition"
          >
            <span>Send Estimate on WhatsApp</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
