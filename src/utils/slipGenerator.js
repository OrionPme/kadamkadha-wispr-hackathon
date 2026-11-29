/**
 * Simplified Customer-Facing WhatsApp Estimate Slip Generator
 *
 * Formats all customer WhatsApp slips strictly as a clean plain-text ESTIMATE SLIP showing ONLY:
 * 1. Shop name & location
 * 2. Slip number & date
 * 3. Customer name
 * 4. Itemized quantities, unit rates, and line amounts
 * 5. A single Total line
 *
 * Zero literal Markdown `*` asterisks, zero credit/kadam labels, and zero legal/tax disclaimers.
 */

export function buildSlipNumber(entries = [], date = new Date()) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const seq = String((entries.length || 0) + 1).padStart(3, '0');
  return `EST-${yyyy}${mm}${dd}-${seq}`;
}

function formatAmount(num) {
  const val = Number(num || 0);
  return Number.isInteger(val) ? `${val}` : val.toFixed(2);
}

function cleanSlipLabel(str) {
  return String(str || '')
    .replace(/\*/g, '')
    .replace(/\bkadam\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function generateEstimateSlip({
  customer,
  shopProfile = {},
  entries = [],
  singleEntry = null,
  slipNumber = null
}) {
  const now = new Date();
  const rawShopName = shopProfile?.shopName || 'Neighborhood Provision Store';
  const shopName = String(rawShopName).replace(/\*/g, '').trim();
  const location = cleanSlipLabel(shopProfile?.location || 'Kerala');
  const customerName = cleanSlipLabel(customer?.name || 'Customer');
  const resolvedSlipNo = slipNumber || buildSlipNumber(entries, now);
  const dateStr = now.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });

  // Collect itemized sale entries (exclude payment receipts, change returned, stock alerts)
  const sourceEntries = singleEntry
    ? [singleEntry]
    : entries
        .filter(
          (e) =>
            e.customerId === customer?.id &&
            (e.intent === 'kadam_given' || e.intent === 'split_payment')
        )
        .slice(-5);

  const itemLines = [];
  let grandTotal = 0;

  for (const entry of sourceEntries) {
    if (Array.isArray(entry.items) && entry.items.length > 0) {
      for (const it of entry.items) {
        const displayName = cleanSlipLabel(it.name || it.nameEn || 'Item') || 'Item';
        const qty = Number(it.qty || 1);
        const unit = cleanSlipLabel(it.unit || 'pcs') || 'pcs';
        const rate = Number(it.unitRate || 0);
        const lineAmt = Number(
          (it.lineTotal !== undefined ? Number(it.lineTotal) : qty * rate).toFixed(2)
        );
        grandTotal += lineAmt;
        itemLines.push(
          `• ${displayName}: ${qty} ${unit} × ₹${formatAmount(rate)} = ₹${formatAmount(lineAmt)}`
        );
      }
    } else {
      const entryAmt =
        entry.intent === 'split_payment' && entry.splitDetails
          ? Number(entry.splitDetails.totalAmount || entry.amount || 0)
          : Number(entry.amount || 0);
      if (entryAmt > 0) {
        grandTotal += entryAmt;
        itemLines.push(
          `• Store Provision Items: 1 lot × ₹${formatAmount(entryAmt)} = ₹${formatAmount(entryAmt)}`
        );
      }
    }
  }

  const lines = [
    `ESTIMATE SLIP`,
    `${shopName}, ${location}`,
    `Slip No: ${resolvedSlipNo} | Date: ${dateStr}`,
    `Customer: ${customerName}`,
    `────────────────────`
  ];

  if (itemLines.length === 0) {
    lines.push(`• No items listed: 0 × ₹0 = ₹0`);
  } else {
    lines.push(...itemLines);
  }

  lines.push(`────────────────────`);
  lines.push(`Total: ₹${Number(grandTotal).toFixed(2)}`);

  const text = lines.join('\n').replace(/\*/g, '');
  const cleanDigits = String(customer?.phone || '').replace(/\D/g, '');
  const waPhone = cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;
  const waUrl = waPhone
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;

  return {
    slipTitle: 'ESTIMATE SLIP',
    slipNumber: resolvedSlipNo,
    date: dateStr,
    total: Number(grandTotal.toFixed(2)),
    text,
    waUrl
  };
}
