// src/components/UpcomingPregnancyWidget.tsx
import { useEffect, useState } from "react";
import { fetchUpcomingPregnancyFollowups } from "../services/followups";
import type { Followup } from "../services/followups";
import { Link } from "react-router-dom";

const GRAD = "from-pink-500 via-fuchsia-500 to-orange-400";
const COMMUNITY = "ผังเมือง4"; // ถ้ามีตัวแปรกลาง ให้ import มาแทน

export default function UpcomingPregnancyWidget() {
  const [rows, setRows] = useState<Followup[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const data = await fetchUpcomingPregnancyFollowups(COMMUNITY, 14, 30);
        setRows(data);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return (
      <div className="rounded-2xl bg-white shadow-lg ring-1 ring-pink-100 p-4">
        <div className={`h-1 mb-3 bg-gradient-to-r ${GRAD}`} />
        <div className="font-semibold">ใกล้กำหนดคลอด</div>
        <div className="text-slate-500 text-sm mt-2">กำลังโหลด…</div>
      </div>
    );
  }

  const count = rows.length;

  return (
    <div className="rounded-2xl bg-white shadow-lg ring-1 ring-pink-100 overflow-hidden">
      <div className={`h-1 bg-gradient-to-r ${GRAD}`} />
      <div className="p-4">
        <div className="flex items-center justify-between">
          <div className="font-semibold">👶 ใกล้กำหนดคลอด (14 วันข้างหน้า)</div>
          <span className="text-xs px-2 py-0.5 rounded-full bg-rose-50 text-rose-700">
            รวม {count} เคส
          </span>
        </div>

        {count === 0 ? (
          <div className="text-slate-500 text-sm mt-3">ยังไม่มีเคสใกล้กำหนด</div>
        ) : (
          <ul className="mt-3 space-y-2">
            {rows.map((r) => {
              const d = r.dueDate?.toDate?.() ?? new Date(r.dueDate);
              const day = d.toLocaleDateString("th-TH", { year: "numeric", month: "short", day: "numeric" });
              return (
                <li key={r.id} className="flex items-center justify-between rounded-xl px-3 py-2 bg-gradient-to-r from-rose-50 via-fuchsia-50/40 to-orange-50">
                  <div className="text-sm">
                    <div className="font-medium">{r.title || "ติดตามสตรีมีครรภ์"}</div>
                    <div className="text-slate-500">กำหนดคลอด: {day}</div>
                  </div>
                  {/* ถ้ามีหน้ารายสมาชิก ใช้ Link ไปยัง /members/:id */}
                  {r.memberId ? (
                    <Link
                      to={`/members/${r.memberId}`}
                      className="text-xs px-3 py-1 rounded-xl text-white bg-gradient-to-r from-indigo-600 to-fuchsia-500 shadow"
                    >
                      เปิดดู
                    </Link>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
