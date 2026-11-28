import lexicon from '../data/malayalamLexicon.json' with { type: 'json' };
import gstRates from '../data/gstRates2026.json' with { type: 'json' };

/**
 * Deterministic Kerala Kirana Voice & Text Parser (Zero LLM Math Hallucinations)
 * Works seamlessly with Wispr Flow dictation in the bottom voice bar & Web Speech API (ml-IN / en-IN).
 *
 * Handles:
 * 1. Self-correction stripping (`alla`, `maatti`, `sorry`, `athalla`, `sherikkum`)
 * 2. Compound UPI + Kadam split clauses (`500-il 200 GPay thannu, baki kadam`)
 * 3. Pronoun coreference (`avan`, `aval`, `pulli`, `chetta`, `chechi`, `ikka`, `machan`, `aalu`)
 * 4. Malayalam case-suffix cash direction (`-nu`/`-kku` + `koduthu` vs `-il ninnu` / `thannu` / `adachu`)
 * 5. Polysemy disambiguation (`baki und` vs `baki thannu` vs `baki koduthu`; `kadam theerthu` vs `stock theernnu`)
 * 6. Duplicate neighborhood name detection (`Ramesh Master` vs `Ramesh Auto`)
 * 7. Kirana item rate memory & concise spoken readback (`window.speechSynthesis`)
 */

const STOP_WORDS = new Set([
  'rupees', 'rupee', 'rs', 'inr', 'roopa', 'rooka', 'paisa',
  'kadam', 'ezhuthu', 'ezhuthi', 'koduthu', 'thannu', 'adachu', 'kitti', 'theerthu',
  'baki', 'baakki', 'und', 'illa', 'stock', 'theernnu', 'saadhanam', 'sadhanam', 'kazhinju',
  'gpay', 'upi', 'cash', 'cheythu', 'ittu', 'clear', 'aakki', 'akki', 'on', 'credit',
  'pattupusthakam', 'pattu', 'chillar', 'chillara', 'change', 'pinne', 'athil', 'il', 'ninnu',
  'kilo', 'kg', 'ara', 'kaal', 'mukkal', 'onnara', 'randara', 'packet', 'pkt', 'kuppi', 'bottle',
  'liter', 'ltr', 'piece', 'pcs', 'nos', 'for', 'from', 'to', 'and', 'paid', 'gave'
]);

function normalizeInput(raw) {
  return String(raw || '')
    .replace(/[₹,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Step 1: Self-Correction Handler
 * Discards the immediately preceding amount/quantity/item phrase before `alla`, `maatti`, `sorry`, `athalla`, `sherikkum`.
 * Example: "Rameshinu 500 alla 350 kadam" -> "Rameshinu 350 kadam"
 * Example: "Rameshinu 2 kilo ari alla 3 kilo ari" -> "Rameshinu 3 kilo ari"
 */
export function applySelfCorrection(rawText) {
  let working = normalizeInput(rawText);
  const triggers = lexicon.selfCorrectionTriggers;
  let selfCorrectionApplied = false;
  const discardedFragments = [];

  // Pattern A: "<qty> <unit> <item> <trigger> <qty> <unit> <item>"
  const itemCorrectionRegex = new RegExp(
    `(\\b\\d+(?:\\.\\d+)?\\s*(?:kilo|kg|packet|pkt|kuppi|bottle|liter|ltr)?\\s*[a-zA-Z\\u0D00-\\u0D7F]+)\\s+(?:${triggers.join('|')})\\b`,
    'giu'
  );
  working = working.replace(itemCorrectionRegex, (_, discarded) => {
    selfCorrectionApplied = true;
    discardedFragments.push(discarded.trim());
    return ' ';
  });

  // Pattern B: "<number> <trigger> <number>" or "<token> <trigger>"
  const tokens = working.split(/\s+/).filter(Boolean);
  const triggerSet = new Set(triggers.map((t) => t.toLowerCase()));
  const cleanedTokens = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const cleanTok = tokens[i].toLowerCase().replace(/[.,!?]/g, '');
    if (triggerSet.has(cleanTok)) {
      selfCorrectionApplied = true;
      // Discard preceding numeric/unit/item tokens belonging to the corrected phrase (without eating customer name at index 0)
      if (cleanedTokens.length > 0) {
        const prev = cleanedTokens[cleanedTokens.length - 1];
        const prevLower = prev.toLowerCase();
        // If previous token is a unit or item preceded by a number, pop both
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

/**
 * Step 3: Detect Payment Channel (UPI vs CASH)
 */
function detectPaymentChannel(lowerText) {
  for (const kw of lexicon.paymentModes.UPI) {
    if (lowerText.includes(kw)) return 'UPI';
  }
  return 'CASH';
}

/**
 * Step 4: Detect Compound Split Payment Clause
 * e.g. "Rameshinu 500-il 200 GPay thannu, baki kadam" -> total: 500, paid: 200 (UPI), kadam: 300
 * e.g. "200 GPay pinne 300 kadam" -> total: 500, paid: 200 (UPI), kadam: 300
 */
function detectSplitClause(text) {
  const lower = text.toLowerCase();

  // Form 1: "<Total>-il <Paid> ... baki/baakki/pinne kadam/ezhuthu"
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

  // Form 2: "<Paid> GPay/UPI/cash ... pinne/baki <Kadam> kadam/ezhuthu"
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
 * Step 5: Extract Kirana Items, Quantities, Rates & 2026 GST Slabs
 */
function extractItemsAndRates(text, itemRateMemory = {}) {
  let working = text.toLowerCase();
  const matchedItems = [];
  let rateMemoryCandidate = null;

  // Sort items by longest alias first so "matta ari" matches before "ari", "chaya podi" before "tea"
  const allAliases = [];
  for (const item of lexicon.items) {
    for (const alias of item.aliases) {
      allAliases.push({ alias: alias.toLowerCase(), item });
    }
  }
  allAliases.sort((a, b) => b.alias.length - a.alias.length);

  for (const { alias, item } of allAliases) {
    const escapedAlias = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const aliasRegex = new RegExp(`(^|\\s|,)${escapedAlias}(?=\\s|,|$)`, 'iu');
    if (!aliasRegex.test(working)) continue;

    // Avoid matching the same canonical item twice in one utterance
    if (matchedItems.some((m) => m.key === item.key)) continue;

    let qty = 1;
    let unit = item.defaultUnit;

    // Check fractional quantities right before the alias ("ara kilo ari", "kaal kilo chaya podi")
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
      // Check "<number> <unit?> <alias>" or "<alias> <number> <unit?>"
      const beforeMatch = working.match(
        new RegExp(
          `(\\d+(?:\\.\\d+)?)\\s*(kilo|kg|gram|gm|g|liter|litre|ltr|packet|pkt|pack|kuppi|bottle|piece|pcs|nos|കിലോ|പാക്കറ്റ്|കുപ്പി)?\\s*${escapedAlias}`,
          'iu'
        )
      );
      const afterMatch = !beforeMatch
        ? working.match(
            new RegExp(
              `${escapedAlias}\\s*(\\d+(?:\\.\\d+)?)\\s*(kilo|kg|gram|gm|g|liter|litre|ltr|packet|pkt|pack|kuppi|bottle|piece|pcs|nos|കിലോ|പാക്കറ്റ്|കുപ്പി)?`,
              'iu'
            )
          )
        : null;

      const qtyMatch = beforeMatch || afterMatch;
      if (qtyMatch) {
        qty = Number(qtyMatch[1]);
        const rawUnit = (qtyMatch[2] || '').toLowerCase();
        if (['gram', 'gm', 'g', 'ഗ്രാം'].includes(rawUnit)) {
          if (item.defaultUnit === 'kg') {
            qty = Number((qty / 1000).toFixed(3));
            unit = 'kg';
          } else {
            unit = 'gm';
          }
        } else if (['kilo', 'kg', 'കിലോ'].includes(rawUnit)) {
          unit = 'kg';
        } else if (['liter', 'litre', 'ltr'].includes(rawUnit)) {
          unit = 'ltr';
        } else if (['packet', 'pkt', 'pack', 'പാക്കറ്റ്'].includes(rawUnit)) {
          unit = 'packet';
        } else if (['kuppi', 'bottle', 'കുപ്പി'].includes(rawUnit)) {
          unit = 'bottle';
        } else if (['piece', 'pcs', 'nos'].includes(rawUnit)) {
          unit = 'pcs';
        }
        working = working.replace(qtyMatch[0], ' ');
      } else {
        working = working.replace(aliasRegex, ' ');
      }
    }

    const remembered = itemRateMemory[item.key];
    const unitRate = remembered?.rate ?? item.defaultRate;
    const gstMeta = gstRates.itemMappings[item.key] || gstRates.itemMappings.general_18;

    matchedItems.push({
      key: item.key,
      nameEn: item.nameEn,
      nameMl: item.nameMl,
      qty,
      unit,
      unitRate,
      rateLocked: Boolean(remembered?.locked),
      lineTotal: Number((qty * unitRate).toFixed(2)),
      gstSlab: gstMeta.slab,
      hsn: gstMeta.hsn
    });
  }

  return { matchedItems, remainingTextAfterItems: working, rateMemoryCandidate };
}

/**
 * Step 6: Resolve Customer via Pronoun Coreference, Case-Suffix Stripping & Duplicate Neighborhood Check
 */
function resolveCustomerEntity(cleanedText, customers = [], context = {}) {
  const lower = cleanedText.toLowerCase();
  const tokens = cleanedText.split(/[\s,]+/).filter(Boolean);

  // 1. Check Pronoun Coreference (`avan`, `aval`, `pulli`, `chetta`, etc.)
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

  // 2. Check Ablative "-il ninnu" ("Rameshil ninnu", "Ramesh-il ninnu", "Fathimayil ninnu")
  let caseDirectionHint = null;
  let extractedNameCandidate = null;

  const ablativeMatch = cleanedText.match(
    /\b([A-Za-z\u0D00-\u0D7F]+?)(?:-il|-yil|il|yil|-ൽ|ൽ)\s+(?:ninnu|നിന്ന്)\b/iu
  );
  if (ablativeMatch) {
    extractedNameCandidate = ablativeMatch[1];
    caseDirectionHint = 'ablative_in';
  }

  // 3. Check full customer names in directory first (so "Ramesh Master" matches directly if spoken in full)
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

  // 4. Strip Dative suffixes (-inu, -ukku, -nu, -kku) from candidate tokens & match against directory first names/aliases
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

    // Check against customer names & aliases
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

  // 5. Fallback to active thread customer if speaking inside an open customer thread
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

  // 6. Check if first capitalized/dative word looks like a brand-new customer name
  if (candidateRoots.length > 0) {
    const firstRoot = candidateRoots[0];
    const isKnownItemAlias = lexicon.items.some((it) =>
      it.aliases.some((al) => al.toLowerCase().split(' ').includes(firstRoot.toLowerCase()))
    );
    if (!isKnownItemAlias && !STOP_WORDS.has(firstRoot.toLowerCase())) {
      const formattedName = firstRoot.charAt(0).toUpperCase() + firstRoot.slice(1);
      return {
        customer: {
          id: `new_${ formattedName.toLowerCase() }`,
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

/**
 * Step 7: Polysemy & Case-Suffix Intent Disambiguator
 */
function classifyIntent(cleanedText, caseDirectionHint, splitInfo, matchedItems) {
  const lower = cleanedText.toLowerCase();

  // 1. Stock Out Alert ("velichenna stock theernnu", "paal saadhanam kazhinju", "mutta stock illa")
  if (
    lexicon.intents.stock_out.phrases.some((p) => lower.includes(p)) ||
    (matchedItems.length > 0 &&
      lexicon.intents.stock_out.tokens.some((t) => new RegExp(`(^|\\s)${t}(\\s|$)`, 'iu').test(lower)) &&
      !/\d/.test(lower))
  ) {
    return 'stock_out';
  }

  // 2. Split Payment Compound Clause ("500-il 200 GPay thannu, baki kadam")
  if (splitInfo?.isSplit) {
    return 'split_payment';
  }

  // 3. Counter Change Returned ("baki koduthu", "chillar koduthu", "change koduthu")
  // Must check BEFORE generic `koduthu` so `baki koduthu` isn't misread as Kadam Given!
  if (lexicon.intents.change_returned.phrases.some((p) => lower.includes(p))) {
    return 'change_returned';
  }

  // 4. Payment Received ("baki thannu", "kadam theerthu", "-il ninnu", "GPay cheythu", "thannu", "adachu", "kitti")
  if (
    caseDirectionHint === 'ablative_in' ||
    lexicon.intents.payment_received.phrases.some((p) => lower.includes(p)) ||
    lexicon.intents.payment_received.verbs.some((v) =>
      new RegExp(`(^|\\s)${v}(\\s|[.,!?]|$)`, 'iu').test(lower)
    )
  ) {
    return 'payment_received';
  }

  // 5. Cash Out / Credit Given ("baki und", "baki ezhuthu", "-nu/-kku + koduthu", "kadam", "ezhuthu")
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

/**
 * Build Spoken Readback Text in Malayalam / Manglish / English
 */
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

  // Default: kadam_given
  if (localePref === 'Malayalam') {
    return `${custName}യ്ക്ക് ${parsed.amount} രൂപ കടം എഴുതി.`;
  }
  if (localePref === 'English') {
    return `Added ${parsed.amount} rupees credit for ${custName}.`;
  }
  return `${custName}-nu ${parsed.amount} roopa kadam ezhuthi.`;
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
    // Non-blocking if browser audio autoplay policy blocks synthesis
  }
}

/**
 * Main Entry Point: Deterministic Parse of Utterance
 */
export function parseKiranaUtterance(rawInput, { customers = [], itemRateMemory = {}, context = {}, localePref = 'Manglish' } = {}) {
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

  // 4. Item, fractional unit & GST slab extraction
  const { matchedItems, remainingTextAfterItems } = extractItemsAndRates(
    normalizedNumbersText,
    itemRateMemory
  );

  // 5. Customer & Pronoun Coreference & Duplicate Neighborhood Name check
  const customerResolution = resolveCustomerEntity(normalizedNumbersText, customers, context);

  // 6. Intent & Polysemy Classification
  const intent = classifyIntent(
    normalizedNumbersText,
    customerResolution.caseDirectionHint,
    splitDetails,
    matchedItems
  );

  // 7. Deterministic Amount Calculation & Item Rate Memory Check
  let amount = 0;
  let rateMemoryPrompt = null;
  const lower = normalizedNumbersText.toLowerCase();

  // Extract standalone rupee numbers left after stripping item quantities
  const leftoverNums = (remainingTextAfterItems.match(/\d+(?:\.\d+)?/g) || []).map(Number);
  const itemsCalculatedSum = Number(
    matchedItems.reduce((acc, it) => acc + it.lineTotal, 0).toFixed(2)
  );

  if (intent === 'stock_out') {
    amount = 0;
  } else if (intent === 'split_payment' && splitDetails) {
    amount = splitDetails.totalAmount;
  } else if (leftoverNums.length > 0) {
    // Explicit rupee amount spoken by shopkeeper
    amount = leftoverNums[leftoverNums.length - 1];

    // Check Item Rate Memory: if exactly 1 item was spoken AND an explicit total price was given
    if (matchedItems.length === 1 && matchedItems[0].qty > 0) {
      const item = matchedItems[0];
      const impliedUnitRate = Number((amount / item.qty).toFixed(2));
      const remembered = itemRateMemory[item.key];
      const isDifferentRate = !remembered?.locked || Math.abs(remembered.rate - impliedUnitRate) >= 0.5;

      if (isDifferentRate && impliedUnitRate > 0) {
        rateMemoryPrompt = {
          itemKey: item.key,
          itemNameEn: item.nameEn,
          itemNameMl: item.nameMl,
          unit: item.unit,
          previousRate: item.unitRate,
          suggestedUnitRate: impliedUnitRate
        };
      }
      matchedItems[0] = {
        ...item,
        unitRate: impliedUnitRate,
        lineTotal: amount
      };
    }
  } else if (itemsCalculatedSum > 0) {
    amount = itemsCalculatedSum;
  } else if (
    intent === 'payment_received' &&
    /(kadam theerthu|clear aakki|clear akki|കടം തീർത്തു|ക്ലിയർ ആക്കി)/iu.test(lower) &&
    customerResolution.customer?.balance > 0
  ) {
    // "Ramesh kadam theerthu" clears exact outstanding balance
    amount = Number(customerResolution.customer.balance);
    var clearedFullBalance = true;
  }

  const paymentChannel =
    intent === 'payment_received'
      ? detectPaymentChannel(lower)
      : intent === 'split_payment'
      ? splitDetails.paidChannel
      : 'CREDIT';

  // Determine confidence & Quiet-Hour Review flags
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
  if (intent !== 'stock_out' && amount <= 0) {
    reviewReasons.push('missing_amount');
  }

  const needsQuietReview = reviewReasons.length > 0;
  const confidence = needsQuietReview ? 0.62 : selfCorrectionApplied ? 0.94 : 0.98;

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
    clearedFullBalance: Boolean(clearedFullBalance),
    rateMemoryPrompt,
    needsQuietReview,
    reviewReasons,
    confidence
  };

  parsedResult.readbackText = buildSpokenReadback(parsedResult, localePref);
  return parsedResult;
}
