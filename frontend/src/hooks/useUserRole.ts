// src/hooks/useUserRole.ts
import { useEffect, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth, db } from "../firebase";
import { doc, getDoc } from "firebase/firestore";

// 💡 บทบาทมี 2 แบบ: ผู้ดูแลชุมชน (admin) และ หัวหน้าครัวเรือน (household)
export type Role = "admin" | "household" | null;

export function useUserRole(): { user: User | null; role: Role; loading: boolean } {
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<Role>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        try {
          const ref = doc(db, "users", u.uid);
          const snap = await getDoc(ref);
          if (snap.exists()) {
            const data = snap.data();
            const r = data?.role as string | undefined;

            // ✅ รองรับทั้ง admin และ household (fallback เป็น household)
            if (r === "admin" || r === "household") {
              setRole(r);
            } else {
              setRole("household");
            }
          } else {
            setRole("household");
          }
        } catch (err) {
          console.error("Error fetching role:", err);
          setRole("household");
        }
      } else {
        setRole(null);
      }
      setLoading(false);
    });

    return () => unsub();
  }, []);

  return { user, role, loading };
}
