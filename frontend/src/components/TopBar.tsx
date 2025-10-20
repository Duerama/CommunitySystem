// src/components/TopBar.tsx
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { auth } from "../firebase";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";

export default function TopBar() {
  const [user, setUser] = useState<User | null>(null);
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const menuRef = useRef<HTMLDivElement | null>(null);

  // ติดตามสถานะผู้ใช้
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setUser(u));
    return () => unsub();
  }, []);

  // ปิดเมนูเมื่อคลิกนอกกล่อง
  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (!menuRef.current) return;
      if (!menuRef.current.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [open]);

  async function handleLogout() {
    try {
      await signOut(auth);
      setOpen(false);
      nav("/", { replace: true });
    } catch {
      alert("ออกจากระบบไม่สำเร็จ");
    }
  }

  return (
    // 🔥 ตัด border-b ออก เพื่อไม่ให้มีเส้นดำด้านบน
    <header className="sticky top-0 z-30 bg-white/85 backdrop-blur header-soft">
      <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-end">
        {/* ด้านขวา: ปุ่มเข้าสู่ระบบ/โปรไฟล์ */}
        {!user && (
          <button
            onClick={() => nav("/")}
            className="rounded-xl bg-gradient-to-r from-pink-500 to-orange-500 text-white px-4 py-2 text-sm btn-elev hover:opacity-95 active:opacity-90"
          >
            เข้าสู่ระบบ
          </button>
        )}

        {user && (
          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setOpen((v) => !v)}
              className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-gray-100"
              title={user.email || undefined}
            >
              <img
                src={
                  user.photoURL ||
                  `https://ui-avatars.com/api/?name=${encodeURIComponent(
                    user.email || "user"
                  )}&background=f3f4f6&color=111827`
                }
                className="h-8 w-8 rounded-full border"
                alt="avatar"
              />
              <span className="hidden sm:block text-sm text-gray-700 truncate max-w-[180px]">
                {user.email}
              </span>
              <svg
                className="h-4 w-4 text-gray-500 hidden sm:block"
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path
                  fillRule="evenodd"
                  d="M5.23 7.21a.75.75 0 011.06.02L10 10.94l3.71-3.71a.75.75 0 011.08 1.04l-4.25 4.25a.75.75 0 01-1.06 0L5.21 8.27a.75.75 0 01.02-1.06z"
                  clipRule="evenodd"
                />
              </svg>
            </button>

            {open && (
              <div className="absolute right-0 mt-2 w-48 rounded-xl border bg-white shadow-lg overflow-hidden elev-2">
                <button
                  onClick={handleLogout}
                  className="block w-full text-left px-4 py-2 text-sm hover:bg-gray-50 text-red-600"
                >
                  ออกจากระบบ
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
