import assert from 'node:assert/strict';
import {
  parseKiranaUtterance,
  parseWeeklyPriceUpdateUtterance
} from '../src/utils/parserEngine.js';
import { validateGSTIN, calculateEntryTax } from '../src/utils/taxEngine.js';
import { generateEstimateSlip } from '../src/utils/slipGenerator.js';
import { isItemRateStale, getSeededItemPrices } from '../src/utils/cryptoVault.js';
import { createSampleKeralaShopState } from '../src/data/sampleShopData.js';

const sample = createSampleKeralaShopState();
const baseOpts = {
  customers: sample.customers,
  itemPrices: sample.itemPrices,
  itemRateMemory: sample.itemRateMemory,
  context: { lastActiveCustomer: sample.customers[2] }, // Fathima Teacher
  localePref: 'Manglish'
};

// 1. Weekly Item Price List seeding & 7d+ stale badge check
const seeded = getSeededItemPrices();
assert.equal(seeded.length, 8);
assert.equal(isItemRateStale('2026-11-16T08:00:00.000Z', new Date('2026-11-28T12:00:00.000Z').getTime()), true);
assert.equal(isItemRateStale('2026-11-26T08:00:00.000Z', new Date('2026-11-28T12:00:00.000Z').getTime()), false);

// Voice batch rate updater ("Velichenna 195, panchasara 48")
const batchUpdates = parseWeeklyPriceUpdateUtterance('Velichenna 195, panchasara 48', seeded);
assert.equal(batchUpdates.length, 2);
assert.equal(batchUpdates.find((u) => u.id === 'velichenna').newRate, 195);
assert.equal(batchUpdates.find((u) => u.id === 'panchasara').newRate, 48);

// 2. Three-Tier Price Resolution
// Tier 1A: Spoken unit rate ("2 kilo ari 56 vecham") -> overrides ₹48/kg, total ₹112, suggests saving ₹56/kg
const tier1Vecham = parseKiranaUtterance('Fathima Teacher 2 kilo ari 56 vecham', baseOpts);
assert.equal(tier1Vecham.items[0].priceTier, 1);
assert.equal(tier1Vecham.items[0].unitRate, 56);
assert.equal(tier1Vecham.amount, 112);
assert.equal(tier1Vecham.rateChangeSuggestions.length, 1);
assert.equal(tier1Vecham.rateChangeSuggestions[0].suggestedUnitRate, 56);

// Tier 1B: Spoken total price ("ari 112 roopa") -> qty 1 kg, total ₹112 (NOT 112 kg!)
const tier1Roopa = parseKiranaUtterance('Fathima Teacher ari 112 roopa', baseOpts);
assert.equal(tier1Roopa.items[0].qty, 1);
assert.equal(tier1Roopa.items[0].unitRate, 112);
assert.equal(tier1Roopa.amount, 112);

// Tier 2: Saved rate auto-calculation ("Chechikku ara kilo velichenna kadam") -> 0.5 * ₹190 = ₹95
const tier2Saved = parseKiranaUtterance('Chechikku ara kilo velichenna kadam', baseOpts);
assert.equal(tier2Saved.customer.id, 'cust_fathima');
assert.equal(tier2Saved.items[0].priceTier, 2);
assert.equal(tier2Saved.amount, 95);

// Tier 3: Unknown new item with no spoken rate -> logs with `ratePending: true`
const tier3Pending = parseKiranaUtterance('Babu Chettan 2 packet maggi kadam', baseOpts);
assert.equal(tier3Pending.ratePending, true);
assert.equal(tier3Pending.items[0].ratePending, true);
assert.equal(tier3Pending.items[0].priceTier, 3);
assert.equal(tier3Pending.items[0].qty, 2);
assert.equal(tier3Pending.amount, 0);

// 3. Simplified WhatsApp Estimate Slip (zero asterisks, no kadam/credit labels, no legal disclaimers, single Total line)
const estimate = generateEstimateSlip({
  customer: sample.customers[0],
  shopProfile: sample.shopProfile,
  entries: sample.entries
});
assert.ok(estimate.text.includes('ESTIMATE SLIP'));
assert.ok(estimate.text.includes('Slip No: EST-'));
assert.ok(estimate.text.includes('Total: ₹491.00'));
assert.ok(!estimate.text.includes('*'));
assert.ok(!/kadam|credit|gstin|sec 10|composition/i.test(estimate.text));

// 4. Core Malayalam NLP & 2026 GST checks
const outEntry = parseKiranaUtterance('Fathimakku 250 kadam koduthu', baseOpts);
assert.equal(outEntry.intent, 'kadam_given');
assert.equal(outEntry.amount, 250);

const inEntry = parseKiranaUtterance('Babuvil ninnu 300 GPay kitti', baseOpts);
assert.equal(inEntry.intent, 'payment_received');
assert.equal(inEntry.paymentChannel, 'UPI');
assert.equal(inEntry.amount, 300);

const corrected = parseKiranaUtterance('Fathima Teacher 500 alla 350 kadam', baseOpts);
assert.equal(corrected.selfCorrectionApplied, true);
assert.equal(corrected.amount, 350);

const splitEntry = parseKiranaUtterance('Fathima Teacher 500-il 200 GPay thannu, baki kadam', baseOpts);
assert.equal(splitEntry.intent, 'split_payment');
assert.equal(splitEntry.splitDetails.kadamAmount, 300);

const dupRamesh = parseKiranaUtterance('Rameshinu 2 kilo ari kadam', baseOpts);
assert.equal(dupRamesh.ambiguousCandidates.length, 2);

assert.equal(validateGSTIN('32ABCDE1234F1Z5').valid, true);
const colaEntry = parseKiranaUtterance('Fathima Teacher 2 kuppi pepsi kadam', baseOpts);
const regularTax = calculateEntryTax(colaEntry, 'regular_gst');
assert.equal(regularTax.cgstTotal, regularTax.sgstTotal);

console.log('✅ All Kadamkadha Three-Tier Pricing, Estimate Slip, Weekly Price List & GST assertions passed!');
