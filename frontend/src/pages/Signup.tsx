// src/pages/Signup.tsx
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { auth, db, functions } from "../firebase";
import { doc, onSnapshot } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";

const GRAD = "bg-gradient-to-r from-pink-500 via-pink-500 to-orange-500";

// ✅ ค่าตั้งต้น
const DEFAULT_COMMUNITY = "ผังเมือง4";

// ✅ รายชื่อซอยคงที่ (fallback)
const PM4_SOIS = [
  "ดีเย๊าะ","ธงไชย","นารายณ์","บานา","สืบจิตต์","สุครีพ","รักใจ","มัจฉานุ","2","ปะจูรง","หมอมัย",
  "ซ.6 ","ซ.8","ซ.10","ซ.12","ซ.14","ซ.16ประจักษ์1","ซ.16ประจักษ์2","ประสานมิตร","ตรีชฎา","แสนสุข",
];

export default function Signup() {
  const nav = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [houseNo, setHouseNo] = useState("");
  const [soi, setSoi] = useState("");
  const [community, setCommunity] = useState(DEFAULT_COMMUNITY);

  // ⬇️ options ของ “ซอย” (โหลดจาก configs/{community} ถ้ามี ไม่งั้นใช้ PM4_SOIS)
  const [soiOptions, setSoiOptions] = useState<string[]>(PM4_SOIS);

  useEffect(() => {
    const ref = doc(db, "configs", community);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        const data = snap.data() as any;
        const arr = Array.isArray(data?.sois)
          ? data.sois.map((s: any) => String(s)).filter(Boolean)
          : [];
        setSoiOptions(arr.length ? arr : PM4_SOIS);
      },
      () => setSoiOptions(PM4_SOIS)
    );
    return () => unsub();
  }, [community]);

  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setErr(null);

    const _fullName = fullName.trim();
    const _houseNo = houseNo.trim();
    const _soi = soi.trim();
    const _email = email.trim().toLowerCase();

    if (!_fullName || !_houseNo || !_soi) {
      setErr("กรุณากรอกชื่อ-สกุล / บ้านเลขที่ / ซอยให้ครบ");
      return;
    }
    if (password.length < 6) {
      setErr("กรุณาตั้งรหัสผ่านอย่างน้อย 6 ตัวอักษร");
      return;
    }

    setLoading(true);
    try {
      // 1) สมัครบัญชี
      const cred = await createUserWithEmailAndPassword(auth, _email, password);

      // 2) เรียก Cloud Function ให้ “ทำทุกอย่างให้ครบ” ฝั่ง server
      //    - สร้าง users/{uid}, households/{id}, members/{id}
      //    - ตั้ง claims: role=household, community, householdId
      const finalize = httpsCallable(functions, "finalizeSelfSignup");
      await finalize({
        community,
        headName: _fullName,
        gender: "ไม่ระบุ",
        houseNo: _houseNo,
        soi: _soi,
      });

      // 3) รีเฟรชโทเคนเพื่อให้ claims ใหม่สะท้อนในแอปทันที
      await cred.user.getIdToken(true);

      // 4) ไปขั้นตอน “เพิ่มสมาชิกในบ้าน” หรือจะส่งไป /households ก็ได้
      nav(`/households`, { replace: true });
      // ถ้าอยากคง flow เดิมให้ไปเพิ่มสมาชิก: ให้ Cloud Functionคืน householdId แล้วส่งมา state ได้
      // nav(`/signup/members/${householdId}`, { state: { community } });
    } catch (e: any) {
      const code = e?.code as string | undefined;
      if (code === "auth/email-already-in-use") {
        setErr("อีเมลนี้ถูกใช้งานแล้ว");
      } else if (code === "auth/invalid-email") {
        setErr("รูปแบบอีเมลไม่ถูกต้อง");
      } else if (code === "permission-denied") {
        setErr("สิทธิ์ยังไม่พร้อม กรุณาออกจากระบบและเข้าสู่ระบบใหม่");
      } else {
        setErr(e?.message ?? "สมัครสมาชิกไม่สำเร็จ");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f7eff5]">
      {/* Header */}
      <header className="sticky top-0 z-10 bg-white/60 backdrop-blur shadow-md">
        <div className="mx-auto max-w-7xl px-4 py-3 flex items-center gap-3">
          <div className={`h-9 w-9 rounded-full ${GRAD} shadow-md`} />
          <div className="text-xl font-bold tracking-wide text-gray-800">
            สมัครสมาชิก
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-8">
        <div className="relative rounded-2xl bg-white shadow-xl overflow-hidden">
          <div className={`px-6 py-4 ${GRAD} text-white`}>
            <div className="font-semibold">
              กรอกข้อมูลเพื่อสมัครสมาชิกและสร้างบ้านของคุณ
            </div>
          </div>

          <form onSubmit={onSubmit} className="p-6 md:p-8 grid gap-4 max-w-2xl">
            <div className="grid md:grid-cols-2 gap-4">
              <label className="space-y-1">
                <span className="text-sm text-gray-600">ชื่อ-สกุล (หัวหน้าครัวเรือน) *</span>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  className="w-full rounded-xl bg-white px-4 py-2.5 outline-none shadow-sm focus:ring-2 focus:ring-pink-300"
                />
              </label>

              <label className="space-y-1">
                <span className="text-sm text-gray-600">อีเมล *</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl bg-white px-4 py-2.5 outline-none shadow-sm focus:ring-2 focus:ring-pink-300"
                />
              </label>

              <label className="space-y-1">
                <span className="text-sm text-gray-600">รหัสผ่าน *</span>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl bg-white px-4 py-2.5 outline-none shadow-sm focus:ring-2 focus:ring-pink-300"
                />
              </label>

              <label className="space-y-1">
                <span className="text-sm text-gray-600">ชุมชน</span>
                <input
                  value={community}
                  onChange={(e) => setCommunity(e.target.value)}
                  className="w-full rounded-xl bg-white px-4 py-2.5 outline-none shadow-sm focus:ring-2 focus:ring-pink-300"
                />
              </label>

              <label className="space-y-1">
                <span className="text-sm text-gray-600">บ้านเลขที่ *</span>
                <input
                  value={houseNo}
                  onChange={(e) => setHouseNo(e.target.value)}
                  required
                  className="w-full rounded-xl bg-white px-4 py-2.5 outline-none shadow-sm focus:ring-2 focus:ring-pink-300"
                />
              </label>

              {/* ซอย เป็นตัวเลือก + required */}
              <label className="space-y-1">
                <span className="text-sm text-gray-600">ซอย *</span>
                <select
                  value={soi}
                  onChange={(e) => setSoi(e.target.value)}
                  required
                  className="w-full rounded-xl bg-white px-4 py-2.5 outline-none shadow-sm focus:ring-2 focus:ring-pink-300"
                >
                  <option value="">— เลือกซอย —</option>
                  {soiOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {err && (
              <div className="rounded-xl bg-red-50 shadow-sm px-4 py-3 text-sm text-red-700">
                {err}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
              <button
                disabled={loading}
                className={`w-full sm:w-auto px-6 py-2.5 rounded-xl text-white font-medium shadow-md ${GRAD} hover:brightness-105 disabled:opacity-60`}
              >
                {loading ? "กำลังสมัคร…" : "สมัครสมาชิก"}
              </button>

              <div className="text-sm text-slate-600">
                มีบัญชีแล้ว?{" "}
                <Link
                  to="/login"
                  className="font-semibold bg-gradient-to-r from-pink-600 to-orange-500 bg-clip-text text-transparent hover:opacity-90"
                >
                  เข้าสู่ระบบ
                </Link>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
