// src/pages/Alerts.tsx
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { db, auth } from "../firebase";
import {
  collection,
  onSnapshot,
  query,
  where,
  Timestamp,
  getDocs,
  updateDoc,
  addDoc,
  doc as fsDoc,
} from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";

/* ============== THEME ============== */
const GRADIENT = "from-pink-500 via-fuchsia-500 to-orange-400";
const COMMUNITY = "ผังเมือง4";

/* ============== Types ============== */
type Household = {
  id?: string;
  houseNo?: string;
  name?: string;
  soi?: string;
  lat?: number | null;
  lng?: number | null;
  vulnerableTypes?: string[];
  createdAt?: any;
  updatedAt?: any;
  _ts?: number;
};

type Member = {
  id: string;
  householdId?: string;
  community?: string;
  riskTags?: string[];
};

type Followup = {
  id: string;
  community: string;
  householdId: string;
  memberId?: string;
  type: string;
  status: "open" | "urgent" | "done" | string;
  dueDate: Timestamp;
  title?: string;
  createdAt?: Timestamp;
  doneAt?: Timestamp;
};

/* ---------- labels / badges ---------- */
const LABEL: Record<string, string> = {
  elderly: "ผู้สูงอายุ",
  disabled: "ผู้พิการ",
  pregnant: "สตรีมีครรภ์",
  child: "เด็กเล็ก",
  chronic: "โรคเรื้อรัง",
  bedridden: "ผู้ป่วยติดเตียง",
  lowIncome: "รายได้น้อย",
};
const BADGE: Record<string, string> = {
  elderly: "bg-amber-100 text-amber-700",
  disabled: "bg-fuchsia-100 text-fuchsia-700",
  pregnant: "bg-rose-100 text-rose-700",
  child: "bg-cyan-100 text-cyan-700",
  chronic: "bg-violet-100 text-violet-700",
  bedridden: "bg-pink-100 text-pink-700",
  lowIncome: "bg-emerald-100 text-emerald-700",
};
const WEIGHT: Record<string, number> = {
  pregnant: 5,
  bedridden: 4,
  elderly: 3,
  disabled: 3,
  chronic: 2,
  child: 2,
  lowIncome: 2,
};
const badgeClass = (code: string) =>
  BADGE[code as keyof typeof BADGE] ?? "bg-slate-100";

/* ============== Utils ============== */
const toNumOrNull = (v: any): number | null => {
  if (v === "" || v === undefined || v === null) return null;
  const n = typeof v === "string" ? parseFloat(v) : Number(v);
  return Number.isFinite(n) ? n : null;
};
const tsToMillis = (t: any): number | undefined => {
  if (!t) return undefined;
  if (t instanceof Timestamp) return t.toMillis();
  if (typeof t === "number") return t;
  const m = Date.parse(t);
  return Number.isFinite(m) ? m : undefined;
};
function normalizeTags(raw: any): string[] {
  const arr = Array.isArray(raw) ? raw : [];
  const out = new Set<string>();
  for (const t of arr) {
    const s = String(t || "").trim();
    if (!s) continue;
    if (s === "patient") out.add("bedridden");
    else if (s === "lowIncome") out.add("lowIncome");
    else if (LABEL[s]) out.add(s);
  }
  return Array.from(out);
}

/* ============== UI components ============== */
function GradientPanel({
  children,
  className = "",
  innerClass = "",
}: {
  children: React.ReactNode;
  className?: string;
  innerClass?: string;
}) {
  return (
    <div className={`relative rounded-3xl p-[2px] bg-gradient-to-r ${GRADIENT} shadow-lg ${className}`}>
      <div className={`rounded-[22px] bg-white ${innerClass}`}>{children}</div>
    </div>
  );
}
function StatCard({ title, value }: { title: string; value: number }) {
  return (
    <GradientPanel innerClass="p-5">
      <div className="text-xs text-slate-500">{title}</div>
      <div className="text-3xl font-extrabold mt-1">{value}</div>
    </GradientPanel>
  );
}
function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1.5 rounded-xl text-sm shadow-sm transition ${
        active ? `text-white bg-gradient-to-r ${GRADIENT}` : "bg-white hover:bg-slate-50 text-slate-700"
      }`}
    >
      {children}
    </button>
  );
}
type BtnKind = "primary" | "edit";
type BtnProps = {
  as?: "button" | "link";
  to?: string;
  onClick?: () => void;
  kind?: BtnKind;
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
  [key: string]: any;
};
function Btn({
  as = "button",
  to,
  onClick,
  kind = "primary",
  children,
  className = "",
  disabled = false,
  ...rest
}: BtnProps) {
  const base =
    "inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-medium shadow transition disabled:opacity-60";
  const kindClass: Record<BtnKind, string> = {
    primary: `text-white bg-gradient-to-r ${GRADIENT} hover:brightness-105`,
    edit: "text-white bg-gradient-to-r from-amber-400 to-yellow-400 hover:brightness-105",
  };
  if (as === "link" && to) {
    return (
      <Link to={to} className={`${base} ${kindClass[kind]} ${className}`} onClick={onClick} {...rest}>
        {children}
      </Link>
    );
  }
  return (
    <button onClick={onClick} className={`${base} ${kindClass[kind]} ${className}`} disabled={disabled} {...rest}>
      {children}
    </button>
  );
}

/* ============== ใกล้กำหนดคลอด (14 วัน) ============== */
function DueSoonPanel({ isAdmin, roleReady }: { isAdmin: boolean; roleReady: boolean }) {
  const [items, setItems] = useState<Array<Followup & { hh?: { houseNo?: string; name?: string; soi?: string } }>>([]);

  const markFollowupDone = async (id: string) => {
    if (!isAdmin) {
      alert("ไม่มีสิทธิ์ดำเนินการ (เฉพาะผู้ดูแลชุมชน)");
      return;
    }
    try {
      await updateDoc(fsDoc(db, "followups", id), {
        status: "done",
        doneAt: Timestamp.now(),
        closedBy: auth.currentUser?.uid || "unknown",
      });
    } catch (e: any) {
      alert("อัปเดตไม่สำเร็จ: " + (e?.message ?? ""));
    }
  };

  useEffect(() => {
    if (!roleReady || !isAdmin) return;

    const now = new Date();
    const in14 = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

    const fRef = query(
      collection(db, "followups"),
      where("community", "==", COMMUNITY),
      where("status", "in", ["open", "urgent"]),
      where("dueDate", ">=", Timestamp.fromDate(now)),
      where("dueDate", "<=", Timestamp.fromDate(in14))
    );

    const unsub = onSnapshot(
      fRef,
      (snap) => {
        const arr: Followup[] = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
        arr.sort((a, b) => a.dueDate.toMillis() - b.dueDate.toMillis());

        const hhMap = new Map<string, { houseNo?: string; name?: string; soi?: string }>();
        const offHH = onSnapshot(
          query(collection(db, "households"), where("community", "==", COMMUNITY)),
          (hhSnap) => {
            hhSnap.docs.forEach((d) => {
              const v = d.data() as any;
              hhMap.set(d.id, { houseNo: v.houseNo ?? "", name: v.headName ?? v.name ?? "", soi: v.soi ?? "" });
            });
            const withHH = arr.map((f) => ({ ...f, hh: hhMap.get(f.householdId) }));
            setItems(withHH as any);
          }
        );

        return () => offHH();
      },
      (err) => {
        console.error("[followups-dueSoon] read error:", err?.message);
      }
    );

    return () => unsub();
  }, [roleReady, isAdmin]);

  if (!roleReady || !isAdmin || !items.length) return null;

  return (
    <GradientPanel>
      <div className="p-4">
        <div className="flex items-center justify-between">
          <div className="font-bold flex items-center gap-2">
            <span className="text-xl">👶</span>
            ใกล้กำหนดคลอด <span className="opacity-60">(14 วันข้างหน้า)</span>
          </div>
        </div>
        <div className="mt-3 space-y-2">
          {items.map((f) => {
            const d = f.dueDate.toDate();
            const dateStr = d.toLocaleDateString("th-TH", { day: "2-digit", month: "short", year: "numeric" });
            const title = f.title || (f.type === "pregnancy.followup" ? "ติดตามสตรีมีครรภ์ (ใกล้กำหนดคลอด)" : f.type);
            return (
              <div key={f.id} className="flex items-center justify-between rounded-2xl px-4 py-3 bg-gradient-to-r from-rose-50 via-white to-orange-50 ring-1 ring-slate-100">
                <div>
                  <div className="font-semibold">{title}</div>
                  <div className="text-slate-500 text-sm">
                    กำหนดคลอด: <b>{dateStr}</b>
                    {f.hh ? <> — {f.hh.houseNo || "-"} — {f.hh.name || "-"} {f.hh.soi ? <span className="opacity-80"> (ซอย {f.hh.soi})</span> : null}</> : null}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Btn as="link" to="/map" kind="primary" state={{ focus: { id: f.householdId } }}>เปิดดู</Btn>
                  <Btn onClick={() => markFollowupDone(f.id)} kind="primary" className="!from-emerald-500 !to-teal-500">✅ ทำเสร็จ</Btn>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </GradientPanel>
  );
}

/* ============== Main Page ============== */
export default function Alerts() {
  const [activeTab, setActiveTab] = useState<"open" | "history">("open");

  // auth/role
  const [role, setRole] = useState<"admin" | "household" | null>(null);
  const [roleReady, setRoleReady] = useState(false);
  const isAdmin = role === "admin";
  const navigate = useNavigate();

  useEffect(() => {
    const off = onAuthStateChanged(auth, async (u) => {
      if (!u) { setRole(null); setRoleReady(true); return; }
      try {
        const token = await u.getIdTokenResult(true);
        setRole((token.claims as any).role ?? null);
        console.log("[alerts] claims:", token.claims);
      } catch {
        setRole(null);
      } finally {
        setRoleReady(true);
      }
    });
    return () => off();
  }, []);

  useEffect(() => {
    if (roleReady && role !== null && !isAdmin) navigate("/home", { replace: true });
  }, [roleReady, role, isAdmin, navigate]);

  const [hhRows, setHhRows] = useState<Household[]>([]);
  const [memberTagsByHH, setMemberTagsByHH] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [vFilter, setVFilter] = useState<string>("all");
  const [err, setErr] = useState<string | null>(null);

  /* households */
  useEffect(() => {
    if (!roleReady || !isAdmin) return;
    setLoading(true);
    const qRef = query(collection(db, "households"), where("community", "==", COMMUNITY));
    const unsub = onSnapshot(
      qRef,
      (snap) => {
        console.log("[alerts] households docs:", snap.size);
        const data = snap.docs.map((d) => {
          const v = d.data() as any;
          const updatedAt = v.updatedAt ?? v.createdAt;
          return {
            id: d.id,
            houseNo: v.houseNo ?? "",
            name: v.headName ?? v.name ?? "",
            soi: v.soi ?? "",
            lat: toNumOrNull(v.lat),
            lng: toNumOrNull(v.lng),
            vulnerableTypes: normalizeTags(v.vulnerableTypes),
            createdAt: v.createdAt,
            updatedAt: v.updatedAt,
            _ts: tsToMillis(updatedAt) ?? 0,
          } as Household;
        });
        setHhRows(data);
        setErr(null);
        setLoading(false);
      },
      (e) => {
        setHhRows([]);
        setErr(e?.message || "โหลดข้อมูลไม่สำเร็จ");
        setLoading(false);
      }
    );
    return () => unsub();
  }, [roleReady, isAdmin]);

  /* members -> tags by household */
  useEffect(() => {
    if (!roleReady || !isAdmin) return;
    const qRef = query(collection(db, "members"), where("community", "==", COMMUNITY));
    const unsub = onSnapshot(
      qRef,
      (snap) => {
        console.log("[alerts] members docs:", snap.size);
        const map: Record<string, Set<string>> = {};
        snap.docs.forEach((d) => {
          const v = d.data() as any as Member;
          const hid = String(v.householdId || "").trim();
          if (!hid) return;
          const tags = normalizeTags((v as any).riskTags);
          if (!map[hid]) map[hid] = new Set();
          tags.forEach((t) => map[hid].add(t));
        });
        const out: Record<string, string[]> = {};
        Object.keys(map).forEach((hid) => { out[hid] = Array.from(map[hid]).filter((t) => !!LABEL[t]); });
        setMemberTagsByHH(out);
      },
      () => setMemberTagsByHH({})
    );
    return () => unsub();
  }, [roleReady, isAdmin]);

  /* รวมแท็ก */
  const rowsCombined = useMemo(() => {
    return hhRows.map((h) => {
      const byMembers = memberTagsByHH[h.id ?? ""] ?? [];
      const set = new Set<string>([...(h.vulnerableTypes ?? []), ...byMembers]);
      const combined = Array.from(set).filter((t) => !!LABEL[t]);
      return { ...h, combinedTags: combined } as Household & { combinedTags: string[] };
    });
  }, [hhRows, memberTagsByHH]);

  const score = (h: Household & { combinedTags?: string[] }) => {
    const tags = h.combinedTags ?? [];
    let s = tags.reduce((acc, t) => acc + (WEIGHT[t] || 0), 0);
    if (h.lat == null || h.lng == null) s += 1;
    return s;
  };

  /* เคสเปิดอยู่ */
  const [openImpactHH, setOpenImpactHH] = useState<Set<string>>(new Set());
  const [openFollowHH, setOpenFollowHH] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!roleReady || !isAdmin) return;
    const qImp = query(collection(db, "impacts"), where("community", "==", COMMUNITY), where("status", "==", "open"));
    const off = onSnapshot(
      qImp,
      (snap) => {
        const set = new Set<string>();
        snap.docs.forEach((d) => { const v: any = d.data(); const hid = String(v.householdId || "").trim(); if (hid) set.add(hid); });
        setOpenImpactHH(set);
        console.log("[alerts] open impacts docs:", snap.size, "| unique households:", set.size);
      },
      (e) => {
        console.warn("[alerts] open impacts error:", e?.message);
        setOpenImpactHH(new Set());
      }
    );
    return () => off();
  }, [roleReady, isAdmin]);

  useEffect(() => {
    if (!roleReady || !isAdmin) return;
    const qFo = query(collection(db, "followups"), where("community", "==", COMMUNITY), where("status", "in", ["open", "urgent"]));
    const off = onSnapshot(
      qFo,
      (snap) => {
        const set = new Set<string>();
        snap.docs.forEach((d) => { const v: any = d.data(); const hid = String(v.householdId || "").trim(); if (hid) set.add(hid); });
        setOpenFollowHH(set);
        console.log("[alerts] open followups docs:", snap.size, "| unique households:", set.size);
      },
      (e) => {
        console.warn("[alerts] open followups error:", e?.message);
        setOpenFollowHH(new Set());
      }
    );
    return () => off();
  }, [roleReady, isAdmin]);

  /* รายการ “เปิดอยู่” */
  const listOpen = useMemo(() => {
    const key = q.trim().toLowerCase();
    let L = rowsCombined;
    if (key) {
      L = L.filter(
        (r) =>
          (r.houseNo || "").toLowerCase().includes(key) ||
          (r.name || "").toLowerCase().includes(key) ||
          (r.soi || "").toLowerCase().includes(key)
      );
    }
    if (vFilter !== "all") L = L.filter((r: any) => (r.combinedTags ?? []).includes(vFilter));
    L = L.filter((r: any) => openImpactHH.has(r.id) || openFollowHH.has(r.id));
    return L.map((r) => ({ ...r, __score: score(r as any) }))
      .sort((a: any, b: any) => b.__score - a.__score || (b._ts ?? 0) - (a._ts ?? 0));
  }, [rowsCombined, q, vFilter, openImpactHH, openFollowHH]);

  useEffect(() => { console.log("[alerts] listOpen rows:", listOpen.length); }, [listOpen]);

  const summary = useMemo(() => {
    const total = listOpen.length;
    const byTag: Record<string, number> = {};
    Object.keys(LABEL).forEach((k) => (byTag[k] = 0));
    listOpen.forEach((h: any) => (h.combinedTags || []).forEach((t: string) => { if (LABEL[t]) byTag[t] = (byTag[t] || 0) + 1; }));
    const missingLoc = listOpen.filter((h: any) => h.lat == null || h.lng == null).length;
    const highScore = listOpen.filter((h: any) => (h.__score ?? 0) >= 5).length;
    return { total, byTag, missingLoc, highScore };
  }, [listOpen]);

  /* Pagination */
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  useEffect(() => { setPage(1); }, [q, vFilter]);
  const totalPages = Math.max(1, Math.ceil(listOpen.length / pageSize));
  const start = (page - 1) * pageSize;
  const pageRows = listOpen.slice(start, start + pageSize);

  /* ปิดเคสทั้งหมดของบ้าน */
  async function closeAllOpenCasesForHousehold(hid: string) {
    if (!isAdmin) { alert("ไม่มีสิทธิ์ปิดเคส (เฉพาะผู้ดูแลชุมชน)"); return; }
    try {
      const qFo = query(collection(db, "followups"), where("community", "==", COMMUNITY), where("householdId", "==", hid), where("status", "in", ["open", "urgent"]));
      const sFo = await getDocs(qFo);
      await Promise.all(sFo.docs.map((d) => updateDoc(fsDoc(db, "followups", d.id), { status: "done", doneAt: Timestamp.now(), closedBy: auth.currentUser?.uid || "unknown" })));

      const qImp = query(collection(db, "impacts"), where("community", "==", COMMUNITY), where("householdId", "==", hid), where("status", "==", "open"));
      const sImp = await getDocs(qImp);
      await Promise.all(sImp.docs.map((d) => updateDoc(fsDoc(db, "impacts", d.id), { status: "resolved", resolvedAt: Timestamp.now(), closedBy: auth.currentUser?.uid || "unknown" })));

      await addDoc(collection(db, "assistances"), {
        community: COMMUNITY,
        householdId: hid,
        createdAt: Timestamp.now(),
        createdBy: auth.currentUser?.uid || "unknown",
        note: "ปิดเคสจากหน้าแจ้งเตือน",
      });
      alert("ปิดเคสเรียบร้อย");
    } catch (e: any) { alert("ปิดเคสไม่สำเร็จ: " + (e?.message ?? "")); }
  }

  /* แท็บประวัติ (ปิดแล้ว) */
  type HistoryItem = {
    id: string;
    kind: "followup" | "impact";
    date: Timestamp;
    title: string;
    householdId: string;
    hh?: { houseNo?: string; name?: string; soi?: string };
  };
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([]);

  useEffect(() => {
    if (!roleReady || !isAdmin || activeTab !== "history") return;

    const sinceMs = Date.now() - 90 * 24 * 60 * 60 * 1000;
    const hhMap = new Map<string, { houseNo?: string; name?: string; soi?: string }>();

    const offHH = onSnapshot(
      query(collection(db, "households"), where("community", "==", COMMUNITY)),
      (hhSnap) => {
        hhSnap.docs.forEach((d) => {
          const v = d.data() as any;
          hhMap.set(d.id, { houseNo: v.houseNo ?? "", name: v.headName ?? v.name ?? "", soi: v.soi ?? "" });
        });
      }
    );

    const off1 = onSnapshot(
      query(collection(db, "followups"), where("community", "==", COMMUNITY), where("status", "==", "done")),
      (snap) => {
        const arr: HistoryItem[] = snap.docs
          .map((d) => {
            const v: any = d.data();
            const t =
              v?.doneAt?.toMillis?.() ??
              v?.updatedAt?.toMillis?.() ??
              (v?.updatedAt ? Date.parse(v.updatedAt) : undefined) ??
              v?.createdAt?.toMillis?.() ??
              (v?.createdAt ? Date.parse(v.createdAt) : 0);
            return {
              id: d.id,
              kind: "followup",
              date: v.doneAt ?? v.updatedAt ?? v.createdAt ?? Timestamp.fromMillis(0),
              title: v.title || v.type || "ติดตาม",
              householdId: String(v.householdId || ""),
              hh: hhMap.get(String(v.householdId || "")),
              _ms: t as number,
            } as any;
          })
          .filter((x: any) => (x._ms ?? 0) >= sinceMs)
          .sort((a: any, b: any) => (b._ms ?? 0) - (a._ms ?? 0))
          .map(({ _ms, ...rest }: any) => rest);
        setHistoryItems((old) => {
          const other = old.filter((x) => x.kind !== "followup");
          return [...arr, ...other];
        });
      }
    );

    const off2 = onSnapshot(
      query(collection(db, "impacts"), where("community", "==", COMMUNITY), where("status", "==", "resolved")),
      (snap) => {
        const arr: HistoryItem[] = snap.docs
          .map((d) => {
            const v: any = d.data();
            const t =
              v?.resolvedAt?.toMillis?.() ??
              v?.updatedAt?.toMillis?.() ??
              (v?.updatedAt ? Date.parse(v.updatedAt) : undefined) ??
              v?.occurredAt?.toMillis?.() ??
              (v?.occurredAt ? Date.parse(v.occurredAt) : 0);
            return {
              id: d.id,
              kind: "impact",
              date: v.resolvedAt ?? v.updatedAt ?? v.occurredAt ?? Timestamp.fromMillis(0),
              title: v.title || v.type || "ผลกระทบ",
              householdId: String(v.householdId || ""),
              hh: hhMap.get(String(v.householdId || "")),
              _ms: t as number,
            } as any;
          })
          .filter((x: any) => (x._ms ?? 0) >= sinceMs)
          .sort((a: any, b: any) => (b._ms ?? 0) - (a._ms ?? 0))
          .map(({ _ms, ...rest }: any) => rest);
        setHistoryItems((old) => {
          const other = old.filter((x) => x.kind !== "impact");
          return [...arr, ...other];
        });
      }
    );

    return () => { off1(); off2(); offHH(); };
  }, [roleReady, isAdmin, activeTab]);

  if (!roleReady) {
    return (
      <div className="p-6">
        <div className="rounded-xl bg-white p-4 shadow text-slate-500">กำลังตรวจสอบสิทธิ์…</div>
      </div>
    );
  }

  if (role !== null && !isAdmin) return null;

  return (
    <div className="min-h-screen bg-[#faf6f8] p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className={`relative overflow-hidden rounded-3xl p-6 text-white bg-gradient-to-r ${GRADIENT} shadow-lg`}>
          <div className="absolute inset-0 opacity-20 bg-[radial-gradient(ellipse_at_top_left,white,transparent_60%)]" />
          <div className="relative flex items-center gap-3">
            <span className="text-2xl">🚨</span>
            <h1 className="text-2xl font-extrabold">การแจ้งเตือน — {COMMUNITY}</h1>
          </div>
          <p className="relative mt-1 opacity-90">จัดอันดับบ้านที่ควรติดตาม</p>
        </div>

        {/* Tabs */}
        <div className="flex gap-2">
          <button
            className={`px-4 py-2 rounded-2xl text-sm font-medium shadow ${activeTab === "open" ? "text-white bg-gradient-to-r from-pink-500 to-orange-400" : "bg-white hover:bg-slate-50"}`}
            onClick={() => setActiveTab("open")}
          >
            เคสที่ต้องติดตาม
          </button>
          <button
            className={`px-4 py-2 rounded-2xl text-sm font-medium shadow ${activeTab === "history" ? "text-white bg-gradient-to-r from-emerald-500 to-teal-400" : "bg-white hover:bg-slate-50"}`}
            onClick={() => setActiveTab("history")}
          >
            ประวัติ (ปิดแล้ว)
          </button>
        </div>

        {/* OPEN TAB CONTENT */}
        {activeTab === "open" && (
          <>
            {/* Search + filter */}
            <div className="grid md:grid-cols-3 gap-3">
              <GradientPanel>
                <div className="p-3">
                  <div className="text-xs text-slate-500 mb-1">ค้นหา</div>
                  <input
                    className="w-full px-3 py-2 rounded-xl border border-transparent shadow-inner outline-none focus:ring-2 focus:ring-pink-200"
                    placeholder="บ้านเลขที่ / ชื่อ / ซอย"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                  />
                </div>
              </GradientPanel>

              <GradientPanel className="md:col-span-2">
                <div className="p-3">
                  <div className="text-xs text-slate-500 mb-1">กรองตามกลุ่มเปราะบาง</div>
                  <div className="flex gap-2 flex-wrap">
                    <FilterChip active={vFilter === "all"} onClick={() => setVFilter("all")}>
                      ทั้งหมด
                    </FilterChip>
                    {Object.keys(LABEL).map((code) => (
                      <FilterChip key={code} active={vFilter === code} onClick={() => setVFilter(code)}>
                        {LABEL[code]}
                      </FilterChip>
                    ))}
                  </div>
                </div>
              </GradientPanel>
            </div>

            {/* KPI */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <StatCard title="บ้านที่เข้าข่ายเร่งด่วน" value={summary.total} />
              <StatCard title="ยังไม่มีพิกัด (ควรสำรวจ)" value={summary.missingLoc} />
              <StatCard title="คะแนนเร่งด่วนสูง (≥5)" value={summary.highScore} />
              <GradientPanel innerClass="p-5">
                <div className="text-xs text-slate-500">แยกตามประเภท</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {Object.keys(LABEL).map((code) => (
                    <span key={code} className={`px-2 py-1 text-xs rounded-full ${badgeClass(code)}`}>
                      {LABEL[code]}: {summary.byTag[code] || 0}
                    </span>
                  ))}
                </div>
              </GradientPanel>
            </div>

            {/* ใกล้กำหนดคลอด (14 วัน) */}
            <DueSoonPanel isAdmin={isAdmin} roleReady={roleReady} />

            {/* ตารางหลัก */}
            <GradientPanel>
              <div className="rounded-[22px] overflow-hidden">
                <div className="px-4 py-3 font-semibold">ตารางลำดับความเร่งด่วน</div>
                <table className="w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="p-3 text-left">ลำดับ</th>
                      <th className="p-3 text-left">คะแนน</th>
                      <th className="p-3 text-left">บ้านเลขที่</th>
                      <th className="p-3 text-left">หัวหน้าครัวเรือน</th>
                      <th className="p-3 text-left">ซอย</th>
                      <th className="p-3 text-left">กลุ่มเปราะบาง (รวมสมาชิก)</th>
                      <th className="p-3 text-right">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {loading ? (
                      <tr><td colSpan={7} className="p-6 text-center">กำลังโหลด…</td></tr>
                    ) : pageRows.length === 0 ? (
                      <tr><td colSpan={7} className="p-6 text-center text-slate-500">ไม่มีรายการตามเงื่อนไข</td></tr>
                    ) : (
                      pageRows.map((r: any, idx: number) => {
                        const hasLoc = r.lat != null && r.lng != null;
                        const scoreClass =
                          (r.__score ?? 0) >= 7 ? "bg-rose-100 text-rose-700" :
                          (r.__score ?? 0) >= 5 ? "bg-amber-100 text-amber-700" :
                          "bg-emerald-100 text-emerald-700";
                        const order = start + idx + 1;
                        return (
                          <tr key={r.id} className="hover:bg-slate-50/60">
                            <td className="p-3 text-slate-500">{order}</td>
                            <td className="p-3"><span className={`px-2 py-1 text-xs rounded-full ${scoreClass}`}>{r.__score}</span></td>
                            <td className="p-3">{r.houseNo || "-"}</td>
                            <td className="p-3">{r.name || "-"}</td>
                            <td className="p-3">{r.soi || "-"}</td>
                            <td className="p-3">
                              <div className="flex flex-wrap gap-2">
                                {(r.combinedTags ?? []).map((code: string) => (
                                  <span key={code} className={`px-2 py-1 text-xs rounded-full ${badgeClass(code)}`}>⚠️ {LABEL[code] ?? code}</span>
                                ))}
                                {!hasLoc && (
                                  <span className="px-2 py-1 text-xs rounded-full bg-red-100 text-red-700">ต้องระบุตำแหน่ง</span>
                                )}
                              </div>
                            </td>
                            <td className="p-3">
                              <div className="flex justify-end gap-2">
                                {hasLoc ? (
                                  <Btn as="link" to="/map" kind="primary" state={{ focus: { lat: r.lat, lng: r.lng, id: r.id } }}>👥 ดูแผนที่</Btn>
                                ) : (
                                  <Btn kind="primary" disabled>ดูแผนที่</Btn>
                                )}
                                <Btn onClick={() => closeAllOpenCasesForHousehold(r.id)} kind="primary" className="!from-emerald-500 !to-teal-500">✅ ปิดเคส</Btn>
                                {/* 🔥 ลบปุ่มแก้ไขออกแล้ว */}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>

                {/* Pagination */}
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="flex items-center gap-2 text-sm">
                    แสดง
                    <select className="rounded-lg border bg-white px-2 py-1" value={pageSize}
                      onChange={(e) => { const v = parseInt(e.target.value, 10); setPageSize(v); setPage(1); }}>
                      <option value={10}>10</option><option value={20}>20</option><option value={50}>50</option>
                    </select>
                    แถว ต่อหน้า • ทั้งหมด {listOpen.length} แถว
                  </div>

                  <div className="flex items-center gap-2">
                    <button className="px-3 py-1.5 rounded-xl border bg-white hover:bg-slate-50 disabled:opacity-50"
                      onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>← ก่อนหน้า</button>
                    <div className="flex items-center gap-1">
                      {Array.from({ length: totalPages })
                        .slice(Math.max(0, page - 3), Math.max(0, page - 3) + 5)
                        .map((_, i) => {
                          const p = Math.max(1, page - 2) + i;
                          if (p > totalPages) return null;
                          const active = p === page;
                          return (
                            <button key={p} onClick={() => setPage(p)}
                              className={`px-3 py-1.5 rounded-xl border ${active ? "bg-pink-600 text-white border-pink-600" : "bg-white hover:bg-slate-50"}`}>
                              {p}
                            </button>
                          );
                        })}
                    </div>
                    <button className="px-3 py-1.5 rounded-xl border bg-white hover:bg-slate-50 disabled:opacity-50"
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>ถัดไป →</button>
                  </div>
                </div>
              </div>
            </GradientPanel>
          </>
        )}

        {/* HISTORY TAB CONTENT */}
        {activeTab === "history" && (
          <GradientPanel>
            <div className="p-4">
              <div className="font-semibold mb-3">ประวัติเคสที่ปิดแล้ว (ย้อนหลัง 90 วัน)</div>
              {historyItems.length === 0 ? (
                <div className="text-slate-500">ยังไม่มีประวัติในช่วงเวลาเลือก</div>
              ) : (
                <div className="space-y-2">
                  {historyItems.map((it) => {
                    const d = it.date.toDate();
                    const dateStr = d.toLocaleDateString("th-TH", { day: "2-digit", month: "short", year: "numeric" });
                    const kindBadge =
                      it.kind === "followup"
                        ? "px-2 py-0.5 text-xs rounded-full bg-emerald-100 text-emerald-700"
                        : "px-2 py-0.5 text-xs rounded-full bg-indigo-100 text-indigo-700";
                    return (
                      <div key={`${it.kind}-${it.id}`} className="flex items-center justify-between rounded-xl px-4 py-3 bg-white ring-1 ring-slate-100">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className={kindBadge}>{it.kind === "followup" ? "ติดตาม" : "ผลกระทบ"}</span>
                            <b>{it.title}</b>
                          </div>
                          <div className="text-slate-500 text-sm">
                            ปิดเมื่อ: <b>{dateStr}</b>
                            {it.hh ? <> — {it.hh.houseNo || "-"} — {it.hh.name || "-"} {it.hh.soi ? <span className="opacity-80"> (ซอย {it.hh.soi})</span> : null}</> : null}
                          </div>
                        </div>
                        <Btn as="link" to="/map" kind="primary" state={{ focus: { id: it.householdId } }}>เปิดดู</Btn>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </GradientPanel>
        )}

        {!!err && <div className="rounded-xl bg-red-50 text-red-700 p-4 shadow">{err}</div>}
      </div>
    </div>
  );
}
