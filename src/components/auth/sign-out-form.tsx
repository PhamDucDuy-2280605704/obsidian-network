import { PendingMark } from "@/components/ui/pending-mark";
import { signOutAction } from "@/app/actions/account";

type SignOutFormProps = {
  userId: string;
  className?: string;
};

// Nút đăng xuất dùng chung cho các trang đã đăng nhập.
// `expected_user_id` giúp signOutAction từ chối biểu mẫu được dựng dưới một phiên đăng nhập khác.
export function SignOutForm({ userId, className }: SignOutFormProps) {
  return (
    <form action={signOutAction}>
      <input type="hidden" name="expected_user_id" value={userId} />
      <button className={className} type="submit">Đăng xuất<PendingMark /></button>
    </form>
  );
}
