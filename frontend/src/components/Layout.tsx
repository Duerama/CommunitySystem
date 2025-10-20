// src/components/Layout.tsx
import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { auth } from "../firebase";
import Sidebar from "./Sidebar";

export default function Layout() {
  const [authed, setAuthed] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setAuthed(!!u));
    return () => unsub();
  }, []);

  async function handleLogout() {
    try {
      await signOut(auth);
      window.location.href = "/"; // กลับหน้า login
    } catch (e) {
      console.error(e);
      alert("ออกจากระบบไม่สำเร็จ");
    }
  }

  // ถ้าอยู่หน้า login ไม่ต้องโชว์ Sidebar (เผื่อกรณีถูกเรียกผิดที่)
  const hideSidebar = pathname === "/" || pathname === "/login";

  return (
    <div className="flex min-h-screen">
      {!hideSidebar && <Sidebar authed={authed} onLogout={handleLogout} showMainMenu />}
      <main className="flex-1 bg-[#faf6f8]">
        <Outlet /> {/* ✅ แสดงหน้าลูก */}
      </main>
    </div>
  );
}
