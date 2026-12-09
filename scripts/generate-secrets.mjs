#!/usr/bin/env node
import crypto from 'node:crypto';

const hex = (bytes = 32) => crypto.randomBytes(bytes).toString('hex');

const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

const encodeOneLine = (pem) => Buffer.from(pem, 'utf8').toString('base64');

console.log('# Generated cryptographic secrets for DRAGO AUTH (.env)');
console.log(`JWT_ACCESS_SECRET="${hex(32)}"`);
console.log(`SESSION_SIGNING_SECRET="${hex(32)}"`);
console.log(`REFRESH_TOKEN_SECRET="${hex(32)}"`);
console.log(`HMAC_MASTER_SECRET="${hex(32)}"`);
console.log(`CRON_SECRET="${hex(24)}"`);
console.log(`ED25519_PRIVATE_KEY="${encodeOneLine(privateKey)}"`);
console.log(`ED25519_PUBLIC_KEY="${encodeOneLine(publicKey)}"`);
