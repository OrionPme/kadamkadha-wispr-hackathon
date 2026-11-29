import React, { useState, useMemo } from 'react';
import {
  Check,
  X,
  Plus,
  Trash2,
  BookmarkCheck,
  User,
  Sparkles
} from 'lucide-react';
import { formatINR } from '../utils/cryptoVault.js';

const UNITS = ['kg', 'ltr', 'packet', 'pcs', 'bottle', 'gm'];

export default function EntryConfirmationCard({
  draft,
  customers = [],
  itemPrices = [],
  isMasked = false,
  onConfirm,
  onCancel
}) {
  // Resolve initial customer selection
  const [selectedCustomerId, setSelectedCustomerId] = useState(
    draft?.customer?.isNewCustomer ? '__new__' : draft?.customer?.id || '__new__'
  );
  const [customCustomerName, setCustomCustomerName] = useState(
    draft?.customer?.name || draft?.spokenRootName || 'Walk-in Customer'
  );

  // Editable item rows
  const [items, setItems] = useState(() =>
    (draft?.items || []).map((it, idx) => ({
      rowId: `${it.key || 'item'}_${idx}_${Date.now()}`,
      id: it.id || it.key || `custom_${idx}`,
      key: it.key || it.id || `custom_${idx}`,
      name: it.name || it.nameEn || 'Kirana Item',
      nameEn: it.nameEn || it.name || 'Kirana Item',
      nameMl: it.nameMl || it.name || '',
      qty: Number(it.qty ?? 1),
      unit: it.unit || 'pcs',
      savedRate: Number(it.savedRate || 0),
      unitRate: Number(it.unitRate ?? 0),
      gstSlab: Number(it.gstSlab ?? 5),
      hsn: it.hsn || '9999',
      isNewItem: Boolean(it.isNewItem)
    }))
  );

  // Manual total only used when there are 0 itemized rows (e.g. "Fathima Teacher 250 kadam")
  const [manualAmount, setManualAmount] = useState(Number(draft?.amount || 0));
  const [saveChangedRatesToWeeklyList, setSaveChangedRatesToWeeklyList] = useState(false);

  const priceMap = useMemo(() => {
    const map = new Map();
    for (const p of itemPrices) {
      map.set(p.id, p);
    }
    return map;
  }, [itemPrices]);

  const computedTotal = useMemo(() => {
    if (items.length === 0) {
      return Number(manualAmount || 0);
    }
    return Number(
      items.reduce((sum, it) => sum + Number(it.qty || 0) * Number(it.unitRate || 0), 0).toFixed(2)
    );
  }, [items, manualAmount]);

  // Detect any unit price changes compared to saved weekly Item Price List
  const changedRateItems = useMemo(() => {
    const list = [];
    for (const it of items) {
      const cleanId = (it.id || it.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')).trim();
      const savedEntry = priceMap.get(cleanId);
      const savedRate = savedEntry ? Number(savedEntry.rate || 0) : Number(it.savedRate || 0);
      const currentRate = Number(it.unitRate || 0);
      if (currentRate > 0 && Math.abs(currentRate - savedRate) >= 0.01) {
        list.push({
          itemId: cleanId,
          itemKey: cleanId,
          itemName: it.name.trim() || 'Item',
          itemNameEn: it.name.trim() || 'Item',
          unit: it.unit || 'pcs',
          gstSlab: Number(it.gstSlab ?? 5),
          previousRate: savedRate,
          suggestedUnitRate: currentRate
        });
      }
    }
    return list;
  }, [items, priceMap]);

  const updateItemRow = (rowId, field, value) => {
    setItems((prev) =>
      prev.map((row) => {
        if (row.rowId !== rowId) return row;
        if (field === 'name') {
          const matchedPriceItem = itemPrices.find(
            (p) =>
              p.name.toLowerCase() === value.toLowerCase().trim() ||
              p.aliases?.some((a) => a.toLowerCase() === value.toLowerCase().trim())
          );
          if (matchedPriceItem) {
            return {
              ...row,
              id: matchedPriceItem.id,
              key: matchedPriceItem.id,
              name: matchedPriceItem.name,
              nameEn: matchedPriceItem.name,
              unit: matchedPriceItem.unit,
              savedRate: matchedPriceItem.rate,
              unitRate: row.unitRate || matchedPriceItem.rate,
              gstSlab: matchedPriceItem.gstSlab
            };
          }
          const slug = value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '_') || row.id;
          return { ...row, id: slug, key: slug, name: value, nameEn: value };
        }
        return { ...row, [field]: value };
      })
    );
  };

  const handleAddRow = () => {
    setItems((prev) => [
      ...prev,
      {
        rowId: `new_${Date.now()}`,
        id: `item_${Date.now()}`,
        key: `item_${Date.now()}`,
        name: '',
        nameEn: '',
        nameMl: '',
        qty: 1,
        unit: 'kg',
        savedRate: 0,
        unitRate: 0,
        gstSlab: 5,
        hsn: '9999',
        isNewItem: true
      }
    ]);
  };

  const handleRemoveRow = (rowId) => {
    setItems((prev) => prev.filter((r) => r.rowId !== rowId));
  };

  const handleConfirmSubmit = (e) => {
    e.preventDefault();
    let finalCustomer = customers.find((c) => c.id === selectedCustomerId) || null;
    if (!finalCustomer) {
      const formatted = customCustomerName.trim() || 'Walk-in Customer';
      finalCustomer = {
        id: `new_${formatted.toLowerCase().replace(/\s+/g, '_')}`,
        name: formatted,
        phone: '',
        isNewCustomer: true,
        balance: 0
      };
    }

    const finalizedItems = items
      .filter((r) => r.name.trim() !== '')
      .map((r) => {
        const q = Number(r.qty || 0);
        const rate = Number(r.unitRate || 0);
        const isPending = rate <= 0;
        return {
          id: r.id,
          key: r.key,
          name: r.name.trim(),
          nameEn: r.nameEn?.trim() || r.name.trim(),
          nameMl: r.nameMl || r.name.trim(),
          qty: q,
          unit: r.unit,
          savedRate: r.savedRate,
          unitRate: rate,
          lineTotal: Number((q * rate).toFixed(2)),
          ratePending: isPending,
          gstSlab: r.gstSlab,
          hsn: r.hsn
        };
      });

    onConfirm({
      ...draft,
      customer: finalCustomer,
      items: finalizedItems,
      amount: computedTotal,
      ratePending: finalizedItems.some((i) => i.ratePending),
      rateChangeSuggestions: saveChangedRatesToWeeklyList ? [] : changedRateItems,
      ratesToSaveImmediately: saveChangedRatesToWeeklyList ? changedRateItems : []
    });
  };

  return (
    <form
      onSubmit={handleConfirmSubmit}
      className="mx-3 sm:mx-4 mb-2 rounded-2xl bg-slate-900/98 border-2 border-emerald-500/60 shadow-2xl p-3.5 sm:p-4 space-y-3"
    >
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold uppercase">
            {draft?.intent === 'payment_received'
              ? 'PAYMENT RECEIVED'
              : draft?.intent === 'split_payment'
              ? 'SPLIT PAYMENT'
              : draft?.intent === 'change_returned'
              ? 'CHANGE RETURNED'
              : 'CREDIT SALE'}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[11px] font-semibold">
            <Sparkles className="w-3 h-3" />
            <span>Confirm Dictated Entry</span>
          </span>
          {changedRateItems.map((c) => (
            <span
              key={c.itemId}
              className="inline-flex items-center px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-200 border border-cyan-500/30 text-[11px] font-mono font-semibold"
            >
              3-Tier Override: ₹{c.previousRate} → ₹{c.suggestedUnitRate}/{c.unit}
            </span>
          ))}
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          title="Discard"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Ambiguous Neighborhood Quick-Tap Chips (if duplicate name like "Ramesh") */}
      {draft?.ambiguousCandidates?.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-amber-300 font-medium">Which {draft.spokenRootName}?</span>
          {draft.ambiguousCandidates.map((cand) => (
            <button
              key={cand.id}
              type="button"
              onClick={() => setSelectedCustomerId(cand.id)}
              className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition cursor-pointer ${
                selectedCustomerId === cand.id
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-semibold'
                  : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-emerald-500/50'
              }`}
            >
              {cand.name}
            </button>
          ))}
        </div>
      )}

      {/* Customer Inline Selector / Edit */}
      <div className="grid sm:grid-cols-2 gap-2.5">
        <div className="flex items-center gap-2">
          <User className="w-4 h-4 text-emerald-400 shrink-0" />
          <select
            value={selectedCustomerId}
            onChange={(e) => setSelectedCustomerId(e.target.value)}
            className="flex-1 px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
          >
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
            <option value="__new__">+ New / Custom Customer…</option>
          </select>
        </div>

        {selectedCustomerId === '__new__' && (
          <input
            type="text"
            value={customCustomerName}
            onChange={(e) => setCustomCustomerName(e.target.value)}
            placeholder="Enter customer name"
            className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
          />
        )}
      </div>

      {/* Inline Editable Items Table */}
      <div className="space-y-2">
        {items.length > 0 ? (
          <div className="space-y-1.5">
            <div className="grid grid-cols-12 gap-1.5 text-[10px] font-semibold uppercase text-slate-400 px-1">
              <span className="col-span-5">Item</span>
              <span className="col-span-2 text-center">Qty</span>
              <span className="col-span-2">Unit</span>
              <span className="col-span-2 text-right">Rate (₹)</span>
              <span className="col-span-1" />
            </div>

            {items.map((row) => (
              <div key={row.rowId} className="grid grid-cols-12 gap-1.5 items-center">
                <input
                  type="text"
                  value={row.name}
                  onChange={(e) => updateItemRow(row.rowId, 'name', e.target.value)}
                  placeholder="Item name"
                  className="col-span-5 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={row.qty}
                  onChange={(e) => updateItemRow(row.rowId, 'qty', e.target.value)}
                  className="col-span-2 px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-center font-mono text-white focus:outline-none focus:border-emerald-500"
                />
                <select
                  value={row.unit}
                  onChange={(e) => updateItemRow(row.rowId, 'unit', e.target.value)}
                  className="col-span-2 px-1.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                >
                  {UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={row.unitRate}
                  onChange={(e) => updateItemRow(row.rowId, 'unitRate', e.target.value)}
                  placeholder="₹0"
                  className="col-span-2 px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-right font-mono text-emerald-300 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveRow(row.rowId)}
                  className="col-span-1 flex justify-center text-slate-500 hover:text-rose-400 cursor-pointer"
                  title="Remove item"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 bg-slate-950/80 border border-slate-800 rounded-xl px-3 py-2">
            <span className="text-xs text-slate-300">Direct Amount (₹)</span>
            <input
              type="number"
              step="any"
              min="0"
              value={manualAmount}
              onChange={(e) => setManualAmount(e.target.value)}
              className="w-28 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-right font-mono text-sm text-emerald-300 focus:outline-none focus:border-emerald-500"
            />
          </div>
        )}

        <div className="flex items-center justify-between pt-0.5">
          <button
            type="button"
            onClick={handleAddRow}
            className="inline-flex items-center gap-1 text-[11px] text-emerald-400 hover:text-emerald-300 font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Item Line</span>
          </button>

          <div className="text-xs font-semibold text-slate-300">
            Total:{' '}
            <span className="text-sm font-bold font-mono text-emerald-400">
              {formatINR(computedTotal, isMasked)}
            </span>
          </div>
        </div>
      </div>

      {/* Optional Toggle to Save Changed Unit Price Back to Weekly Item Price List */}
      {changedRateItems.length > 0 && (
        <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 cursor-pointer">
          <input
            type="checkbox"
            checked={saveChangedRatesToWeeklyList}
            onChange={(e) => setSaveChangedRatesToWeeklyList(e.target.checked)}
            className="rounded border-slate-600 text-emerald-500 focus:ring-emerald-500"
          />
          <BookmarkCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-xs text-emerald-100">
            Save updated unit price to Weekly Item Price List (
            {changedRateItems
              .map((c) => `${c.itemName}: ₹${c.previousRate} → ₹${c.suggestedUnitRate}/${c.unit}`)
              .join(', ')}
            )
          </span>
        </label>
      )}

      {/* Footer Actions */}
      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs shadow-lg shadow-emerald-500/20 cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
          <span>Confirm &amp; Save to Ledger</span>
        </button>
      </div>
    </form>
  );
}
