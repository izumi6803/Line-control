import { requireAdmin } from "@/lib/auth";
import { listUsers } from "@/services/user.service";
import { listLineOptions } from "@/services/line.service";
import { UsersAdminClient } from "@/components/admin/users-client";

export default async function AdminUsersPage() {
  const user = await requireAdmin();
  const [users, lines] = await Promise.all([listUsers(user), listLineOptions()]);
  return <UsersAdminClient users={users} lines={lines} currentUserId={user.id} />;
}
