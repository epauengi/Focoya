import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { adminApi, type AdminAuditLogItem } from "./adminApi";
import { adminFormat, adminKeys } from "./adminQueries";
import { AdminInspector } from "./components/AdminInspector";
import { AdminEmptyState, AdminPagination, AdminStatusPill } from "./components/AdminControls";

export function AdminAuditLogPage() {
  const [action, setAction] = useState("");
  const [targetType, setTargetType] = useState("");
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<AdminAuditLogItem | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQ(q.trim());
      setPage(0);
    }, 260);
    return () => clearTimeout(t);
  }, [q]);

  const params = { action, targetType, q: debouncedQ, page, size: 30 };
  const { data, isLoading } = useQuery({
    queryKey: adminKeys.audit(params),
    queryFn: ({ signal }) => adminApi.listAuditLogs(params, signal),
  });

  const prettyJson = (raw: string | null) => {
    if (!raw) return "Không có dữ liệu kèm theo";
    try {
      return JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
      return raw;
    }
  };

  return (
    <>
      <header className="admin-page-head">
        <div>
          <h1 className="admin-page-title">Nhật ký kiểm toán</h1>
          <p className="admin-page-desc">
            Bản ghi chỉ đọc lưu lại mọi thao tác thay đổi dữ liệu do quản trị viên thực hiện trên hệ thống.
          </p>
        </div>
      </header>

      <div className={`admin-split${selected ? " admin-split--open" : ""}`}>
        <section className="admin-panel">
          <div className="admin-toolbar">
            <div className="admin-search">
              <Search size={15} aria-hidden="true" />
              <input type="search" className="admin-input" placeholder="Tìm email, mã đối tượng hoặc lý do..." value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <select className="admin-select" value={targetType} onChange={(e) => { setTargetType(e.target.value); setPage(0); }}>
              <option value="">Tất cả đối tượng</option>
              <option value="USER">Người dùng</option>
              <option value="ROOM">Phòng học</option>
              <option value="WISH">Điều ước</option>
              <option value="CHARACTER_ITEM">Vật phẩm</option>
              <option value="BADGE">Huy hiệu</option>
              <option value="STUDY_SESSION">Phiên học</option>
              <option value="GAME">Trò chơi</option>
              <option value="GAME_ROOM">Bàn chơi</option>
              <option value="MEDIA_PRESET">Playlist</option>
            </select>
            <input
              className="admin-input"
              style={{ width: 190 }}
              placeholder="Mã hành động (VD: USER_SUSPENDED)"
              value={action}
              onChange={(e) => { setAction(e.target.value.toUpperCase()); setPage(0); }}
            />
          </div>

          <div className="admin-table-wrap">
            {isLoading ? (
              <AdminEmptyState title="Đang tải nhật ký..." />
            ) : !data || data.items.length === 0 ? (
              <AdminEmptyState title="Chưa có bản ghi thao tác nào" />
            ) : (
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Hành động</th>
                    <th>Quản trị viên</th>
                    <th>Đối tượng</th>
                    <th>Lý do</th>
                    <th className="is-right">Thời gian</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((log) => (
                    <tr key={log.id} data-selected={selected?.id === log.id} onClick={() => setSelected(log)}>
                      <td><AdminStatusPill tone="accent">{log.action}</AdminStatusPill></td>
                      <td>
                        <span className="admin-cell-primary">{log.actorDisplayName}</span>
                        <span className="admin-cell-sub">{log.actorEmail}</span>
                      </td>
                      <td>
                        <span className="admin-cell-primary">{log.targetType}</span>
                        <span className="admin-cell-sub">{log.targetId.slice(0, 12)}</span>
                      </td>
                      <td><span className="admin-clamp-2">{log.reason ?? "—"}</span></td>
                      <td className="is-right">{adminFormat.dateTime(log.createdAt)}</td>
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
            title={selected.action}
            subtitle={adminFormat.dateTime(selected.createdAt)}
            onClose={() => setSelected(null)}
          >
            <dl className="admin-kv">
              <dt>Quản trị viên</dt>
              <dd>{selected.actorDisplayName} ({selected.actorEmail})</dd>
              <dt>Loại đối tượng</dt>
              <dd>{selected.targetType}</dd>
              <dt>Mã đối tượng</dt>
              <dd><span className="admin-code">{selected.targetId}</span></dd>
              <dt>Lý do</dt>
              <dd>{selected.reason ?? "—"}</dd>
            </dl>
            <section className="admin-inspector-section">
              <h3 className="admin-section-title">Chi tiết thay đổi</h3>
              <pre className="admin-pre">{prettyJson(selected.metadataJson)}</pre>
            </section>
          </AdminInspector>
        )}
      </div>
    </>
  );
}
