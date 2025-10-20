// scripts/set-claims-auto.mjs
import admin from "firebase-admin";
import { readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

/** ───────── load service-account.json (อยู่ที่รากโปรเจกต์) ───────── */
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const saPath = path.join(__dirname, "..", "service-account.json");
const sa = JSON.parse(readFileSync(saPath, "utf8"));

admin.initializeApp({ credential: admin.credential.cert(sa) });

/** ───────── helpers ───────── */
function cleanString(raw) {
  if (raw == null) return "";
  return String(raw)
    .replace(/[\u200B-\u200D\uFEFF]/g, "") // zero-width
    .replace(/\u00A0/g, " ")               // NBSP -> space
    .trim();
}
function cleanEmail(raw) {
  return cleanString(raw).toLowerCase();
}

/** parse args: รองรับทั้ง --k=v และ --k v */
function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith("--")) continue;

    if (token.includes("=")) {
      const [k, ...rest] = token.split("=");
      const key = k.replace(/^--/, "");
      out[key] = rest.join("=");
      continue;
    }

    const key = token.replace(/^--/, "");
    const next = argv[i + 1];
    if (next && !next.startsWith("--")) {
      out[key] = next;
      i++;
    } else {
      out[key] = "true";
    }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));

function usage() {
  console.log("\nUsage:");
  console.log("  node scripts/set-claims-auto.mjs --email someone@mail.com --role household --community ผังเมือง4");
  console.log("  (optional) --houseNo 19 --soi 10\n");
}

if (!args.email && !args.uid) {
  console.error("❌ missing required args: ต้องมีอย่างน้อย --email หรือ --uid");
  usage();
  process.exit(1);
}
if (!args.role) {
  console.error("❌ missing required arg: --role (admin|household)");
  usage();
  process.exit(1);
}

const role = cleanString(args.role);            // 'admin' | 'household'
const passedCommunity = cleanString(args.community || "");
const passedHouseNo = cleanString(args.houseNo || "");
const passedSoi = cleanString(args.soi || "");
const passedUid = cleanString(args.uid || "");
const passedEmail = cleanEmail(args.email || "");

/** ───────── main ───────── */
async function main() {
  // 1) หา user จาก uid หรือ email
  let uid = passedUid;
  if (!uid) {
    const user = await admin.auth().getUserByEmail(passedEmail);
    uid = user.uid;
  }

  // 2) พยายามหา householdId อัตโนมัติจาก Firestore
  const db = admin.firestore();

  let householdId = null;
  let community = passedCommunity || null;

  // 2.1 จากบ้านที่สมัครผ่านหน้าเว็บ: createdBy == uid  (เลิกใช้ orderBy -> sort เอง)
  {
    const snap = await db.collection("households")
      .where("createdBy", "==", uid)
      .get();

    if (!snap.empty) {
      const docs = snap.docs
        .map(d => ({ d, ts: d.get("createdAt")?.toMillis?.() || 0 }))
        .sort((a, b) => b.ts - a.ts); // ล่าสุดมาก่อน

      const d = docs[0].d;
      householdId = d.id;
      community = community ?? (cleanString(d.get("community")) || null);
    }
  }

  // 2.2 ถ้าไม่เจอ ลองช่วย match ตาม houseNo/soi/community ที่ระบุ  (เลิกใช้ orderBy -> sort เอง)
  if (!householdId && (passedHouseNo || passedSoi || community)) {
    let ref = db.collection("households");
    if (community) ref = ref.where("community", "==", community);
    if (passedHouseNo) ref = ref.where("houseNo", "==", passedHouseNo);
    if (passedSoi) ref = ref.where("soi", "==", passedSoi);

    const s2 = await ref.get();
    if (!s2.empty) {
      const docs = s2.docs
        .map(d => ({ d, ts: d.get("updatedAt")?.toMillis?.() || 0 }))
        .sort((a, b) => b.ts - a.ts);

      const d = docs[0].d;
      householdId = d.id;
      community = community ?? (cleanString(d.get("community")) || null);
    }
  }

  // 3) ตั้ง claims
  const claims = {
    role,
    community: community ?? null,
    householdId: role === "household" ? (householdId ?? null) : null,
  };

  await admin.auth().setCustomUserClaims(uid, claims);

  // log ค่าจริงบนบัญชี
  const u2 = await admin.auth().getUser(uid);
  console.log("✅ set claims OK:", {
    email: passedEmail || undefined,
    uid,
    now: u2.customClaims || null,
  });
  console.log("ℹ️ ให้ผู้ใช้ Sign out → Sign in ใหม่เพื่อรีเฟรชสิทธิ์");
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("❌ error:", e);
    process.exit(1);
  });
