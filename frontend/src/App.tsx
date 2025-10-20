// src/App.tsx
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useEffect, useRef } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth, db } from "./firebase";
import { doc, onSnapshot } from "firebase/firestore";

/* หน้าสาธารณะ */
import Login from "./pages/Login";
import Signup from "./pages/Signup.tsx";
import SignupMembersQuick from "./pages/SignupMembers";

/* หน้าภายใน */
import Dashboard from "./pages/Dashboard";
import HouseholdsList from "./pages/HouseholdsList";
import MapPage from "./pages/MapPage";
import Alerts from "./pages/Alerts";
import Home from "./pages/Home";
import Layout from "./components/Layout";
import RequireAuth from "./components/RequireAuth";
import Agencies from "./pages/Agencies";
import Impacts from "./pages/Impacts";
import Assistances from "./pages/Assistances";
import ImportMembers from "./pages/ImportMembers";
import SoiLocations from "./pages/SoiLocations";
import MembersList from "./pages/MembersList";
import MemberDetail from "./pages/MemberDetail";

/* เพิ่มหน้าแอดมินตั้งสิทธิ์ */
import AdminClaims from "./pages/AdminClaims";

/* ใช้ claims */
import useClaims from "./hooks/useClaims";

/* ───────────────────────────────
   logger สำหรับเช็ก claims (dev)
   ─────────────────────────────── */
function ClaimsLogger() {
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        console.log("[claims] signed out");
        return;
      }
      try {
        const token = await user.getIdTokenResult(true); // refresh ครั้งแรกเมื่อ login
        console.log("[claims]", token.claims);
      } catch (e) {
        console.error("[claims] error:", e);
      }
    });
    return () => unsubscribe();
  }, []);
  return null;
}

/* ───────────────────────────────
   ClaimsRefresher: บังคับ refresh token เมื่อ
   users/{uid}.claimsUpdatedAt เปลี่ยน (หลังแอดมินตั้ง claims)
   ─────────────────────────────── */
function ClaimsRefresher() {
  const lastRefreshedAtRef = useRef<number | null>(null);

  useEffect(() => {
    // รอให้มีการล็อกอินก่อน
    const unsubAuth = onAuthStateChanged(auth, async (u) => {
      if (!u) return;

      // บังคับ refresh 1 ครั้งหลัง login กัน token เก่า
      await u.getIdToken(true);

      // listen users/{uid} เพื่อรู้ว่า claims ถูกตั้งแล้ว
      const userDocRef = doc(db, "users", u.uid);
      const unsubUser = onSnapshot(userDocRef, async (snap) => {
        if (!snap.exists()) return;

        // ถ้ามีฟิลด์ claimsUpdatedAt ให้เช็ก timestamp ป้องกัน refresh ถี่เกิน
        const ts = (snap.data() as any)?.claimsUpdatedAt?.toMillis?.();
        if (ts && lastRefreshedAtRef.current && ts <= lastRefreshedAtRef.current) {
          return; // เคยรีเฟรชรอบนี้แล้ว
        }

        try {
          await auth.currentUser?.getIdToken(true); // รับ claims ใหม่
          lastRefreshedAtRef.current = ts ?? Date.now();
          // (ถ้าอยาก log ให้เห็น)
          const t = await auth.currentUser?.getIdTokenResult();
          console.log("[claims:refreshed]", t?.claims);
        } catch (e) {
          console.error("[claims:refresh-error]", e);
        }
      });

      return () => unsubUser();
    });

    return () => unsubAuth();
  }, []);

  return null;
}

/* ───────────────────────────────
   Landing: พาไปหน้าที่เหมาะตามสิทธิ์
   ─────────────────────────────── */
function Landing() {
  const claims = useClaims();
  // ยังไม่รู้สถานะผู้ใช้ → ส่งเข้าหน้า login (RequireAuth จะกันไม่ให้เข้าหน้าใน)
  if (!claims) return <Navigate to="/login" replace />;
  const role = claims.role;

  if (role === "admin") return <Navigate to="/dashboard" replace />;
  // household หรือบทบาทอื่น ๆ → ไปที่รายการบ้านของตัวเอง
  return <Navigate to="/households" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      {/* dev logger ดู claims ปัจจุบัน */}
      <ClaimsLogger />
      {/* refresher: รับ claims ใหม่อัตโนมัติเมื่อแอดมินตั้งเสร็จ */}
      <ClaimsRefresher />

      <Routes>
        {/* หน้าสาธารณะ */}
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/signup/members/:hid" element={<SignupMembersQuick />} />

        {/* หน้าภายใน (ต้องล็อกอิน) */}
        <Route
          element={
            <RequireAuth>
              <Layout />
            </RequireAuth>
          }
        >
          <Route path="/home" element={<Home />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/households" element={<HouseholdsList />} />
          <Route path="/agencies" element={<Agencies />} />
          <Route path="/impacts" element={<Impacts />} />
          <Route path="/assistances" element={<Assistances />} />
          <Route path="/map" element={<MapPage />} />
          <Route path="/alerts" element={<Alerts />} />
          <Route path="/import-members" element={<ImportMembers />} />
          <Route path="/soi-locations" element={<SoiLocations />} />
          <Route path="/members" element={<MembersList />} />
          <Route path="/members/:id" element={<MemberDetail />} />

          {/* ⬇️ เพจแอดมินสำหรับเรียก setClaims */}
          <Route path="/admin/claims" element={<AdminClaims />} />
        </Route>

        {/* เส้นทางเริ่มต้น & not found → ส่งไป Landing ตามสิทธิ์ */}
        <Route path="/" element={<Landing />} />
        <Route path="*" element={<Landing />} />
      </Routes>
    </BrowserRouter>
  );
}
