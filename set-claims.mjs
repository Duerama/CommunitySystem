// set-claims.mjs
import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import fs from 'node:fs';

const serviceAccount = JSON.parse(fs.readFileSync('./service-account.json','utf8'));
initializeApp({ credential: cert(serviceAccount) });

// ===== ปรับตามจริง =====
const EMAIL = 'anan.srisuk@gmail.com';   // อีเมลผู้ใช้
const ROLE  = 'household';                   // 'admin' หรือ 'household'
const COMMUNITY = 'ผังเมือง4';
const HOUSEHOLD_ID = null;               // ใส่ไอดีบ้านเมื่อ ROLE='household'
// ========================

const auth = getAuth();
const user = await auth.getUserByEmail(EMAIL);
const payload = ROLE === 'household'
  ? { role: 'household', community: COMMUNITY, householdId: HOUSEHOLD_ID }
  : { role: 'admin', community: COMMUNITY };

await auth.setCustomUserClaims(user.uid, payload);
console.log('✅ Set claims OK for uid:', user.uid, '->', payload);

const after = await auth.getUser(user.uid);
console.log('current customClaims:', after.customClaims);
