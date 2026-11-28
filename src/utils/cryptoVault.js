/**
 * Kadamkadha Client-Side Encrypted Vault (PBKDF2 + 256-bit AES-GCM)
 * Zero plaintext shop GSTIN, customer phone numbers, or kadam balances touch disk.
 * Persists in IndexedDB with a mirrored localStorage ciphertext backup.
 */

const DB_NAME = 'kadamkadha_secure_db';
const DB_VERSION = 1;
const STORE_NAME = 'encrypted_vault';
const VAULT_RECORD_ID = 'primary_shop_vault';
const LS_MIRROR_KEY = 'kadamkadha_aes_gcm_vault_v1';
const PBKDF2_ITERATIONS = 120000;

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
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function writeEnvelopeToStorage(envelope) {
  try {
    localStorage.setItem(LS_MIRROR_KEY, JSON.stringify(envelope));
  } catch {
    // Ignore quota warnings if IndexedDB succeeds
  }
  try {
    const db = await openVaultDB();
    if (!db) return;
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({ id: VAULT_RECORD_ID, ...envelope });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback already saved in localStorage
  }
}

async function readEnvelopeFromStorage() {
  try {
    const db = await openVaultDB();
    if (db) {
      const idbRecord = await new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const getReq = tx.objectStore(STORE_NAME).get(VAULT_RECORD_ID);
        getReq.onsuccess = () => resolve(getReq.result || null);
        getReq.onerror = () => resolve(null);
      });
      db.close();
      if (idbRecord && idbRecord.ciphertext) {
        return idbRecord;
      }
    }
  } catch {
    // Fallback to localStorage mirror
  }

  try {
    const raw = localStorage.getItem(LS_MIRROR_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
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

export async function saveEncryptedVault(vaultState, pin) {
  if (!pin || String(pin).length !== 4) {
    throw new Error('A 4-digit Counter PIN is required to encrypt the vault.');
  }

  const saltBytes = window.crypto.getRandomValues(new Uint8Array(16));
  const ivBytes = window.crypto.getRandomValues(new Uint8Array(12));
  const aesKey = await deriveAesKeyFromPin(pin, saltBytes);

  const encoder = new TextEncoder();
  const plaintextBytes = encoder.encode(JSON.stringify(vaultState));
  const encryptedBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: ivBytes },
    aesKey,
    plaintextBytes
  );

  const envelope = {
    version: 1,
    kdf: 'PBKDF2-SHA256',
    cipher: 'AES-256-GCM',
    iterations: PBKDF2_ITERATIONS,
    salt: bytesToBase64(saltBytes),
    iv: bytesToBase64(ivBytes),
    ciphertext: bytesToBase64(encryptedBuffer),
    shopHint: vaultState?.shopProfile?.shopName || 'Kadamkadha Counter',
    updatedAt: new Date().toISOString()
  };

  await writeEnvelopeToStorage(envelope);
  return envelope;
}

export async function unlockEncryptedVault(pin) {
  const envelope = await readEnvelopeFromStorage();
  if (!envelope) {
    throw new Error('NO_VAULT_FOUND');
  }

  try {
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
  } catch {
    throw new Error('INVALID_PIN');
  }
}

export async function clearEncryptedVault() {
  try {
    localStorage.removeItem(LS_MIRROR_KEY);
  } catch {
    // ignore
  }
  try {
    const db = await openVaultDB();
    if (!db) return;
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(VAULT_RECORD_ID);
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
