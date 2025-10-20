// components/RequireAuth.tsx
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { onIdTokenChanged } from "firebase/auth";
import { auth } from "../firebase";
import { Navigate, useLocation } from "react-router-dom";

export default function RequireAuth({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    const off = onIdTokenChanged(auth, (u) => {
      setSignedIn(!!u);
      setReady(true);
    });
    return () => off();
  }, []);

  if (!ready) {
    return (
      <div className="w-full min-h-[40vh] grid place-items-center text-slate-500">
        กำลังตรวจสอบการเข้าสู่ระบบ…
      </div>
    );
  }

  if (!signedIn) {
    const from = location.pathname + location.search + location.hash;
    const next = encodeURIComponent(from || "/");
    return <Navigate to={`/login?next=${next}`} replace />;
  }

  return <>{children}</>;
}
