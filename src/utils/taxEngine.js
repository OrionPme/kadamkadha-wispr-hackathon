import gstRates from '../data/gstRates2026.json' with { type: 'json' };

/**
 * 3-Mode Indian Tax Compliance, Legal WhatsApp Slip Builder & CA-Ready CSV Exporter
 *
 * Tax Modes:
 * 1. `small_shop`: Small Shop (< ₹40L turnover, No GST) -> Clean Estimate / Kadam Slip, ₹0 GST lines.
 * 2. `composition`: Composition Dealer (Sec 10 CGST Act, 1% Flat) -> Legal Bill of Supply, ₹0 customer tax, 1% internal turnover liability.
 * 3. `regular_gst`: Regular / Voluntary GST -> 15-digit GSTIN validated, itemized 50/50 CGST + SGST across 0%, 5%, 18%, 40% slabs.
 */

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export function validateGSTIN(gstin) {
  const normalized = String(gstin || '').trim().toUpperCase();
  if (!normalized) {
    return { valid: false, normalized, error: '15-digit GSTIN is required for Regular GST mode.' };
  }
  if (normalized.length !== 15) {
    return { valid: false, normalized, error: `GSTIN must be 15 characters (currently ${normalized.length}).` };
  }
  if (!GSTIN_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Invalid Indian GSTIN checksum/format (e.g. 32ABCDE1234F1Z5 for Kerala).'
    };
  }
  return { valid: true, normalized, stateCode: normalized.slice(0, 2), error: null };
}

/**
 * Calculates itemized tax breakdown for an entry based on the shop's active taxMode.
 * Prices spoken at retail kirana counters are MRP/inclusive in Regular GST mode (or taxable value split cleanly).
 */
export function calculateEntryTax(entry, taxMode = 'small_shop') {
  const grossAmount = Number(entry.amount || 0);
  if (
    grossAmount <= 0 ||
    entry.intent === 'payment_received' ||
    entry.intent === 'change_returned' ||
    entry.intent === 'stock_out'
  ) {
    return {
      taxMode,
      taxableValue: 0,
      cgstTotal: 0,
      sgstTotal: 0,
      totalGst: 0,
      compositionLiability: 0,
      slabBreakdown: {}
    };
  }

  if (taxMode === 'small_shop') {
    return {
      taxMode,
      taxableValue: grossAmount,
      cgstTotal: 0,
      sgstTotal: 0,
      totalGst: 0,
      compositionLiability: 0,
      slabBreakdown: {}
    };
  }

  if (taxMode === 'composition') {
    const compositionLiability = Number((grossAmount * gstRates.compositionFlatRate).toFixed(2));
    return {
      taxMode,
      taxableValue: grossAmount,
      cgstTotal: 0,
      sgstTotal: 0,
      totalGst: 0,
      compositionLiability,
      slabBreakdown: {}
    };
  }

  // Regular GST mode: split across 0%, 5%, 18%, 40% item lines (or default 5% kirana / 18% general if unitemized)
  const items = entry.items && entry.items.length > 0
    ? entry.items
    : [{ nameEn: 'General Kirana Supply', lineTotal: grossAmount, gstSlab: 5, hsn: '9999' }];

  const itemsSum = items.reduce((s, i) => s + Number(i.lineTotal || 0), 0) || grossAmount;
  const scaleFactor = itemsSum > 0 ? grossAmount / itemsSum : 1;

  let taxableTotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  const slabBreakdown = {};

  for (const item of items) {
    const lineGross = Number((Number(item.lineTotal || 0) * scaleFactor).toFixed(2));
    const slab = Number(item.gstSlab ?? 5);
    const exactHalfTax = slab > 0 ? (lineGross - lineGross / (1 + slab / 100)) / 2 : 0;
    const cgst = Number(exactHalfTax.toFixed(2));
    const sgst = cgst;
    const taxable = Number((lineGross - cgst - sgst).toFixed(2));

    taxableTotal += taxable;
    cgstTotal += cgst;
    sgstTotal += sgst;

    const key = String(slab);
    if (!slabBreakdown[key]) {
      slabBreakdown[key] = { slab, taxable: 0, cgst: 0, sgst: 0, gross: 0 };
    }
    slabBreakdown[key].taxable = Number((slabBreakdown[key].taxable + taxable).toFixed(2));
    slabBreakdown[key].cgst = Number((slabBreakdown[key].cgst + cgst).toFixed(2));
    slabBreakdown[key].sgst = Number((slabBreakdown[key].sgst + sgst).toFixed(2));
    slabBreakdown[key].gross = Number((slabBreakdown[key].gross + lineGross).toFixed(2));
  }

  return {
    taxMode,
    taxableValue: Number(taxableTotal.toFixed(2)),
    cgstTotal: Number(cgstTotal.toFixed(2)),
    sgstTotal: Number(sgstTotal.toFixed(2)),
    totalGst: Number((cgstTotal + sgstTotal).toFixed(2)),
    compositionLiability: 0,
    slabBreakdown
  };
}

/**
 * Generates Legal WhatsApp Slip text & wa.me URL tailored to the shop's 3-mode Indian tax registration.
 */
export function generateWhatsAppSlip({ customer, shopProfile, entries = [] }) {
  const mode = shopProfile?.taxMode || 'small_shop';
  const shopName = shopProfile?.shopName || 'Kadamkadha Store';
  const place = shopProfile?.location || 'Kerala';
  const dateStr = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });

  const recentEntries = entries.slice(-6);
  const lines = [];

  if (mode === 'small_shop') {
    lines.push(`🧾 *ESTIMATE / KADAM SLIP*`);
    lines.push(`*${shopName}*, ${place}`);
  } else if (mode === 'composition') {
    lines.push(`🧾 *BILL OF SUPPLY*`);
    lines.push(`*${shopName}*, ${place}`);
    if (shopProfile?.gstin) lines.push(`GSTIN: ${shopProfile.gstin}`);
    lines.push(`_(Composition Taxable Person, not eligible to collect tax on supplies — Sec 10 CGST Act)_`);
  } else {
    lines.push(`🧾 *TAX INVOICE (GST)*`);
    lines.push(`*${shopName}*, ${place}`);
    lines.push(`GSTIN: *${shopProfile?.gstin || '32ABCDE1234F1Z5'}*`);
  }

  lines.push(`Date: ${dateStr}`);
  lines.push(`Customer: *${customer.name}*`);
  lines.push(`────────────────────`);

  let totalCgst = 0;
  let totalSgst = 0;
  let totalTaxable = 0;

  if (recentEntries.length === 0) {
    lines.push(`No recent itemized entries today.`);
  } else {
    for (const entry of recentEntries) {
      const timeLabel = new Date(entry.timestamp).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit'
      });

      if (entry.intent === 'payment_received') {
        lines.push(`✅ ${timeLabel} Paid (${entry.paymentChannel}): -₹${entry.amount}`);
      } else if (entry.intent === 'split_payment' && entry.splitDetails) {
        lines.push(
          `🔸 ${timeLabel} Bill ₹${entry.splitDetails.totalAmount} (Paid ₹${entry.splitDetails.paidAmount} ${entry.splitDetails.paidChannel} | Kadam +₹${entry.splitDetails.kadamAmount})`
        );
      } else if (entry.intent === 'change_returned') {
        lines.push(`↩️ ${timeLabel} Change Returned: ₹${entry.amount}`);
      } else if (entry.intent === 'kadam_given') {
        const itemDesc =
          entry.items && entry.items.length > 0
            ? entry.items
                .map((it) => `${it.nameEn} (${it.qty} ${it.unit}${mode === 'regular_gst' ? ` @${it.gstSlab}% GST, HSN ${it.hsn}` : ''})`)
                .join(', ')
            : 'Kirana Kadam Supply';
        lines.push(`📌 ${timeLabel} ${itemDesc}: ₹${entry.amount}`);
      }

      if (mode === 'regular_gst') {
        const tax = calculateEntryTax(entry, 'regular_gst');
        totalTaxable += tax.taxableValue;
        totalCgst += tax.cgstTotal;
        totalSgst += tax.sgstTotal;
      }
    }
  }

  if (mode === 'regular_gst' && (totalCgst > 0 || totalSgst > 0)) {
    lines.push(`────────────────────`);
    lines.push(`Taxable Value: ₹${totalTaxable.toFixed(2)}`);
    lines.push(`CGST (Intrastate 50%): ₹${totalCgst.toFixed(2)}`);
    lines.push(`SGST (Kerala 50%): ₹${totalSgst.toFixed(2)}`);
  }

  lines.push(`────────────────────`);
  lines.push(`*Net Kadam Balance Due: ₹${Number(customer.balance || 0).toFixed(2)}*`);
  lines.push(`_Generated offline via Kadamkadha (കടംകഥ)_`);

  const text = lines.join('\n');
  const cleanDigits = String(customer.phone || '').replace(/\D/g, '');
  const waPhone = cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;
  const waUrl = waPhone
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;

  return {
    slipTitle:
      mode === 'small_shop'
        ? 'Estimate / Kadam Slip'
        : mode === 'composition'
        ? 'Composition Bill of Supply'
        : 'GST Tax Invoice',
    text,
    waUrl
  };
}

/**
 * Aggregates Daily Closing Summary & Slab-wise GST / Composition Turnover Liability
 */
export function computeDailySummary(entries = [], customers = [], shopProfile = {}) {
  const mode = shopProfile?.taxMode || 'small_shop';

  let grossSales = 0;
  let newKadamExtended = 0;
  let cashCollected = 0;
  let upiCollected = 0;
  let changeReturned = 0;
  let totalTaxable = 0;
  let totalCgst = 0;
  let totalSgst = 0;
  let compositionLiability = 0;

  const slabs = {
    0: { slab: 0, taxable: 0, cgst: 0, sgst: 0, gross: 0 },
    5: { slab: 5, taxable: 0, cgst: 0, sgst: 0, gross: 0 },
    18: { slab: 18, taxable: 0, cgst: 0, sgst: 0, gross: 0 },
    40: { slab: 40, taxable: 0, cgst: 0, sgst: 0, gross: 0 }
  };

  for (const entry of entries) {
    if (entry.intent === 'kadam_given') {
      grossSales += Number(entry.amount || 0);
      newKadamExtended += Number(entry.amount || 0);
    } else if (entry.intent === 'split_payment' && entry.splitDetails) {
      grossSales += Number(entry.splitDetails.totalAmount || 0);
      newKadamExtended += Number(entry.splitDetails.kadamAmount || 0);
      if (entry.splitDetails.paidChannel === 'UPI') {
        upiCollected += Number(entry.splitDetails.paidAmount || 0);
      } else {
        cashCollected += Number(entry.splitDetails.paidAmount || 0);
      }
    } else if (entry.intent === 'payment_received') {
      if (entry.paymentChannel === 'UPI') {
        upiCollected += Number(entry.amount || 0);
      } else {
        cashCollected += Number(entry.amount || 0);
      }
    } else if (entry.intent === 'change_returned') {
      changeReturned += Number(entry.amount || 0);
    }

    const tax = calculateEntryTax(entry, mode);
    totalTaxable += tax.taxableValue;
    totalCgst += tax.cgstTotal;
    totalSgst += tax.sgstTotal;
    compositionLiability += tax.compositionLiability;

    for (const [k, v] of Object.entries(tax.slabBreakdown || {})) {
      if (!slabs[k]) slabs[k] = { slab: Number(k), taxable: 0, cgst: 0, sgst: 0, gross: 0 };
      slabs[k].taxable = Number((slabs[k].taxable + v.taxable).toFixed(2));
      slabs[k].cgst = Number((slabs[k].cgst + v.cgst).toFixed(2));
      slabs[k].sgst = Number((slabs[k].sgst + v.sgst).toFixed(2));
      slabs[k].gross = Number((slabs[k].gross + v.gross).toFixed(2));
    }
  }

  const totalOutstandingBook = customers.reduce((sum, c) => sum + Math.max(0, Number(c.balance || 0)), 0);

  return {
    taxMode: mode,
    grossSales: Number(grossSales.toFixed(2)),
    newKadamExtended: Number(newKadamExtended.toFixed(2)),
    cashCollected: Number(cashCollected.toFixed(2)),
    upiCollected: Number(upiCollected.toFixed(2)),
    totalCollected: Number((cashCollected + upiCollected).toFixed(2)),
    changeReturned: Number(changeReturned.toFixed(2)),
    netCounterCash: Number((cashCollected - changeReturned).toFixed(2)),
    totalTaxable: Number(totalTaxable.toFixed(2)),
    totalCgst: Number(totalCgst.toFixed(2)),
    totalSgst: Number(totalSgst.toFixed(2)),
    totalGst: Number((totalCgst + totalSgst).toFixed(2)),
    compositionLiability: Number(compositionLiability.toFixed(2)),
    totalOutstandingBook: Number(totalOutstandingBook.toFixed(2)),
    slabs
  };
}

/**
 * 1-Click Offline CA-Ready CSV Export (UTF-8 BOM for Malayalam + Excel/TallyPrime)
 */
export function exportCAReadyCSV(entries = [], customers = [], shopProfile = {}) {
  const mode = shopProfile?.taxMode || 'small_shop';
  const custMap = new Map(customers.map((c) => [c.id, c]));

  const headers = [
    'Entry_ID',
    'Timestamp_IST',
    'Shop_Name',
    'Tax_Registration_Mode',
    'Shop_GSTIN',
    'Voucher_Document_Type',
    'Customer_Name',
    'Customer_Phone',
    'Transaction_Intent',
    'Payment_Channel',
    'Items_And_HSN',
    'Gross_Amount_INR',
    'Immediate_Paid_INR',
    'Kadam_Credit_Delta_INR',
    'Taxable_Value_INR',
    'CGST_INR',
    'SGST_INR',
    'Composition_1Pct_Liability_INR',
    'Raw_Voice_Transcript'
  ];

  const escapeCsv = (val) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const docType =
    mode === 'small_shop'
      ? 'Estimate_Kadam_Slip'
      : mode === 'composition'
      ? 'Bill_Of_Supply_Sec10'
      : 'GST_Tax_Invoice';

  const rows = entries.map((e) => {
    const cust = custMap.get(e.customerId);
    const tax = calculateEntryTax(e, mode);
    const itemsText = (e.items || [])
      .map((i) => `${i.nameEn} x${i.qty}${i.unit} [HSN:${i.hsn}|${i.gstSlab}%]`)
      .join('; ');

    let paidInr = 0;
    let kadamDelta = 0;
    if (e.intent === 'kadam_given') {
      kadamDelta = Number(e.amount || 0);
    } else if (e.intent === 'payment_received') {
      paidInr = Number(e.amount || 0);
      kadamDelta = -Number(e.amount || 0);
    } else if (e.intent === 'split_payment' && e.splitDetails) {
      paidInr = Number(e.splitDetails.paidAmount || 0);
      kadamDelta = Number(e.splitDetails.kadamAmount || 0);
    }

    return [
      e.id,
      new Date(e.timestamp).toLocaleString('en-IN'),
      shopProfile?.shopName || 'Kadamkadha Shop',
      mode,
      shopProfile?.gstin || 'UNREGISTERED',
      docType,
      cust?.name || e.customerName || 'Walk-in / Counter',
      cust?.phone || '',
      e.intent,
      e.paymentChannel || '',
      itemsText,
      Number(e.amount || 0).toFixed(2),
      paidInr.toFixed(2),
      kadamDelta.toFixed(2),
      tax.taxableValue.toFixed(2),
      tax.cgstTotal.toFixed(2),
      tax.sgstTotal.toFixed(2),
      tax.compositionLiability.toFixed(2),
      e.rawTranscript || ''
    ].map(escapeCsv).join(',');
  });

  const csvContent = `\uFEFF${headers.join(',')}\n${rows.join('\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const dateTag = new Date().toISOString().slice(0, 10);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `Kadamkadha_CA_Export_${dateTag}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
