import { requireUser } from "@/lib/auth";
import { listOvertime, getOtSummary } from "@/services/overtime.service";
import { listEmployees } from "@/services/employee.service";
import { listLineOptions } from "@/services/line.service";
import { addDays, dateOnlyString, isDateOnly } from "@/lib/date";
import { getCurrentShift } from "@/services/shift.service";
import { OvertimeClient } from "@/components/overtime/overtime-client";

export default async function OvertimePage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; lineId?: string; q?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const currentShift = await getCurrentShift();
  const today = currentShift.release.today;
  const defaultFrom = dateOnlyString(addDays(today, -13));

  const from = params.from && isDateOnly(params.from) ? params.from : defaultFrom;
  const to = params.to && isDateOnly(params.to) ? params.to : dateOnlyString(today);
  const lineId = params.lineId && params.lineId !== "ALL" ? params.lineId : undefined;
  const q = params.q ?? "";

  const [records, summary, employees, lines] = await Promise.all([
    listOvertime(user, { from, to, lineId, q }),
    getOtSummary(user, { from, to, lineId, q }),
    listEmployees(user),
    listLineOptions(),
  ]);

  return (
    <OvertimeClient
      records={records}
      summary={summary}
      employees={employees.filter((employee) => employee.status !== "INACTIVE")}
      lines={lines}
      from={from}
      to={to}
      lineId={lineId ?? "ALL"}
      query={q}
      isAdmin={user.role === "ADMIN"}
      myLineId={user.lineId}
    />
  );
}
