import { ShieldCheck, Home } from "lucide-react";

export default function UserRoleLabel({ role }: { role: "admin" | "household" }) {
  if (role === "admin") {
    return (
      <div className="flex items-center gap-1 text-sm font-semibold 
                      bg-gradient-to-r from-pink-500 to-orange-500 bg-clip-text text-transparent">
        <ShieldCheck className="w-4 h-4 text-pink-500" />
        <span>ผู้ดูแลชุมชน</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1 text-sm font-semibold 
                    bg-gradient-to-r from-sky-500 to-emerald-500 bg-clip-text text-transparent">
      <Home className="w-4 h-4 text-sky-500" />
      <span>หัวหน้าครัวเรือน</span>
    </div>
  );
}
