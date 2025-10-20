// src/services/followups.ts
import { collection, query, where, orderBy, limit, getDocs, Timestamp } from "firebase/firestore";
import { db } from "../firebase";

export type Followup = {
  id: string;
  community: string;
  householdId?: string;
  memberId?: string;
  title?: string;
  status: "open" | "done" | "cancel";
  type?: string;           // เช่น "pregnancy.followup"
  dueDate?: any;           // Timestamp
  createdAt?: any;
  createdBy?: string;
};

export async function fetchUpcomingPregnancyFollowups(
  community: string,
  daysAhead = 14,
  maxRows = 20
): Promise<Followup[]> {
  const now = new Date();
  const end = new Date();
  end.setDate(end.getDate() + daysAhead);

  // ใช้ index: (community, status, dueDate)
  const qRef = query(
    collection(db, "followups"),
    where("community", "==", community),
    where("status", "==", "open"),
    orderBy("dueDate", "asc"),
    limit(maxRows)
  );

  const snap = await getDocs(qRef);
  // กรองเฉพาะช่วงวันนี้..(วันนี้+daysAhead) และเฉพาะเคสคลอด
  const list = snap.docs
    .map(d => ({ id: d.id, ...(d.data() as any) }))
    .filter(v => {
      const t: Timestamp | undefined = v?.dueDate;
      const d = t?.toDate?.() ?? (v?.dueDate ? new Date(v.dueDate) : null);
      if (!d) return false;
      return d >= now && d <= end;
    })
    .filter(v => (v?.type ?? "").startsWith("pregnancy.")) // กันพลาด ถ้าอนาคตมี followup อื่น
    .sort((a, b) => {
      const da = (a.dueDate?.toDate?.() ?? new Date(a.dueDate)).getTime();
      const dbt = (b.dueDate?.toDate?.() ?? new Date(b.dueDate)).getTime();
      return da - dbt;
    });

  return list as Followup[];
}
