import React, { useState, useRef, useEffect } from 'react';
import {
  Mic,
  MicOff,
  Send,
  Sparkles,
  AlertTriangle,
  Volume2,
  CheckCircle2
} from 'lucide-react';
import { parseKiranaUtterance } from '../utils/parserEngine.js';
import { formatINR } from '../utils/cryptoVault.js';

const SAMPLE_UTTERANCES = [
  {
    label: 'Tier 1: Spoken Rate (56 vecham)',
    text: 'Fathima Teacher 2 kilo ari 56 vecham'
  },
  {
    label: 'Tier 2: Saved List Rate',
    text: 'Chechikku ara kilo velichenna kadam'
  },
  {
    label: 'Tier 3: New Item (ratePending)',
    text: 'Babu Chettan 2 packet maggi kadam'
  },
  {
    label: 'Split UPI + Credit',
    text: 'Fathima Teacher 500-il 200 GPay thannu, baki kadam'
  },
  {
    label: 'Self-Correction (alla)',
    text: 'Ramesh Master 600 alla 491 roopa kadam ezhuthu'
  },
  {
    label: 'Stock-Out Alert',
    text: 'Velichenna stock theernnu'
  }
];

export default function VoiceDictationBar({
  customers = [],
  itemPrices = [],
  itemRateMemory = {},
  activeCustomer = null,
  lastActiveCustomer = null,
  localePref = 'Manglish',
  isMasked = false,
  onSubmitUtterance
}) {
  const [inputText, setInputText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [speechLang, setSpeechLang] = useState('ml-IN');
  const [showSamples, setShowSamples] = useState(true);
  const inputRef = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const livePreview = inputText.trim()
    ? parseKiranaUtterance(inputText, {
        customers,
        itemPrices,
        itemRateMemory,
        context: { activeCustomer, lastActiveCustomer },
        localePref
      })
    : null;

  const toggleWebSpeech = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      inputRef.current?.focus();
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = speechLang;
      rec.interimResults = true;
      rec.continuous = false;

      rec.onstart = () => setIsListening(true);
      rec.onresult = (event) => {
        const transcript = Array.from(event.results)
          .map((r) => r[0].transcript)
          .join(' ');
        setInputText(transcript);
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);

      recognitionRef.current = rec;
      rec.start();
    } catch {
      setIsListening(false);
    }
  };

  const handleSend = (e) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    onSubmitUtterance(inputText.trim());
    setInputText('');
    inputRef.current?.focus();
  };

  const intentBadgeColor = (intent) => {
    if (intent === 'payment_received') return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
    if (intent === 'split_payment') return 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40';
    if (intent === 'stock_out') return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
    if (intent === 'change_returned') return 'bg-purple-500/20 text-purple-300 border-purple-500/40';
    return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
  };

  const formatIntentLabel = (intent) => {
    if (intent === 'kadam_given') return 'CREDIT SALE';
    if (intent === 'payment_received') return 'PAYMENT RECEIVED';
    if (intent === 'split_payment') return 'SPLIT PAYMENT';
    if (intent === 'stock_out') return 'STOCK OUT';
    if (intent === 'change_returned') return 'CHANGE RETURNED';
    return 'CREDIT SALE';
  };

  return (
    <div className="bg-wa-darkHeader border-t border-slate-800 px-3 sm:px-4 py-3 space-y-2.5">
      {/* Live Deterministic Three-Tier Parse Preview */}
      {livePreview && (
        <div className="p-3 rounded-xl bg-slate-950/95 border border-slate-700/80 text-xs space-y-1.5 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold uppercase ${intentBadgeColor(
                  livePreview.intent
                )}`}
              >
                {formatIntentLabel(livePreview.intent)}
              </span>

              {livePreview.customer && (
                <span className="text-white font-semibold">
                  → {livePreview.customer.name}
                  {livePreview.pronounUsed && (
                    <span className="text-emerald-400 font-normal ml-1">
                      (via “{livePreview.pronounUsed}”)
                    </span>
                  )}
                </span>
              )}

              {livePreview.selfCorrectionApplied && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300">
                  Self-corrected:{' '}
                  <span className="line-through opacity-75">
                    {livePreview.discardedFragments.join(', ')}
                  </span>
                </span>
              )}
            </div>

            {livePreview.intent !== 'stock_out' && (
              <div className="font-mono font-bold text-sm text-emerald-400">
                {livePreview.ratePending
                  ? 'Rate Pending (Tier 3)'
                  : livePreview.intent === 'split_payment' && livePreview.splitDetails
                  ? `Total ${formatINR(livePreview.splitDetails.totalAmount, isMasked)}`
                  : formatINR(livePreview.amount, isMasked)}
              </div>
            )}
          </div>

          {livePreview.items.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {livePreview.items.map((it) => (
                <span
                  key={it.key}
                  className={`px-2 py-0.5 rounded-md border text-[11px] ${
                    it.ratePending
                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                      : it.priceTier === 1
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                      : 'bg-slate-900 border-slate-800 text-slate-300'
                  }`}
                >
                  {it.nameEn} × {it.qty} {it.unit}{' '}
                  {it.ratePending
                    ? '(Tier 3: ratePending)'
                    : `(₹${it.unitRate}/${it.unit} = ₹${it.lineTotal} · Tier ${it.priceTier})`}
                </span>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 pt-0.5">
            <span className="flex items-center gap-1.5 truncate">
              <Volume2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">{livePreview.readbackText}</span>
            </span>

            {livePreview.ratePending ? (
              <span className="inline-flex items-center gap-1 text-amber-400 shrink-0 font-medium">
                <AlertTriangle className="w-3.5 h-3.5" />
                Logs immediately with ratePending: true
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-emerald-400 shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Ready for Confirmation
              </span>
            )}
          </div>
        </div>
      )}

      {/* Sample Voice Chips */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          <button
            type="button"
            onClick={() => setShowSamples((s) => !s)}
            className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[11px] font-medium cursor-pointer"
          >
            <Sparkles className="w-3 h-3" />
            <span>{showSamples ? 'Try Voice:' : 'Show Voice Chips'}</span>
          </button>

          {showSamples &&
            SAMPLE_UTTERANCES.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => {
                  setInputText(chip.text);
                  inputRef.current?.focus();
                }}
                className="shrink-0 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-[11px] text-slate-300 transition cursor-pointer"
              >
                {chip.label}
              </button>
            ))}
        </div>

        <button
          type="button"
          onClick={() => setSpeechLang((l) => (l === 'ml-IN' ? 'en-IN' : 'ml-IN'))}
          title="Toggle Web Speech locale"
          className="shrink-0 px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[10px] font-mono text-slate-300 hover:border-emerald-500/50 cursor-pointer"
        >
          {speechLang}
        </button>
      </div>

      {/* Main Dictation Input Form */}
      <form onSubmit={handleSend} className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggleWebSpeech}
          title="Tap for Browser Speech Recognition or dictate directly via Wispr Flow"
          className={`p-3 rounded-full border transition shrink-0 cursor-pointer ${
            isListening
              ? 'bg-rose-500 border-rose-400 text-white animate-pulse'
              : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-emerald-400'
          }`}
        >
          {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        <div className="relative flex-1">
          <input
            ref={inputRef}
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={
              activeCustomer
                ? `Dictate with Wispr Flow for ${activeCustomer.name} (Ctrl+K)… e.g. "2 kilo ari 56 vecham"`
                : 'Dictate with Wispr Flow (Ctrl+K)… e.g. "Fathima Teacher 2 kilo ari 56 vecham"'
            }
            className="w-full pl-4 pr-24 py-3 rounded-2xl bg-slate-950 border border-slate-700/90 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />
          <span className="hidden sm:inline-flex items-center gap-1 absolute right-3 top-1/2 -translate-y-1/2 text-[10px] px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 pointer-events-none">
            Wispr Flow
          </span>
        </div>

        <button
          type="submit"
          disabled={!inputText.trim()}
          className="p-3 rounded-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold shadow-lg shadow-emerald-500/20 transition shrink-0 cursor-pointer"
          title="Parse Dictation"
        >
          <Send className="w-5 h-5" />
        </button>
      </form>
    </div>
  );
}
