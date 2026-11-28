import React, { useState } from 'react';
import { Lock, Unlock, ShieldCheck, RefreshCw, AlertCircle, Sparkles } from 'lucide-react';
import { DEMO_DEFAULT_PIN } from '../data/sampleShopData.js';

export default function PinLockModal({ vaultMeta, onUnlock, onResetToDemo, onWipeVault }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (pin.length !== 4) {
      setError('Enter your 4-digit Counter PIN.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onUnlock(pin);
    } catch {
      setError('Incorrect Counter PIN. AES-GCM authentication tag verification failed.');
      setPin('');
      setBusy(false);
    }
  };

  const handleDigit = (d) => {
    if (pin.length < 4) {
      const next = pin + d;
      setPin(next);
      setError('');
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 kanakku-chat-bg">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6 sm:p-7">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">
              {vaultMeta?.shopHint || 'Encrypted Kirana Vault'}
            </h1>
            <p className="text-xs text-slate-400">Enter 4-digit PIN to decrypt IndexedDB ledger</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={pin}
            onChange={(e) => {
              setPin(e.target.value.replace(/\D/g, '').slice(0, 4));
              setError('');
            }}
            placeholder="••••"
            autoFocus
            className="w-full py-3.5 rounded-xl bg-slate-950 border border-slate-700 text-center text-2xl tracking-[0.75em] font-mono text-emerald-300 focus:outline-none focus:border-emerald-500"
          />

          {/* Touch Keypad for Counter Use */}
          <div className="grid grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleDigit(d)}
                className="py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-white font-semibold text-base transition cursor-pointer"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPin('')}
              className="py-2.5 rounded-xl bg-slate-800/50 hover:bg-slate-800 text-xs text-slate-400 font-medium transition cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => handleDigit('0')}
              className="py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-white font-semibold text-base transition cursor-pointer"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => setPin((p) => p.slice(0, -1))}
              className="py-2.5 rounded-xl bg-slate-800/50 hover:bg-slate-800 text-xs text-slate-400 font-medium transition cursor-pointer"
            >
              ⌫
            </button>
          </div>

          <button
            type="submit"
            disabled={busy || pin.length !== 4}
            className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Unlock className="w-4 h-4" />
            <span>{busy ? 'Decrypting AES-256-GCM…' : 'Unlock Counter Ledger'}</span>
          </button>
        </form>

        {/* Ciphertext Proof Inspector */}
        {vaultMeta && (
          <div className="mt-5 p-3 rounded-xl bg-slate-950/90 border border-slate-800 text-[11px] font-mono text-slate-400 space-y-1">
            <div className="flex items-center gap-1.5 text-emerald-400 font-sans font-semibold text-xs mb-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>On-Disk Ciphertext Verification</span>
            </div>
            <div>Cipher: <span className="text-slate-200">{vaultMeta.cipher}</span></div>
            <div>KDF: <span className="text-slate-200">{vaultMeta.kdf}</span></div>
            <div>IV: <span className="text-slate-300">{vaultMeta.ivPreview}</span></div>
            <div className="truncate">Blob: <span className="text-slate-300">{vaultMeta.ciphertextPreview}</span></div>
          </div>
        )}

        <div className="mt-4 pt-4 border-t border-slate-800 flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={onResetToDemo}
            className="inline-flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 font-medium cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Reload Demo Shop (PIN {DEMO_DEFAULT_PIN})</span>
          </button>
          <button
            type="button"
            onClick={onWipeVault}
            className="inline-flex items-center gap-1 text-slate-500 hover:text-rose-400 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>New Shop Setup</span>
          </button>
        </div>
      </div>
    </div>
  );
}
