// src/tracking/FollowupModel.ts
export interface Followup {
  id?: string;
  community: string;
  householdId: string;
  status: 'pending' | 'done' | 'canceled';
  dueDate: string; // yyyy-mm-dd
  details?: string;
  assignedTo?: string; // email หรือ uid
  createdAt?: any;
  updatedAt?: any;
}
