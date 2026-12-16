import { NextResponse } from "next/server";
import { ZodError, type ZodSchema } from "zod";
import { ServiceError } from "@/lib/errors";

export async function parseBody<T>(request: Request, schema: ZodSchema<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ServiceError(400, "Dữ liệu gửi lên không phải JSON hợp lệ.");
  }

  try {
    return schema.parse(raw);
  } catch (error) {
    if (error instanceof ZodError) {
      const first = error.errors[0];
      throw new ServiceError(400, first?.message ?? "Dữ liệu chưa hợp lệ.");
    }
    throw error;
  }
}

export function apiError(error: unknown): NextResponse {
  if (error instanceof ServiceError) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: error.errors[0]?.message ?? "Dữ liệu chưa hợp lệ." },
      { status: 400 },
    );
  }
  console.error("[api]", error);
  return NextResponse.json({ error: "Có lỗi xảy ra, vui lòng thử lại." }, { status: 500 });
}
