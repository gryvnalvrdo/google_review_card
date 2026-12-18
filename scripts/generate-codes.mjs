#!/usr/bin/env node

import crypto from "crypto";

const count = Number(process.argv[2] ?? 10);
const domain = process.argv[3] ?? "<isi-domain-vercel-kamu>";

function randomCode(length = 6) {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  const maxValid = Math.floor(256 / chars.length) * chars.length;
  let out = "";
  while (out.length < length) {
    const bytes = crypto.randomBytes(Math.max(16, length * 2));
    for (let i = 0; i < bytes.length && out.length < length; i++) {
      if (bytes[i] < maxValid) {
        out += chars[bytes[i] % chars.length];
      }
    }
  }
  return out;
}

console.log(`Generating ${count} kode kartu...\n`);
const seen = new Set();
let i = 0;
while (i < count) {
  const code = randomCode();
  if (seen.has(code)) continue;
  seen.add(code);
  i++;
  console.log(`${i}. ${code}  ->  https://${domain}/c/${code}`);
}
console.log(
  "\nLangkah selanjutnya:\n" +
    "1. Buat QR code dari tiap URL di atas.\n" +
    "2. Tempel QR ke desain kartu, lalu cetak massal.\n" +
    "3. Tulis URL yang sama ke chip NFC tiap kartu (app NFC Tools -> Write -> URL).\n" +
    "4. Saat toko deal, buka /admin dan assign kode kartu ini ke toko tersebut."
);
