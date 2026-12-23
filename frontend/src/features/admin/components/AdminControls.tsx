import { ChevronLeft, ChevronRight } from "lucide-react";

type Props = {
  page: number;
  totalPages: number;
  totalElements: number;
  onPageChange: (nextPage: number) => void;
};

export function AdminPagination({ page, totalPages, totalElements, onPageChange }: Props) {
  if (totalElements === 0) return null;
  const safeTotalPages = Math.max(1, totalPages);
  return (
    <div className="admin-pagination">
      <span>
        Tổng {new Intl.NumberFormat("vi-VN").format(totalElements)} mục
      </span>
      <div className="admin-row">
        <button
          type="button"
          className="admin-btn admin-btn--sm"
          disabled={page <= 0}
          onClick={() => onPageChange(page - 1)}
          aria-label="Trang trước"
        >
          <ChevronLeft size={15} aria-hidden="true" />
          <span>Trước</span>
        </button>
        <span>
          Trang {page + 1} / {safeTotalPages}
        </span>
        <button
          type="button"
          className="admin-btn admin-btn--sm"
          disabled={page + 1 >= safeTotalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label="Trang sau"
        >
          <span>Sau</span>
          <ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function AdminEmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <div className="admin-empty">
      <strong>{title}</strong>
      {description && <span>{description}</span>}
    </div>
  );
}

export function AdminStatusPill({
  tone,
  children,
}: {
  tone: "ok" | "warn" | "danger" | "accent" | "neutral";
  children: React.ReactNode;
}) {
  const cls = tone === "neutral" ? "admin-pill" : `admin-pill admin-pill--${tone}`;
  return <span className={cls}>{children}</span>;
}
