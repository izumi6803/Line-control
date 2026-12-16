import { NextResponse } from "next/server";
import type { EmployeeStatus } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { apiError, parseBody } from "@/lib/api";
import { employeeCreateSchema } from "@/lib/validations";
import { createEmployee, listEmployees } from "@/services/employee.service";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const params = new URL(request.url).searchParams;
    const status = params.get("status") as EmployeeStatus | null;

    const rows = await listEmployees(user, {
      q: params.get("q") ?? undefined,
      lineId: params.get("lineId") ?? undefined,
      status: status ?? undefined,
    });

    return NextResponse.json({ data: rows });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const input = await parseBody(request, employeeCreateSchema);
    const employee = await createEmployee(user, { ...input, status: input.status ?? "NEW" });
    return NextResponse.json({ data: employee }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
