// Después del build: escribe dist/_headers con las cabeceras de seguridad.
// Calcula el hash de cada <script> en línea para que la CSP no necesite 'unsafe-inline' en scripts.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
const hashes = [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type="application\/json")[^>]*>([\s\S]*?)<\/script>/g)]
  .map((m) => m[1])
  .filter((cuerpo) => cuerpo.trim())
  .map((cuerpo) => `'sha256-${createHash('sha256').update(cuerpo).digest('base64')}'`);

const panel = process.env.PUBLIC_APP_URL?.startsWith('https://') ? new URL(process.env.PUBLIC_APP_URL).origin : '';

const csp = [
  "default-src 'self'",
  `script-src 'self' ${hashes.join(' ')}`.trim(),
  "style-src 'self' 'unsafe-inline'", // GSAP y Astro escriben estilos en línea; no ejecutan código
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "frame-ancestors 'none'",
  'upgrade-insecure-requests',
].join('; ');

const cabeceras = `/*
  Content-Security-Policy: ${csp}
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()
  Cross-Origin-Opener-Policy: same-origin

/_astro/*
  Cache-Control: public, max-age=31536000, immutable
`;

writeFileSync(new URL('../dist/_headers', import.meta.url), cabeceras);
console.log(`_headers listo · ${hashes.length} script(s) en línea con hash${panel ? ` · botón → ${panel}` : ''}`);
