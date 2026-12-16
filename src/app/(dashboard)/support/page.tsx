import { requireUser } from "@/lib/auth";
import { isDateOnly } from "@/lib/date";
import { getPoolClockState, getPoolOverview } from "@/services/pool.service";
import { PoolClient } from "@/components/pool/pool-client";

export default async function SupportPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const date =
    params.date && isDateOnly(params.date)
      ? params.date
      : (await getPoolClockState()).workDateString;
  const overview = await getPoolOverview(user, date);

  return <PoolClient overview={overview} date={date} role={user.role} />;
}
