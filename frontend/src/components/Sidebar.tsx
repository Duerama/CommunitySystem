// src/components/Sidebar.tsx
import { Link, useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import { onAuthStateChanged, type User, getIdTokenResult } from "firebase/auth";
import { auth } from "../firebase";
import UserRoleLabel from "./UserRoleLabel"; // ✅ ป้ายแสดงบทบาท

// ประเภท role
type Role = "admin" | "household" | null;

type SidebarProps = {
  authed?: boolean;
  onLogout?: () => void;
  showMainMenu?: boolean;
  showLogout?: boolean;
};

export default function Sidebar({
  authed,
  onLogout,
  showMainMenu,
  showLogout,
}: SidebarProps) {
  const { pathname } = useLocation();

  // 🔐 ตรวจสิทธิ์และสถานะล็อกอิน
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<Role>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (!u) {
        setRole(null);
        return;
      }
      try {
        const token = await getIdTokenResult(u);
        const r = (token.claims as any).role;
        // เผื่อข้อมูลเก่าเคยใช้ "user" → แปลงเป็น household
        if (r === "admin" || r === "household") setRole(r);
        else if (r === "user") setRole("household");
        else setRole("household");
      } catch {
        setRole("household");
      }
    });
    return () => unsub();
  }, []);

  const isAdmin = role === "admin";

  const shouldShowMain = showMainMenu ?? true;
  const isLoggedIn = !!authed || !!user;
  const shouldShowLogout = showLogout ?? isLoggedIn;

  // 🧭 เมนูทั้งหมด
  const menus = [
    { to: "/home", label: "หน้าแรก", icon: "🏠" },
    { to: "/login", label: "เข้าสู่ระบบ", icon: "➡️" },
    { to: "/dashboard", label: "แดชบอร์ด", icon: "📊" }, // ⬅️ admin-only
    { to: "/households", label: "ครัวเรือน", icon: "👨‍👩‍👧‍👦" },
    { to: "/agencies", label: "หน่วยงาน", icon: "🏢" },
    { to: "/impacts", label: "ผลกระทบ/ช่วยเหลือ", icon: "🆘" },
    { to: "/map", label: "แผนที่", icon: "🗺️" },
    { to: "/alerts", label: "การแจ้งเตือน", icon: "🚨" }, // ⬅️ admin-only
  ];

  // 🚫 ซ่อนเมนูบางรายการ
  let filteredMenus = shouldShowLogout
    ? menus.filter((m) => m.to !== "/login")
    : menus;

  // ✅ ซ่อน "แดชบอร์ด" และ "การแจ้งเตือน" สำหรับ non-admin
  if (!isAdmin) {
    filteredMenus = filteredMenus.filter(
      (m) => m.to !== "/dashboard" && m.to !== "/alerts"
    );
  }

  // 📋 Item Component
  const Item = ({
    to,
    label,
    icon,
  }: {
    to: string;
    label: string;
    icon: string;
  }) => {
    const active = pathname === to || pathname.startsWith(to + "/");
    return (
      <Link
        to={to}
        aria-current={active ? "page" : undefined}
        className={`group flex items-center gap-3 rounded-2xl px-4 py-3 mb-2 transition
          ${
            active
              ? "bg-pink-50 text-pink-700 ring-1 ring-pink-100 shadow-sm"
              : "hover:bg-gray-50 text-gray-700"
          }`}
      >
        <span
          className={`soft-icon text-xl leading-none ${
            active ? "bg-pink-200/80" : "bg-gray-100"
          }`}
        >
          {icon}
        </span>
        <span className={`text-[15px] ${active ? "font-semibold" : ""}`}>
          {label}
        </span>
      </Link>
    );
  };

  // ✅ ถ้า displayName ซ้ำกับ email ให้แสดงแค่ email ครั้งเดียว
  const displayName =
    user?.displayName && user.displayName !== user.email
      ? user.displayName
      : user?.email || "";

  return (
    <aside className="w-64 min-h-screen bg-white shadow-lg flex flex-col">
      {/* โลโก้หัวแถบ */}
      <div className="sticky top-0 bg-white p-4 shadow-md">
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className="inline-flex h-8 w-8 rounded-full bg-gradient-to-br from-pink-500 via-fuchsia-500 to-orange-400 shadow"
          />
        <div className="leading-tight">
            <div className="text-sm font-bold">
              ระบบ ติดตามและเฝ้าระวังกลุ่มเปราะบางในชุมชน
            </div>
            <div className="text-[11px] text-gray-500">
              
            </div>
          </div>
        </div>
      </div>

      {/* เมนูหลัก */}
      {shouldShowMain && (
        <nav className="flex-1 overflow-y-auto px-4 py-3">
          {filteredMenus.map((m) => (
            <Item key={m.to} {...m} />
          ))}
        </nav>
      )}

      {/* การ์ดผู้ใช้ + ปุ่มออกจากระบบ */}
      <div className="p-4">
        {isLoggedIn && (
          <div className="mb-3 flex items-center gap-3 rounded-2xl bg-white px-3 py-3 shadow">
            {/* Avatar */}
            <span
              aria-hidden
              className="inline-flex h-10 w-10 rounded-full bg-gradient-to-br from-pink-500 via-fuchsia-500 to-orange-400 shadow"
            />
            <div className="min-w-0 leading-tight">
              <div className="text-sm font-semibold truncate text-slate-800">
                {displayName}
              </div>
              {user?.email && displayName !== user.email && (
                <div className="text-[11px] text-gray-500 truncate">
                  {user.email}
                </div>
              )}
              {/* 🏷️ ป้ายบทบาท */}
              <UserRoleLabel role={role ?? "household"} />
            </div>
          </div>
        )}

        {shouldShowLogout ? (
          <button
            onClick={onLogout}
            className="w-full rounded-2xl px-4 py-2 text-white font-medium btn-gradient shadow hover:opacity-95 active:opacity-90 focus:outline-none focus:ring-2 focus:ring-pink-300"
          >
            ออกจากระบบ
          </button>
        ) : (
          <Link
            to="/login"
            className="block text-center w-full rounded-2xl px-4 py-2 text-white font-medium btn-gradient shadow hover:opacity-95 active:opacity-90 focus:outline-none focus:ring-2 focus:ring-pink-300"
          >
            เข้าสู่ระบบ
          </Link>
        )}
      </div>
    </aside>
  );
}
