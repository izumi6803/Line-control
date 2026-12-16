import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Ngoại tuyến · Line Control",
  robots: { index: false, follow: false },
};

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <section className="card w-full max-w-md p-6 text-center">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary-soft text-lg font-semibold text-primary">
          LC
        </span>
        <h1 className="mt-4 text-lg font-semibold text-foreground">Đang ngoại tuyến</h1>
        <p className="mt-2 text-sm text-pretty text-muted">
          Không có kết nối mạng. Bản nháp điểm danh đã thao tác sẽ được lưu trên thiết bị và tự đồng bộ khi
          có mạng lại. Mở lại trang Điểm danh sau khi kết nối.
        </p>
        <a
          href="/attendance"
          className="mt-4 inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          Thử lại
        </a>
      </section>
    </main>
  );
}
