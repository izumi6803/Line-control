import webpush from "web-push";
import { prisma } from "@/lib/prisma";
import type { SessionUser } from "@/lib/auth";

export type PushPayload = {
  title: string;
  body: string;
  url?: string;
};

function vapid() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT ?? "mailto:admin@linecontrol.vn";
  if (!publicKey || !privateKey) return null;
  webpush.setVapidDetails(subject, publicKey, privateKey);
  return { publicKey, privateKey };
}

export async function savePushSubscription(
  user: SessionUser,
  input: { endpoint: string; keys: { p256dh: string; auth: string } },
  userAgent?: string,
): Promise<void> {
  await prisma.pushSubscription.upsert({
    where: { endpoint: input.endpoint },
    create: {
      userId: user.id,
      endpoint: input.endpoint,
      p256dh: input.keys.p256dh,
      auth: input.keys.auth,
      userAgent: userAgent?.slice(0, 500) ?? null,
    },
    update: {
      userId: user.id,
      p256dh: input.keys.p256dh,
      auth: input.keys.auth,
      userAgent: userAgent?.slice(0, 500) ?? null,
    },
  });
}

export async function deletePushSubscription(
  user: SessionUser,
  endpoint: string,
): Promise<void> {
  await prisma.pushSubscription.deleteMany({
    where: { endpoint, userId: user.id },
  });
}

export async function notifyLine(
  lineId: string,
  payload: PushPayload,
): Promise<void> {
  if (!vapid()) return;

  const subscriptions = await prisma.pushSubscription.findMany({
    where: { user: { lineId, isActive: true } },
  });

  await Promise.all(
    subscriptions.map(async (subscription) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth },
          },
          JSON.stringify(payload),
        );
      } catch (error) {
        const statusCode = (error as { statusCode?: number }).statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await prisma.pushSubscription.deleteMany({ where: { id: subscription.id } });
          return;
        }
        console.error("[push] send failed", statusCode ?? error);
      }
    }),
  );
}
