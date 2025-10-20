export type ActivityType =
  | "visit"
  | "followup"
  | "assist"
  | "update"
  | "alert";

export interface Activity {
  id?: string;
  community: string;
  type: ActivityType;
  description?: string;
  householdId?: string;
  memberId?: string;
  occurredAt: string; // ISO date string
  createdBy: string;  // uid ผู้บันทึก
  createdAt?: any;    // Firestore timestamp
}
