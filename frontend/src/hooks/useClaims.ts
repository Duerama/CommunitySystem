// src/hooks/useClaims.ts
import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";

type Claims = {
  role?: "admin" | "household";
  community?: string;
  householdId?: string;
  [k: string]: any;
} | null;

export default function useClaims(): Claims {
  const [claims, setClaims] = useState<Claims>(null);

  useEffect(() => {
    const off = onAuthStateChanged(auth, async (u) => {
      if (!u) {
        setClaims(null);
        return;
      }
      try {
        // force refresh หนึ่งทีเพื่อให้ได้ claims ล่าสุดหลัง login/ปรับสิทธิ์
        const token = await u.getIdTokenResult(true);
        setClaims(token.claims as any);
      } catch {
        setClaims(null);
      }
    });
    return () => off();
  }, []);

  return claims;
}
