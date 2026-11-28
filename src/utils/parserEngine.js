import lexicon from '../data/malayalamLexicon.json' with { type: 'json' };
import gstRates from '../data/gstRates2026.json' with { type: 'json' };
import defaultPriceList from '../data/defaultPriceList.json' with { type: 'json' };

/**
 * Deterministic Kerala Kirana Voice & Text Parser (Zero LLM Math Hallucinations)
 * Works seamlessly with Wispr Flow dictation & Web Speech API (ml-IN / en-IN).
 *
 * Implements Three-Tier Price Resolution:
 * - Priority 1: Spoken price in the transaction ("2 kilo ari 56 vecham" or "ari 112 roopa") overrides saved rate
 *               and emits non-blocking `rateChangeSuggestions` ("Save ₹56/kg as new default?").
 * - Priority 2: If no price is spoken, auto-calculates `quantity × savedRate` from `itemPrices`.
 * - Priority 3: If the item is new/unknown and no rate is spoken, logs immediately with `ratePending: true`
 *               so it appears in Quiet-Hour Review without blocking the counter.
 */

const STOP_WORDS = new Set([
  'rupees', 'rupee', 'rs', 'inr', 'roopa', 'rooka', 'paisa', 'vecham', 'vechu', 'rate', 'nerakkil',
  'kadam', 'ezhuthu', 'ezhuthi', 'koduthu', 'thannu', 'adachu', 'kitti', 'theerthu',
  'baki', 'baakki', 'und', 'illa', 'stock', 'theernnu', 'saadhanam', 'sadhanam', 'kazhinju',
  'gpay', 'upi', 'cash', 'cheythu', 'ittu', 'clear', 'aakki', 'akki', 'on', 'credit',
  'pattupusthakam', 'pattu', 'chillar', 'chillara', 'change', 'pinne', 'athil', 'il', 'ninnu',
  'kilo', 'kg', 'gram', 'gm', 'ara', 'kaal', 'mukkal', 'onnara', 'randara', 'packet', 'pkt', 'pack',
  'kuppi', 'bottle', 'liter', 'litre', 'ltr', 'piece', 'pcs', 'nos', 'for', 'from', 'to', 'and', 'paid', 'gave',
  'വെച്ചം', 'വെച്ച്', 'നിരക്കിൽ', 'രൂപ', 'കടം', 'എഴുതു', 'ബാക്കി'
]);

const EXPLICIT_UNIT_PATTERN =
  'kilo|kg|gram|gm|g|liter|litre|ltr|packet|pkt|pack|kuppi|bottle|piece|pcs|nos|കിലോ|പാക്കറ്റ്|കുപ്പി|ഗ്രാം|ലിറ്റർ|എണ്ണം';

function normalizeInput(raw) {
  return String(raw || '')
    .replace(/[₹,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeUnitToken(rawUnit, fallbackUnit = 'pcs') {
  const u = String(rawUnit || '').toLowerCase();
  if (['gram', 'gm', 'g', 'ഗ്രാം'].includes(u)) return 'gm';
  if (['kilo', 'kg', 'കിലോ'].includes(u)) return 'kg';
  if (['liter', 'litre', 'ltr', 'ലിറ്റർ'].includes(u)) return 'ltr';
  if (['packet', 'pkt', 'pack', 'പാക്കറ്റ്'].includes(u)) return 'packet';
  if (['kuppi', 'bottle', 'കുപ്പി'].includes(u)) return 'bottle';
  if (['piece', 'pcs', 'nos', 'എണ്ണം'].includes(u)) return 'pcs';
  return fallbackUnit;
}

/**
 * Step 1: Self-Correction Handler
 * Discards immediately preceding phrase before `alla`, `maatti`, `sorry`, `athalla`, `sherikkum`.
 */
export function applySelfCorrection(rawText) {
  let working = normalizeInput(rawText);
  const triggers = lexicon.selfCorrectionTriggers;
  let selfCorrectionApplied = false;
  const discardedFragments = [];

  const itemCorrectionRegex = new RegExp(
    `(\\b\\d+(?:\\.\\d+)?\\s*(?:kilo|kg|packet|pkt|kuppi|bottle|liter|ltr)?\\s*[a-zA-Z\\u0D00-\\u0D7F]+)\\s+(?:${triggers.join('|')})\\b`,
    'giu'
  );
  working = working.replace(itemCorrectionRegex, (_, discarded) => {
    selfCorrectionApplied = true;
    discardedFragments.push(discarded.trim());
    return ' ';
  });

  const tokens = working.split(/\s+/).filter(Boolean);
  const triggerSet = new Set(triggers.map((t) => t.toLowerCase()));
  const cleanedTokens = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const cleanTok = tokens[i].toLowerCase().replace(/[.,!?]/g, '');
    if (triggerSet.has(cleanTok)) {
      selfCorrectionApplied = true;
      if (cleanedTokens.length > 0) {
        const prev = cleanedTokens[cleanedTokens.length - 1];
        const prevLower = prev.toLowerCase();
        if (
          cleanedTokens.length >= 2 &&
          !/^\d+(\.\d+)?$/.test(prevLower) &&
          /^\d+(\.\d+)?$/.test(cleanedTokens[cleanedTokens.length - 2])
        ) {
          const poppedItem = cleanedTokens.pop();
          const poppedNum = cleanedTokens.pop();
          discardedFragments.push(`${poppedNum} ${poppedItem}`);
        } else {
          const popped = cleanedTokens.pop();
          discardedFragments.push(popped);
        }
      }
      continue;
    }
    cleanedTokens.push(tokens[i]);
  }

  return {
    cleanedText: cleanedTokens.join(' ').replace(/\s+/g, ' ').trim(),
    selfCorrectionApplied,
    discardedFragments
  };
}

/**
 * Step 2: Convert standalone Malayalam number words ("randu kilo" -> "2 kilo")
 */
function replaceMalayalamNumberWords(text) {
  let out = text;
  for (const [word, num] of Object.entries(lexicon.numberWords)) {
    const regex = new RegExp(`(^|\\s)${word}(?=\\s|$)`, 'giu');
    out = out.replace(regex, `$1${num}`);
  }
  return out;
}

function detectPaymentChannel(lowerText) {
  for (const kw of lexicon.paymentModes.UPI) {
    if (lowerText.includes(kw)) return 'UPI';
  }
  return 'CASH';
}

function detectSplitClause(text) {
  const lower = text.toLowerCase();

  const ilMatch = lower.match(
    /(\d+(?:\.\d+)?)\s*(?:-il|il|-ൽ|ൽ|athil|അതിൽ)\s*(\d+(?:\.\d+)?)/u
  );
  if (
    ilMatch &&
    /(baki|baakki|ബാക്കി|kadam|കടം|ezhuthu|എഴുതു)/iu.test(lower)
  ) {
    const total = Number(ilMatch[1]);
    const paid = Number(ilMatch[2]);
    if (total > paid && paid >= 0) {
      const kadam = Number((total - paid).toFixed(2));
      return {
        isSplit: true,
        totalAmount: total,
        paidAmount: paid,
        paidChannel: detectPaymentChannel(lower),
        kadamAmount: kadam
      };
    }
  }

  const twoNumSplit = lower.match(
    /(\d+(?:\.\d+)?)\s*(?:gpay|upi|cash|thannu|cheythu|ittu)[^0-9]+(?:pinne|baki|baakki|പിന്നെ|ബാക്കി)\s*(\d+(?:\.\d+)?)\s*(?:kadam|ezhuthu|pattu|കടം|എഴുതു)/iu
  );
  if (twoNumSplit) {
    const paid = Number(twoNumSplit[1]);
    const kadam = Number(twoNumSplit[2]);
    return {
      isSplit: true,
      totalAmount: Number((paid + kadam).toFixed(2)),
      paidAmount: paid,
      paidChannel: detectPaymentChannel(lower),
      kadamAmount: kadam
    };
  }

  return null;
}

/**
 * Builds unified known-item catalog merging owner's `itemPrices`, `itemRateMemory`, and `lexicon.items`.
 */
function buildUnifiedCatalog(itemPrices = [], itemRateMemory = {}) {
  const catalogMap = new Map();
  const basePriceList = Array.isArray(itemPrices) && itemPrices.length > 0 ? itemPrices : defaultPriceList;

  // 1. Seed from lexicon items first (for extended items like battery, cola, toothpaste, etc.)
  for (const lex of lexicon.items) {
    const gstMeta = gstRates.itemMappings[lex.key] || gstRates.itemMappings.general_18;
    const mem = itemRateMemory[lex.key];
    catalogMap.set(lex.key, {
      id: lex.key,
      key: lex.key,
      nameEn: lex.nameEn,
      nameMl: lex.nameMl,
      displayName: lex.nameEn,
      aliases: [...lex.aliases],
      unit: mem?.unit || lex.defaultUnit,
      savedRate: mem?.rate !== undefined ? Number(mem.rate) : Number(lex.defaultRate),
      gstSlab: gstMeta.slab,
      hsn: gstMeta.hsn,
      inPriceList: false
    });
  }

  // 2. Overlay owner's weekly `itemPrices` (takes precedence!)
  for (const p of basePriceList) {
    if (!p || !p.id) continue;
    const existing = catalogMap.get(p.id);
    const gstMeta = gstRates.itemMappings[p.id] || { slab: p.gstSlab ?? 5, hsn: p.hsn || '9999' };
    catalogMap.set(p.id, {
      id: p.id,
      key: p.id,
      nameEn: existing?.nameEn || p.name,
      nameMl: existing?.nameMl || p.name,
      displayName: p.name || existing?.nameEn || p.id,
      aliases: Array.from(
        new Set([...(existing?.aliases || []), ...(p.aliases || []), p.id, p.name || ''].filter(Boolean))
      ),
      unit: p.unit || existing?.unit || 'pcs',
      savedRate: Number(p.rate ?? 0),
      gstSlab: Number(p.gstSlab ?? gstMeta.slab ?? 5),
      hsn: p.hsn || gstMeta.hsn || '9999',
      inPriceList: true
    });
  }

  return Array.from(catalogMap.values());
}

/**
 * Step 5: Extract Known & Unknown Kirana Items + Three-Tier Price Resolution
 */
function extractItemsAndThreeTierRates(text, { itemPrices = [], itemRateMemory = {}, customerTokens = new Set() } = {}) {
  let working = text;
  const matchedItems = [];
  const catalog = buildUnifiedCatalog(itemPrices, itemRateMemory);

  const allAliases = [];
  for (const item of catalog) {
    for (const alias of item.aliases) {
      allAliases.push({ alias: alias.toLowerCase().trim(), item });
    }
  }
  allAliases.sort((a, b) => b.alias.length - a.alias.length);

  // Pass 1: Match known items in catalog
  for (const { alias, item } of allAliases) {
    if (!alias) continue;
    const escapedAlias = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const aliasRegex = new RegExp(`(^|\\s|,)${escapedAlias}(?=\\s|,|$)`, 'iu');
    if (!aliasRegex.test(working)) continue;
    if (matchedItems.some((m) => m.key === item.key)) continue;

    let qty = 1;
    let unit = item.unit;
    let spokenUnitRate = null;

    // Detect explicit unit price attached to this item: e.g. "2 kilo ari 56 vecham" or "ari @ 56"
    const vechamRegex = new RegExp(
      `(?:(\\d+(?:\\.\\d+)?)\\s*(${EXPLICIT_UNIT_PATTERN})?\\s*)?${escapedAlias}\\s*(?:@\\s*(\\d+(?:\\.\\d+)?)|(\\d+(?:\\.\\d+)?)\\s*(?:roopa\\s*|rs\\s*)?(?:vecham|vechu|rate|nerakkil|വെച്ചം|വെച്ച്|നിരക്കിൽ))`,
      'iu'
    );
    const vechamMatch = working.match(vechamRegex);

    if (vechamMatch) {
      if (vechamMatch[1]) {
        qty = Number(vechamMatch[1]);
      }
      if (vechamMatch[2]) {
        const normU = normalizeUnitToken(vechamMatch[2], item.unit);
        if (normU === 'gm' && item.unit === 'kg') {
          qty = Number((qty / 1000).toFixed(3));
          unit = 'kg';
        } else {
          unit = normU;
        }
      }
      spokenUnitRate = Number(vechamMatch[3] || vechamMatch[4]);
      working = working.replace(vechamMatch[0], ' ');
    } else {
      // Check fractional quantities before alias ("ara kilo velichenna")
      let foundFractional = false;
      for (const frac of lexicon.fractionalQuantities) {
        const fracPattern = new RegExp(
          `${frac.phrase.replace(/\s+/g, '\\s+')}\\s+${escapedAlias}`,
          'iu'
        );
        if (fracPattern.test(working)) {
          qty = frac.qty;
          unit = frac.unit;
          foundFractional = true;
          working = working.replace(fracPattern, ' ');
          break;
        }
      }

      if (!foundFractional) {
        // "<qty> <unit?> <alias>" OR "<alias> <qty> <explicit_unit>"
        // Requiring an explicit unit on `afterMatch` ensures "ari 112 roopa" treats 112 as price, NOT 112 kg!
        const beforeMatch = working.match(
          new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${EXPLICIT_UNIT_PATTERN})?\\s*${escapedAlias}`, 'iu')
        );
        const afterMatch = !beforeMatch
          ? working.match(
              new RegExp(`${escapedAlias}\\s*(\\d+(?:\\.\\d+)?)\\s*(${EXPLICIT_UNIT_PATTERN})\\b`, 'iu')
            )
          : null;

        const qtyMatch = beforeMatch || afterMatch;
        if (qtyMatch) {
          qty = Number(qtyMatch[1]);
          if (qtyMatch[2]) {
            const normU = normalizeUnitToken(qtyMatch[2], item.unit);
            if (normU === 'gm' && item.unit === 'kg') {
              qty = Number((qty / 1000).toFixed(3));
              unit = 'kg';
            } else {
              unit = normU;
            }
          }
          working = working.replace(qtyMatch[0], ' ');
        } else {
          working = working.replace(aliasRegex, ' ');
        }
      }
    }

    const savedRate = Number(item.savedRate || 0);
    let unitRate = savedRate;
    let priceTier = 2;
    let ratePending = false;

    if (spokenUnitRate !== null && spokenUnitRate > 0) {
      // Priority 1: Spoken unit rate ("56 vecham")
      unitRate = spokenUnitRate;
      priceTier = 1;
    } else if (savedRate > 0) {
      // Priority 2: Auto-calculate from Item Price List
      unitRate = savedRate;
      priceTier = 2;
    } else {
      // Priority 3: Saved rate is 0 / unset and no rate spoken
      unitRate = 0;
      priceTier = 3;
      ratePending = true;
    }

    matchedItems.push({
      id: item.id,
      key: item.key,
      name: item.displayName,
      nameEn: item.nameEn,
      nameMl: item.nameMl,
      qty,
      unit,
      savedRate,
      unitRate,
      lineTotal: Number((qty * unitRate).toFixed(2)),
      priceTier,
      ratePending,
      isNewItem: false,
      gstSlab: item.gstSlab,
      hsn: item.hsn
    });
  }

  // Pass 2: Detect NEW / Unknown Kirana Items when accompanied by an explicit unit or fractional quantity
  // Example: "Fathima Teacher 2 packet maggi kadam" or "3 kilo kadala 90 vecham"
  const unknownItemRegex = new RegExp(
    `(\\d+(?:\\.\\d+)?)\\s*(${EXPLICIT_UNIT_PATTERN})\\s+([A-Za-z\\u0D00-\\u0D7F]{3,})(?:\\s+(\\d+(?:\\.\\d+)?)\\s*(?:roopa\\s*|rs\\s*)?(?:vecham|vechu|rate|വെച്ചം))?`,
    'giu'
  );

  let unkMatch;
  while ((unkMatch = unknownItemRegex.exec(working)) !== null) {
    const rawQty = Number(unkMatch[1]);
    const rawUnit = normalizeUnitToken(unkMatch[2], 'pcs');
    const rawWord = unkMatch[3].trim();
    const rawWordLower = rawWord.toLowerCase();
    const explicitVechamRate = unkMatch[4] ? Number(unkMatch[4]) : null;

    if (STOP_WORDS.has(rawWordLower) || customerTokens.has(rawWordLower)) {
      continue;
    }

    const cleanId = rawWordLower.replace(/[^a-z0-9\u0D00-\u0D7F]+/gu, '_');
    const displayTitle = rawWord.charAt(0).toUpperCase() + rawWord.slice(1);

    const hasSpokenVecham = explicitVechamRate !== null && explicitVechamRate > 0;
    const unitRate = hasSpokenVecham ? explicitVechamRate : 0;

    matchedItems.push({
      id: cleanId,
      key: cleanId,
      name: displayTitle,
      nameEn: displayTitle,
      nameMl: displayTitle,
      qty: rawQty,
      unit: rawUnit,
      savedRate: 0,
      unitRate,
      lineTotal: Number((rawQty * unitRate).toFixed(2)),
      priceTier: hasSpokenVecham ? 1 : 3,
      ratePending: !hasSpokenVecham,
      isNewItem: true,
      gstSlab: 5,
      hsn: '9999'
    });

    working = working.replace(unkMatch[0], ' ');
  }

  return { matchedItems, remainingTextAfterItems: working };
}

/**
 * Step 6: Resolve Customer via Pronoun Coreference, Case-Suffix Stripping & Duplicate Neighborhood Check
 */
function resolveCustomerEntity(cleanedText, customers = [], context = {}) {
  const lower = cleanedText.toLowerCase();
  const tokens = cleanedText.split(/[\s,]+/).filter(Boolean);

  for (const tok of tokens) {
    const cleanTok = tok.toLowerCase().replace(/[.,!?]/g, '');
    if (lexicon.pronouns.includes(cleanTok)) {
      const target = context.activeCustomer || context.lastActiveCustomer || null;
      if (target) {
        return {
          customer: target,
          resolvedVia: 'pronoun_coreference',
          pronounUsed: tok,
          caseDirectionHint: cleanTok.endsWith('nu') || cleanTok.endsWith('kku') ? 'dative_out' : null,
          ambiguousCandidates: [],
          unresolvedPronoun: false
        };
      }
      return {
        customer: null,
        resolvedVia: 'unresolved_pronoun',
        pronounUsed: tok,
        caseDirectionHint: null,
        ambiguousCandidates: [],
        unresolvedPronoun: true
      };
    }
  }

  let caseDirectionHint = null;
  let extractedNameCandidate = null;

  const ablativeMatch = cleanedText.match(
    /\b([A-Za-z\u0D00-\u0D7F]+?)(?:-il|-yil|il|yil|-ൽ|ൽ)\s+(?:ninnu|നിന്ന്)\b/iu
  );
  if (ablativeMatch) {
    extractedNameCandidate = ablativeMatch[1];
    caseDirectionHint = 'ablative_in';
  }

  const sortedCustomers = [...customers].sort((a, b) => b.name.length - a.name.length);
  for (const cust of sortedCustomers) {
    const custLower = cust.name.toLowerCase();
    if (lower.includes(custLower)) {
      if (!caseDirectionHint) {
        if (new RegExp(`${custLower}(?:-inu|-nu|inu|nu|-ukku|-kku|ukku|kku)\\b`, 'iu').test(lower)) {
          caseDirectionHint = 'dative_out';
        }
      }
      return {
        customer: cust,
        resolvedVia: 'exact_full_name',
        pronounUsed: null,
        caseDirectionHint,
        ambiguousCandidates: [],
        unresolvedPronoun: false
      };
    }
  }

  const candidateRoots = [];
  if (extractedNameCandidate) {
    candidateRoots.push(extractedNameCandidate);
  }

  for (const rawTok of tokens) {
    const tok = rawTok.replace(/[.,!?]/g, '');
    const tokLower = tok.toLowerCase();
    if (/^\d/.test(tokLower) || STOP_WORDS.has(tokLower) || tokLower.length < 3) continue;

    let root = tok;
    if (/(?:-inu|-ukku|-nu|-kku)$/i.test(tok)) {
      root = tok.replace(/(?:-inu|-ukku|-nu|-kku)$/i, '');
      if (!caseDirectionHint) caseDirectionHint = 'dative_out';
    } else if (/(?:inu|ukku)$/i.test(tok) && tok.length > 5) {
      root = tok.replace(/(?:inu|ukku)$/i, '');
      if (!caseDirectionHint) caseDirectionHint = 'dative_out';
    } else if (/(?:nu|kku)$/i.test(tok) && tok.length > 4 && !['moonnu', 'anchu'].includes(tokLower)) {
      root = tok.replace(/(?:nu|kku)$/i, '');
      if (!caseDirectionHint) caseDirectionHint = 'dative_out';
    } else if (/(?:ന്|ക്ക്|ിന്)$/.test(tok)) {
      root = tok.replace(/(?:ന്|ക്ക്|ിന്)$/, '');
      if (!caseDirectionHint) caseDirectionHint = 'dative_out';
    }
    candidateRoots.push(root);
  }

  for (const root of candidateRoots) {
    const rootLower = root.toLowerCase();
    if (STOP_WORDS.has(rootLower) || rootLower.length < 2) continue;

    const matches = customers.filter((c) => {
      const parts = c.name.toLowerCase().split(/[\s()]+/).filter(Boolean);
      const aliasList = (c.aliases || []).map((a) => a.toLowerCase());
      return (
        parts.some((p) => p === rootLower || (rootLower.length >= 4 && p.startsWith(rootLower))) ||
        aliasList.includes(rootLower)
      );
    });

    if (matches.length === 1) {
      return {
        customer: matches[0],
        resolvedVia: 'case_stem_match',
        pronounUsed: null,
        caseDirectionHint,
        ambiguousCandidates: [],
        unresolvedPronoun: false
      };
    }

    if (matches.length > 1) {
      return {
        customer: matches[0],
        spokenRootName: root,
        resolvedVia: 'ambiguous_neighborhood_name',
        pronounUsed: null,
        caseDirectionHint,
        ambiguousCandidates: matches,
        unresolvedPronoun: false
      };
    }
  }

  if (context.activeCustomer) {
    return {
      customer: context.activeCustomer,
      resolvedVia: 'active_thread_context',
      pronounUsed: null,
      caseDirectionHint,
      ambiguousCandidates: [],
      unresolvedPronoun: false
    };
  }

  if (candidateRoots.length > 0) {
    const firstRoot = candidateRoots[0];
    const isKnownItemAlias = lexicon.items.some((it) =>
      it.aliases.some((al) => al.toLowerCase().split(' ').includes(firstRoot.toLowerCase()))
    );
    if (!isKnownItemAlias && !STOP_WORDS.has(firstRoot.toLowerCase())) {
      const formattedName = firstRoot.charAt(0).toUpperCase() + firstRoot.slice(1);
      return {
        customer: {
          id: `new_${formattedName.toLowerCase()}`,
          name: formattedName,
          phone: '',
          isNewCustomer: true,
          balance: 0
        },
        resolvedVia: 'new_customer_detected',
        pronounUsed: null,
        caseDirectionHint,
        ambiguousCandidates: [],
        unresolvedPronoun: false
      };
    }
  }

  return {
    customer: null,
    resolvedVia: 'none',
    pronounUsed: null,
    caseDirectionHint,
    ambiguousCandidates: [],
    unresolvedPronoun: false
  };
}

function classifyIntent(cleanedText, caseDirectionHint, splitInfo, matchedItems) {
  const lower = cleanedText.toLowerCase();

  if (
    lexicon.intents.stock_out.phrases.some((p) => lower.includes(p)) ||
    (matchedItems.length > 0 &&
      lexicon.intents.stock_out.tokens.some((t) => new RegExp(`(^|\\s)${t}(\\s|$)`, 'iu').test(lower)) &&
      !/\d/.test(lower))
  ) {
    return 'stock_out';
  }

  if (splitInfo?.isSplit) {
    return 'split_payment';
  }

  if (lexicon.intents.change_returned.phrases.some((p) => lower.includes(p))) {
    return 'change_returned';
  }

  if (
    caseDirectionHint === 'ablative_in' ||
    lexicon.intents.payment_received.phrases.some((p) => lower.includes(p)) ||
    lexicon.intents.payment_received.verbs.some((v) =>
      new RegExp(`(^|\\s)${v}(\\s|[.,!?]|$)`, 'iu').test(lower)
    )
  ) {
    return 'payment_received';
  }

  if (
    caseDirectionHint === 'dative_out' ||
    lexicon.intents.kadam_given.phrases.some((p) => lower.includes(p)) ||
    lexicon.intents.kadam_given.verbs.some((v) =>
      new RegExp(`(^|\\s)${v}(\\s|[.,!?]|$)`, 'iu').test(lower)
    ) ||
    matchedItems.length > 0
  ) {
    return 'kadam_given';
  }

  return 'kadam_given';
}

export function buildSpokenReadback(parsed, localePref = 'Manglish') {
  const custName = parsed.customer?.name || 'Customer';

  if (parsed.intent === 'stock_out') {
    const itemLabel = parsed.items[0]?.nameEn || 'Item';
    if (localePref === 'Malayalam') {
      return `${parsed.items[0]?.nameMl || itemLabel} സ്റ്റോക്ക് തീർന്നതായി രേഖപ്പെടുത്തി.`;
    }
    if (localePref === 'English') {
      return `Low stock alert logged for ${itemLabel}.`;
    }
    return `${itemLabel} stock theernnu alert save cheythu.`;
  }

  if (parsed.ratePending) {
    const pendingNames = parsed.items
      .filter((i) => i.ratePending)
      .map((i) => i.nameEn)
      .join(', ');
    if (localePref === 'English') {
      return `${custName}: Logged ${pendingNames} with rate pending for Quiet-Hour Review.`;
    }
    return `${custName}: ${pendingNames} rate pending aayi Quiet Review-il save cheythu.`;
  }

  if (parsed.intent === 'split_payment' && parsed.splitDetails) {
    const { totalAmount, paidAmount, paidChannel, kadamAmount } = parsed.splitDetails;
    if (localePref === 'Malayalam') {
      return `${custName}: ആകെ ${totalAmount} രൂപയിൽ ${paidAmount} ${paidChannel} കിട്ടി, ബാക്കി ${kadamAmount} രൂപ കടം എഴുതി.`;
    }
    if (localePref === 'English') {
      return `${custName}: Out of ${totalAmount} rupees, ${paidAmount} received via ${paidChannel}, and ${kadamAmount} added to credit.`;
    }
    return `${custName}: ${totalAmount}-il ${paidAmount} ${paidChannel} kitti, baki ${kadamAmount} roopa kadam ezhuthi.`;
  }

  if (parsed.intent === 'payment_received') {
    if (localePref === 'Malayalam') {
      return `${custName}ൽ നിന്ന് ${parsed.amount} രൂപ ${parsed.paymentChannel} തുക കിട്ടി.`;
    }
    if (localePref === 'English') {
      return `Received ${parsed.amount} rupees via ${parsed.paymentChannel} from ${custName}.`;
    }
    return `${custName}-il ninnu ${parsed.amount} roopa ${parsed.paymentChannel} kitti.`;
  }

  if (parsed.intent === 'change_returned') {
    if (localePref === 'Malayalam') {
      return `${custName}യ്ക്ക് ${parsed.amount} രൂപ ബാക്കി ചില്ലറ കൊടുത്തു.`;
    }
    if (localePref === 'English') {
      return `Returned ${parsed.amount} rupees counter change to ${custName}.`;
    }
    return `${custName}-nu ${parsed.amount} roopa baki chillar koduthu.`;
  }

  if (localePref === 'Malayalam') {
    return `${custName}യ്ക്ക് ${parsed.amount} രൂപ രേഖപ്പെടുത്തി.`;
  }
  if (localePref === 'English') {
    return `Added ${parsed.amount} rupees entry for ${custName}.`;
  }
  return `${custName}-nu ${parsed.amount} roopa ezhuthi.`;
}

export function speakReadback(text, enabled = true) {
  if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    const preferredVoice =
      voices.find((v) => v.lang === 'ml-IN') ||
      voices.find((v) => v.lang === 'en-IN') ||
      voices[0];
    if (preferredVoice) {
      utterance.voice = preferredVoice;
      utterance.lang = preferredVoice.lang;
    } else {
      utterance.lang = 'en-IN';
    }
    utterance.rate = 1.03;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Non-blocking
  }
}

/**
 * Parses Weekly Voice Batch Rate Updates in Settings:
 * e.g. "Velichenna 195, panchasara 48" -> [{ id: 'velichenna', oldRate: 190, newRate: 195, ... }, ...]
 */
export function parseWeeklyPriceUpdateUtterance(rawInput, itemPrices = []) {
  const { cleanedText } = applySelfCorrection(rawInput);
  if (!cleanedText) return [];

  const catalog = buildUnifiedCatalog(itemPrices, {});
  const updates = [];

  // Split by comma, "pinne", "and", or scan item aliases followed by number
  const allAliases = [];
  for (const item of catalog) {
    for (const al of item.aliases) {
      if (al && al.trim()) {
        allAliases.push({ alias: al.toLowerCase().trim(), item });
      }
    }
  }
  allAliases.sort((a, b) => b.alias.length - a.alias.length);

  let working = cleanedText.toLowerCase();
  for (const { alias, item } of allAliases) {
    if (updates.some((u) => u.id === item.id)) continue;
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(
      `(?:^|\\s|,)${escaped}\\s*(?:rate|vecham|@|:|-)?\\s*(\\d+(?:\\.\\d+)?)\\b`,
      'iu'
    );
    const match = working.match(regex);
    if (match) {
      const newRate = Number(match[1]);
      if (newRate > 0) {
        updates.push({
          id: item.id,
          name: item.displayName,
          unit: item.unit,
          gstSlab: item.gstSlab,
          oldRate: item.savedRate,
          newRate
        });
        working = working.replace(match[0], ' ');
      }
    }
  }

  return updates;
}

/**
 * Main Entry Point: Deterministic Utterance Parser with Three-Tier Price Resolution
 */
export function parseKiranaUtterance(
  rawInput,
  { customers = [], itemPrices = [], itemRateMemory = {}, context = {}, localePref = 'Manglish' } = {}
) {
  const rawTrimmed = normalizeInput(rawInput);
  if (!rawTrimmed) {
    return null;
  }

  // 1. Self-correction stripping ("alla", "maatti", "sorry")
  const { cleanedText, selfCorrectionApplied, discardedFragments } = applySelfCorrection(rawTrimmed);

  // 2. Malayalam number word normalization ("randu kilo" -> "2 kilo")
  const normalizedNumbersText = replaceMalayalamNumberWords(cleanedText);

  // 3. Split-payment detection ("500-il 200 GPay thannu, baki kadam")
  const splitDetails = detectSplitClause(normalizedNumbersText);

  // 4. Customer resolution first so customer name words are never mistaken for unknown kirana items
  const customerResolution = resolveCustomerEntity(normalizedNumbersText, customers, context);
  const customerTokens = new Set();
  if (customerResolution.customer?.name) {
    for (const part of customerResolution.customer.name.toLowerCase().split(/[\s()]+/)) {
      if (part) customerTokens.add(part);
    }
  }
  if (customerResolution.spokenRootName) {
    customerTokens.add(customerResolution.spokenRootName.toLowerCase());
  }

  // 5. Item extraction & Three-Tier Rate Resolution
  const { matchedItems, remainingTextAfterItems } = extractItemsAndThreeTierRates(
    normalizedNumbersText,
    { itemPrices, itemRateMemory, customerTokens }
  );

  // 6. Intent & Polysemy Classification
  const intent = classifyIntent(
    normalizedNumbersText,
    customerResolution.caseDirectionHint,
    splitDetails,
    matchedItems
  );

  // 7. Three-Tier Final Amount & Rate Change Suggestion Calculation
  let amount = 0;
  let clearedFullBalance = false;
  const lower = normalizedNumbersText.toLowerCase();

  // Stripcustomer stand numbers like "(Stand #4)" or split numbers if needed
  let leftoverWorking = remainingTextAfterItems;
  if (customerResolution.customer?.name) {
    const escapedCust = customerResolution.customer.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    leftoverWorking = leftoverWorking.replace(new RegExp(escapedCust, 'giu'), ' ');
  }
  const leftoverNums = (leftoverWorking.match(/\d+(?:\.\d+)?/g) || []).map(Number);

  if (intent === 'stock_out') {
    amount = 0;
  } else if (intent === 'split_payment' && splitDetails) {
    amount = splitDetails.totalAmount;
  } else if (leftoverNums.length > 0) {
    // Priority 1 (Total Price Spoken): e.g. "ari 112 roopa" or "2 kilo ari 112 roopa"
    amount = leftoverNums[leftoverNums.length - 1];

    if (matchedItems.length === 1 && matchedItems[0].qty > 0) {
      const item = matchedItems[0];
      const impliedUnitRate = Number((amount / item.qty).toFixed(2));
      matchedItems[0] = {
        ...item,
        unitRate: impliedUnitRate,
        lineTotal: amount,
        priceTier: 1,
        ratePending: false
      };
    }
  } else {
    // Sum Priority 1 (`vecham`) + Priority 2 (`quantity × savedRate`) + Priority 3 (`0` with `ratePending: true`)
    const itemsCalculatedSum = Number(
      matchedItems.reduce((acc, it) => acc + Number(it.lineTotal || 0), 0).toFixed(2)
    );
    if (itemsCalculatedSum > 0) {
      amount = itemsCalculatedSum;
    } else if (
      intent === 'payment_received' &&
      /(kadam theerthu|clear aakki|clear akki|കടം തീർത്തു|ക്ലിയർ ആക്കി)/iu.test(lower) &&
      customerResolution.customer?.balance > 0
    ) {
      amount = Number(customerResolution.customer.balance);
      clearedFullBalance = true;
    }
  }

  // Build non-blocking one-tap rate change pills ("Save ₹56/kg as new default?") for Priority 1 overrides
  const rateChangeSuggestions = [];
  for (const it of matchedItems) {
    if (
      it.priceTier === 1 &&
      it.unitRate > 0 &&
      (it.isNewItem || Math.abs(Number(it.unitRate) - Number(it.savedRate || 0)) >= 0.01)
    ) {
      rateChangeSuggestions.push({
        itemId: it.id || it.key,
        itemKey: it.key,
        itemName: it.name || it.nameEn,
        itemNameEn: it.nameEn,
        itemNameMl: it.nameMl,
        unit: it.unit,
        gstSlab: it.gstSlab,
        previousRate: Number(it.savedRate || 0),
        suggestedUnitRate: Number(it.unitRate)
      });
    }
  }

  const rateMemoryPrompt = rateChangeSuggestions[0] || null;
  const ratePending = matchedItems.some((it) => Boolean(it.ratePending));

  const paymentChannel =
    intent === 'payment_received'
      ? detectPaymentChannel(lower)
      : intent === 'split_payment'
      ? splitDetails.paidChannel
      : 'CREDIT';

  // Determine Quiet-Hour Review flags
  const reviewReasons = [];
  if (customerResolution.ambiguousCandidates.length > 1) {
    reviewReasons.push('duplicate_neighborhood_name');
  }
  if (customerResolution.unresolvedPronoun) {
    reviewReasons.push('unresolved_pronoun');
  }
  if (intent !== 'stock_out' && !customerResolution.customer) {
    reviewReasons.push('missing_customer');
  }
  if (ratePending) {
    reviewReasons.push('rate_pending');
  } else if (intent !== 'stock_out' && amount <= 0) {
    reviewReasons.push('missing_amount');
  }

  const needsQuietReview = reviewReasons.length > 0;
  const confidence = needsQuietReview ? 0.65 : selfCorrectionApplied ? 0.94 : 0.98;

  const parsedResult = {
    rawInput: rawTrimmed,
    cleanedText: normalizedNumbersText,
    intent,
    amount,
    paymentChannel,
    splitDetails,
    items: matchedItems,
    customer: customerResolution.customer,
    customerResolvedVia: customerResolution.resolvedVia,
    pronounUsed: customerResolution.pronounUsed,
    ambiguousCandidates: customerResolution.ambiguousCandidates,
    spokenRootName: customerResolution.spokenRootName || null,
    caseDirectionHint: customerResolution.caseDirectionHint,
    selfCorrectionApplied,
    discardedFragments,
    clearedFullBalance,
    ratePending,
    rateChangeSuggestions,
    rateMemoryPrompt,
    needsQuietReview,
    reviewReasons,
    confidence
  };

  parsedResult.readbackText = buildSpokenReadback(parsedResult, localePref);
  return parsedResult;
}
