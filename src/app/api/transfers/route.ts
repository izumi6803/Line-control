import { NextResponse } from "next/server";
import type { TransferStatus } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { apiError, parseBody } from "@/lib/api";
import { transferCreateSchema } from "@/lib/validations";
import { createTransfer, listTransfers } from "@/services/transfer.service";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const params = new URL(request.url).searchParams;
    const status = params.get("status") as TransferStatus | null;
    const rows = await listTransfers(user, { status: status ?? undefined });
    return NextResponse.json({ data: rows });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const input = await parseBody(request, transferCreateSchema);
    const transfer = await createTransfer(user, { ...input, employeeIds: input.employeeIds ?? [] });
    return NextResponse.json({ data: transfer }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
