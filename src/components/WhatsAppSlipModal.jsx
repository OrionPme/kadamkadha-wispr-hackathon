import React, { useState } from 'react';
import { X, Copy, Check, ExternalLink, Printer, FileText } from 'lucide-react';
import { generateWhatsAppSlip } from '../utils/taxEngine.js';

export default function WhatsAppSlipModal({ customer, shopProfile, entries, onClose }) {
  const [previewMode, setPreviewMode] = useState(shopProfile?.taxMode || 'small_shop');
  const [copied, setCopied] = useState(false);

  if (!customer) return null;

  const customerEntries = entries.filter((e) => e.customerId === customer.id);
  const slip = generateWhatsAppSlip({
    customer,
    shopProfile: { ...shopProfile, taxMode: previewMode },
    entries: customerEntries
  });

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(slip.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback textarea copy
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

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-wa-darkHeader border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-bold text-white">Legal WhatsApp Slip Generator</h3>
              <p className="text-[11px] text-slate-400">
                {customer.name} · {slip.slipTitle}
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

        {/* 3-Mode Tax Preview Switcher */}
        <div className="px-5 pt-3.5 pb-2 bg-slate-900/90 border-b border-slate-800/80">
          <div className="text-[11px] text-slate-400 mb-2">
            Preview format across 3 Indian GST modes (Shop active mode:{' '}
            <span className="text-emerald-400 font-semibold">{shopProfile?.taxMode}</span>):
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { id: 'small_shop', label: 'Small (<₹40L)' },
              { id: 'composition', label: 'Composition 1%' },
              { id: 'regular_gst', label: 'Regular GST' }
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setPreviewMode(m.id)}
                className={`py-1.5 px-2 rounded-lg text-xs font-medium border transition cursor-pointer ${
                  previewMode === m.id
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Formatted WhatsApp Slip Preview */}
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
              <span>{copied ? 'Copied Slip!' : 'Copy Text'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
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
            <span>Send via WhatsApp</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
