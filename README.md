# Kadamkadha (കടംകഥ) — Voice-First Offline Kerala Kirana Ledger & 3-Mode GST PWA

**Built for the Wispr Flow Hackathon** · Zero-Cloud Privacy · Deterministic Malayalam/Manglish NLP · 2026 Indian GST Compliance

🌐 **Live PWA Demo:** **https://kadamkadha.vercel.app** *(click **"Instant Demo Shop (PIN 1234)"** to test immediately)*  
🔄 **GitHub Pages Mirror (Auto-Deployed on `main`):** https://orionpme.github.io/kadamkadha-wispr-hackathon/

Kadamkadha (**കടംകഥ**, meaning *"The Story of Credit / Kadam"*) transforms noisy rush-hour Kerala neighborhood kirana counters (*pattupusthakam* / *kanakku*) into an instant, hands-free, encrypted digital ledger. Shopkeepers simply hold their **Wispr Flow** dictation shortcut (or tap the counter mic) and speak naturally in **Manglish, Malayalam script, or Indian English** — with **zero LLM math hallucinations**, **100% offline PWA resilience**, and **PBKDF2 + 256-bit AES-GCM client-side encryption**.

---

## ✨ Key Capabilities

### 1. Wispr Flow Native Counter Dictation + Deterministic Malayalam/Manglish Parser
Instead of sending sensitive shop credit data to cloud LLMs that hallucinate arithmetic or fail when mobile data drops, `src/utils/parserEngine.js` resolves 7 real-world Kerala kirana speech phenomena deterministically in `< 2ms`:
- **Mid-Sentence Self-Correction (`alla`, `maatti`, `sorry`, `athalla`, `sherikkum`)**:
  - *"Ramesh Master 600 alla 491 roopa kadam ezhuthu"* → cleanly discards `600` and books exact `₹491`.
- **Compound UPI + Kadam Split Clauses**:
  - *"Fathima Teacher 500-il 200 GPay thannu, baki kadam"* → books `₹500` bill, `₹200` UPI collected, and `+₹300` net kadam delta.
- **Malayalam Case-Suffix Cash Direction**:
  - Dative `-nu` / `-kku` + `koduthu` (*"Fathimakku 250 kadam koduthu"*) → Credit Out (`+₹250`).
  - Ablative `-il ninnu` + `kitti` / `thannu` (*"Babuvil ninnu 300 GPay kitti"*) → Payment Received (`-₹300`).
- **Polysemy Disambiguation (`baki` & `theernnu`)**:
  - Distinguishes `baki und` (credit given) vs `baki thannu` (payment received) vs `baki koduthu` (counter change returned), and `kadam theerthu` (clears customer's exact outstanding balance) vs `Velichenna stock theernnu` (logs a low-stock alert).
- **Conversational Pronoun Coreference**:
  - Resolves `avan`, `aval`, `pulli`, `chetta`, `chechi`, `ikka` to the active or most recently referenced customer (*"Chechikku ara kilo velichenna kadam"* → `0.5 ltr × ₹190 = ₹95`).
- **Rush-Hour Non-Blocking Quiet-Hour Queue**:
  - If two customers share a neighborhood name (*Ramesh Master (Govt HS)* vs *Ramesh Auto (Stand #4)*), *"Rameshinu 2 kilo ari kadam"* never interrupts the morning rush — it queues in the **Quiet-Hour Review Drawer** for 1-tap assignment later.
- **Kirana Shelf Rate Memory & Spoken Audio Readback**:
  - Remembers unit prices across 14 Kerala staples (`ari`, `velichenna`, `panchasara`, `paal`, `chaya podi`, `mutta`, etc.), detects implied shelf price changes, and reads back confirmations via `window.speechSynthesis` (`ml-IN` / `en-IN`).

### 2. Zero-Plaintext Client-Side Encrypted Vault (`cryptoVault.js`)
- Derives a **256-bit AES-GCM** WebCrypto key from the shopkeeper's 4-digit Counter PIN via **PBKDF2-SHA256 (120,000 iterations)** with random 16-byte salt and 12-byte IV on every write.
- Persists ciphertext in **IndexedDB** with a mirrored `localStorage` encrypted envelope — **zero plaintext GSTINs, customer phone numbers, or kadam balances ever touch disk**.
- Includes a **Shoulder-Surfing Counter Privacy Mask** (`₹••••` and `+91 ••••• •1234`) plus an on-screen **Ciphertext Proof Inspector**.

### 3. 3-Mode 2026 Indian Tax Engine, Legal WhatsApp Slips & CA CSV (`taxEngine.js`)
1. **Small Kirana (`< ₹40L` Turnover — No GST)**: Generates clean *Estimate / Kadam Slips* with `₹0` tax lines.
2. **Composition Dealer (Sec 10 CGST Act — `1%` Flat)**: Issues legal *Bills of Supply* (`₹0` tax collected from customer) while tracking internal `1%` turnover liability for quarterly CMP-08 / GSTR-4.
3. **Regular / Voluntary GST (`15-digit GSTIN` Validated)**: Splits intrastate Kerala supplies `50/50` into **CGST + SGST** across **2026 GST slabs (`0%`, `5%`, `18%`, `40%`)** with HSN codes (`1006` Rice `0%`, `1513` Coconut Oil `5%`, `8506` Batteries `18%`, `2202` Aerated Cola `40%`).
- **1-Click CA-Ready CSV Export**: Exports UTF-8 BOM CSV (renders Malayalam script cleanly in Microsoft Excel & TallyPrime) with voucher types, HSN breakdown, CGST/SGST columns, and raw voice transcripts.

---

## 🚀 Quick Start

### Option A: Run with Docker Compose (Recommended — Port 3000)
```bash
cp .env.example .env
docker compose up --build -d
```
Open **http://localhost:3000** — click **"Instant Demo Shop (PIN 1234)"** to explore immediately!

### Option B: Local Node.js Development
```bash
npm install
npm run test:parser
npm run dev
```
Build production bundle:
```bash
npm run build
npm run preview
```

---

## 🎙️ Using Kadamkadha with Wispr Flow
1. Open **http://localhost:3000** and unlock or click **Instant Demo Shop (PIN `1234`)**.
2. Press **`Ctrl + K`** (or **`Cmd + K`** on macOS) to focus the bottom counter dictation bar.
3. Hold your **Wispr Flow** push-to-talk hotkey and speak naturally:
   - *"Fathima Teacher 500-il 200 GPay thannu, baki kadam"*
   - *"Ramesh Master 600 alla 491 roopa kadam ezhuthu"*
   - *"Chechikku ara kilo velichenna kadam"*
   - *"Velichenna stock theernnu"*
4. Watch the **Live Deterministic Parse Pill** verify customer, math, self-corrections, and GST slabs before pressing `Enter`!

---

## 🗂️ Project Structure
```text
kadamkadha/
├── public/
│   ├── icon.svg                  # Maskable Malayalam 'ക' PWA icon
│   ├── manifest.webmanifest      # Standalone offline PWA manifest
│   └── sw.js                     # Offline App-Shell Service Worker
├── scripts/
│   └── verifyParser.mjs          # Deterministic NLP & 2026 GST assertion suite
├── src/
│   ├── components/
│   │   ├── SetupWizard.jsx       # 3-step onboarding + 1-click Demo Store loader
│   │   ├── PinLockModal.jsx      # Touch PIN pad + live AES-256-GCM ciphertext inspector
│   │   ├── VoiceDictationBar.jsx # Wispr Flow bar + live parse preview + Web Speech
│   │   ├── WhatsAppSlipModal.jsx # Legal 3-mode WhatsApp invoice/slip generator
│   │   ├── QuietReviewPanel.jsx  # Rush-hour duplicate name & shelf-rate queue
│   │   └── DailySummaryModal.jsx # EOD kanakku closing, slab register & CA CSV export
│   ├── data/
│   │   ├── gstRates2026.json     # 0%, 5%, 18%, 40% GST slabs & HSN mappings
│   │   ├── malayalamLexicon.json # Manglish/Malayalam suffixes, pronouns, fractions, items
│   │   └── sampleShopData.js     # Pre-populated Vaikom, Kerala kirana store fixture
│   ├── utils/
│   │   ├── cryptoVault.js        # PBKDF2-SHA256 (120k iter) + AES-256-GCM IndexedDB vault
│   │   ├── parserEngine.js       # Deterministic Malayalam/Manglish voice ledger parser
│   │   └── taxEngine.js          # GSTIN validator, WhatsApp slip & UTF-8 BOM CSV exporter
│   ├── App.jsx                   # Main WhatsApp-inspired counter ledger application
│   ├── index.css                 # Tailwind CSS + counter chat styling
│   └── main.jsx                  # React root + Service Worker registration
├── Dockerfile                    # Multi-stage Node 20 build -> Nginx Alpine image
├── docker-compose.yml            # Exposes Kadamkadha on http://localhost:3000
├── nginx.conf                    # Gzip, immutable asset cache & SPA fallback
└── DECK_OUTLINE.md               # 8-slide Wispr Flow Hackathon pitch & demo script
```
