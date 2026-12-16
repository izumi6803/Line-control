import { redirect } from "next/navigation";

export default async function PoolRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const params = await searchParams;
  redirect(params.date ? `/support?date=${encodeURIComponent(params.date)}` : "/support");
}
