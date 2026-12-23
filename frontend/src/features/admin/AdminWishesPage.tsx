import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { adminApi, type AdminWishItem } from "./adminApi";
import { adminFormat, adminKeys } from "./adminQueries";
import { useAdminContext } from "./AdminLayout";
import { AdminInspector } from "./components/AdminInspector";
import { AdminReasonAction } from "./components/AdminReasonAction";
import { AdminEmptyState, AdminPagination, AdminStatusPill } from "./components/AdminControls";

const CATEGORY_LABEL: Record<string, string> = {
  EXAM: "Thi cử",
  GRADE: "Điểm số",
  HABIT: "Thói quen",
  WELLBEING: "Sức khỏe",
  OTHER: "Khác",
};

export function AdminWishesPage() {
  const { notify } = useAdminContext();
  const qc = useQueryClient();
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState(searchParams.get("status") ?? "rejected");
  const [category, setCategory] = useState("");
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<AdminWishItem | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQ(q.trim());
      setPage(0);
    }, 260);
    return () => clearTimeout(t);
  }, [q]);

  const params = { status, category, q: debouncedQ, page, size: 20 };
  const { data, isLoading } = useQuery({
    queryKey: adminKeys.wishes(params),
    queryFn: ({ signal }) => adminApi.listWishes(params, signal),
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["admin", "wishes"] });
    void qc.invalidateQueries({ queryKey: ["admin", "overview"] });
    void qc.invalidateQueries({ queryKey: ["admin", "audit"] });
  };

  const moderateMutation = useMutation({
    mutationFn: ({ id, rejected, reason }: { id: string; rejected: boolean; reason?: string }) =>
      adminApi.moderateWish(id, rejected, reason),
    onSuccess: (updated) => {
      notify(updated.rejected ? "Đã ẩn điều ước" : "Đã khôi phục hiển thị điều ước");
      setSelected(updated);
      refresh();
    },
    onError: (e: Error) => notify(e.message, "error"),
  });

  const deleteMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => adminApi.deleteWish(id, reason),
    onSuccess: () => {
      notify("Đã xóa vĩnh viễn thẻ điều ước");
      setSelected(null);
      refresh();
    },
    onError: (e: Error) => notify(e.message, "error"),
  });

  return (
    <>
      <header className="admin-page-head">
        <div>
          <h1 className="admin-page-title">Kiểm duyệt Cây điều ước</h1>
          <p className="admin-page-desc">
            Duyệt lại các thẻ bị bộ lọc giữ nhầm, ẩn nội dung không phù hợp và xem tác giả thật để xử lý spam khi cần.
          </p>
        </div>
      </header>

      <div className={`admin-split${selected ? " admin-split--open" : ""}`}>
        <section className="admin-panel">
          <div className="admin-toolbar">
            <div className="admin-tabs" role="tablist">
              {[
                { key: "rejected", label: "Bị lọc" },
                { key: "active", label: "Đang hiển thị" },
                { key: "fulfilled", label: "Đã thành hiện thực" },
                { key: "all", label: "Tất cả" },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  className="admin-tab"
                  aria-selected={status === t.key}
                  onClick={() => { setStatus(t.key); setPage(0); }}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="admin-search">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                className="admin-input"
                placeholder="Tìm nội dung điều ước..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <select className="admin-select" value={category} onChange={(e) => { setCategory(e.target.value); setPage(0); }}>
              <option value="">Mọi danh mục</option>
              {Object.entries(CATEGORY_LABEL).map(([k, label]) => (
                <option key={k} value={k}>{label}</option>
              ))}
            </select>
          </div>

          <div className="admin-table-wrap">
            {isLoading ? (
              <AdminEmptyState title="Đang tải danh sách điều ước..." />
            ) : !data || data.items.length === 0 ? (
              <AdminEmptyState title="Không có điều ước nào trong mục này" />
            ) : (
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Nội dung</th>
                    <th>Tác giả thật</th>
                    <th>Trạng thái</th>
                    <th className="is-right">Chúc phúc</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((w) => (
                    <tr key={w.id} data-selected={selected?.id === w.id} onClick={() => setSelected(w)}>
                      <td>
                        <span className="admin-clamp-2">{w.content}</span>
                        {w.rejected && w.rejectionReason && (
                          <span className="admin-cell-sub" style={{ color: "#b45309" }}>
                            Lý do lọc: {w.rejectionReason}
                          </span>
                        )}
                      </td>
                      <td>
                        <span className="admin-cell-primary">{w.authorDisplayName}</span>
                        <span className="admin-cell-sub">
                          {w.anonymous ? "Đăng ẩn danh" : w.seededSample ? "Mẫu hệ thống" : w.authorEmail}
                        </span>
                      </td>
                      <td>
                        {w.rejected ? (
                          <AdminStatusPill tone="warn">Bị ẩn</AdminStatusPill>
                        ) : w.fulfilled ? (
                          <AdminStatusPill tone="ok">Hoàn thành</AdminStatusPill>
                        ) : (
                          <AdminStatusPill tone="accent">Hiển thị</AdminStatusPill>
                        )}
                      </td>
                      <td className="is-right">{w.blessingCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          {data && (
            <AdminPagination
              page={data.page}
              totalPages={data.totalPages}
              totalElements={data.totalElements}
              onPageChange={setPage}
            />
          )}
        </section>

        {selected && (
          <AdminInspector
            title="Chi tiết thẻ điều ước"
            subtitle={adminFormat.dateTime(selected.createdAt)}
            onClose={() => setSelected(null)}
          >
            <div className="admin-quote">{selected.content}</div>
            <dl className="admin-kv">
              <dt>Danh mục</dt>
              <dd>{CATEGORY_LABEL[selected.category] ?? selected.category}</dd>
              <dt>Hiển thị công khai</dt>
              <dd>{selected.anonymous ? "Ẩn danh với người dùng" : "Hiện tên tác giả"}</dd>
              <dt>Tác giả thật</dt>
              <dd>
                {selected.authorDisplayName}
                {selected.authorEmail && <span className="admin-cell-sub">{selected.authorEmail}</span>}
              </dd>
              <dt>Lượt chúc phúc</dt>
              <dd>{selected.blessingCount}</dd>
              {selected.rejectionReason && (
                <>
                  <dt>Lý do ẩn</dt>
                  <dd style={{ color: "#b45309" }}>{selected.rejectionReason}</dd>
                </>
              )}
            </dl>

            <section className="admin-inspector-section">
              {selected.rejected ? (
                <button
                  type="button"
                  className="admin-btn admin-btn--primary"
                  disabled={moderateMutation.isPending}
                  onClick={() => moderateMutation.mutate({ id: selected.id, rejected: false })}
                >
                  Duyệt hiển thị lại
                </button>
              ) : (
                <AdminReasonAction
                  triggerLabel="Ẩn điều ước"
                  confirmLabel="Xác nhận ẩn"
                  prompt="Điều ước sẽ chuyển sang danh sách bị lọc và không còn hiển thị trên Cây điều ước."
                  variant="neutral"
                  pending={moderateMutation.isPending}
                  onConfirm={(reason) =>
                    moderateMutation.mutate({ id: selected.id, rejected: true, reason })
                  }
                />
              )}

              <AdminReasonAction
                triggerLabel="Xóa vĩnh viễn"
                confirmLabel="Xác nhận xóa"
                prompt="Thẻ điều ước này sẽ bị xóa khỏi cơ sở dữ liệu và không thể khôi phục."
                variant="danger"
                pending={deleteMutation.isPending}
                onConfirm={(reason) => deleteMutation.mutate({ id: selected.id, reason })}
              />
            </section>
          </AdminInspector>
        )}
      </div>
    </>
  );
}
