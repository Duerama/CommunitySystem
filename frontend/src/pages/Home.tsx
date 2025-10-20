// src/pages/Home.tsx
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { db, auth } from "../firebase";
import {
  addDoc,
  collection,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
} from "firebase/firestore";
import { onAuthStateChanged, getIdTokenResult } from "firebase/auth";

// ✅ คอมโพเนนต์ประกาศ (เรียง pinned desc + createdAt desc)
import AnnouncementsPanel from "../components/AnnouncementsPanel";

type Msg = {
  id?: string;
  fromUid: string;
  fromName?: string;
  toRole: "admin" | "household";
  community: string;
  text: string;
  createdAt?: any;
};

const COMMUNITY = "ผังเมือง4";
const GRAD = "bg-gradient-to-r from-pink-500 via-pink-500 to-orange-500";

type AppUser = {
  uid: string;
  email?: string | null;
  role?: string | null;
  community?: string | null;
  householdId?: string | null;
};

export default function Home() {
  const navigate = useNavigate();

  const [user, setUser] = useState<AppUser | null>(null);

  // ✅ สิทธิ์จาก Custom Claims (ใช้เฉพาะ isAdmin)
  const [isAdmin, setIsAdmin] = useState(false);

  // form: ข้อความ (ทุกคนส่งหา “ผู้ดูแล”)
  const [msgText, setMsgText] = useState("");
  const [sending, setSending] = useState(false);

  // feed: ข้อความ
  const [msgs, setMsgs] = useState<Msg[]>([]);

  /* ----------------- auth + claims ----------------- */
  useEffect(() => {
    const off = onAuthStateChanged(auth, async (u) => {
      if (!u) {
        setUser(null);
        setIsAdmin(false);
        return;
      }

      try {
        let token = await getIdTokenResult(u, /*forceRefresh*/ false);
        let claims: any = token.claims;

        if (!claims.role && !claims.roles) {
          token = await getIdTokenResult(u, /*forceRefresh*/ true);
          claims = token.claims;
        }

        const roles: string[] = Array.isArray(claims.roles)
          ? (claims.roles as string[])
          : claims.role
          ? [String(claims.role)]
          : [];

        const role = roles[0] ?? claims.role ?? null;
        const community = (claims.community as string) ?? null;
        const householdId = (claims.householdId as string) ?? null;

        setUser({
          uid: u.uid,
          email: u.email,
          role,
          community,
          householdId,
        });

        setIsAdmin(roles.includes("admin") || role === "admin");
      } catch {
        setUser({ uid: u.uid, email: u.email, role: null, community: null, householdId: null });
        setIsAdmin(false);
      }
    });

    return () => off();
  }, []);

  /* ----------------- messages feed ----------------- */
  useEffect(() => {
    const qRef = query(
      collection(db, "messages"),
      where("community", "==", COMMUNITY),
      orderBy("createdAt", "desc")
    );
    const unsub = onSnapshot(qRef, (snap) => {
      setMsgs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as Msg[]);
    });
    return () => unsub();
  }, []);

  async function sendMessageToAdmin() {
    const text = msgText.trim();
    if (!text || !user) return;
    try {
      setSending(true);
      await addDoc(collection(db, "messages"), {
        text,
        fromUid: user.uid,
        fromName: user.email ?? "user",
        toRole: "admin",
        community: COMMUNITY,
        createdAt: serverTimestamp(),
      } as Msg);
      setMsgText("");
    } finally {
      setSending(false);
    }
  }

  const inboxForAdmin = useMemo(
    () => (isAdmin ? msgs.filter((m) => m.toRole === "admin") : []),
    [msgs, isAdmin]
  );

  return (
    <div className="min-h-screen bg-[#faf6f8] p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* ===== Hero / title ===== */}
        <div className={`rounded-3xl p-6 text-white ${GRAD} shadow-lg relative overflow-hidden`}>
          <div className="absolute inset-0 opacity-20 pointer-events-none bg-[radial-gradient(ellipse_at_top_left,white,transparent_60%)]" />
          <div className="relative">
            <div className="flex items-center gap-3">
              <span className="text-2xl">📣</span>
              <div className="text-2xl font-bold">ศูนย์ข่าวสารชุมชน — {COMMUNITY}</div>
            </div>
            <div className="opacity-90 mt-1">
              ประกาศจากผู้ดูแล และช่องทางพูดคุยสอบถามในชุมชน
            </div>

            {/* Role badge (เฉพาะผู้ดูแล) */}
            {isAdmin && user && (
              <div className="mt-3 inline-flex items-center gap-2 text-xs px-3 py-1 rounded-full bg-white/15 backdrop-blur ring-1 ring-white/30">
                บทบาท: ผู้ดูแล
                {user?.community ? <span className="opacity-90">• ชุมชน: {user.community}</span> : null}
                {user?.householdId ? <span className="opacity-90">• HH: {user.householdId}</span> : null}
              </div>
            )}
          </div>
        </div>

        {/* ===== Admin quick actions ===== */}
        {isAdmin && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: "ครัวเรือน", to: "/households", icon: "👪" },
              { label: "ผลกระทบ/ช่วยเหลือ", to: "/impacts", icon: "🆘" },
              { label: "หน่วยงาน/ผู้ประสาน", to: "/agencies", icon: "🏢" },
              { label: "แผนที่", to: "/map", icon: "🗺️" },
            ].map((b) => (
              <button
                key={b.to}
                onClick={() => navigate(b.to)}
                className="group relative overflow-hidden rounded-2xl p-[2px] bg-gradient-to-r from-pink-500 via-fuchsia-500 to-orange-400 shadow hover:shadow-lg"
              >
                <div className="flex items-center gap-3 rounded-[14px] bg-white px-4 py-3 transition group-hover:bg-pink-50">
                  <span className="text-xl">{b.icon}</span>
                  <span className="font-semibold">{b.label}</span>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* ===== 2 คอลัมน์: ฟีดประกาศ / ส่งข้อความ & Inbox ===== */}
        <div className="grid md:grid-cols-3 gap-6">
          {/* ฟีดประกาศ (กว้าง 2) */}
          <div className="md:col-span-2 space-y-4">
            <div className="rounded-3xl p-[2px] bg-gradient-to-r from-pink-500 via-fuchsia-500 to-orange-400 shadow-lg">
              <div className="rounded-[22px] bg-white p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="font-semibold text-slate-800 flex items-center gap-2">
                    <span>📰</span>ประกาศล่าสุด
                  </div>
                </div>
                <AnnouncementsPanel
                  community={COMMUNITY}
                  canManage={isAdmin} // เฉพาะผู้ดูแลเห็นปุ่ม เพิ่ม/ปักหมุด/ลบ
                />
              </div>
            </div>
          </div>

          <div className="space-y-4">
            {/* ส่งข้อความถึงผู้ดูแล — แสดงเฉพาะ "ไม่ใช่ผู้ดูแล" */}
            {!isAdmin && (
              <div className="rounded-3xl p-[2px] bg-gradient-to-r from-pink-500 via-fuchsia-500 to-orange-400 shadow">
                <div className="rounded-[22px] bg-white p-4">
                  <div className="font-semibold mb-2">✉️ ส่งข้อความถึงผู้ดูแล</div>

                  {!user && (
                    <div className="mb-2 text-sm text-slate-500">
                      โปรดเข้าสู่ระบบก่อนส่งข้อความ
                    </div>
                  )}

                  <textarea
                    value={msgText}
                    onChange={(e) => setMsgText(e.target.value)}
                    placeholder="พิมพ์ข้อความถึงผู้ดูแล (เรื่องร้องเรียน/แจ้งข่าว/คำถาม)"
                    rows={4}
                    className="w-full rounded-xl px-3 py-2 shadow-inner outline-none focus:ring-2 focus:ring-pink-200"
                    disabled={!user}
                  />
                  <div className="pt-3">
                    <button
                      onClick={sendMessageToAdmin}
                      disabled={sending || !user || !msgText.trim()}
                      className="px-4 py-2 rounded-xl text-white font-medium bg-gradient-to-r from-indigo-600 to-blue-500 shadow hover:brightness-105 disabled:opacity-60"
                    >
                      {sending ? "กำลังส่ง…" : "ส่งข้อความ"}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Inbox ฝั่งผู้ดูแล — การ์ดมีเงา (แทนเส้นคั่นดำ) */}
            {isAdmin && (
              <div className="rounded-3xl p-[2px] bg-gradient-to-r from-pink-500 via-fuchsia-500 to-orange-400 shadow">
                <div className="rounded-[22px] bg-white">
                  <div className="px-4 py-3 font-semibold flex items-center gap-2">
                    📥 กล่องข้อความ (ฝั่งผู้ดูแล)
                  </div>

                  {inboxForAdmin.length === 0 ? (
                    <div className="p-4 text-slate-500">ยังไม่มีข้อความเข้า</div>
                  ) : (
                    <div className="p-4 grid gap-3">
                      {inboxForAdmin.slice(0, 8).map((m) => (
                        <div
                          key={m.id}
                          className="rounded-xl bg-white border border-slate-100 shadow-sm p-3 hover:shadow-md transition"
                        >
                          <div className="text-xs text-slate-500">
                            จาก <span className="font-medium">{m.fromName || m.fromUid}</span>
                          </div>
                          <div className="mt-1">{m.text}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
