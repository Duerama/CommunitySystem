// src/pages/Impacts.tsx
import { useEffect, useMemo, useState } from "react";
import { db, auth } from "../firebase";
import {
  addDoc,
  collection,
  onSnapshot,
  orderBy,
  query,
  where,
  serverTimestamp,
  Timestamp,
  getDocs,
  updateDoc,
  doc as fsDoc,
} from "firebase/firestore";

// ← ใช้ claims ของผู้ใช้ (role / community / householdId)
import useClaims from "../hooks/useClaims";

// ตัวเลือกกลาง
import {
  IMPACT_TYPES,
  ASSISTANCE_TYPES,
  PROVIDER_SUGGESTIONS,
  SEVERITY_LEVELS,
} from "../constants/options";

/* ---------------- Types ---------------- */
type Household = {
  id: string;
  houseNo?: string;
  name?: string;
  community?: string;
  lat?: number | null;
  lng?: number | null;
};

type Impact = {
  id?: string;
  householdId: string;
  householdName?: string;
  community: string;
  type: string;
  severity: number; // 1–5
  dateISO: string; // yyyy-mm-dd
  note?: string;
  status?: "open" | "resolved" | string;
  createdAt?: any;
};

type Assistance = {
  id?: string;
  householdId: string;
  householdName?: string;
  community: string;
  kind: "cash" | "goods" | "service";
  provider?: string;
  dateISO: string; // yyyy-mm-dd
  amount?: number | null;
  details?: string;
  note?: string;
  createdAt?: any;
  date?: any; // Firestore Timestamp
};



/* ========================= THEME helpers ========================= */
const GRAD = "from-pink-500 via-fuchsia-500 to-orange-400";

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h1 className="text-2xl font-bold flex items-center gap-2">
      <span className={`inline-flex h-3 w-3 rounded-full bg-gradient-to-br ${GRAD}`} />
      {children}
    </h1>
  );
}

function FancyCard({
  title,
  icon,
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  // ⬇️ ทำให้ optional เพื่อแก้ error “Property 'children' is missing…”
  children?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl bg-white shadow-lg overflow-hidden ring-1 ring-pink-100">
      <div className={`h-1 bg-gradient-to-r ${GRAD}`} />
      <div className="px-4 py-3 bg-gradient-to-r from-rose-50 via-fuchsia-50 to-orange-50">
        <div className="font-semibold flex items-center gap-2">
          {icon ?? <span className="text-lg">📌</span>}
          <span>{title}</span>
        </div>
      </div>
      <div className={`h-[2px] bg-gradient-to-r ${GRAD} opacity-70`} />
      <div className="p-4">{children ?? null}</div>
    </div>
  );
}

function FancyTable({
  head,
  children,
}: {
  head: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl overflow-hidden shadow-sm">
      <div className={`h-[2px] bg-gradient-to-r ${GRAD} opacity-70`} />
      <table className="w-full text-sm">
        <thead className="bg-gradient-to-r from-rose-50 via-fuchsia-50 to-orange-50 text-slate-700">
          {head}
        </thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
    </div>
  );
}

function Chip({
  children,
  tone = "rose",
}: {
  children: React.ReactNode;
  tone?: "rose" | "sky" | "violet" | "amber" | "emerald";
}) {
  const map: Record<string, string> = {
    rose: "bg-rose-50 text-rose-700",
    sky: "bg-sky-50 text-sky-700",
    violet: "bg-violet-50 text-violet-700",
    amber: "bg-amber-50 text-amber-700",
    emerald: "bg-emerald-50 text-emerald-700",
  };
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-xs ${map[tone]}`}>
      {children}
    </span>
  );
}
/* =================================================================== */

export default function ImpactsPage() {
  /* ---------- role / community จาก claims ---------- */
// ดึง claims แบบกัน null (ช่วง auth ยังโหลด)
const claims = useClaims();
const role = claims?.role as "admin" | "household" | undefined;
const community = claims?.community as string | undefined;
const isAdmin = role === "admin";


  /* ---------- Tabs ---------- */
  const [tab, setTab] = useState<"impact" | "assist">("impact");

  /* ---------- State หลัก ---------- */
  const [households, setHouseholds] = useState<Household[]>([]);
  const [impacts, setImpacts] = useState<Impact[]>([]);
  const [assistances, setAssistances] = useState<Assistance[]>([]);

  // ฟอร์ม Impact
  const [iHH, setIHH] = useState<string>("");
  const [iType, setIType] = useState<string>(IMPACT_TYPES[0] || "น้ำท่วม");
  const [iSeverity, setISeverity] = useState<number>(3);
  const [iDate, setIDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [iNote, setINote] = useState<string>("");

  // ฟอร์ม Assistance
  const [aHH, setAHH] = useState<string>("");
  const [aKind, setAKind] = useState<Assistance["kind"]>("goods");
  const [aProvider, setAProvider] = useState<string>("");
  const [aDate, setADate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [aAmount, setAAmount] = useState<string>("");
  const [aDetails, setADetails] = useState<string>("");
  const [aNote, setANote] = useState<string>("");

  const hhMap = useMemo(() => {
    const m = new Map<string, Household>();
    households.forEach((h) => m.set(h.id, h));
    return m;
  }, [households]);

  /* ---------- โหลด households (เฉพาะแอดมิน) ---------- */
  useEffect(() => {
    if (!isAdmin || !community) return;
    const hhRef = query(
      collection(db, "households"),
      where("community", "==", community)
    );
    const unsub = onSnapshot(hhRef, (snap) => {
      setHouseholds(
        snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as Household[]
      );
    });
    return () => unsub();
  }, [isAdmin, community]);

  /* ---------- ฟีด impacts: ทุกบทบาทเห็นได้ (จำกัดที่ชุมชนตัวเอง) ---------- */
  useEffect(() => {
    if (!community) return; // ยังไม่รู้ claims
    const iRef = query(
      collection(db, "impacts"),
      where("community", "==", community),
      orderBy("createdAt", "desc")
    );
    const unsubI = onSnapshot(
      iRef,
      (snap) => {
        setImpacts(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as Impact[]
        );
      },
      (e) => console.error("[impacts] error:", e)
    );
    return () => unsubI();
  }, [community]);

  /* ---------- ฟีด assistances: ทุกบทบาทเห็นได้ (จำกัดที่ชุมชนตัวเอง) ---------- */
  useEffect(() => {
    if (!community) return;
    const aRef = query(
      collection(db, "assistances"),
      where("community", "==", community),
      orderBy("createdAt", "desc")
    );
    const unsubA = onSnapshot(
      aRef,
      (snap) => {
        setAssistances(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as Assistance[]
        );
      },
      (e) => console.error("[assistances] error:", e)
    );
    return () => unsubA();
  }, [community]);

  /* ---------- Backfill impacts.status (เฉพาะแอดมิน) ---------- */
  async function backfillImpactsStatusOnce() {
    if (!community) return;
    const snap = await getDocs(
      query(collection(db, "impacts"), where("community", "==", community))
    );
    let patched = 0;
    for (const d of snap.docs) {
      const v: any = d.data();
      if (!v.status || v.status === "") {
        await updateDoc(fsDoc(db, "impacts", d.id), { status: "open" });
        patched++;
      }
    }
    alert(`[backfill] อัปเดตสถานะ impacts แล้ว: ${patched}/${snap.size}`);
  }

  /* ---------- Submit handlers (เฉพาะแอดมิน) ---------- */
  async function submitImpact() {
    if (!isAdmin) return alert("เฉพาะผู้ดูแลเท่านั้น");
    if (!community) return alert("ยังไม่ได้ระบุชุมชน");
    if (!iHH) return alert("กรุณาเลือกครัวเรือน");
    if (!iType) return alert("กรุณาเลือกประเภทผลกระทบ");

    const target = hhMap.get(iHH);

    await addDoc(collection(db, "impacts"), {
      householdId: iHH,
      householdName: target
        ? `${target.houseNo || "-"} — ${target.name || "-"}`
        : "",
      community,
      type: iType,
      severity: iSeverity,
      dateISO: iDate,
      note: iNote.trim() || undefined,
      status: "open",
      createdAt: serverTimestamp(),
    } as Impact);

    await addDoc(collection(db, "activities"), {
      community,
      type: "impact",
      description: `บันทึกผลกระทบ (${iType}) ระดับ ${iSeverity}`,
      householdId: iHH,
      occurredAt: iDate,
      createdBy: auth.currentUser?.uid || "unknown",
      createdAt: serverTimestamp(),
    });

    setISeverity(3);
    setINote("");
  }

  async function submitAssistance() {
    if (!isAdmin) return alert("เฉพาะผู้ดูแลเท่านั้น");
    if (!community) return alert("ยังไม่ได้ระบุชุมชน");
    if (!aHH) return alert("กรุณาเลือกครัวเรือน");

    const target = hhMap.get(aHH);
    const amountNum =
      aAmount.trim() === ""
        ? null
        : Number.isFinite(Number(aAmount.replace(/[,\s]/g, "")))
        ? Number(aAmount.replace(/[,\s]/g, ""))
        : null;

    await addDoc(collection(db, "assistances"), {
      householdId: aHH,
      householdName: target
        ? `${target.houseNo || "-"} — ${target.name || "-"}`
        : "",
      community,
      kind: aKind,
      provider: aProvider.trim() || undefined,
      dateISO: aDate,
      date: Timestamp.fromDate(new Date(aDate)),
      amount: amountNum,
      details: aDetails.trim() || undefined,
      note: aNote.trim() || undefined,
      createdAt: serverTimestamp(),
    } as Assistance);

    await addDoc(collection(db, "activities"), {
      community,
      type: "assist",
      description: `ให้ความช่วยเหลือ (${aKind}) แก่บ้านเลขที่ ${target?.houseNo || "-"}`,
      householdId: aHH,
      occurredAt: aDate,
      createdBy: auth.currentUser?.uid || "unknown",
      createdAt: serverTimestamp(),
    });

    setAProvider("");
    setAAmount("");
    setADetails("");
    setANote("");
  }

  const severityLabel = (v: number) =>
    SEVERITY_LEVELS.find((x) => x.value === v)?.label ?? String(v);

if (claims === null) {
  return <div className="p-6">กำลังตรวจสอบสิทธิ์ผู้ใช้…</div>;
}


  /* ---------- UI ---------- */
  return (
    <div className="min-h-screen bg-[#faf6f8] p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <SectionTitle>
          บันทึกผลกระทบ & ความช่วยเหลือ — {community || "-"}
        </SectionTitle>

        {/* แถบสลับเฉพาะแอดมิน */}
        {isAdmin && (
          <div className="flex gap-2">
            <button
              onClick={() => setTab("impact")}
              className={`px-4 py-2 rounded-xl transition ${
                tab === "impact"
                  ? "text-white bg-gradient-to-r from-pink-600 to-orange-500"
                  : "bg-white hover:bg-rose-50"
              }`}
            >
              🛑 บันทึกผลกระทบ
            </button>
            <button
              onClick={() => setTab("assist")}
              className={`px-4 py-2 rounded-xl transition ${
                tab === "assist"
                  ? "text-white bg-gradient-to-r from-indigo-600 to-fuchsia-500"
                  : "bg-white hover:bg-rose-50"
              }`}
            >
              🤝 บันทึกความช่วยเหลือ
            </button>

            <button
              onClick={backfillImpactsStatusOnce}
              className="ml-auto px-3 py-2 rounded-xl bg-amber-500 text-white shadow hover:brightness-105"
              title="เติมสถานะให้เอกสาร impacts เก่าที่ไม่มี status"
            >
              Backfill impacts.status
            </button>
          </div>
        )}

        {/* แบบฟอร์ม (เฉพาะแอดมิน) */}
        {isAdmin && tab === "impact" && (
          <FancyCard title="บันทึกผลกระทบ" icon={<span className="text-pink-500">🛑</span>}>
            <div className="grid gap-3">
              <div>
                <div className="text-xs text-slate-600 mb-1">เลือกครัวเรือน</div>
                <select
                  value={iHH}
                  onChange={(e) => setIHH(e.target.value)}
                  className="w-full rounded-xl px-3 py-2 shadow-inner outline-none focus:ring-2 focus:ring-pink-200"
                >
                  <option value="">— เลือกครัวเรือน —</option>
                  {households.map((h) => (
                    <option key={h.id} value={h.id}>
                      {(h.houseNo || "-") + " — " + (h.name || "-")}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-xs text-slate-600">ประเภทผลกระทบ</span>
                  <select
                    value={iType}
                    onChange={(e) => setIType(e.target.value)}
                    className="w-full rounded-xl px-3 py-2 shadow-inner outline-none focus:ring-2 focus:ring-pink-200"
                  >
                    <option value="" disabled>
                      — เลือกประเภท —
                    </option>
                    {IMPACT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-xs text-slate-600">ระดับความรุนแรง (1–5)</span>
                  <select
                    value={iSeverity}
                    onChange={(e) => setISeverity(Number(e.target.value))}
                    className="w-full rounded-xl px-3 py-2 shadow-inner outline-none focus:ring-2 focus:ring-pink-200"
                  >
                    {SEVERITY_LEVELS.map((lv) => (
                      <option key={lv.value} value={lv.value}>
                        {lv.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-xs text-slate-600">วันที่</span>
                  <input
                    type="date"
                    value={iDate}
                    onChange={(e) => setIDate(e.target.value)}
                    className="w-full rounded-xl px-3 py-2 shadow-inner outline-none focus:ring-2 focus:ring-pink-200"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs text-slate-600">หมายเหตุ</span>
                  <input
                    value={iNote}
                    onChange={(e) => setINote(e.target.value)}
                    placeholder="รายละเอียดเพิ่มเติม"
                    className="w-full rounded-xl px-3 py-2 shadow-inner outline-none focus:ring-2 focus:ring-pink-200"
                  />
                </label>
              </div>

              <div className="pt-2">
                <button
                  onClick={submitImpact}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-pink-600 to-orange-500 text-white font-medium shadow hover:brightness-105"
                >
                  บันทึกผลกระทบ
                </button>
              </div>
            </div>
          </FancyCard>
        )}

        {isAdmin && tab === "assist" && (
          <FancyCard title="บันทึกความช่วยเหลือ" icon={<span className="text-indigo-500">🎁</span>}>
            <div className="grid gap-3">
              <div>
                <div className="text-xs text-slate-600 mb-1">เลือกครัวเรือน</div>
                <select
                  value={aHH}
                  onChange={(e) => setAHH(e.target.value)}
                  className="w-full rounded-xl px-3 py-2 shadow-inner outline-none focus:ring-2 focus:ring-pink-200"
                >
                  <option value="">— เลือกครัวเรือน —</option>
                  {households.map((h) => (
                    <option key={h.id} value={h.id}>
                      {(h.houseNo || "-") + " — " + (h.name || "-")}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-xs text-slate-600">ประเภทความช่วยเหลือ</span>
                  <select
                    value={aKind}
                    onChange={(e) => setAKind(e.target.value as Assistance["kind"])}
                    className="w-full rounded-xl px-3 py-2 shadow-inner outline-none focus:ring-2 focus:ring-pink-200"
                  >
                    {[
                      { value: "cash", label: "เงิน/งบประมาณ" },
                      { value: "goods", label: "สิ่งของ" },
                      { value: "service", label: "บริการ/ทีมลงพื้นที่" },
                    ].map((k) => (
                      <option key={k.value} value={k.value}>
                        {k.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-xs text-slate-600">วันที่</span>
                  <input
                    type="date"
                    value={aDate}
                    onChange={(e) => setADate(e.target.value)}
                    className="w-full rounded-xl px-3 py-2 shadow-inner outline-none focus:ring-2 focus:ring-pink-200"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-xs text-slate-600">
                    ผู้ให้ความช่วยเหลือ (หน่วยงาน/ผู้ประสาน)
                  </span>
                  <input
                    list="provider-list"
                    value={aProvider}
                    onChange={(e) => setAProvider(e.target.value)}
                    placeholder="เช่น อบต.ผังเมือง4 / รพ.สต."
                    className="w-full rounded-xl px-3 py-2 shadow-inner outline-none focus:ring-2 focus:ring-pink-200"
                  />
                  <datalist id="provider-list">
                    {PROVIDER_SUGGESTIONS.map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </label>
                <label className="space-y-1">
                  <span className="text-xs text-slate-600">จำนวนเงิน (ถ้ามี)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={aAmount}
                    onChange={(e) => setAAmount(e.target.value)}
                    placeholder="เช่น 1,500"
                    className="w-full rounded-xl px-3 py-2 shadow-inner outline-none focus:ring-2 focus:ring-pink-200"
                  />
                </label>
              </div>

              <div>
                <div className="text-xs text-slate-600 mb-1">
                  รายการสิ่งของ/รายละเอียดบริการ{" "}
                  <span className="text-slate-400">(เลือกจากรายการแนะนำได้)</span>
                </div>
                <input
                  list="assist-type-list"
                  value={aDetails}
                  onChange={(e) => setADetails(e.target.value)}
                  placeholder="เช่น ถุงยังชีพ 2 ชุด, ผ้าห่ม 3 ผืน"
                  className="w-full rounded-xl px-3 py-2 shadow-inner outline-none focus:ring-2 focus:ring-pink-200"
                />
                <datalist id="assist-type-list">
                  {ASSISTANCE_TYPES.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </div>

              <div>
                <div className="text-xs text-slate-600 mb-1">หมายเหตุ</div>
                <input
                  value={aNote}
                  onChange={(e) => setANote(e.target.value)}
                  placeholder="ระบุเพิ่มเติม (ถ้ามี)"
                  className="w-full rounded-xl px-3 py-2 shadow-inner outline-none focus:ring-2 focus:ring-pink-200"
                />
              </div>

              <div className="pt-2">
                <button
                  onClick={submitAssistance}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-fuchsia-500 text-white font-medium shadow hover:brightness-105"
                >
                  บันทึกความช่วยเหลือ
                </button>
              </div>
            </div>
          </FancyCard>
        )}

        {/* ---------- ฟีดล่าสุด (ทุกบทบาทเห็นได้ตาม community) ---------- */}
        <div className="grid md:grid-cols-2 gap-6">
          <FancyCard title="ผลกระทบล่าสุด" icon={<span className="text-rose-500">📋</span>}>
            <FancyTable
              head={
                <tr>
                  <th className="p-3 text-left">ครัวเรือน</th>
                  <th className="p-3 text-left">ประเภท</th>
                  <th className="p-3 text-left">รุนแรง</th>
                  <th className="p-3 text-left">วันที่</th>
                  <th className="p-3 text-left">หมายเหตุ</th>
                </tr>
              }
            >
              {impacts.slice(0, 20).length === 0 ? (
                <tr>
                  <td className="p-6 text-center text-slate-500" colSpan={5}>
                    ยังไม่มีข้อมูล
                  </td>
                </tr>
              ) : (
                impacts.slice(0, 20).map((i, idx) => (
                  <tr
                    key={i.id ?? idx}
                    className="odd:bg-white even:bg-rose-50/30 hover:bg-gradient-to-r hover:from-rose-50 hover:via-fuchsia-50 hover:to-orange-50 transition-colors"
                  >
                    <td className="p-3 whitespace-nowrap">
                      {i.householdName || i.householdId}
                    </td>
                    <td className="p-3">
                      <Chip tone="violet">{i.type}</Chip>
                    </td>
                    <td className="p-3">
                      <Chip tone="amber">{severityLabel(i.severity)}</Chip>
                    </td>
                    <td className="p-3">{i.dateISO}</td>
                    <td className="p-3">
                      {i.note ? <Chip>{i.note}</Chip> : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </FancyTable>
          </FancyCard>

          <FancyCard title="ความช่วยเหลือล่าสุด" icon={<span className="text-amber-500">🎁</span>}>
            <FancyTable
              head={
                <tr>
                  <th className="p-3 text-left">ครัวเรือน</th>
                  <th className="p-3 text-left">ประเภท</th>
                  <th className="p-3 text-left">ผู้ให้</th>
                  <th className="p-3 text-left">วันที่</th>
                  <th className="p-3 text-left">รายละเอียด</th>
                </tr>
              }
            >
              {assistances.slice(0, 20).length === 0 ? (
                <tr>
                  <td className="p-6 text-center text-slate-500" colSpan={5}>
                    ยังไม่มีข้อมูล
                  </td>
                </tr>
              ) : (
                assistances.slice(0, 20).map((a, idx) => (
                  <tr
                    key={a.id ?? idx}
                    className="odd:bg-white even:bg-rose-50/30 hover:bg-gradient-to-r hover:from-rose-50 hover:via-fuchsia-50 hover:to-orange-50 transition-colors"
                  >
                    <td className="p-3 whitespace-nowrap">
                      {a.householdName || a.householdId}
                    </td>
                    <td className="p-3">
                      <Chip tone="emerald">
                        {
                          (
                            {
                              cash: "เงิน/งบประมาณ",
                              goods: "สิ่งของ",
                              service: "บริการ/ทีมลงพื้นที่",
                            } as any
                          )[a.kind] || a.kind
                        }
                      </Chip>
                    </td>
                    <td className="p-3">{a.provider || "-"}</td>
                    <td className="p-3">{a.dateISO}</td>
                    <td className="p-3">
                      {a.amount != null ? (
                        <Chip tone="amber">฿{a.amount.toLocaleString()}</Chip>
                      ) : null}{" "}
                      {a.details || a.note || (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </FancyTable>
          </FancyCard>
        </div>
      </div>
    </div>
  );
}
