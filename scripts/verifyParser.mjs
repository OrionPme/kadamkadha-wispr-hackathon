import assert from 'node:assert/strict';
import { parseKiranaUtterance } from '../src/utils/parserEngine.js';
import { validateGSTIN, calculateEntryTax } from '../src/utils/taxEngine.js';
import { createSampleKeralaShopState } from '../src/data/sampleShopData.js';

const sample = createSampleKeralaShopState();
const baseOpts = {
  customers: sample.customers,
  itemRateMemory: sample.itemRateMemory,
  context: { lastActiveCustomer: sample.customers[2] }, // Fathima Teacher
  localePref: 'Manglish'
};

// 1. Case-Suffix Cash Direction: -nu/-kku + koduthu vs -il ninnu + kitti/thannu
const outEntry = parseKiranaUtterance('Fathimakku 250 kadam koduthu', baseOpts);
assert.equal(outEntry.intent, 'kadam_given');
assert.equal(outEntry.customer.id, 'cust_fathima');
assert.equal(outEntry.amount, 250);

const inEntry = parseKiranaUtterance('Babuvil ninnu 300 GPay kitti', baseOpts);
assert.equal(inEntry.intent, 'payment_received');
assert.equal(inEntry.paymentChannel, 'UPI');
assert.equal(inEntry.amount, 300);

// 2. Polysemy Disambiguation: baki und vs baki thannu vs baki koduthu; kadam theerthu vs stock theernnu
const bakiUnd = parseKiranaUtterance('Fathima Teacher 150 baki und', baseOpts);
assert.equal(bakiUnd.intent, 'kadam_given');

const bakiThannu = parseKiranaUtterance('Fathima Teacher 150 baki thannu', baseOpts);
assert.equal(bakiThannu.intent, 'payment_received');

const bakiKoduthu = parseKiranaUtterance('Fathima Teacher 50 baki koduthu', baseOpts);
assert.equal(bakiKoduthu.intent, 'change_returned');

const kadamTheerthu = parseKiranaUtterance('Fathima Teacher kadam theerthu', baseOpts);
assert.equal(kadamTheerthu.intent, 'payment_received');
assert.equal(kadamTheerthu.amount, 300); // auto-resolves Fathima's ₹300 balance!

const stockTheernnu = parseKiranaUtterance('Velichenna stock theernnu', baseOpts);
assert.equal(stockTheernnu.intent, 'stock_out');
assert.equal(stockTheernnu.items[0].key, 'velichenna');

// 3. Self-Correction (`alla` / `maatti`)
const corrected = parseKiranaUtterance('Fathima Teacher 500 alla 350 kadam', baseOpts);
assert.equal(corrected.selfCorrectionApplied, true);
assert.equal(corrected.amount, 350);

// 4. Pronoun Coreference (`pulli` / `avan` / `chechi`)
const pronounEntry = parseKiranaUtterance('Chechikku ara kilo velichenna kadam', baseOpts);
assert.equal(pronounEntry.customer.id, 'cust_fathima');
assert.equal(pronounEntry.amount, 95); // 0.5 * 190

// 5. Compound Split Clause ("500-il 200 GPay thannu, baki kadam")
const splitEntry = parseKiranaUtterance('Fathima Teacher 500-il 200 GPay thannu, baki kadam', baseOpts);
assert.equal(splitEntry.intent, 'split_payment');
assert.equal(splitEntry.splitDetails.totalAmount, 500);
assert.equal(splitEntry.splitDetails.paidAmount, 200);
assert.equal(splitEntry.splitDetails.paidChannel, 'UPI');
assert.equal(splitEntry.splitDetails.kadamAmount, 300);

// 6. Duplicate Neighborhood Name Detection ("Ramesh" -> Ramesh Master vs Ramesh Auto)
const dupRamesh = parseKiranaUtterance('Rameshinu 2 kilo ari kadam', baseOpts);
assert.equal(dupRamesh.needsQuietReview, true);
assert.equal(dupRamesh.ambiguousCandidates.length, 2);

// 7. 3-Mode GST & 2026 Slabs (0%, 5%, 18%, 40%)
assert.equal(validateGSTIN('32ABCDE1234F1Z5').valid, true);
assert.equal(validateGSTIN('INVALID123').valid, false);

const colaEntry = parseKiranaUtterance('Fathima Teacher 2 kuppi pepsi kadam', baseOpts);
assert.equal(colaEntry.items[0].gstSlab, 40);
const regularTax = calculateEntryTax(colaEntry, 'regular_gst');
assert.equal(regularTax.cgstTotal, regularTax.sgstTotal);
assert.ok(regularTax.totalGst > 0);

const compTax = calculateEntryTax(colaEntry, 'composition');
assert.equal(compTax.totalGst, 0);
assert.equal(compTax.compositionLiability, 0.9); // 1% of ₹90

console.log('✅ All Kadamkadha deterministic parser & 2026 GST assertions passed!');
