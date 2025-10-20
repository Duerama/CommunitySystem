// src/pages/AdminClaims.tsx
import { useState } from "react";
import { httpsCallable } from "firebase/functions";
import { functions } from "../firebase";
import useClaims from "../hooks/useClaims";
import { ensureUserDoc } from "../services/users";

export default function AdminClaims() {
  const claims = useClaims();

  if (claims?.role !== "admin") {
    return <div className="p-6 text-red-600">เฉพาะผู้ดูแลระบบเท่านั้น</div>;
  }

  const [uid, setUid] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [community, setCommunity] = useState("ผังเมือง4");
  const [role, setRole] = useState<"household" | "admin">("household");
  const [householdId, setHouseholdId] = useState("");
  const [alsoEnsureUserDoc, setAlsoEnsureUserDoc] = useState(true);

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);

    const _uid = uid.trim();
    const _email = email.trim();
    const _displayName = displayName.trim();
    const _community = community.trim();
    const _householdId = householdId.trim() || null;

    if (!_uid) {
      setMsg("โปรดกรอก User UID");
      return;
    }
    if (!_community) {
      setMsg("โปรดกรอก community (เช่น ผังเมือง4)");
      return;
    }

    try {
      setBusy(true);

      // (ทางเลือก) backfill users/{uid} ให้ครบก่อน — ปลอดภัยกับ rules และ UI อื่น ๆ
      if (alsoEnsureUserDoc) {
        await ensureUserDoc({
          uid: _uid,
          email: _email || `unknown+${_uid}@example.com`, // กัน null เผื่อจำอีเมลไม่ได้
          displayName: _displayName,
          role,
          community: _community,
          householdId: _householdId,
        });
      }

      // เรียก Cloud Function v2: setUserClaims
      const setUserClaims = httpsCallable(functions, "setUserClaims");
      await setUserClaims({
        uid: _uid,
        role,
        community: _community,
        householdId: _householdId,
      });

      setMsg("ตั้งสิทธิ์สำเร็จ ✅ ให้ผู้ใช้คนนั้นออก-เข้าใหม่ หรือรอสักครู่ให้ระบบรีเฟรชโทเคนอัตโนมัติ");
    } catch (err: any) {
      console.error(err);
      // แสดงข้อความที่อ่านง่าย
      const raw = err?.message || err?.toString?.() || "ตั้งสิทธิ์ไม่สำเร็จ";
      setMsg(`❌ ${raw}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="p-6 space-y-4 max-w-xl">
      <h1 className="text-xl font-bold">ตั้งสิทธิ์ผู้ใช้ (Backfill Claims)</h1>
      <p className="text-sm text-slate-600">
        หน้านี้ใช้สำหรับผู้ใช้ที่มีอยู่ใน Authentication แล้ว แต่ยังไม่มี custom claims / หรือยังไม่มีเอกสารใน Firestore
      </p>

      <form onSubmit={submit} className="space-y-3">
        <label className="block">
          <div className="text-sm text-slate-600">User UID *</div>
          <input
            className="w-full p-2 rounded border"
            value={uid}
            onChange={(e) => setUid(e.target.value)}
            placeholder="เช่น m5dk8... จากหน้า Authentication"
            required
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <div className="text-sm text-slate-600">role *</div>
            <select
              className="w-full p-2 rounded border bg-white"
              value={role}
              onChange={(e) => setRole(e.target.value as any)}
            >
              <option value="household">household</option>
              <option value="admin">admin</option>
            </select>
          </label>

          <label className="block">
            <div className="text-sm text-slate-600">community *</div>
            <input
              className="w-full p-2 rounded border"
              value={community}
              onChange={(e) => setCommunity(e.target.value)}
              placeholder="เช่น ผังเมือง4"
              required
            />
          </label>
        </div>

        <label className="block">
          <div className="text-sm text-slate-600">householdId (ถ้ามี)</div>
          <input
            className="w-full p-2 rounded border"
            value={householdId}
            onChange={(e) => setHouseholdId(e.target.value)}
            placeholder="เช่น household เอกสารที่ผูกกับผู้ใช้นี้"
          />
        </label>

        <div className="rounded-lg border p-3 space-y-2 bg-slate-50">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="accent-pink-600"
              checked={alsoEnsureUserDoc}
              onChange={(e) => setAlsoEnsureUserDoc(e.target.checked)}
            />
            <span className="text-sm">สร้าง/อัปเดตเอกสาร users/{`{uid}`} ใน Firestore ด้วย</span>
          </label>

          {alsoEnsureUserDoc && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <div className="text-sm text-slate-600">Email (เพื่อบันทึกใน users/{`{uid}`})</div>
                <input
                  className="w-full p-2 rounded border"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="กรอกได้ หรือเว้นว่าง"
                />
              </label>
              <label className="block">
                <div className="text-sm text-slate-600">Display Name</div>
                <input
                  className="w-full p-2 rounded border"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="กรอกได้ หรือเว้นว่าง"
                />
              </label>
            </div>
          )}
        </div>

        <button
          disabled={busy}
          className="px-4 py-2 rounded text-white bg-pink-600 disabled:opacity-60"
        >
          {busy ? "กำลังบันทึก…" : "บันทึก"}
        </button>

        {msg && <div className="text-sm pt-2">{msg}</div>}

        <div className="text-xs text-slate-500 pt-2 leading-relaxed">
          * วิธีใช้: คัดลอก UID ผู้ใช้จากหน้า Firebase Authentication แล้วมาวางที่นี่ → กำหนด role/community/householdId → กดบันทึก<br />
          * หลังตั้ง claims สำเร็จ ให้ผู้ใช้ออก-เข้าใหม่ หรือรอระบบรีเฟรชโทเคนอัตโนมัติ (เราได้ตั้ง <code>ClaimsRefresher</code> ไว้ใน <code>App.tsx</code> แล้ว)
        </div>
      </form>
    </div>
  );
}
