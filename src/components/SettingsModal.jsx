import React, { useState, useRef } from 'react';
import {
  X,
  Tag,
  Mic,
  MicOff,
  Check,
  Plus,
  Store,
  Sparkles,
  Clock,
  CheckCircle2
} from 'lucide-react';
import { isItemRateStale } from '../utils/cryptoVault.js';
import { parseWeeklyPriceUpdateUtterance } from '../utils/parserEngine.js';

const UNITS = ['kg', 'ltr', 'packet', 'pcs', 'bottle'];
const GST_SLABS = [0, 5, 18, 40];

export default function SettingsModal({
  itemPrices = [],
  shopProfile = {},
  rushHourMode = false,
  onToggleRushHourMode,
  onSaveItemPrices,
  onSaveShopProfile,
  onClose
}) {
  const [activeTab, setActiveTab] = useState('prices'); // prices | store
  const [pricesDraft, setPricesDraft] = useState(() =>
    itemPrices.map((p) => ({ ...p }))
  );

  // Voice / Wispr Flow Weekly Rate Command State
  const [voicePriceCmd, setVoicePriceCmd] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [statusToast, setStatusToast] = useState('');
  const recognitionRef = useRef(null);

  // New item inline state
  const [newItemName, setNewItemName] = useState('');
  const [newItemUnit, setNewItemUnit] = useState('kg');
  const [newItemRate, setNewItemRate] = useState('');
  const [newItemSlab, setNewItemSlab] = useState(5);

  // Store profile state
  const [shopName, setShopName] = useState(shopProfile?.shopName || '');
  const [location, setLocation] = useState(shopProfile?.location || '');
  const [languagePref, setLanguagePref] = useState(shopProfile?.languagePref || 'Manglish');

  const voicePreviewUpdates = voicePriceCmd.trim()
    ? parseWeeklyPriceUpdateUtterance(voicePriceCmd, pricesDraft)
    : [];

  const staleCount = pricesDraft.filter((item) => isItemRateStale(item.updatedAt)).length;

  const flashToast = (msg) => {
    setStatusToast(msg);
    setTimeout(() => setStatusToast(''), 2800);
  };

  const toggleVoiceMic = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) return;
    try {
      const rec = new SpeechRec();
      rec.lang = 'ml-IN';
      rec.interimResults = true;
      rec.onstart = () => setIsListening(true);
      rec.onresult = (event) => {
        const transcript = Array.from(event.results)
          .map((r) => r[0].transcript)
          .join(' ');
        setVoicePriceCmd(transcript);
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);
      recognitionRef.current = rec;
      rec.start();
    } catch {
      setIsListening(false);
    }
  };

  const handleApplyVoiceBatchUpdate = async (e) => {
    e.preventDefault();
    if (voicePreviewUpdates.length === 0) return;
    const nowIso = new Date().toISOString();
    const updateById = new Map(voicePreviewUpdates.map((u) => [u.id, u.newRate]));

    const nextPrices = pricesDraft.map((item) =>
      updateById.has(item.id)
        ? { ...item, rate: updateById.get(item.id), updatedAt: nowIso }
        : item
    );

    setPricesDraft(nextPrices);
    await onSaveItemPrices(nextPrices);
    setVoicePriceCmd('');
    flashToast(`Updated ${voicePreviewUpdates.length} weekly item rate(s) in encrypted vault!`);
  };

  const handleInlineRateChange = async (id, field, rawVal) => {
    const nowIso = new Date().toISOString();
    const nextPrices = pricesDraft.map((item) => {
      if (item.id !== id) return item;
      const val = field === 'rate' || field === 'gstSlab' ? Number(rawVal || 0) : rawVal;
      return {
        ...item,
        [field]: val,
        updatedAt: field === 'rate' ? nowIso : item.updatedAt
      };
    });
    setPricesDraft(nextPrices);
    await onSaveItemPrices(nextPrices);
  };

  const handleAddNewItem = async (e) => {
    e.preventDefault();
    if (!newItemName.trim()) return;
    const slug = newItemName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\u0D00-\u0D7F]+/gu, '_');
    const nowIso = new Date().toISOString();

    const exists = pricesDraft.some((p) => p.id === slug);
    const nextPrices = exists
      ? pricesDraft.map((p) =>
          p.id === slug
            ? { ...p, rate: Number(newItemRate || 0), unit: newItemUnit, gstSlab: Number(newItemSlab), updatedAt: nowIso }
            : p
        )
      : [
          ...pricesDraft,
          {
            id: slug,
            name: newItemName.trim(),
            aliases: [slug, newItemName.trim().toLowerCase()],
            unit: newItemUnit,
            rate: Number(newItemRate || 0),
            gstSlab: Number(newItemSlab),
            hsn: '9999',
            updatedAt: nowIso
          }
        ];

    setPricesDraft(nextPrices);
    await onSaveItemPrices(nextPrices);
    setNewItemName('');
    setNewItemRate('');
    flashToast(`Saved ${newItemName.trim()} to encrypted Item Price List`);
  };

  const handleSaveStore = async (e) => {
    e.preventDefault();
    await onSaveShopProfile({
      ...shopProfile,
      shopName: shopName.trim() || shopProfile.shopName,
      location: location.trim() || shopProfile.location,
      languagePref
    });
    flashToast('Store profile saved!');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-wa-darkHeader border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Tag className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white">
                Settings &amp; Weekly Item Price List
              </h2>
              <p className="text-[11px] text-slate-400">
                AES-256-GCM encrypted `itemPrices` store · {staleCount} item(s) older than 7 days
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

        {/* Tabs */}
        <div className="px-6 pt-3 bg-slate-900 border-b border-slate-800 flex items-center gap-4 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('prices')}
            className={`pb-3 border-b-2 transition cursor-pointer ${
              activeTab === 'prices'
                ? 'border-emerald-400 text-emerald-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Weekly Item Price List ({pricesDraft.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('store')}
            className={`pb-3 border-b-2 transition cursor-pointer ${
              activeTab === 'store'
                ? 'border-emerald-400 text-emerald-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Counter &amp; Rush-Hour Settings
          </button>
        </div>

        {statusToast && (
          <div className="px-6 py-2 bg-emerald-500/15 border-b border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{statusToast}</span>
          </div>
        )}

        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {activeTab === 'prices' && (
            <>
              {/* Wispr Flow / Voice Batch Rate Updater */}
              <form
                onSubmit={handleApplyVoiceBatchUpdate}
                className="p-4 rounded-xl bg-slate-950 border border-emerald-500/30 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Wispr Flow Voice Rate Updater (Update Multiple Weekly Rates at Once)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setVoicePriceCmd('Velichenna 195, panchasara 48')}
                    className="text-[11px] px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:border-emerald-500/50 cursor-pointer"
                  >
                    Try: “Velichenna 195, panchasara 48”
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleVoiceMic}
                    className={`p-2.5 rounded-xl border transition cursor-pointer ${
                      isListening
                        ? 'bg-rose-500 border-rose-400 text-white animate-pulse'
                        : 'bg-slate-900 border-slate-700 text-emerald-400 hover:bg-slate-800'
                    }`}
                    title="Speak weekly rate updates"
                  >
                    {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  </button>
                  <input
                    type="text"
                    value={voicePriceCmd}
                    onChange={(e) => setVoicePriceCmd(e.target.value)}
                    placeholder='Dictate with Wispr Flow, e.g. "Velichenna 195, panchasara 48, ari 52"'
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="submit"
                    disabled={voicePreviewUpdates.length === 0}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-semibold text-xs cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>Update</span>
                  </button>
                </div>

                {voicePreviewUpdates.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {voicePreviewUpdates.map((u) => (
                      <span
                        key={u.id}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-200"
                      >
                        {u.name}: <span className="line-through opacity-60">₹{u.oldRate}</span> →{' '}
                        <strong>₹{u.newRate}/{u.unit}</strong>
                      </span>
                    ))}
                  </div>
                )}
              </form>

              {/* Editable Weekly Item Price Table with 7d+ Stale Badge */}
              <div className="rounded-xl border border-slate-800 overflow-hidden bg-slate-950">
                <div className="grid grid-cols-12 px-4 py-2.5 bg-slate-900 text-[11px] font-semibold text-slate-400 border-b border-slate-800">
                  <span className="col-span-5">Kirana Item</span>
                  <span className="col-span-2">Unit</span>
                  <span className="col-span-2">GST Slab</span>
                  <span className="col-span-3 text-right">Weekly Rate (₹)</span>
                </div>

                <div className="divide-y divide-slate-800/70">
                  {pricesDraft.map((item) => {
                    const stale = isItemRateStale(item.updatedAt);
                    return (
                      <div
                        key={item.id}
                        className="grid grid-cols-12 items-center gap-2 px-4 py-2.5 text-xs hover:bg-slate-900/40"
                      >
                        <div className="col-span-5 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-white truncate">{item.name}</span>
                            {stale && (
                              <span
                                title={`Last updated ${new Date(item.updatedAt).toLocaleDateString('en-IN')} (> 7 days ago)`}
                                className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-semibold"
                              >
                                <Clock className="w-2.5 h-2.5" />
                                <span>7d+</span>
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            Aliases: {(item.aliases || []).slice(0, 4).join(', ')}
                          </div>
                        </div>

                        <div className="col-span-2">
                          <select
                            value={item.unit}
                            onChange={(e) => handleInlineRateChange(item.id, 'unit', e.target.value)}
                            className="w-full px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                          >
                            {UNITS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="col-span-2">
                          <select
                            value={item.gstSlab}
                            onChange={(e) => handleInlineRateChange(item.id, 'gstSlab', e.target.value)}
                            className="w-full px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                          >
                            {GST_SLABS.map((s) => (
                              <option key={s} value={s}>
                                {s}%
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="col-span-3 flex items-center justify-end gap-1">
                          <span className="text-slate-500 font-mono">₹</span>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={item.rate}
                            onChange={(e) => handleInlineRateChange(item.id, 'rate', e.target.value)}
                            className="w-24 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-right font-mono font-semibold text-emerald-300 focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Add Custom Staple to Price List */}
              <form
                onSubmit={handleAddNewItem}
                className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 grid sm:grid-cols-12 gap-2 items-center"
              >
                <input
                  type="text"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  placeholder="Add new item (e.g. Parippu / Kadala)"
                  className="sm:col-span-5 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
                <select
                  value={newItemUnit}
                  onChange={(e) => setNewItemUnit(e.target.value)}
                  className="sm:col-span-2 px-2 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200"
                >
                  {UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
                <select
                  value={newItemSlab}
                  onChange={(e) => setNewItemSlab(e.target.value)}
                  className="sm:col-span-2 px-2 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200"
                >
                  {GST_SLABS.map((s) => (
                    <option key={s} value={s}>
                      {s}% GST
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={newItemRate}
                  onChange={(e) => setNewItemRate(e.target.value)}
                  placeholder="₹ Rate"
                  className="sm:col-span-2 px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-white"
                />
                <button
                  type="submit"
                  className="sm:col-span-1 py-2 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center cursor-pointer"
                  title="Add Item"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </form>
            </>
          )}

          {activeTab === 'store' && (
            <div className="space-y-5">
              {/* Rush-Hour Mode Explanation & Toggle */}
              <div className="p-4 rounded-xl bg-slate-950 border border-amber-500/30 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-amber-300">
                    Active Rush-Hour Mode (Bypass Confirmation Card)
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    When enabled during peak morning/evening rush, dictated entries skip the confirmation step and go straight to the Quiet-Hour Review queue so counter throughput never stalls.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onToggleRushHourMode}
                  className={`shrink-0 px-4 py-2 rounded-xl font-semibold text-xs transition cursor-pointer ${
                    rushHourMode
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {rushHourMode ? 'Rush Mode: ON' : 'Rush Mode: OFF'}
                </button>
              </div>

              <form onSubmit={handleSaveStore} className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <Store className="w-4 h-4 text-emerald-400" />
                  <span>Shop Details (Used on WhatsApp Estimate Slips)</span>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Shop Name</label>
                    <input
                      type="text"
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Location</label>
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1.5">
                    Spoken Readback Locale
                  </label>
                  <div className="flex gap-2">
                    {['Manglish', 'Malayalam', 'English'].map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setLanguagePref(lang)}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                          languagePref === lang
                            ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                            : 'bg-slate-900 border-slate-700 text-slate-400'
                        }`}
                      >
                        {lang}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs cursor-pointer"
                  >
                    Save Store Profile
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
