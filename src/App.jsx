import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  Eye,
  EyeOff,
  Lock,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  Clock,
  Calculator,
  UserPlus,
  MessageSquare,
  Download,
  CheckCircle2,
  ArrowLeft,
  Store,
  Sparkles,
  AlertTriangle,
  PackageX
} from 'lucide-react';

import SetupWizard from './components/SetupWizard.jsx';
import PinLockModal from './components/PinLockModal.jsx';
import VoiceDictationBar from './components/VoiceDictationBar.jsx';
import WhatsAppSlipModal from './components/WhatsAppSlipModal.jsx';
import QuietReviewPanel from './components/QuietReviewPanel.jsx';
import DailySummaryModal from './components/DailySummaryModal.jsx';

import {
  hasEncryptedVault,
  getVaultInspectionMeta,
  saveEncryptedVault,
  unlockEncryptedVault,
  clearEncryptedVault,
  formatINR,
  maskPhone
} from './utils/cryptoVault.js';
import {
  parseKiranaUtterance,
  speakReadback
} from './utils/parserEngine.js';
import {
  calculateEntryTax,
  exportCAReadyCSV
} from './utils/taxEngine.js';
import {
  DEMO_DEFAULT_PIN,
  buildDefaultItemRateMemory,
  createSampleKeralaShopState
} from './data/sampleShopData.js';

export default function App() {
  const [bootStatus, setBootStatus] = useState('checking'); // checking | setup | locked | unlocked
  const [sessionPin, setSessionPin] = useState('');
  const [vaultState, setVaultState] = useState(null);
  const [vaultMeta, setVaultMeta] = useState(null);

  // UI state
  const [selectedCustomerId, setSelectedCustomerId] = useState(null); // null = All Counter Stream
  const [lastActiveCustomerId, setLastActiveCustomerId] = useState('cust_fathima');
  const [searchQuery, setSearchQuery] = useState('');
  const [isMasked, setIsMasked] = useState(false); // Shoulder-surfing counter privacy toggle
  const [audioReadback, setAudioReadback] = useState(true);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [toastBanner, setToastBanner] = useState(null);

  // Modals / Drawers
  const [slipCustomer, setSlipCustomer] = useState(null);
  const [showQuietQueue, setShowQuietQueue] = useState(false);
  const [showDailySummary, setShowDailySummary] = useState(false);
  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustArea, setNewCustArea] = useState('');

  // Track online/offline PWA state
  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  // Check IndexedDB / localStorage encrypted vault on initial boot
  useEffect(() => {
    let mounted = true;
    async function checkVault() {
      const exists = await hasEncryptedVault();
      if (!mounted) return;
      if (exists) {
        const meta = await getVaultInspectionMeta();
        if (mounted) {
          setVaultMeta(meta);
          setBootStatus('locked');
        }
      } else {
        setBootStatus('setup');
      }
    }
    checkVault();
    return () => {
      mounted = false;
    };
  }, []);

  const showToast = (message, tone = 'emerald') => {
    setToastBanner({ message, tone });
    setTimeout(() => {
      setToastBanner((prev) => (prev?.message === message ? null : prev));
    }, 4200);
  };

  const persistVaultUpdate = async (nextState, pinOverride = sessionPin) => {
    setVaultState(nextState);
    if (pinOverride) {
      await saveEncryptedVault(nextState, pinOverride);
      const meta = await getVaultInspectionMeta();
      setVaultMeta(meta);
    }
  };

  // Setup Wizard handlers
  const handleCompleteSetup = async (shopProfile, pin) => {
    const initialState = {
      shopProfile,
      customers: [],
      entries: [],
      quietReviewQueue: [],
      stockAlerts: [],
      itemRateMemory: buildDefaultItemRateMemory()
    };
    await saveEncryptedVault(initialState, pin);
    const meta = await getVaultInspectionMeta();
    setSessionPin(pin);
    setVaultState(initialState);
    setVaultMeta(meta);
    setBootStatus('unlocked');
    showToast(`${shopProfile.shopName} encrypted & ready for Wispr Flow dictation!`);
  };

  const handleQuickLoadDemo = async () => {
    const sampleState = createSampleKeralaShopState();
    await saveEncryptedVault(sampleState, DEMO_DEFAULT_PIN);
    const meta = await getVaultInspectionMeta();
    setSessionPin(DEMO_DEFAULT_PIN);
    setVaultState(sampleState);
    setVaultMeta(meta);
    setLastActiveCustomerId('cust_fathima');
    setBootStatus('unlocked');
    showToast(`Loaded Sree Krishna Stores demo (Encrypted with PIN ${DEMO_DEFAULT_PIN})`);
  };

  const handleUnlockVault = async (pin) => {
    const decrypted = await unlockEncryptedVault(pin);
    const meta = await getVaultInspectionMeta();
    setSessionPin(pin);
    setVaultState(decrypted);
    setVaultMeta(meta);
    setBootStatus('unlocked');
  };

  const handleLockCounter = () => {
    setSessionPin('');
    setVaultState(null);
    setBootStatus('locked');
  };

  const handleWipeVault = async () => {
    await clearEncryptedVault();
    setSessionPin('');
    setVaultState(null);
    setVaultMeta(null);
    setBootStatus('setup');
  };

  // Derived active customer & filtered customer list
  const customers = vaultState?.customers || [];
  const entries = vaultState?.entries || [];
  const quietReviewQueue = vaultState?.quietReviewQueue || [];
  const stockAlerts = vaultState?.stockAlerts || [];
  const itemRateMemory = vaultState?.itemRateMemory || {};
  const shopProfile = vaultState?.shopProfile || {};

  const activeCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId]
  );

  const lastActiveCustomer = useMemo(
    () => customers.find((c) => c.id === lastActiveCustomerId) || customers[0] || null,
    [customers, lastActiveCustomerId]
  );

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = !q
      ? customers
      : customers.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            (c.phone || '').includes(q) ||
            (c.neighborhood || '').toLowerCase().includes(q)
        );
    return [...list].sort(
      (a, b) => new Date(b.lastUpdated || 0).getTime() - new Date(a.lastUpdated || 0).getTime()
    );
  }, [customers, searchQuery]);

  const visibleEntries = useMemo(() => {
    if (!selectedCustomerId) return entries;
    return entries.filter((e) => e.customerId === selectedCustomerId);
  }, [entries, selectedCustomerId]);

  const totalPendingNotifications =
    quietReviewQueue.length + stockAlerts.filter((s) => !s.resolved).length;

  // Submit voice or text utterance through Deterministic Kirana Parser
  const handleSubmitUtterance = async (rawText) => {
    const parsed = parseKiranaUtterance(rawText, {
      customers,
      itemRateMemory,
      context: { activeCustomer, lastActiveCustomer },
      localePref: shopProfile.languagePref || 'Manglish'
    });
    if (!parsed) return;

    const nowIso = new Date().toISOString();

    // Case A: Voice Stock-Out Alert ("Velichenna stock theernnu")
    if (parsed.intent === 'stock_out') {
      const firstItem = parsed.items[0] || {
        key: 'general',
        nameEn: 'Counter Item',
        nameMl: 'സാധനം'
      };
      const nextStockAlerts = [
        {
          id: `stk_${Date.now()}`,
          itemKey: firstItem.key,
          itemNameEn: firstItem.nameEn,
          itemNameMl: firstItem.nameMl,
          rawTranscript: parsed.rawInput,
          timestamp: nowIso,
          resolved: false
        },
        ...stockAlerts
      ];
      await persistVaultUpdate({
        ...vaultState,
        stockAlerts: nextStockAlerts
      });
      speakReadback(parsed.readbackText, audioReadback);
      showToast(parsed.readbackText, 'amber');
      return;
    }

    // Case B: Needs Quiet-Hour Disambiguation (e.g., Duplicate "Ramesh" or missing amount/customer)
    if (parsed.needsQuietReview) {
      const queueItem = {
        id: `qr_${Date.now()}`,
        type: parsed.reviewReasons.includes('duplicate_neighborhood_name')
          ? 'duplicate_neighborhood_name'
          : 'needs_clarification',
        rawTranscript: parsed.rawInput,
        spokenRootName: parsed.spokenRootName,
        amount: parsed.amount,
        intent: parsed.intent,
        paymentChannel: parsed.paymentChannel,
        splitDetails: parsed.splitDetails,
        items: parsed.items,
        candidates: parsed.ambiguousCandidates.map((c) => ({
          id: c.id,
          name: c.name,
          neighborhood: c.neighborhood
        })),
        createdAt: nowIso
      };

      await persistVaultUpdate({
        ...vaultState,
        quietReviewQueue: [queueItem, ...quietReviewQueue]
      });
      showToast(
        `Queued for Quiet-Hour Review (${parsed.reviewReasons.join(', ').replace(/_/g, ' ')}) — rush-hour flow uninterrupted.`,
        'amber'
      );
      return;
    }

    // Case C: Clean Deterministic Ledger Entry
    let updatedCustomers = [...customers];
    let targetCustomer = parsed.customer;

    if (targetCustomer?.isNewCustomer) {
      targetCustomer = {
        id: `cust_${Date.now()}`,
        name: targetCustomer.name,
        aliases: [targetCustomer.name.toLowerCase()],
        phone: '',
        neighborhood: 'Walk-in / Counter',
        balance: 0,
        lastUpdated: nowIso
      };
      updatedCustomers.unshift(targetCustomer);
    }

    let balanceDelta = 0;
    if (parsed.intent === 'kadam_given') {
      balanceDelta = Number(parsed.amount || 0);
    } else if (parsed.intent === 'payment_received') {
      balanceDelta = -Number(parsed.amount || 0);
    } else if (parsed.intent === 'split_payment' && parsed.splitDetails) {
      balanceDelta = Number(parsed.splitDetails.kadamAmount || 0);
    }

    updatedCustomers = updatedCustomers.map((c) => {
      if (c.id !== targetCustomer.id) return c;
      return {
        ...c,
        balance: Number((Number(c.balance || 0) + balanceDelta).toFixed(2)),
        lastUpdated: nowIso
      };
    });

    const newEntry = {
      id: `ent_${Date.now()}`,
      customerId: targetCustomer.id,
      customerName: targetCustomer.name,
      intent: parsed.intent,
      amount: parsed.amount,
      paymentChannel: parsed.paymentChannel,
      splitDetails: parsed.splitDetails || null,
      items: parsed.items || [],
      selfCorrectionApplied: parsed.selfCorrectionApplied,
      rawTranscript: parsed.rawInput,
      timestamp: nowIso
    };

    const nextQueue = [...quietReviewQueue];
    if (parsed.rateMemoryPrompt) {
      nextQueue.unshift({
        id: `qr_rate_${Date.now()}`,
        type: 'rate_memory_confirm',
        rawTranscript: parsed.rawInput,
        customerId: targetCustomer.id,
        customerName: targetCustomer.name,
        ratePrompt: parsed.rateMemoryPrompt,
        createdAt: nowIso
      });
    }

    await persistVaultUpdate({
      ...vaultState,
      customers: updatedCustomers,
      entries: [...entries, newEntry],
      quietReviewQueue: nextQueue
    });

    setLastActiveCustomerId(targetCustomer.id);
    speakReadback(parsed.readbackText, audioReadback);
    showToast(parsed.readbackText, 'emerald');
  };

  // Resolve Duplicate Neighborhood Customer from Quiet-Hour Queue
  const handleResolveDuplicateCustomer = async (queueItem, chosenCustomerId) => {
    const chosen = customers.find((c) => c.id === chosenCustomerId);
    if (!chosen) return;
    const nowIso = new Date().toISOString();

    const delta =
      queueItem.intent === 'payment_received'
        ? -Number(queueItem.amount || 0)
        : queueItem.intent === 'split_payment' && queueItem.splitDetails
        ? Number(queueItem.splitDetails.kadamAmount || 0)
        : Number(queueItem.amount || 0);

    const updatedCustomers = customers.map((c) =>
      c.id === chosen.id
        ? { ...c, balance: Number((Number(c.balance || 0) + delta).toFixed(2)), lastUpdated: nowIso }
        : c
    );

    const resolvedEntry = {
      id: `ent_${Date.now()}`,
      customerId: chosen.id,
      customerName: chosen.name,
      intent: queueItem.intent || 'kadam_given',
      amount: Number(queueItem.amount || 0),
      paymentChannel: queueItem.paymentChannel || 'CREDIT',
      splitDetails: queueItem.splitDetails || null,
      items: queueItem.items || [],
      rawTranscript: queueItem.rawTranscript,
      timestamp: nowIso
    };

    await persistVaultUpdate({
      ...vaultState,
      customers: updatedCustomers,
      entries: [...entries, resolvedEntry],
      quietReviewQueue: quietReviewQueue.filter((q) => q.id !== queueItem.id)
    });

    setLastActiveCustomerId(chosen.id);
    showToast(`Assigned ₹${queueItem.amount} entry to ${chosen.name}`, 'emerald');
  };

  const handleConfirmRateUpdate = async (queueItem) => {
    const { itemKey, suggestedUnitRate, unit, itemNameEn } = queueItem.ratePrompt;
    const nextMemory = {
      ...itemRateMemory,
      [itemKey]: {
        rate: suggestedUnitRate,
        unit,
        locked: true
      }
    };
    await persistVaultUpdate({
      ...vaultState,
      itemRateMemory: nextMemory,
      quietReviewQueue: quietReviewQueue.filter((q) => q.id !== queueItem.id)
    });
    showToast(`Locked ${itemNameEn} shelf rate at ₹${suggestedUnitRate}/${unit}`, 'emerald');
  };

  const handleDismissReviewItem = async (id) => {
    await persistVaultUpdate({
      ...vaultState,
      quietReviewQueue: quietReviewQueue.filter((q) => q.id !== id)
    });
  };

  const handleResolveStockAlert = async (id) => {
    await persistVaultUpdate({
      ...vaultState,
      stockAlerts: stockAlerts.map((s) => (s.id === id ? { ...s, resolved: true } : s))
    });
    showToast('Stock item marked restocked!', 'emerald');
  };

  const handleUpdateTaxSettings = async ({ taxMode, gstin }) => {
    await persistVaultUpdate({
      ...vaultState,
      shopProfile: {
        ...shopProfile,
        taxMode,
        gstin
      }
    });
  };

  const handleCreateCustomer = async (e) => {
    e.preventDefault();
    if (!newCustName.trim()) return;
    const nowIso = new Date().toISOString();
    const created = {
      id: `cust_${Date.now()}`,
      name: newCustName.trim(),
      aliases: [newCustName.trim().toLowerCase()],
      phone: newCustPhone.replace(/\D/g, '').slice(0, 10),
      neighborhood: newCustArea.trim() || 'Local Neighborhood',
      balance: 0,
      lastUpdated: nowIso
    };
    await persistVaultUpdate({
      ...vaultState,
      customers: [created, ...customers]
    });
    setSelectedCustomerId(created.id);
    setLastActiveCustomerId(created.id);
    setNewCustName('');
    setNewCustPhone('');
    setNewCustArea('');
    setShowAddCustomer(false);
    showToast(`Added ${created.name} to encrypted customer directory`);
  };

  // Boot Screens
  if (bootStatus === 'checking') {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center text-sm">
        Checking encrypted IndexedDB vault…
      </div>
    );
  }

  if (bootStatus === 'setup') {
    return (
      <SetupWizard
        onCompleteSetup={handleCompleteSetup}
        onQuickLoadDemo={handleQuickLoadDemo}
      />
    );
  }

  if (bootStatus === 'locked' || !vaultState) {
    return (
      <PinLockModal
        vaultMeta={vaultMeta}
        onUnlock={handleUnlockVault}
        onResetToDemo={handleQuickLoadDemo}
        onWipeVault={handleWipeVault}
      />
    );
  }

  const totalBookReceivable = customers.reduce(
    (sum, c) => sum + Math.max(0, Number(c.balance || 0)),
    0
  );

  return (
    <div className="h-screen flex flex-col bg-wa-darkBg text-slate-100 overflow-hidden">
      {/* Top Counter Status & Privacy Bar */}
      <header className="px-4 py-2.5 bg-wa-teal border-b border-emerald-900/60 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-400/20 border border-emerald-300/30 flex items-center justify-center font-bold text-emerald-200 shrink-0">
            ക
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-bold text-sm sm:text-base text-white truncate">
                {shopProfile.shopName || 'Kadamkadha Counter'}
              </h1>
              <span className="hidden md:inline-block text-[10px] px-2 py-0.5 rounded-full bg-black/25 text-emerald-200 border border-emerald-300/20 uppercase font-semibold">
                {shopProfile.taxMode === 'regular_gst'
                  ? `GSTIN: ${shopProfile.gstin}`
                  : shopProfile.taxMode === 'composition'
                  ? 'Composition 1%'
                  : 'Small Shop (<₹40L)'}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-emerald-100/80">
              <span className="inline-flex items-center gap-1">
                {isOnline ? (
                  <Wifi className="w-3 h-3 text-emerald-300" />
                ) : (
                  <WifiOff className="w-3 h-3 text-amber-300" />
                )}
                {isOnline ? 'Offline-First Ready' : 'Offline Mode Active'}
              </span>
              <span>·</span>
              <span>AES-256-GCM Encrypted</span>
            </div>
          </div>
        </div>

        {/* Counter Quick Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Quiet-Hour Review Queue Button */}
          <button
            type="button"
            onClick={() => setShowQuietQueue(true)}
            className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-black/25 hover:bg-black/40 text-xs text-amber-200 border border-amber-400/30 transition cursor-pointer"
            title="Quiet-Hour Review Queue & Stock Alerts"
          >
            <Clock className="w-3.5 h-3.5 text-amber-300" />
            <span className="hidden sm:inline">Review</span>
            {totalPendingNotifications > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-slate-950 font-bold text-[10px]">
                {totalPendingNotifications}
              </span>
            )}
          </button>

          {/* Daily GST Closing & CA CSV Export */}
          <button
            type="button"
            onClick={() => setShowDailySummary(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-black/25 hover:bg-black/40 text-xs text-emerald-100 border border-emerald-300/25 transition cursor-pointer"
            title="End-of-Day GST Summary & CA CSV Export"
          >
            <Calculator className="w-3.5 h-3.5 text-emerald-300" />
            <span className="hidden sm:inline">GST &amp; CA CSV</span>
          </button>

          {/* Shoulder-Surfing Privacy Mask Toggle */}
          <button
            type="button"
            onClick={() => setIsMasked((m) => !m)}
            title="Toggle Counter Privacy Mask (hides ₹ balances & phone numbers from onlookers)"
            className={`p-2 rounded-xl border transition cursor-pointer ${
              isMasked
                ? 'bg-amber-400 text-slate-950 border-amber-300'
                : 'bg-black/25 hover:bg-black/40 text-emerald-100 border-emerald-300/20'
            }`}
          >
            {isMasked ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>

          {/* Spoken Audio Readback Toggle */}
          <button
            type="button"
            onClick={() => setAudioReadback((a) => !a)}
            title="Toggle Spoken Malayalam/Manglish Audio Readback"
            className="p-2 rounded-xl bg-black/25 hover:bg-black/40 text-emerald-100 border border-emerald-300/20 transition cursor-pointer"
          >
            {audioReadback ? <Volume2 className="w-4 h-4 text-emerald-300" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
          </button>

          {/* Lock Vault Button */}
          <button
            type="button"
            onClick={handleLockCounter}
            title="Lock Encrypted Counter Vault"
            className="p-2 rounded-xl bg-black/25 hover:bg-rose-500/30 text-emerald-100 border border-emerald-300/20 transition cursor-pointer"
          >
            <Lock className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Toast Notification Banner */}
      {toastBanner && (
        <div
          className={`px-4 py-2 text-xs font-medium flex items-center justify-between border-b shrink-0 ${
            toastBanner.tone === 'amber'
              ? 'bg-amber-500/15 border-amber-500/30 text-amber-200'
              : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
          }`}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{toastBanner.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setToastBanner(null)}
            className="text-[11px] underline opacity-75 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Split Counter Workspace: Left Customer Book + Right Ledger Stream */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar: Customer Kadam Directory */}
        <aside
          className={`${
            selectedCustomerId ? 'hidden md:flex' : 'flex'
          } w-full md:w-80 lg:w-96 flex-col bg-wa-darkCard border-r border-slate-800 shrink-0`}
        >
          {/* Total Receivable Banner */}
          <div className="p-3.5 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-400">Total Neighborhood Kadam</div>
              <div className="text-lg font-bold text-emerald-400 font-mono">
                {formatINR(totalBookReceivable, isMasked)}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowAddCustomer(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-medium cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
              <button
                type="button"
                onClick={() => exportCAReadyCSV(entries, customers, shopProfile)}
                title="1-Click CA CSV Export"
                className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              >
                <Download className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Search Bar */}
          <div className="p-2.5 border-b border-slate-800/80">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search customer or neighborhood…"
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* All Counter Live Feed Selector */}
          <button
            type="button"
            onClick={() => setSelectedCustomerId(null)}
            className={`px-4 py-3 border-b border-slate-800/70 flex items-center justify-between text-left transition cursor-pointer ${
              selectedCustomerId === null
                ? 'bg-emerald-500/10 border-l-4 border-l-emerald-400'
                : 'hover:bg-slate-900/60'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-emerald-500/15 text-emerald-300 flex items-center justify-center">
                <Store className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-white">All Counter Kanakku Feed</div>
                <div className="text-[11px] text-slate-400">
                  Chronological multi-customer voice ledger ({entries.length})
                </div>
              </div>
            </div>
          </button>

          {/* Customer List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-800/60">
            {filteredCustomers.length === 0 ? (
              <div className="p-6 text-center space-y-3">
                <p className="text-xs text-slate-400">
                  No customers yet. Just speak a sentence like{' '}
                  <span className="text-emerald-300 font-mono">“Rameshinu 250 kadam”</span> to auto-create, or load the demo store!
                </p>
                {customers.length === 0 && (
                  <button
                    type="button"
                    onClick={handleQuickLoadDemo}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-xs cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Load Sample Kerala Shop</span>
                  </button>
                )}
              </div>
            ) : (
              filteredCustomers.map((cust) => {
                const isSelected = selectedCustomerId === cust.id;
                const isLastContext = lastActiveCustomerId === cust.id;
                return (
                  <div
                    key={cust.id}
                    onClick={() => {
                      setSelectedCustomerId(cust.id);
                      setLastActiveCustomerId(cust.id);
                    }}
                    className={`px-4 py-3 flex items-center justify-between gap-2 transition cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-500/12 border-l-4 border-l-emerald-400'
                        : 'hover:bg-slate-900/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-white truncate">
                          {cust.name}
                        </span>
                        {isLastContext && (
                          <span
                            title="Active pronoun target (avan / aval / pulli / chechi)"
                            className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                          >
                            Pronoun Ref
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {cust.neighborhood || 'Local'} · {maskPhone(cust.phone, isMasked)}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={`text-sm font-bold font-mono ${
                          cust.balance > 0 ? 'text-amber-300' : 'text-emerald-400'
                        }`}
                      >
                        {cust.balance > 0 ? formatINR(cust.balance, isMasked) : 'Settled'}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSlipCustomer(cust);
                        }}
                        className="text-[10px] text-emerald-400 hover:underline inline-flex items-center gap-0.5 mt-0.5 cursor-pointer"
                      >
                        <MessageSquare className="w-2.5 h-2.5" />
                        <span>WA Slip</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Pane: WhatsApp-Style Chronological Ledger Thread + Bottom Wispr Voice Bar */}
        <main className="flex-1 flex flex-col min-w-0 kanakku-chat-bg">
          {/* Active Thread Subheader */}
          <div className="px-4 py-2.5 bg-wa-darkHeader/95 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              {selectedCustomerId && (
                <button
                  type="button"
                  onClick={() => setSelectedCustomerId(null)}
                  className="md:hidden p-1.5 rounded-lg bg-slate-800 text-slate-200 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-white truncate">
                  {activeCustomer ? activeCustomer.name : 'All Counter Live Voice Ledger'}
                </h2>
                <p className="text-[11px] text-slate-400 truncate">
                  {activeCustomer
                    ? `${activeCustomer.neighborhood || 'Neighborhood'} · ${maskPhone(
                        activeCustomer.phone,
                        isMasked
                      )}`
                    : `Pronoun target (“chechi / pulli / avan”): ${
                        lastActiveCustomer?.name || 'None yet'
                      }`}
                </p>
              </div>
            </div>

            {activeCustomer && (
              <div className="flex items-center gap-2 shrink-0">
                <div className="text-right hidden sm:block">
                  <div className="text-[10px] text-slate-400">Net Kadam Due</div>
                  <div className="text-sm font-bold font-mono text-amber-300">
                    {formatINR(activeCustomer.balance, isMasked)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSlipCustomer(activeCustomer)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>WhatsApp Slip</span>
                </button>
              </div>
            )}
          </div>

          {/* Unresolved Stock / Quiet Queue Pill Banner */}
          {(quietReviewQueue.length > 0 || stockAlerts.some((s) => !s.resolved)) && (
            <div className="px-4 py-2 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                {quietReviewQueue.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-amber-300">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>{quietReviewQueue.length} rush-hour item(s) waiting in Quiet-Hour Queue</span>
                  </span>
                )}
                {stockAlerts.filter((s) => !s.resolved).length > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-rose-300">
                    <PackageX className="w-3.5 h-3.5" />
                    <span>
                      Stock out:{' '}
                      {stockAlerts
                        .filter((s) => !s.resolved)
                        .map((s) => s.itemNameEn)
                        .join(', ')}
                    </span>
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowQuietQueue(true)}
                className="text-emerald-400 hover:underline font-semibold cursor-pointer"
              >
                Open Review Drawer →
              </button>
            </div>
          )}

          {/* Scrollable Kadam Voucher Bubbles */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {visibleEntries.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-2">
                <p className="text-sm font-semibold text-slate-300">
                  Ready for Malayalam, Manglish, or English Voice Dictation
                </p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Place cursor in the bottom bar and hold your <strong className="text-emerald-300">Wispr Flow</strong> hotkey, tap the mic, or click any sample voice chip below.
                </p>
              </div>
            ) : (
              visibleEntries.map((entry) => {
                const isCreditIn = entry.intent === 'payment_received';
                const isSplit = entry.intent === 'split_payment';
                const taxInfo = calculateEntryTax(entry, shopProfile.taxMode);

                return (
                  <div
                    key={entry.id}
                    className={`flex ${isCreditIn ? 'justify-start' : 'justify-end'}`}
                  >
                    <div
                      className={`w-full max-w-xl rounded-2xl p-3.5 shadow-md border ${
                        isCreditIn
                          ? 'bg-wa-darkBubbleIn border-emerald-500/30 rounded-tl-none'
                          : 'bg-wa-darkBubbleOut/90 border-emerald-400/25 rounded-tr-none'
                      }`}
                    >
                      {/* Top Row: Customer + Intent + Amount */}
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedCustomerId(entry.customerId)}
                              className="text-xs font-bold text-white hover:underline cursor-pointer"
                            >
                              {entry.customerName}
                            </button>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-black/30 text-emerald-200 uppercase font-semibold">
                              {entry.intent === 'kadam_given'
                                ? 'Kadam Given'
                                : entry.intent === 'payment_received'
                                ? `Paid (${entry.paymentChannel})`
                                : entry.intent === 'split_payment'
                                ? `Split (${entry.paymentChannel} + Kadam)`
                                : 'Change Returned'}
                            </span>
                            {entry.selfCorrectionApplied && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-200">
                                Self-Corrected
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-emerald-100/75 italic mt-1">
                            “{entry.rawTranscript}”
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <div
                            className={`text-base font-bold font-mono ${
                              isCreditIn ? 'text-emerald-400' : 'text-amber-200'
                            }`}
                          >
                            {isCreditIn ? '-' : '+'}
                            {formatINR(
                              isSplit && entry.splitDetails
                                ? entry.splitDetails.kadamAmount
                                : entry.amount,
                              isMasked
                            )}
                          </div>
                          {isSplit && entry.splitDetails && (
                            <div className="text-[10px] text-emerald-200 font-mono">
                              Bill {formatINR(entry.splitDetails.totalAmount, isMasked)} · Paid{' '}
                              {formatINR(entry.splitDetails.paidAmount, isMasked)}{' '}
                              {entry.splitDetails.paidChannel}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Itemized Kirana Lines */}
                      {entry.items && entry.items.length > 0 && (
                        <div className="mt-2.5 pt-2 border-t border-white/10 space-y-1">
                          {entry.items.map((it, idx) => (
                            <div
                              key={`${entry.id}_${it.key}_${idx}`}
                              className="flex items-center justify-between text-xs text-emerald-50/90"
                            >
                              <span>
                                {it.nameEn} <span className="opacity-70">({it.nameMl})</span> ×{' '}
                                {it.qty} {it.unit}
                              </span>
                              <span className="font-mono">
                                {formatINR(it.lineTotal, isMasked)}
                                {shopProfile.taxMode === 'regular_gst' && (
                                  <span className="text-[10px] opacity-75 ml-1">
                                    [{it.gstSlab}% · HSN {it.hsn}]
                                  </span>
                                )}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Footer: Timestamp + Mode-Specific Tax Tag */}
                      <div className="mt-2 pt-1.5 flex items-center justify-between text-[10px] text-emerald-100/70">
                        <span>
                          {shopProfile.taxMode === 'regular_gst' && taxInfo.totalGst > 0
                            ? `CGST ${formatINR(taxInfo.cgstTotal, isMasked)} + SGST ${formatINR(
                                taxInfo.sgstTotal,
                                isMasked
                              )}`
                            : shopProfile.taxMode === 'composition' && taxInfo.compositionLiability > 0
                            ? `Sec 10 Comp (1%): ${formatINR(taxInfo.compositionLiability, isMasked)}`
                            : 'Zero Customer Tax Line'}
                        </span>
                        <span>
                          {new Date(entry.timestamp).toLocaleTimeString('en-IN', {
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Bottom Wispr Flow + Web Speech Dictation Bar */}
          <VoiceDictationBar
            customers={customers}
            itemRateMemory={itemRateMemory}
            activeCustomer={activeCustomer}
            lastActiveCustomer={lastActiveCustomer}
            localePref={shopProfile.languagePref || 'Manglish'}
            isMasked={isMasked}
            onSubmitUtterance={handleSubmitUtterance}
          />
        </main>
      </div>

      {/* Add Customer Modal */}
      {showAddCustomer && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateCustomer}
            className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-base font-bold text-white">Add Neighborhood Customer</h3>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Customer Full Name *</label>
              <input
                type="text"
                value={newCustName}
                onChange={(e) => setNewCustName(e.target.value)}
                placeholder="e.g. Unni Nair (KSEB)"
                autoFocus
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">10-Digit WhatsApp Phone</label>
              <input
                type="tel"
                value={newCustPhone}
                onChange={(e) => setNewCustPhone(e.target.value)}
                placeholder="e.g. 9847011223"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Neighborhood / Landmark</label>
              <input
                type="text"
                value={newCustArea}
                onChange={(e) => setNewCustArea(e.target.value)}
                placeholder="e.g. Temple East Nada"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddCustomer(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-xs cursor-pointer"
              >
                Save Customer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Legal WhatsApp Slip Generator Modal */}
      {slipCustomer && (
        <WhatsAppSlipModal
          customer={slipCustomer}
          shopProfile={shopProfile}
          entries={entries}
          onClose={() => setSlipCustomer(null)}
        />
      )}

      {/* Quiet-Hour Disambiguation & Shelf Rate Memory Drawer */}
      {showQuietQueue && (
        <QuietReviewPanel
          quietReviewQueue={quietReviewQueue}
          stockAlerts={stockAlerts}
          itemRateMemory={itemRateMemory}
          isMasked={isMasked}
          onResolveDuplicateCustomer={handleResolveDuplicateCustomer}
          onConfirmRateUpdate={handleConfirmRateUpdate}
          onDismissReviewItem={handleDismissReviewItem}
          onResolveStockAlert={handleResolveStockAlert}
          onClose={() => setShowQuietQueue(false)}
        />
      )}

      {/* Daily GST Closing & CA CSV Modal */}
      {showDailySummary && (
        <DailySummaryModal
          entries={entries}
          customers={customers}
          shopProfile={shopProfile}
          vaultMeta={vaultMeta}
          isMasked={isMasked}
          onUpdateTaxSettings={handleUpdateTaxSettings}
          onClose={() => setShowDailySummary(false)}
        />
      )}
    </div>
  );
}
