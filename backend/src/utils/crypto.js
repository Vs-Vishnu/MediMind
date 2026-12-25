import crypto from 'crypto';
import { env } from '../config/env.js';

function getKeyBuffer() {
  const hex = env.phiEncryptionKey.replace(/[^a-fA-F0-9]/g, '');
  if (hex.length >= 64) {
    return Buffer.from(hex.slice(0, 64), 'hex');
  }
  return crypto.createHash('sha256').update(env.phiEncryptionKey).digest();
}

export function encryptSensitive(plainText) {
  if (!plainText) return '';
  const iv = crypto.randomBytes(12);
  const key = getKeyBuffer();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(String(plainText), 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSensitive(cipherText) {
  if (!cipherText || !cipherText.includes(':')) return '';
  const [ivHex, tagHex, dataHex] = cipherText.split(':');
  if (!ivHex || !tagHex || !dataHex) return '';
  const key = getKeyBuffer();
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

