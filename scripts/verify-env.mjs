#!/usr/bin/env node
// So tên biến trong .env với config/.env.example. KHÔNG in giá trị.
// Dùng: node scripts/verify-env.mjs [duong-dan-.env] [duong-dan-.env.example]
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
const envPath = process.argv[2] || ".env";
const exPath = process.argv[3] || fileURLToPath(new URL("../config/.env.example", import.meta.url));
const names = (text, withValue) => {
  const out = new Map();
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=(.*)$/);
    if (m) out.set(m[1], withValue ? m[2].trim().replace(/^["']|["']$/g, "").length > 0 : true);
  }
  return out;
};
if (!existsSync(envPath)) { console.error(`Khong thay ${envPath}`); process.exit(2); }
const required = names(readFileSync(exPath, "utf8"), false);
const have = names(readFileSync(envPath, "utf8"), true);
let bad = 0;
for (const k of required.keys()) {
  if (!have.has(k)) { console.log(`THIEU   ${k}`); bad++; }
  else if (!have.get(k)) { console.log(`RONG    ${k}`); bad++; }
  else console.log(`CO      ${k}`);
}
for (const k of have.keys()) if (!required.has(k)) console.log(`THUA    ${k} (khong co trong .env.example)`);
console.log(bad ? `\n${bad} bien thieu/rong` : "\nDu bien (khong kiem tinh dung cua gia tri)");
process.exit(bad ? 1 : 0);
