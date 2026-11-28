import defaultPriceList from '../data/defaultPriceList.json' with { type: 'json' };

/**
 * Kadamkadha Client-Side Encrypted Vault (PBKDF2 + 256-bit AES-GCM)
 * Zero plaintext shop GSTIN, customer phone numbers, itemPrices, or kadam balances touch disk.
 * Persists in IndexedDB (`encrypted_vault` + dedicated encrypted `itemPrices` record) with a mirrored localStorage ciphertext backup.
 */

const DB_NAME = 'kadamkadha_secure_db';
const DB_VERSION = 2;
const STORE_NAME = 'encrypted_vault';
const ITEM_PRICES_STORE = 'itemPrices';
const VAULT_RECORD_ID = 'primary_shop_vault';
const ITEM_PRICES_RECORD_ID = 'weekly_item_prices';
const LS_MIRROR_KEY = 'kadamkadha_aes_gcm_vault_v1';
const LS_PRICES_MIRROR_KEY = 'kadamkadha_aes_gcm_item_prices_v1';
const PBKDF2_ITERATIONS = 120000;
const STALE_RATE_MS = 7 * 24 * 60 * 60 * 1000;

export function getSeededItemPrices() {
  return defaultPriceList.map((item) => ({
    id: item.id,
    name: item.name,
    aliases: Array.isArray(item.aliases) ? [...item.aliases] : [item.id],
    unit: item.unit || 'kg',
    rate: Number(item.rate || 0),
    gstSlab: Number(item.gstSlab ?? 0),
    hsn: item.hsn || '9999',
    updatedAt: item.updatedAt || new Date().toISOString()
  }));
}

export function normalizeItemPrices(existingPrices) {
  const seeded = getSeededItemPrices();
  if (!Array.isArray(existingPrices) || existingPrices.length === 0) {
    return seeded;
  }

  const byId = new Map();
  for (const item of seeded) {
    byId.set(item.id, item);
  }
  for (const custom of existingPrices) {
    if (!custom || !custom.id) continue;
    const base = byId.get(custom.id) || {};
    byId.set(custom.id, {
      id: custom.id,
      name: custom.name || base.name || custom.id,
      aliases:
        Array.isArray(custom.aliases) && custom.aliases.length > 0
          ? [...custom.aliases]
          : base.aliases || [custom.id],
      unit: custom.unit || base.unit || 'pcs',
      rate: Number(custom.rate ?? base.rate ?? 0),
      gstSlab: Number(custom.gstSlab ?? base.gstSlab ?? 5),
      hsn: custom.hsn || base.hsn || '9999',
      updatedAt: custom.updatedAt || base.updatedAt || new Date().toISOString()
    });
  }
  return Array.from(byId.values());
}

export function isItemRateStale(updatedAt, nowMs = Date.now()) {
  if (!updatedAt) return true;
  const ts = new Date(updatedAt).getTime();
  if (Number.isNaN(ts)) return true;
  return nowMs - ts > STALE_RATE_MS;
}

export function itemPricesToRateMemoryMap(itemPrices = []) {
  const map = {};
  for (const it of normalizeItemPrices(itemPrices)) {
    map[it.id] = {
      id: it.id,
      name: it.name,
      aliases: it.aliases,
      rate: Number(it.rate || 0),
      unit: it.unit,
      gstSlab: Number(it.gstSlab ?? 0),
      hsn: it.hsn || '9999',
      updatedAt: it.updatedAt,
      locked: Number(it.rate || 0) > 0
    };
  }
  return map;
}

function bytesToBase64(bytes) {
  let binary = '';
  const view = new Uint8Array(bytes);
  for (let i = 0; i < view.byteLength; i += 1) {
    binary += String.fromCharCode(view[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function openVaultDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(ITEM_PRICES_STORE)) {
        db.createObjectStore(ITEM_PRICES_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function deriveAesKeyFromPin(pin, saltBytes) {
  const encoder = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    encoder.encode(`kadamkadha-pin:${String(pin).trim()}`),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256'
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptPayload(payload, pin, extraMeta = {}) {
  const saltBytes = window.crypto.getRandomValues(new Uint8Array(16));
  const ivBytes = window.crypto.getRandomValues(new Uint8Array(12));
  const aesKey = await deriveAesKeyFromPin(pin, saltBytes);

  const encoder = new TextEncoder();
  const plaintextBytes = encoder.encode(JSON.stringify(payload));
  const encryptedBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: ivBytes },
    aesKey,
    plaintextBytes
  );

  return {
    version: 2,
    kdf: 'PBKDF2-SHA256',
    cipher: 'AES-256-GCM',
    iterations: PBKDF2_ITERATIONS,
    salt: bytesToBase64(saltBytes),
    iv: bytesToBase64(ivBytes),
    ciphertext: bytesToBase64(encryptedBuffer),
    updatedAt: new Date().toISOString(),
    ...extraMeta
  };
}

async function decryptEnvelope(envelope, pin) {
  const saltBytes = base64ToBytes(envelope.salt);
  const ivBytes = base64ToBytes(envelope.iv);
  const cipherBytes = base64ToBytes(envelope.ciphertext);
  const aesKey = await deriveAesKeyFromPin(pin, saltBytes);

  const decryptedBuffer = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: ivBytes },
    aesKey,
    cipherBytes
  );

  const decoder = new TextDecoder();
  return JSON.parse(decoder.decode(decryptedBuffer));
}

async function writeEnvelopeToStorage(envelope, itemPricesEnvelope = null) {
  try {
    localStorage.setItem(LS_MIRROR_KEY, JSON.stringify(envelope));
    if (itemPricesEnvelope) {
      localStorage.setItem(LS_PRICES_MIRROR_KEY, JSON.stringify(itemPricesEnvelope));
    }
  } catch {
    // Ignore quota warnings if IndexedDB succeeds
  }
  try {
    const db = await openVaultDB();
    if (!db) return;
    await new Promise((resolve, reject) => {
      const storeList = db.objectStoreNames.contains(ITEM_PRICES_STORE)
        ? [STORE_NAME, ITEM_PRICES_STORE]
        : [STORE_NAME];
      const tx = db.transaction(storeList, 'readwrite');
      tx.objectStore(STORE_NAME).put({ id: VAULT_RECORD_ID, ...envelope });
      if (itemPricesEnvelope && db.objectStoreNames.contains(ITEM_PRICES_STORE)) {
        tx.objectStore(ITEM_PRICES_STORE).put({
          id: ITEM_PRICES_RECORD_ID,
          ...itemPricesEnvelope
        });
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback already saved in localStorage
  }
}

async function readEnvelopeFromStorage(storeName = STORE_NAME, recordId = VAULT_RECORD_ID, lsKey = LS_MIRROR_KEY) {
  try {
    const db = await openVaultDB();
    if (db) {
      if (db.objectStoreNames.contains(storeName)) {
        const idbRecord = await new Promise((resolve) => {
          const tx = db.transaction(storeName, 'readonly');
          const getReq = tx.objectStore(storeName).get(recordId);
          getReq.onsuccess = () => resolve(getReq.result || null);
          getReq.onerror = () => resolve(null);
        });
        db.close();
        if (idbRecord && idbRecord.ciphertext) {
          return idbRecord;
        }
      } else {
        db.close();
      }
    }
  } catch {
    // Fallback to localStorage mirror
  }

  try {
    const raw = localStorage.getItem(lsKey);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function hasEncryptedVault() {
  const envelope = await readEnvelopeFromStorage();
  return Boolean(envelope && envelope.ciphertext && envelope.iv && envelope.salt);
}

export async function getVaultInspectionMeta() {
  const envelope = await readEnvelopeFromStorage();
  if (!envelope) return null;
  return {
    cipher: 'AES-256-GCM',
    kdf: `PBKDF2-SHA256 (${envelope.iterations || PBKDF2_ITERATIONS} iter)`,
    updatedAt: envelope.updatedAt,
    shopHint: envelope.shopHint || 'Protected Kerala Shop',
    ivPreview: envelope.iv ? `${envelope.iv.slice(0, 12)}…` : '',
    ciphertextPreview: envelope.ciphertext ? `${envelope.ciphertext.slice(0, 28)}…` : ''
  };
}

export async function saveEncryptedItemPrices(itemPrices, pin) {
  if (!pin || String(pin).length !== 4) {
    throw new Error('A 4-digit Counter PIN is required to encrypt itemPrices.');
  }
  const normalized = normalizeItemPrices(itemPrices);
  const pricesEnvelope = await encryptPayload(normalized, pin, {
    store: ITEM_PRICES_STORE,
    count: normalized.length
  });

  try {
    localStorage.setItem(LS_PRICES_MIRROR_KEY, JSON.stringify(pricesEnvelope));
  } catch {
    // ignore
  }
  try {
    const db = await openVaultDB();
    if (db && db.objectStoreNames.contains(ITEM_PRICES_STORE)) {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(ITEM_PRICES_STORE, 'readwrite');
        tx.objectStore(ITEM_PRICES_STORE).put({ id: ITEM_PRICES_RECORD_ID, ...pricesEnvelope });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    }
  } catch {
    // ignore
  }
  return normalized;
}

export async function loadEncryptedItemPrices(pin) {
  const pricesEnvelope = await readEnvelopeFromStorage(
    ITEM_PRICES_STORE,
    ITEM_PRICES_RECORD_ID,
    LS_PRICES_MIRROR_KEY
  );
  if (!pricesEnvelope) {
    return getSeededItemPrices();
  }
  try {
    const decrypted = await decryptEnvelope(pricesEnvelope, pin);
    return normalizeItemPrices(decrypted);
  } catch {
    return getSeededItemPrices();
  }
}

export async function saveEncryptedVault(vaultState, pin) {
  if (!pin || String(pin).length !== 4) {
    throw new Error('A 4-digit Counter PIN is required to encrypt the vault.');
  }

  const normalizedPrices = normalizeItemPrices(vaultState?.itemPrices);
  const enrichedState = {
    ...vaultState,
    itemPrices: normalizedPrices,
    itemRateMemory: itemPricesToRateMemoryMap(normalizedPrices)
  };

  const [envelope, pricesEnvelope] = await Promise.all([
    encryptPayload(enrichedState, pin, {
      shopHint: enrichedState?.shopProfile?.shopName || 'Kadamkadha Counter'
    }),
    encryptPayload(normalizedPrices, pin, {
      store: ITEM_PRICES_STORE,
      count: normalizedPrices.length
    })
  ]);

  await writeEnvelopeToStorage(envelope, pricesEnvelope);
  return envelope;
}

export async function unlockEncryptedVault(pin) {
  const envelope = await readEnvelopeFromStorage();
  if (!envelope) {
    throw new Error('NO_VAULT_FOUND');
  }

  try {
    const decryptedState = await decryptEnvelope(envelope, pin);
    let itemPrices = decryptedState?.itemPrices;
    if (!Array.isArray(itemPrices) || itemPrices.length === 0) {
      itemPrices = await loadEncryptedItemPrices(pin);
    } else {
      itemPrices = normalizeItemPrices(itemPrices);
    }
    return {
      ...decryptedState,
      itemPrices,
      itemRateMemory: itemPricesToRateMemoryMap(itemPrices)
    };
  } catch {
    throw new Error('INVALID_PIN');
  }
}

export async function clearEncryptedVault() {
  try {
    localStorage.removeItem(LS_MIRROR_KEY);
    localStorage.removeItem(LS_PRICES_MIRROR_KEY);
  } catch {
    // ignore
  }
  try {
    const db = await openVaultDB();
    if (!db) return;
    await new Promise((resolve) => {
      const storeList = db.objectStoreNames.contains(ITEM_PRICES_STORE)
        ? [STORE_NAME, ITEM_PRICES_STORE]
        : [STORE_NAME];
      const tx = db.transaction(storeList, 'readwrite');
      tx.objectStore(STORE_NAME).delete(VAULT_RECORD_ID);
      if (db.objectStoreNames.contains(ITEM_PRICES_STORE)) {
        tx.objectStore(ITEM_PRICES_STORE).delete(ITEM_PRICES_RECORD_ID);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore
  }
}

export function formatINR(amount, isMasked = false) {
  if (isMasked) {
    return '₹••••';
  }
  const num = Number(amount || 0);
  const absFormatted = Math.abs(num).toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(num) ? 0 : 2,
    maximumFractionDigits: 2
  });
  return num < 0 ? `-₹${absFormatted}` : `₹${absFormatted}`;
}

export function maskPhone(phone, isMasked = false) {
  if (!phone) return 'No phone linked';
  const clean = String(phone).replace(/\D/g, '');
  if (isMasked && clean.length >= 4) {
    return `+91 ••••• •${clean.slice(-4)}`;
  }
  if (clean.length === 10) {
    return `+91 ${clean.slice(0, 5)} ${clean.slice(5)}`;
  }
  return phone;
}
