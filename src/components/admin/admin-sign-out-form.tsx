import { PendingMark } from "@/components/ui/pending-mark";
import { adminSignOutAction } from "@/app/admin/actions";

export function AdminSignOutForm({ userId }: { userId: string }) {
  return (
    <form action={adminSignOutAction}>
      <input type="hidden" name="expected_admin_id" value={userId} />
      <button type="submit" className="admin-signout">Đăng xuất Admin<PendingMark /></button>
    </form>
  );
}
