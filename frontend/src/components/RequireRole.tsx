// src/components/RequireRole.tsx
import { type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useUserRole, type Role } from "../hooks/useUserRole";

type Allowed = "admin" | "household";

type Props = {
  children: ReactNode;
  allow: Allowed[]; // สิทธิ์ที่อนุญาต
};

function normalizeRole(r: Role): Allowed | null {
  if (r === "admin") return "admin";
  if (r === "household") return "household";
  // เผื่อข้อมูลเก่าเคยใช้ "user" -> นับเป็น household
  if ((r as unknown) === "user") return "household";
  return null;
}

export default function RequireRole({ children, allow }: Props) {
  const { user, role, loading } = useUserRole();
  const location = useLocation();

  if (loading) return <div style={{ padding: 16 }}>กำลังตรวจสอบสิทธิ์…</div>;

  if (!user) {
    // ยังไม่ล็อกอิน → ส่งไป /login พร้อมจำ path เดิม
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  const r = normalizeRole(role);
  if (!r || !allow.includes(r)) {
    // ล็อกอินแล้วแต่ role ไม่ตรงสิทธิ์ → กันไว้
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
