// src/pages/Dashboard.tsx
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { db, auth } from "../firebase";
import {
  collection,
  getCountFromServer,
  getDocs,
  query,
  where,
  Timestamp,
} from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";

import { Pie, Bar } from "react-chartjs-2";
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
  CategoryScale,
  LinearScale,
  BarElement,
  Title as ChartTitle,
} from "chart.js";
ChartJS.register(
  ArcElement,
  Tooltip,
  Legend,
  CategoryScale,
  LinearScale,
  BarElement,
  ChartTitle
);

// ใช้แท็กกลาง
import { TAGS, type TagCode } from "../constants/tags";

const COMMUNITY = "ผังเมือง4";

type MonthBucket = { label: string; key: string; start: Date; end: Date; count: number };

// 🌟 แปลง TAGS (readonly) -> array ปกติที่ TS ถูกใจ
const TAG_LIST = Array.from(TAGS) as { code: TagCode; label: string }[];
const TAG_CODES: TagCode[] = TAG_LIST.map((t) => t.code);

const PIE_COLORS: Record<TagCode, string> = {
  elderly: "#FFE072",
  disabled: "#C9A6FF",
  pregnant: "#FFA6B6",
  child: "#8EC5FF",
  chronic: "#7DE3B6",
  bedridden: "#FF99D6",
  lowIncome: "#FFD166",
};

// แปลง Timestamp/ค่าอื่น ๆ -> Date อย่างปลอดภัย
function toDateSafe(v: any): Date | null {
  if (!v) return null;
  if (v instanceof Timestamp) return v.toDate();
  if (typeof v?.toDate === "function") return v.toDate();
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

// ทำให้แท็กสะอาด/อยู่ในชุดที่รองรับ
function normalizeTags(raw: any): TagCode[] {
  const out = new Set<TagCode>();
  const arr = Array.isArray(raw) ? raw : [];
  for (const t of arr) {
    const s = String(t || "").trim();
    if (!s) continue;
    if (s === "patient") {
      out.add("bedridden");
    } else if (TAG_CODES.includes(s as TagCode)) {
      out.add(s as TagCode);
    }
  }
  return Array.from(out);
}

export default function Dashboard() {
  // 🔐 อนุญาตเฉพาะผู้ดูแล
  const [role, setRole] = useState<"admin" | "household" | null>(null);
  const isAdmin = role === "admin";
  const navigate = useNavigate();

  useEffect(() => {
    const off = onAuthStateChanged(auth, async (u) => {
      if (!u) {
        setRole(null);
        return;
      }
      const token = await u.getIdTokenResult();
      setRole((token.claims as any).role ?? null);
    });
    return () => off();
  }, []);

  useEffect(() => {
    if (role !== null && !isAdmin) navigate("/home", { replace: true });
  }, [role, isAdmin, navigate]);

  // ---------- data ----------
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  // KPI
  const [totalHH, setTotalHH] = useState(0);
  const [totalMembers, setTotalMembers] = useState(0);
  const [totalVuln, setTotalVuln] = useState(0);

  // charts
  const [vulnCounts, setVulnCounts] = useState<Record<TagCode, number>>({} as any);
  const [monthSeries, setMonthSeries] = useState<MonthBucket[]>([]);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);

        // households ของชุมชน
        const hhSnap = await getDocs(
          query(collection(db, "households"), where("community", "==", COMMUNITY))
        );
        const households = hhSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
        setTotalHH(households.length);

        // นับสมาชิกทั้งหมด
        try {
          const memCount = await getCountFromServer(
            query(collection(db, "members"), where("community", "==", COMMUNITY))
          );
          setTotalMembers(memCount.data().count);
        } catch {
          setTotalMembers(0);
        }

        // โหลดสมาชิกเพื่อรวมแท็กจากสมาชิกเข้ากับบ้าน
        const memSnap = await getDocs(
          query(collection(db, "members"), where("community", "==", COMMUNITY))
        );
        const memberTagsByHH = new Map<string, Set<TagCode>>();
        memSnap.docs.forEach((d) => {
          const v: any = d.data();
          const hid = String(v.householdId || "").trim();
          if (!hid) return;
          const tags = normalizeTags(v.riskTags);
          if (!memberTagsByHH.has(hid)) memberTagsByHH.set(hid, new Set<TagCode>());
          const set = memberTagsByHH.get(hid)!;
          tags.forEach((t) => set.add(t));
        });

        // ผู้เปราะบาง: รวม vulnerableTypes ของบ้าน + riskTags ของสมาชิก
        const counts: Record<TagCode, number> = Object.fromEntries(
          TAG_CODES.map((c) => [c, 0])
        ) as Record<TagCode, number>;

        let anyVuln = 0;
        for (const h of households) {
          const fromHouse = normalizeTags(h.vulnerableTypes);
          const fromMembers = Array.from(memberTagsByHH.get(h.id) || []);
          const combinedSet = new Set<TagCode>([...fromHouse, ...fromMembers]);

          TAG_CODES.forEach((c) => {
            if (combinedSet.has(c)) counts[c] = (counts[c] || 0) + 1;
          });

          if (combinedSet.size > 0) anyVuln++;
        }
        setVulnCounts(counts);
        setTotalVuln(anyVuln);

        // กราฟรายเดือน (6 เดือนล่าสุด)
        const now = new Date();
        const buckets: MonthBucket[] = [];
        for (let i = 5; i >= 0; i--) {
          const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
          const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
          const key = `${start.getFullYear()}-${start.getMonth()}`;
          const label = start.toLocaleDateString(undefined, { month: "short", year: "2-digit" });
          buckets.push({ label, key, start, end, count: 0 });
        }
        const byKey = new Map(buckets.map((b) => [b.key, b]));

        households.forEach((h) => {
          const t = toDateSafe(h.createdAt) || toDateSafe(h.updatedAt);
          if (!t) return;
          const k = `${t.getFullYear()}-${t.getMonth()}`;
          const b = byKey.get(k);
          if (b && t >= b.start && t < b.end) b.count++;
        });
        setMonthSeries(buckets);

        setErr(null);
      } catch (e: any) {
        setErr(e?.message || "โหลดข้อมูลไม่สำเร็จ");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (role !== null && !isAdmin) return null;

  // ---------- chart data ----------
  const pieData = useMemo(() => {
    const labels = TAG_LIST.map((t) => t.label);
    const data = TAG_LIST.map((t) => vulnCounts[t.code] ?? 0);
    const backgroundColor = TAG_LIST.map((t) => PIE_COLORS[t.code] ?? "#ddd");

    return {
      labels,
      datasets: [
        {
          data,
          backgroundColor,
          borderColor: "#fff",
          borderWidth: 4,
          hoverOffset: 8,
        },
      ],
    };
  }, [vulnCounts]);

  const barData = useMemo(
    () => ({
      labels: monthSeries.map((m) => m.label),
      datasets: [
        {
          label: "ครัวเรือนที่เพิ่มในเดือนนั้น (ผังเมือง4)",
          data: monthSeries.map((m) => m.count),
          backgroundColor: "rgba(99, 102, 241, 0.95)",
          borderRadius: 10,
          barThickness: 26,
        },
      ],
    }),
    [monthSeries]
  );

  const barOpts = {
    responsive: true,
    plugins: { legend: { display: false }, title: { display: false } },
    scales: {
      y: {
        beginAtZero: true,
        ticks: { precision: 0 },
        grid: { color: "rgba(148,163,184,0.25)" },
      },
      x: { grid: { display: false } },
    },
  };

  return (
    <div className="min-h-screen bg-[#faf6f8] p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header with gradient underline */}
        <div>
          <h1 className="text-2xl font-bold flex items中心 gap-2">
            <span>📊</span> แดชบอร์ด — {COMMUNITY}
          </h1>
          <div className="h-1 w-40 rounded-full mt-2 bg-gradient-to-r from-pink-500 via-fuchsia-500 to-orange-400" />
        </div>

        {/* KPI cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          <KPI icon="🏠" label="ครัวเรือนทั้งหมด" value={fmt(totalHH)} grad="from-pink-500 to-orange-400" />
          <KPI icon="👨‍👩‍👧‍👦" label="สมาชิกทั้งหมด" value={fmt(totalMembers)} grad="from-blue-500 to-indigo-400" />
          <KPI icon="⚠️" label="มีผู้เปราะบาง" value={fmt(totalVuln)} grad="from-rose-500 to-pink-500" />
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-3xl p-[2px] bg-gradient-to-r from-pink-500 via-fuchsia-500 to-orange-400 shadow">
            <div className="rounded-[22px] bg-white p-4">
              <div className="font-semibold mb-3 flex items-center gap-2">
                <span>🧩</span>สัดส่วนกลุ่มเปราะบาง
              </div>
              <div className="h-[320px]">
                <Pie data={pieData} options={{ plugins: { legend: { position: "bottom" as const } } }} />
              </div>

              {/* Legend chips */}
              <div className="mt-3 flex flex-wrap gap-2">
                {TAG_LIST.map((t) => (
                  <span
                    key={t.code}
                    className="text-xs px-2 py-1 rounded-full text-slate-700"
                    style={{ background: `${PIE_COLORS[t.code]}33`, border: `1px solid ${PIE_COLORS[t.code]}` }}
                  >
                    {t.label}: {vulnCounts[t.code] ?? 0}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-3xl p-[2px] bg-gradient-to-r from-pink-500 via-fuchsia-500 to-orange-400 shadow">
            <div className="rounded-[22px] bg-white p-4">
              <div className="font-semibold mb-3 flex items-center gap-2">
                <span>📈</span>จำนวนครัวเรือนรายเดือน (6 เดือนล่าสุด)
              </div>
              <div className="h-[320px]">
                <Bar data={barData} options={barOpts as any} />
              </div>
            </div>
          </div>
        </div>

        {loading && (
          <div className="rounded-2xl bg-white p-4 shadow text-slate-500 animate-pulse">
            กำลังโหลด…
          </div>
        )}
        {!!err && <div className="rounded-2xl bg-red-50 text-red-700 p-4 shadow">{err}</div>}
      </div>
    </div>
  );
}

function KPI({
  icon,
  label,
  value,
  grad,
}: {
  icon: string;
  label: string;
  value: string | number;
  grad: string;
}) {
  return (
    <div className={`rounded-3xl p-[2px] bg-gradient-to-r ${grad} shadow`}>
      <div className="rounded-[22px] bg-white/10 text-white backdrop-blur px-6 py-5">
        <div className="flex items-center justify-between">
          <div className="text-3xl">{icon}</div>
          <div className="text-right">
            <div className="text-sm opacity-90">{label}</div>
            <div className="text-4xl font-bold mt-1 drop-shadow">{value}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function fmt(n: number) {
  return new Intl.NumberFormat().format(n);
}
