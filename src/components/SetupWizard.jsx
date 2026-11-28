import React, { useState } from 'react';
import {
  ShieldCheck,
  Store,
  Sparkles,
  Receipt,
  Lock,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Mic,
  Volume2,
  AlertCircle
} from 'lucide-react';
import { validateGSTIN } from '../utils/taxEngine.js';
import { DEMO_DEFAULT_PIN } from '../data/sampleShopData.js';

const TAX_MODES = [
  {
    id: 'small_shop',
    title: 'Small Kirana (< ₹40L Turnover)',
    badge: 'No GST Required',
    desc: 'Generates clean Estimate / Kadam Slips with ₹0 tax lines. Ideal for neighborhood micro-stores.',
    accent: 'emerald'
  },
  {
    id: 'composition',
    title: 'Composition Scheme (Sec 10)',
    badge: '1% Flat Turnover Tax',
    desc: 'Issues legal "Bill of Supply" (₹0 tax collected from customer) and tracks 1% internal liability for GSTR-4 / CMP-08.',
    accent: 'amber'
  },
  {
    id: 'regular_gst',
    title: 'Regular / Voluntary GST',
    badge: '0% · 5% · 18% · 40% Slabs',
    desc: 'Validates 15-digit Kerala GSTIN and splits intrastate items 50/50 into CGST + SGST with HSN codes.',
    accent: 'cyan'
  }
];

export default function SetupWizard({ onCompleteSetup, onQuickLoadDemo }) {
  const [step, setStep] = useState(1);
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [location, setLocation] = useState('Kottayam, Kerala');
  const [phone, setPhone] = useState('');
  const [languagePref, setLanguagePref] = useState('Manglish');
  const [taxMode, setTaxMode] = useState('small_shop');
  const [gstin, setGstin] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleNextStep1 = (e) => {
    e.preventDefault();
    if (!shopName.trim()) {
      setError('Please enter your Kirana / Provision Store name.');
      return;
    }
    setError('');
    setStep(2);
  };

  const handleNextStep2 = (e) => {
    e.preventDefault();
    if (taxMode === 'regular_gst') {
      const check = validateGSTIN(gstin);
      if (!check.valid) {
        setError(check.error);
        return;
      }
    } else if (gstin.trim()) {
      const check = validateGSTIN(gstin);
      if (!check.valid) {
        setError(check.error);
        return;
      }
    }
    setError('');
    setStep(3);
  };

  const handleFinish = async (e) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(pin)) {
      setError('Counter PIN must be exactly 4 digits.');
      return;
    }
    if (pin !== confirmPin) {
      setError('PIN confirmation does not match.');
      return;
    }
    setError('');
    setIsSubmitting(true);
    try {
      await onCompleteSetup(
        {
          shopName: shopName.trim(),
          ownerName: ownerName.trim() || 'Shop Owner',
          location: location.trim() || 'Kerala',
          phone: phone.trim(),
          languagePref,
          taxMode,
          gstin: gstin.trim().toUpperCase(),
          rushHourMorning: '07:30 - 10:30',
          rushHourEvening: '17:30 - 20:30',
          createdAt: new Date().toISOString()
        },
        pin
      );
    } catch (err) {
      setError(err?.message || 'Could not initialize encrypted vault.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center items-center px-4 py-8 kanakku-chat-bg">
      <div className="w-full max-w-2xl">
        {/* Brand Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-700 flex items-center justify-center shadow-lg shadow-emerald-900/40 font-bold text-xl">
              ക
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-white">
                  Kadamkadha <span className="text-emerald-400 font-normal">(കടംകഥ)</span>
                </h1>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-medium">
                  Wispr Flow Ready
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Offline Malayalam &amp; Manglish Voice Kirana Ledger · AES-256-GCM Vault · 2026 GST
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onQuickLoadDemo}
            disabled={isSubmitting}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm shadow-lg shadow-emerald-500/20 transition cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Instant Demo Shop (PIN {DEMO_DEFAULT_PIN})</span>
          </button>
        </div>

        {/* Main Card */}
        <div className="bg-slate-900/95 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
          {/* Stepper Header */}
          <div className="grid grid-cols-3 border-b border-slate-800 bg-slate-900/60 text-xs font-medium">
            {[
              { num: 1, label: '1. Store & Voice', icon: Store },
              { num: 2, label: '2. 2026 GST Mode', icon: Receipt },
              { num: 3, label: '3. AES-GCM PIN', icon: Lock }
            ].map(({ num, label, icon: Icon }) => {
              const active = step === num;
              const done = step > num;
              return (
                <div
                  key={num}
                  className={`flex items-center justify-center gap-2 py-3.5 px-2 border-b-2 transition ${
                    active
                      ? 'border-emerald-400 text-emerald-300 bg-emerald-500/5'
                      : done
                      ? 'border-emerald-600/50 text-slate-300'
                      : 'border-transparent text-slate-500'
                  }`}
                >
                  {done ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Icon className="w-4 h-4" />}
                  <span className="truncate">{label}</span>
                </div>
              );
            })}
          </div>

          <div className="p-6 sm:p-8">
            {error && (
              <div className="mb-5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{error}</span>
              </div>
            )}

            {step === 1 && (
              <form onSubmit={handleNextStep1} className="space-y-5">
                <div>
                  <h2 className="text-lg font-semibold text-white">Set Up Your Kerala Kirana Counter</h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Dictate naturally in Manglish or Malayalam using Wispr Flow or the counter mic — zero internet required after load.
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Shop Name <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="text"
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                      placeholder="e.g. Sree Krishna Stores"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Owner / CounterChettan Name
                    </label>
                    <input
                      type="text"
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="e.g. Suresh Nair"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Town / District (Kerala)
                    </label>
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="e.g. Vaikom, Kottayam"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Shop WhatsApp Number
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="10-digit mobile (optional)"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-2">
                    Spoken Readback Confirmation Language
                  </label>
                  <div className="grid grid-cols-3 gap-2.5">
                    {[
                      { id: 'Manglish', sub: 'Ramesh-nu 350 kadam' },
                      { id: 'Malayalam', sub: 'രമേശിന് 350 രൂപ കടം' },
                      { id: 'English', sub: 'Added ₹350 credit' }
                    ].map((lang) => (
                      <button
                        key={lang.id}
                        type="button"
                        onClick={() => setLanguagePref(lang.id)}
                        className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                          languagePref === lang.id
                            ? 'bg-emerald-500/15 border-emerald-500 text-white'
                            : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-semibold">
                          <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                          <span>{lang.id}</span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1 truncate">{lang.sub}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Mic className="w-4 h-4 text-emerald-400" />
                    <span>Supports Wispr Flow hotkey dictation + Web Speech</span>
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition cursor-pointer"
                  >
                    <span>Next: Tax Mode</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </form>
            )}

            {step === 2 && (
              <form onSubmit={handleNextStep2} className="space-y-5">
                <div>
                  <h2 className="text-lg font-semibold text-white">Choose 3-Mode Indian Tax Registration</h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Determines legal WhatsApp invoice headers, 2026 GST slab calculations, and TallyPrime/CA CSV columns.
                  </p>
                </div>

                <div className="space-y-3">
                  {TAX_MODES.map((m) => {
                    const selected = taxMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setTaxMode(m.id);
                          setError('');
                        }}
                        className={`w-full text-left p-4 rounded-xl border transition cursor-pointer ${
                          selected
                            ? 'bg-emerald-500/10 border-emerald-500 shadow-sm'
                            : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm text-white">{m.title}</span>
                          <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-800 text-emerald-300 border border-slate-700">
                            {m.badge}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{m.desc}</p>
                      </button>
                    );
                  })}
                </div>

                {(taxMode === 'regular_gst' || taxMode === 'composition') && (
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      15-Digit Indian GSTIN {taxMode === 'regular_gst' ? <span className="text-rose-400">*</span> : '(Optional for Composition)'}
                    </label>
                    <input
                      type="text"
                      maxLength={15}
                      value={gstin}
                      onChange={(e) => setGstin(e.target.value.toUpperCase())}
                      placeholder="32ABCDE1234F1Z5 (32 = Kerala State Code)"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 font-mono text-sm uppercase text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                )}

                <div className="pt-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm transition cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back</span>
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition cursor-pointer"
                  >
                    <span>Next: Encrypt Vault</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </form>
            )}

            {step === 3 && (
              <form onSubmit={handleFinish} className="space-y-5">
                <div>
                  <h2 className="text-lg font-semibold text-white">Create Your 4-Digit Counter Vault PIN</h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Derives a 256-bit AES-GCM key via PBKDF2-SHA256 (120,000 iterations). Customer phones, GSTIN, and kadam balances never touch IndexedDB in plaintext.
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      4-Digit Counter PIN <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={pin}
                      onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="••••"
                      className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-center tracking-[0.6em] font-mono text-lg text-white focus:outline-none focus:border-emerald-500"
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Confirm 4-Digit PIN <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={confirmPin}
                      onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="••••"
                      className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-center tracking-[0.6em] font-mono text-lg text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-emerald-500/5 border border-emerald-500/20 flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <div className="text-xs text-slate-300 leading-relaxed">
                    <span className="font-semibold text-emerald-300">Zero-Cloud Privacy Guarantee:</span> Your PIN stays exclusively in volatile memory while unlocked. Locking the counter wipes decrypted state immediately.
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm transition cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back</span>
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm shadow-lg shadow-emerald-500/20 transition cursor-pointer"
                  >
                    <Lock className="w-4 h-4" />
                    <span>{isSubmitting ? 'Encrypting Vault…' : 'Encrypt & Open Counter'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
