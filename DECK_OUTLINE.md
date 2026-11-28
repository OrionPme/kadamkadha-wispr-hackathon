# Kadamkadha (കടംകഥ) — Pitch Deck & Live Demo Outline
**Wispr Flow Hackathon Submission**

---

## Slide 1 — Title & Hook
- **Title**: **Kadamkadha (കടംകഥ)** — *Speak Manglish at Counter Speed. Zero Lost Kadam. Zero GST Stress.*
- **One-Liner**: A voice-first, 100% offline Kerala kirana credit (*pattupusthakam*) ledger and 3-mode Indian GST PWA engineered for **Wispr Flow**.
- **Visual**: Split shot of a busy morning Kerala neighborhood provision store (*chaya kada / kirana*) vs Kadamkadha's WhatsApp-familiar dark counter ledger with live Wispr Flow dictation.

---

## Slide 2 — The Rush-Hour Kirana Problem
- **12M+ Indian neighborhood kirana stores** extend informal household credit (*kadam / pattu*) every single morning between `7:30 AM – 10:30 AM`.
- **Why existing apps fail at the counter**:
  1. **Hands are busy** weighing loose rice (*ari*), pouring coconut oil (*velichenna*), and making change — typing multi-screen accounting forms is impossible.
  2. **Paper *pattupusthakam* leaks 4–8% of revenue** through forgotten rush-hour entries, illegible scribbles, and unrecorded partial UPI + credit splits.
  3. **Cloud LLM wrappers fail Kirana reality**: They hallucinate arithmetic, choke on Malayalam case suffixes (`-nu` vs `-il ninnu`), lag on patchy 4G inside concrete shopfronts, and expose private neighborhood credit books to external servers.

---

## Slide 3 — Why Wispr Flow + Deterministic Local NLP Wins
- **Wispr Flow** turns raw spoken voice into clean, rapid text right into Kadamkadha's `Ctrl+K` counter bar — hands-free, across macOS/Windows counter PCs and tablets.
- **Deterministic Malayalam & Manglish Engine (`parserEngine.js`)** turns that transcript into structured accounting with **0% LLM math hallucination** and **`< 2ms` offline latency**:
  - **Self-Correction**: *"Ramesh Master 600 alla 491 roopa kadam"* → drops `600`, books `₹491`.
  - **Split UPI + Kadam**: *"Fathima Teacher 500-il 200 GPay thannu, baki kadam"* → `₹500` sale, `₹200` UPI, `+₹300` kadam.
  - **Case-Suffix & Polysemy**: Distinguishes `baki und` (credit out), `baki thannu` (cash in), `baki koduthu` (change returned), `kadam theerthu` (full settlement), and `stock theernnu` (inventory alert).
  - **Pronoun Coreference**: *"Chechikku ara kilo velichenna kadam"* → resolves *Chechi* to `Fathima Teacher` and calculates `0.5 ltr × ₹190 = ₹95`.

---

## Slide 4 — Rush-Hour UX: Never Block the Shopkeeper
- **Quiet-Hour Review Queue**:
  - What happens when two regulars are named Ramesh (*Ramesh Master (Govt HS)* and *Ramesh Auto (Stand #4)*) and the shopkeeper says *"Rameshinu 2 kilo ari kadam"* during a 6-person queue?
  - Kadamkadha **never blocks the counter** with modal popups. It captures the audio transcript + ₹96 calculation into the **Quiet-Hour Drawer** so the shopkeeper resolves it in 1 tap at 11:30 AM.
- **Dynamic Shelf Rate Memory**: Automatically learns when wholesale coconut oil shifts from `₹190/ltr` to `₹198/ltr` and asks to lock the new shelf rate during quiet hours.

---

## Slide 5 — Zero-Cloud Security: AES-256-GCM Encrypted Vault
- Neighborhood *kadam* balances, customer mobile numbers, and shop GSTINs are deeply sensitive community data.
- **WebCrypto Architecture (`cryptoVault.js`)**:
  - 4-digit Counter PIN → **PBKDF2-SHA256 (`120,000` iterations)** → **256-bit AES-GCM** key.
  - Encrypted blobs stored in **IndexedDB** with a `localStorage` ciphertext mirror.
  - **Shoulder-Surfing Counter Mask (`EyeOff`)**: Masks `₹491` → `₹••••` and phone numbers → `+91 ••••• •0112` when customers lean over the counter.

---

## Slide 6 — 3-Mode 2026 Indian GST & Legal WhatsApp Billing
- Not every kirana has the same tax status! Kadamkadha adapts every WhatsApp invoice and CA report to **3 legal Indian tax modes**:
  1. **Small Shop (`< ₹40L` Turnover)**: Clean *Estimate / Kadam Slip* with `₹0` GST lines.
  2. **Composition Scheme (`Sec 10 CGST Act`)**: Legal *Bill of Supply* (`₹0` customer tax) + `1%` flat turnover tracker for CMP-08.
  3. **Regular GST (`15-digit GSTIN`)**: Validated Kerala GSTIN (`32...`), HSN codes, and `50/50` **CGST + SGST** breakdown across **2026 slabs (`0%`, `5%`, `18%`, `40%`)**.
- **1-Click CA-Ready CSV**: UTF-8 BOM export ready for **TallyPrime** & Excel with Malayalam script intact.

---

## Slide 7 — 90-Second Live Hackathon Demo Script
1. **0:00 – 0:15 | Instant Encrypted Boot**: Open `http://localhost:3000`, click **Instant Demo Shop (PIN 1234)**, and toggle the **Shoulder-Surfing Mask** + **Vault Ciphertext Inspector**.
2. **0:15 – 0:45 | Live Wispr Flow Dictation**:
   - Press `Ctrl+K`, hold **Wispr Flow**, and dictate: *"Fathima Teacher 500-il 200 GPay thannu, baki kadam"*. Show live deterministic split preview + spoken audio readback.
   - Follow up immediately using pronoun coreference: *"Chechikku ara kilo velichenna kadam"*.
   - Demonstrate mid-sentence self-correction: *"Ramesh Master 600 alla 491 roopa kadam ezhuthu"*.
3. **0:45 – 1:10 | Quiet-Hour Queue**: Dictate *"Rameshinu 2 kilo ari kadam"* → show non-blocking rush-hour toast → open **Review Drawer** and assign to *Ramesh Auto* in 1 tap.
4. **1:10 – 1:30 | Legal WhatsApp Slip & CA CSV**: Click **WhatsApp Slip** on Fathima Teacher, toggle between *Small Shop*, *Composition Bill of Supply*, and *Regular GST Tax Invoice*, then click **Download CA-Ready CSV** from the **GST & CA CSV** modal.

---

## Slide 8 — Impact & Roadmap
- **Zero API Cost per Store**: Runs 100% client-side as an installable offline PWA (`docker compose up` or static edge CDN).
- **Next Milestones**:
  - Bluetooth 58mm thermal ESC/POS counter receipt printing via WebUSB / WebBluetooth.
  - UPI QR dynamic payment link embedding inside WhatsApp Kadam Slips (`upi://pay?...`).
  - Expand deterministic Dravidian morphology packs to Tamil (*annachi kadai*), Kannada (*angadi*), and Telugu (*kirana*).
