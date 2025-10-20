// src/pages/Login.tsx
import { useState, useEffect, useMemo } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { signInWithEmailAndPassword, onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";

const GRAD = "bg-gradient-to-r from-pink-500 via-pink-500 to-orange-500";

export default function Login() {
  const nav = useNavigate();
  const [params] = useSearchParams();

  // path ที่จะกลับไปหลังล็อกอิน (อ่านจาก ?next=... )
  const nextPath = useMemo(() => {
    const n = params.get("next");
    try {
      return n ? decodeURIComponent(n) : "/home"; // ไม่มี next ก็ไป /home
    } catch {
      return "/home";
    }
  }, [params]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setEmail("");
    setPassword("");
  }, []);

  // ถ้าล็อกอินอยู่แล้ว ให้พาไป nextPath เลย
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      if (u) nav(nextPath, { replace: true });
    });
    return () => unsub();
  }, [nav, nextPath]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      // สำเร็จ → กลับ path เดิม
      nav(nextPath, { replace: true });
    } catch (e: any) {
      console.error("login error:", e?.code, e?.message);
      setErr(e?.message ?? "เข้าสู่ระบบไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f7eff5]">
      {/* Header */}
      <header className="sticky top-0 z-10 bg-white/60 backdrop-blur shadow-md">
        <div className="mx-auto max-w-7xl px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`h-9 w-9 rounded-full ${GRAD} shadow-md`} />
            <div className="text-xl font-bold tracking-wide text-gray-800">
              ระบบ ติดตามและเฝ้าระวังกลุ่มเปราะบางในชุมชน
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-8 grid grid-cols-12 gap-6">
        {/* Sidebar menu */}
        <aside className="hidden md:block col-span-3">
          <nav className="sticky top-20 space-y-2">
            {SIDE_ITEMS.map((it, i) => (
              <button
                key={i}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left transition shadow-sm
                ${
                  i === 1
                    ? `text-white ${GRAD} shadow-lg`
                    : "text-gray-700 bg-white hover:bg-gray-50"
                }`}
              >
                <span className="text-lg">{it.icon}</span>
                <span className="font-medium">{it.label}</span>
              </button>
            ))}
          </nav>
        </aside>

        {/* Main form */}
        <main className="col-span-12 md:col-span-9">
          <div className="text-2xl md:text-3xl font-bold text-gray-800 mb-4">เข้าสู่ระบบ</div>

          <div id="login-card" className="relative rounded-2xl bg-white shadow-xl overflow-hidden">
            {/* header card */}
            <div className={`px-6 py-4 ${GRAD} text-white`}>
              <div className="flex items-center gap-2">
                <span className="text-xl">➔</span>
                <div className="font-semibold">กรุณากรอกอีเมลและรหัสผ่านเพื่อเข้าสู่ระบบ</div>
              </div>
            </div>

            {/* form */}
            <form onSubmit={onSubmit} className="p-6 md:p-8" autoComplete="off">
              <input type="text" name="fakeusernameremembered" className="hidden" />
              <input type="password" name="fakepasswordremembered" className="hidden" />

              <div className="grid gap-4 max-w-lg">
                <div className="space-y-1">
                  <label className="text-sm text-gray-600">อีเมล</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder=""
                    className="w-full rounded-xl bg-white px-4 py-2.5 outline-none shadow-sm focus:ring-2 focus:ring-pink-300"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-sm text-gray-600">รหัสผ่าน</label>
                  <div className="relative">
                    <input
                      type={show ? "text" : "password"}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-xl bg-white px-4 py-2.5 pr-12 outline-none shadow-sm focus:ring-2 focus:ring-pink-300"
                    />
                    <button
                      type="button"
                      onClick={() => setShow((s) => !s)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-gray-600 hover:bg-gray-50"
                    >
                      {show ? "🙈" : "👁️"}
                    </button>
                  </div>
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
                    {loading ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ"}
                  </button>
                </div>

                {/* ปุ่มสมัครสมาชิก */}
                <div className="mt-2 text-sm text-slate-600">
                  ยังไม่มีบัญชี?{" "}
                  <Link
                    to="/signup"
                    className="font-semibold bg-gradient-to-r from-pink-600 to-orange-500 bg-clip-text text-transparent hover:opacity-90"
                  >
                    สมัครสมาชิก
                  </Link>
                </div>

                <div className="text-xs text-gray-500 pt-2">
                  เวอร์ชันใหม่ · อัปเดตล่าสุด{" "}
                  {new Intl.DateTimeFormat("th-TH", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(new Date())}
                </div>
              </div>
            </form>
          </div>
        </main>
      </div>
    </div>
  );
}

const SIDE_ITEMS = [
  { icon: "🏠", label: "หน้าแรก" },
  { icon: "➡️", label: "เข้าสู่ระบบ" },
  { icon: "📊", label: "แดชบอร์ด" },
  { icon: "👨‍👩‍👧‍👦", label: "ครัวเรือน" },
  { icon: "🗺️", label: "แผนที่" },
  { icon: "🚨", label: "การแจ้งเตือน" },
];
