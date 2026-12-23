import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { adminApi, type AdminBadgeItem, type AdminStudySessionItem } from "./adminApi";
import { adminFormat, adminKeys } from "./adminQueries";
import { useAdminContext } from "./AdminLayout";
import { AdminInspector } from "./components/AdminInspector";
import { AdminReasonAction } from "./components/AdminReasonAction";
import { AdminEmptyState, AdminPagination, AdminStatusPill } from "./components/AdminControls";

const CONDITION_TYPES = [
  { value: "COMPLETED_SESSIONS", label: "Tổng phiên hoàn thành" },
  { value: "STREAK_DAYS", label: "Chuỗi ngày học liên tiếp" },
  { value: "TOTAL_STUDY_MINUTES", label: "Tổng phút tập trung" },
  { value: "DAILY_COMPLETED_SESSIONS", label: "Số phiên trong 1 ngày" },
  { value: "NIGHT_OWL_SESSION", label: "Học khung 00:00–04:59" },
];

export function AdminGamificationPage() {
  const { notify } = useAdminContext();
  const qc = useQueryClient();
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<"badges" | "sessions">(
    searchParams.get("tab") === "sessions" ? "sessions" : "badges",
  );
  const [flaggedOnly, setFlaggedOnly] = useState(searchParams.get("flagged") === "true");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(0);

  const [selectedBadge, setSelectedBadge] = useState<AdminBadgeItem | null>(null);
  const [creatingBadge, setCreatingBadge] = useState(false);
  const [selectedSession, setSelectedSession] = useState<AdminStudySessionItem | null>(null);

  const badgesQuery = useQuery({
    queryKey: adminKeys.badges(),
    queryFn: ({ signal }) => adminApi.listBadges(signal),
    enabled: tab === "badges",
  });

  const sessionParams = { status: statusFilter, flaggedOnly, page, size: 20 };
  const sessionsQuery = useQuery({
    queryKey: adminKeys.sessions(sessionParams),
    queryFn: ({ signal }) => adminApi.listStudySessions(sessionParams, signal),
    enabled: tab === "sessions",
  });

  const createBadgeMutation = useMutation({
    mutationFn: adminApi.createBadge,
    onSuccess: (created) => {
      notify("Đã tạo huy hiệu mới");
      setCreatingBadge(false);
      setSelectedBadge(created);
      void qc.invalidateQueries({ queryKey: adminKeys.badges() });
      void qc.invalidateQueries({ queryKey: ["admin", "audit"] });
    },
    onError: (e: Error) => notify(e.message, "error"),
  });

  const updateBadgeMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Parameters<typeof adminApi.updateBadge>[1] }) =>
      adminApi.updateBadge(id, payload),
    onSuccess: (updated) => {
      notify("Đã cập nhật huy hiệu");
      setSelectedBadge(updated);
      void qc.invalidateQueries({ queryKey: adminKeys.badges() });
      void qc.invalidateQueries({ queryKey: ["admin", "audit"] });
    },
    onError: (e: Error) => notify(e.message, "error"),
  });

  const revokeMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      adminApi.revokeStudySession(id, reason),
    onSuccess: (updated) => {
      notify("Đã hủy phiên học và hoàn tác XP, Xu");
      setSelectedSession(updated);
      void qc.invalidateQueries({ queryKey: ["admin", "sessions"] });
      void qc.invalidateQueries({ queryKey: ["admin", "overview"] });
      void qc.invalidateQueries({ queryKey: ["admin", "audit"] });
    },
    onError: (e: Error) => notify(e.message, "error"),
  });

  const inspectorOpen =
    (tab === "badges" && (creatingBadge || selectedBadge !== null)) ||
    (tab === "sessions" && selectedSession !== null);

  return (
    <>
      <header className="admin-page-head">
        <div>
          <h1 className="admin-page-title">Huy hiệu và phiên học</h1>
          <p className="admin-page-desc">
            Quản lý điều kiện mở khóa huy hiệu và kiểm tra, thu hồi các phiên học có dấu hiệu gian lận bảng xếp hạng.
          </p>
        </div>
        <div className="admin-head-actions">
          <div className="admin-tabs" role="tablist">
            <button type="button" role="tab" className="admin-tab" aria-selected={tab === "badges"} onClick={() => setTab("badges")}>
              Huy hiệu
            </button>
            <button type="button" role="tab" className="admin-tab" aria-selected={tab === "sessions"} onClick={() => setTab("sessions")}>
              Phiên học và chống gian lận
            </button>
          </div>
          {tab === "badges" && (
            <button type="button" className="admin-btn admin-btn--primary" onClick={() => { setSelectedBadge(null); setCreatingBadge(true); }}>
              <Plus size={16} aria-hidden="true" />
              <span>Tạo huy hiệu</span>
            </button>
          )}
        </div>
      </header>

      <div className={`admin-split${inspectorOpen ? " admin-split--open" : ""}`}>
        {tab === "badges" ? (
          <section className="admin-panel">
            <div className="admin-table-wrap">
              {badgesQuery.isLoading ? (
                <AdminEmptyState title="Đang tải danh sách huy hiệu..." />
              ) : (badgesQuery.data?.length ?? 0) === 0 ? (
                <AdminEmptyState title="Chưa có huy hiệu nào" />
              ) : (
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Huy hiệu</th>
                      <th>Điều kiện</th>
                      <th className="is-right">Ngưỡng</th>
                      <th className="is-right">Người đạt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {badgesQuery.data?.map((b) => (
                      <tr
                        key={b.id}
                        data-selected={!creatingBadge && selectedBadge?.id === b.id}
                        onClick={() => { setCreatingBadge(false); setSelectedBadge(b); }}
                      >
                        <td>
                          <span className="admin-cell-primary">{b.name}</span>
                          <span className="admin-cell-sub">{b.code}</span>
                        </td>
                        <td>{CONDITION_TYPES.find((c) => c.value === b.conditionType)?.label ?? b.conditionType}</td>
                        <td className="is-right">{adminFormat.number(b.conditionValue)}</td>
                        <td className="is-right">{adminFormat.number(b.unlockCount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        ) : (
          <section className="admin-panel">
            <div className="admin-toolbar">
              <select className="admin-select" value={statusFilter} disabled={flaggedOnly} onChange={(e) => { setStatusFilter(e.target.value); setPage(0); }}>
                <option value="">Tất cả trạng thái</option>
                <option value="COMPLETED">Hoàn thành</option>
                <option value="CANCELLED">Đã hủy</option>
                <option value="IN_PROGRESS">Đang chạy</option>
              </select>
              <label className="admin-switch">
                <input type="checkbox" checked={flaggedOnly} onChange={(e) => { setFlaggedOnly(e.target.checked); setPage(0); }} />
                Chỉ hiện phiên chạm trần 60 phút
              </label>
            </div>
            <div className="admin-table-wrap">
              {sessionsQuery.isLoading ? (
                <AdminEmptyState title="Đang tải phiên học..." />
              ) : !sessionsQuery.data || sessionsQuery.data.items.length === 0 ? (
                <AdminEmptyState title="Không có phiên học phù hợp" />
              ) : (
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Người học</th>
                      <th>Phòng</th>
                      <th className="is-right">Thời lượng</th>
                      <th className="is-right">XP</th>
                      <th>Trạng thái</th>
                      <th className="is-right">Bắt đầu</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessionsQuery.data.items.map((s) => (
                      <tr key={s.id} data-selected={selectedSession?.id === s.id} onClick={() => setSelectedSession(s)}>
                        <td>
                          <span className="admin-cell-primary">{s.userDisplayName}</span>
                          <span className="admin-cell-sub">{s.userEmail}</span>
                        </td>
                        <td>{s.roomName}</td>
                        <td className="is-right">{s.durationMinutes ?? "—"} phút</td>
                        <td className="is-right">{s.xpEarned}</td>
                        <td>
                          {s.flaggedMaxCap ? (
                            <AdminStatusPill tone="warn">Trần 60p</AdminStatusPill>
                          ) : s.status === "COMPLETED" ? (
                            <AdminStatusPill tone="ok">Hoàn thành</AdminStatusPill>
                          ) : s.status === "CANCELLED" ? (
                            <AdminStatusPill tone="danger">Đã hủy</AdminStatusPill>
                          ) : (
                            <AdminStatusPill tone="accent">Đang chạy</AdminStatusPill>
                          )}
                        </td>
                        <td className="is-right">{adminFormat.dateTime(s.startedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            {sessionsQuery.data && (
              <AdminPagination
                page={sessionsQuery.data.page}
                totalPages={sessionsQuery.data.totalPages}
                totalElements={sessionsQuery.data.totalElements}
                onPageChange={setPage}
              />
            )}
          </section>
        )}

        {tab === "badges" && (creatingBadge || selectedBadge) && (
          <AdminInspector
            title={creatingBadge ? "Tạo huy hiệu mới" : selectedBadge!.name}
            subtitle={creatingBadge ? "Tự động xét mở khóa sau mỗi phiên học" : selectedBadge!.code}
            onClose={() => { setCreatingBadge(false); setSelectedBadge(null); }}
          >
            <BadgeForm
              badge={creatingBadge ? null : selectedBadge}
              pending={createBadgeMutation.isPending || updateBadgeMutation.isPending}
              onCreate={(payload) => createBadgeMutation.mutate(payload)}
              onUpdate={(id, payload) => updateBadgeMutation.mutate({ id, payload })}
            />
          </AdminInspector>
        )}

        {tab === "sessions" && selectedSession && (
          <AdminInspector
            title="Chi tiết phiên học"
            subtitle={selectedSession.userDisplayName}
            onClose={() => setSelectedSession(null)}
          >
            <dl className="admin-kv">
              <dt>Email</dt>
              <dd>{selectedSession.userEmail}</dd>
              <dt>Phòng học</dt>
              <dd>{selectedSession.roomName}</dd>
              <dt>Trạng thái</dt>
              <dd>{selectedSession.status}</dd>
              <dt>Thời lượng</dt>
              <dd>{selectedSession.durationMinutes ?? 0} phút</dd>
              <dt>XP nhận được</dt>
              <dd>{selectedSession.xpEarned}</dd>
              <dt>Bắt đầu</dt>
              <dd>{adminFormat.dateTime(selectedSession.startedAt)}</dd>
              <dt>Kết thúc</dt>
              <dd>{adminFormat.dateTime(selectedSession.endedAt)}</dd>
            </dl>

            {selectedSession.status === "COMPLETED" && (
              <section className="admin-inspector-section">
                <AdminReasonAction
                  triggerLabel="Hủy phiên và hoàn tác điểm"
                  confirmLabel="Xác nhận hủy phiên"
                  prompt={`Phiên sẽ chuyển sang Đã hủy, trừ ${selectedSession.xpEarned} XP và ${(selectedSession.durationMinutes ?? 0) * 10} Xu (tối thiểu về 0).`}
                  variant="danger"
                  pending={revokeMutation.isPending}
                  onConfirm={(reason) => revokeMutation.mutate({ id: selectedSession.id, reason })}
                />
              </section>
            )}
          </AdminInspector>
        )}
      </div>
    </>
  );
}

function BadgeForm({
  badge,
  pending,
  onCreate,
  onUpdate,
}: {
  badge: AdminBadgeItem | null;
  pending: boolean;
  onCreate: (payload: Parameters<typeof adminApi.createBadge>[0]) => void;
  onUpdate: (id: string, payload: Parameters<typeof adminApi.updateBadge>[1]) => void;
}) {
  const [code, setCode] = useState(badge?.code ?? "");
  const [name, setName] = useState(badge?.name ?? "");
  const [description, setDescription] = useState(badge?.description ?? "");
  const [iconKey, setIconKey] = useState(badge?.iconKey ?? "award");
  const [conditionType, setConditionType] = useState(badge?.conditionType ?? "COMPLETED_SESSIONS");
  const [conditionValue, setConditionValue] = useState(String(badge?.conditionValue ?? 1));

  useEffect(() => {
    setCode(badge?.code ?? "");
    setName(badge?.name ?? "");
    setDescription(badge?.description ?? "");
    setIconKey(badge?.iconKey ?? "award");
    setConditionType(badge?.conditionType ?? "COMPLETED_SESSIONS");
    setConditionValue(String(badge?.conditionValue ?? 1));
  }, [badge]);

  return (
    <section className="admin-inspector-section">
      {!badge && (
        <div className="admin-field">
          <label htmlFor="bg-code">Mã huy hiệu (chữ in hoa, gạch dưới)</label>
          <input id="bg-code" className="admin-input" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="VD: EARLY_BIRD" />
        </div>
      )}
      <div className="admin-field">
        <label htmlFor="bg-name">Tên huy hiệu</label>
        <input id="bg-name" className="admin-input" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="admin-field">
        <label htmlFor="bg-desc">Mô tả</label>
        <textarea id="bg-desc" className="admin-textarea" value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      <div className="admin-field">
        <label htmlFor="bg-icon">Tên biểu tượng Lucide</label>
        <input id="bg-icon" className="admin-input" value={iconKey} onChange={(e) => setIconKey(e.target.value)} placeholder="award, flame, moon, zap..." />
      </div>
      <div className="admin-field">
        <label htmlFor="bg-cond">Loại điều kiện</label>
        <select id="bg-cond" className="admin-select" style={{ width: "100%" }} value={conditionType} onChange={(e) => setConditionType(e.target.value)}>
          {CONDITION_TYPES.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </select>
      </div>
      <div className="admin-field">
        <label htmlFor="bg-val">Ngưỡng đạt được</label>
        <input id="bg-val" type="number" min={1} className="admin-input admin-num" value={conditionValue} onChange={(e) => setConditionValue(e.target.value)} />
      </div>
      <button
        type="button"
        className="admin-btn admin-btn--primary"
        disabled={pending || !name.trim() || (!badge && !code.trim())}
        onClick={() => {
          const val = Math.max(1, Number(conditionValue) || 1);
          if (badge) {
            onUpdate(badge.id, { name: name.trim(), description: description.trim(), iconKey: iconKey.trim(), conditionType, conditionValue: val });
          } else {
            onCreate({ code: code.trim(), name: name.trim(), description: description.trim(), iconKey: iconKey.trim() || "award", conditionType, conditionValue: val });
          }
        }}
      >
        {pending ? "Đang lưu..." : badge ? "Lưu huy hiệu" : "Tạo huy hiệu"}
      </button>
    </section>
  );
}
