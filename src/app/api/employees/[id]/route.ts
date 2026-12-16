import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError, parseBody } from "@/lib/api";
import { employeeUpdateSchema } from "@/lib/validations";
import { deleteEmployee, updateEmployee } from "@/services/employee.service";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const { id } = await params;
    const input = await parseBody(request, employeeUpdateSchema);
    const employee = await updateEmployee(user, { ...input, id });
    return NextResponse.json({ data: employee });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const { id } = await params;
    const result = await deleteEmployee(user, id);
    return NextResponse.json({ data: result });
  } catch (error) {
    return apiError(error);
  }
}
