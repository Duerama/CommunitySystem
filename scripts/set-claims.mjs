// scripts/set-claims.mjs
import admin from "firebase-admin";
import { readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

// ✅ resolve path จากไฟล์นี้ ไม่ว่าเราจะรันจากโฟลเดอร์ไหน
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const saPath = path.join(__dirname, "..", "service-account.json");

const sa = JSON.parse(readFileSync(saPath, "utf8"));
admin.initializeApp({ credential: admin.credential.cert(sa) });

// ตั้ง role โดย UID
async function setRoleByUid({ uid, role, community, householdId = null }) {
  await admin.auth().setCustomUserClaims(uid, { role, community, householdId });
  console.log("✅ set claims by UID ->", uid, { role, community, householdId });
}

// ✅ ตั้ง role โดยอีเมล (สะดวกกว่า หา UID ให้อัตโนมัติ)
async function setRoleByEmail({ email, role, community, householdId = null }) {
  const user = await admin.auth().getUserByEmail(email);
  await setRoleByUid({ uid: user.uid, role, community, householdId });
}

// ====== กรอก “อีเมลจริง” ที่อยู่ใน Authentication ======
await setRoleByEmail({
  email: "admin@example.com",
  role: "admin",
  community: "ผังเมือง4",
});

// ตัวอย่างหัวหน้าครัวเรือน (ใส่ householdId ของเอกสารบ้านนั้น)
await setRoleByEmail({
  email: "walailak@gmail.com",
  role: "household",
  community: "ผังเมือง4",
  householdId: "k5UsbMH4vUMX2SJVndt0", // ← Doc ID ในคอลเลกชัน households
});

process.exit(0);
