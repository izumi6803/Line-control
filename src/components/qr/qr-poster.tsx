"use client";

import * as React from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function QrPoster({
  dataUrl,
  employeeUrl,
}: {
  dataUrl: string;
  employeeUrl: string;
}) {
  return (
    <section className="card mx-auto w-full max-w-lg p-6 text-center print:border-0 print:shadow-none">
      <p className="text-xs font-semibold tracking-[0.2em] text-primary uppercase">Line Control</p>
      <h2 className="mt-2 text-xl font-semibold text-foreground">Quét QR để kiểm tra OT</h2>
      <p className="mt-1 text-sm text-muted">
        Mở thẳng cổng nhân viên · không cần đăng nhập · chỉ nhập mã nhân viên.
      </p>

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={dataUrl}
        alt="Mã QR mở cổng nhân viên Line Control"
        className="mx-auto mt-5 size-64 rounded-xl border border-border bg-white p-3"
      />

      <p className="mt-4 break-all text-xs text-muted">{employeeUrl}</p>
      <Button variant="primary" className="mt-5 print:hidden" onClick={() => window.print()}>
        <Printer className="size-4" />
        In mã QR
      </Button>
      <p className="mt-4 text-xs text-muted">Dán tại bảng tin line hoặc khu vực vào ca.</p>
    </section>
  );
}
