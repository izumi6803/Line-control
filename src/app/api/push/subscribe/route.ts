import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError, parseBody } from "@/lib/api";
import { pushSubscriptionSchema } from "@/lib/validations";
import {
  deletePushSubscription,
  savePushSubscription,
} from "@/services/push.service";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const input = await parseBody(request, pushSubscriptionSchema);
    await savePushSubscription(user, input, request.headers.get("user-agent") ?? undefined);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

    const body = (await request.json()) as { endpoint?: string };
    if (!body.endpoint) return NextResponse.json({ ok: true });
    await deletePushSubscription(user, body.endpoint);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
