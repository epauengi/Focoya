import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { adminApi, type AdminUserDetail, type AdminUserSummary, type UserRole } from "./adminApi";
import { adminFormat, adminKeys } from "./adminQueries";
import { useAdminContext } from "./AdminLayout";
import { AdminInspector } from "./components/AdminInspector";
import { AdminReasonAction } from "./components/AdminReasonAction";
import { AdminEmptyState, AdminPagination, AdminStatusPill } from "./components/AdminControls";

export function AdminUsersPage() {
  const { notify, currentUserId } = useAdminContext();
  const qc = useQueryClient();
  const [searchParams] = useSearchParams();
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState(searchParams.get("status") ?? "");
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQ(q.trim());
      setPage(0);
    }, 260);
    return () => clearTimeout(t);
  }, [q]);

  const queryParams = { q: debouncedQ, role, status, page, size: 20 };
  const { data, isLoading } = useQuery({
    queryKey: adminKeys.users(queryParams),
    queryFn: ({ signal }) => adminApi.listUsers(queryParams, signal),
  });

  const detailQuery = useQuery({
    queryKey: adminKeys.userDetail(selectedId ?? ""),
    queryFn: ({ signal }) => adminApi.getUserDetail(selectedId!, signal),
    enabled: selectedId !== null,
  });

  const shopCatalogQuery = useQuery({
    queryKey: adminKeys.shop({}),
    queryFn: ({ signal }) => adminApi.listShopItems({}, signal),
    enabled: selectedId !== null,
  });

  const badgesCatalogQuery = useQuery({
    queryKey: adminKeys.badges(),
    queryFn: ({ signal }) => adminApi.listBadges(signal),
    enabled: selectedId !== null,
  });

  const invalidateUser = (userId: string) => {
    void qc.invalidateQueries({ queryKey: ["admin", "users"] });
    void qc.invalidateQueries({ queryKey: adminKeys.userDetail(userId) });
    void qc.invalidateQueries({ queryKey: ["admin", "overview"] });
    void qc.invalidateQueries({ queryKey: ["admin", "audit"] });
  };

  const roleMutation = useMutation({
    mutationFn: ({ userId, nextRole, reason }: { userId: string; nextRole: UserRole; reason: string }) =>
      adminApi.updateUserRole(userId, nextRole, reason),
    onSuccess: (updated) => {
      notify(`Đã đổi vai trò sang ${updated.role === "ADMIN" ? "Quản trị viên" : "Người dùng"}`);
      invalidateUser(updated.id);
    },
    onError: (e: Error) => notify(e.message, "error"),
  });

  const statusMutation = useMutation({
    mutationFn: ({
      userId,
      nextStatus,
      suspendedUntil,
      reason,
    }: {
      userId: string;
      nextStatus: "ACTIVE" | "SUSPENDED";
      suspendedUntil: string | null;
      reason: string;
    }) => adminApi.updateUserStatus(userId, nextStatus, suspendedUntil, reason),
    onSuccess: (updated) => {
      notify(updated.status === "SUSPENDED" ? "Đã khóa tài khoản" : "Đã mở khóa tài khoản");
      invalidateUser(updated.id);
    },
    onError: (e: Error) => notify(e.message, "error"),
  });

  const profileMutation = useMutation({
    mutationFn: ({ userId, displayName, bio, reason }: { userId: string; displayName: string; bio: string; reason: string }) =>
      adminApi.updateUserProfile(userId, { displayName, bio, reason }),
    onSuccess: (updated) => {
      notify("Đã cập nhật hồ sơ người dùng");
      invalidateUser(updated.id);
    },
    onError: (e: Error) => notify(e.message, "error"),
  });

  const adjustMutation = useMutation({
    mutationFn: ({ userId, deltaCoins, deltaXp, reason }: { userId: string; deltaCoins: number; deltaXp: number; reason: string }) =>
      adminApi.adjustUserGamification(userId, deltaCoins, deltaXp, reason),
    onSuccess: (updated) => {
      notify("Đã điều chỉnh Xu và XP");
      invalidateUser(updated.id);
    },
    onError: (e: Error) => notify(e.message, "error"),
  });

  const grantItemMutation = useMutation({
    mutationFn: ({ userId, itemId, reason }: { userId: string; itemId: string; reason: string }) =>
      adminApi.grantUserItem(userId, itemId, reason),
    onSuccess: (_, vars) => {
      notify("Đã cấp vật phẩm cho người dùng");
      invalidateUser(vars.userId);
    },
    onError: (e: Error) => notify(e.message, "error"),
  });

  const revokeItemMutation = useMutation({
    mutationFn: ({ userId, itemId, reason }: { userId: string; itemId: string; reason: string }) =>
      adminApi.revokeUserItem(userId, itemId, reason),
    onSuccess: (_, vars) => {
      notify("Đã thu hồi vật phẩm");
      invalidateUser(vars.userId);
    },
    onError: (e: Error) => notify(e.message, "error"),
  });

  const grantBadgeMutation = useMutation({
    mutationFn: ({ userId, badgeId, reason }: { userId: string; badgeId: string; reason: string }) =>
      adminApi.grantUserBadge(userId, badgeId, reason),
    onSuccess: (_, vars) => {
      notify("Đã cấp huy hiệu cho người dùng");
      invalidateUser(vars.userId);
    },
    onError: (e: Error) => notify(e.message, "error"),
  });

  const revokeBadgeMutation = useMutation({
    mutationFn: ({ userId, badgeId, reason }: { userId: string; badgeId: string; reason: string }) =>
      adminApi.revokeUserBadge(userId, badgeId, reason),
    onSuccess: (_, vars) => {
      notify("Đã thu hồi huy hiệu");
      invalidateUser(vars.userId);
    },
    onError: (e: Error) => notify(e.message, "error"),
  });

  const detail = detailQuery.data;

  return (
    <>
      <header className="admin-page-head">
        <div>
          <h1 className="admin-page-title">Người dùng và phân quyền</h1>
          <p className="admin-page-desc">
            Quản lý vai trò, khóa tài khoản tức thời, kiểm duyệt hồ sơ và điều chỉnh Xu, XP, vật phẩm hoặc huy hiệu.
          </p>
        </div>
      </header>

      <div className={`admin-split${selectedId ? " admin-split--open" : ""}`}>
        <section className="admin-panel">
          <div className="admin-toolbar">
            <div className="admin-search">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                className="admin-input"
                placeholder="Tìm theo tên hoặc email..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
                aria-label="Tìm người dùng"
              />
            </div>
            <select
              className="admin-select"
              value={role}
              onChange={(e) => { setRole(e.target.value); setPage(0); }}
              aria-label="Lọc vai trò"
            >
              <option value="">Tất cả vai trò</option>
              <option value="USER">Người dùng</option>
              <option value="ADMIN">Quản trị viên</option>
            </select>
            <select
              className="admin-select"
              value={status}
              onChange={(e) => { setStatus(e.target.value); setPage(0); }}
              aria-label="Lọc trạng thái"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="ACTIVE">Đang hoạt động</option>
              <option value="SUSPENDED">Đang khóa</option>
            </select>
          </div>

          <div className="admin-table-wrap">
            {isLoading ? (
              <AdminEmptyState title="Đang tải danh sách người dùng..." />
            ) : !data || data.items.length === 0 ? (
              <AdminEmptyState title="Không tìm thấy người dùng" description="Thử thay đổi từ khóa hoặc bộ lọc trạng thái." />
            ) : (
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Thành viên</th>
                    <th>Vai trò</th>
                    <th>Trạng thái</th>
                    <th className="is-right">Level / XP</th>
                    <th className="is-right">Xu</th>
                    <th className="is-right">Giờ học</th>
                    <th className="is-right">Ngày tạo</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((u: AdminUserSummary) => (
                    <tr
                      key={u.id}
                      data-selected={selectedId === u.id}
                      onClick={() => setSelectedId(u.id)}
                    >
                      <td>
                        <span className="admin-cell-primary">{u.displayName}</span>
                        <span className="admin-cell-sub">{u.email}</span>
                      </td>
                      <td>
                        <AdminStatusPill tone={u.role === "ADMIN" ? "accent" : "neutral"}>
                          {u.role === "ADMIN" ? "Admin" : "User"}
                        </AdminStatusPill>
                      </td>
                      <td>
                        <AdminStatusPill tone={u.status === "SUSPENDED" ? "danger" : "ok"}>
                          {u.status === "SUSPENDED" ? "Đang khóa" : "Hoạt động"}
                        </AdminStatusPill>
                      </td>
                      <td className="is-right">
                        Lv {u.level}
                        <span className="admin-cell-sub">{adminFormat.number(u.totalXp)} XP</span>
                      </td>
                      <td className="is-right">{adminFormat.number(u.focusCoins)}</td>
                      <td className="is-right">{adminFormat.hours(u.totalMinutes)}</td>
                      <td className="is-right">{adminFormat.dateTime(u.createdAt)}</td>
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

        {selectedId && (
          <AdminInspector
            title={detail?.displayName ?? "Chi tiết người dùng"}
            subtitle={detail?.email}
            onClose={() => setSelectedId(null)}
          >
            {detailQuery.isLoading || !detail ? (
              <p className="admin-inline-note">Đang tải hồ sơ...</p>
            ) : (
              <UserInspectorBody
                detail={detail}
                isSelf={detail.id === currentUserId}
                shopItems={shopCatalogQuery.data ?? []}
                badges={badgesCatalogQuery.data ?? []}
                onChangeRole={(nextRole, reason) =>
                  roleMutation.mutate({ userId: detail.id, nextRole, reason })
                }
                onChangeStatus={(nextStatus, suspendedUntil, reason) =>
                  statusMutation.mutate({ userId: detail.id, nextStatus, suspendedUntil, reason })
                }
                onSaveProfile={(displayName, bio, reason) =>
                  profileMutation.mutate({ userId: detail.id, displayName, bio, reason })
                }
                onAdjustGamification={(deltaCoins, deltaXp, reason) =>
                  adjustMutation.mutate({ userId: detail.id, deltaCoins, deltaXp, reason })
                }
                onGrantItem={(itemId, reason) =>
                  grantItemMutation.mutate({ userId: detail.id, itemId, reason })
                }
                onRevokeItem={(itemId, reason) =>
                  revokeItemMutation.mutate({ userId: detail.id, itemId, reason })
                }
                onGrantBadge={(badgeId, reason) =>
                  grantBadgeMutation.mutate({ userId: detail.id, badgeId, reason })
                }
                onRevokeBadge={(badgeId, reason) =>
                  revokeBadgeMutation.mutate({ userId: detail.id, badgeId, reason })
                }
                pending={
                  roleMutation.isPending ||
                  statusMutation.isPending ||
                  profileMutation.isPending ||
                  adjustMutation.isPending
                }
              />
            )}
          </AdminInspector>
        )}
      </div>
    </>
  );
}

function UserInspectorBody({
  detail,
  isSelf,
  shopItems,
  badges,
  onChangeRole,
  onChangeStatus,
  onSaveProfile,
  onAdjustGamification,
  onGrantItem,
  onRevokeItem,
  onGrantBadge,
  onRevokeBadge,
  pending,
}: {
  detail: AdminUserDetail;
  isSelf: boolean;
  shopItems: Array<{ id: string; code: string; name: string; category: string }>;
  badges: Array<{ id: string; code: string; name: string }>;
  onChangeRole: (role: UserRole, reason: string) => void;
  onChangeStatus: (status: "ACTIVE" | "SUSPENDED", suspendedUntil: string | null, reason: string) => void;
  onSaveProfile: (displayName: string, bio: string, reason: string) => void;
  onAdjustGamification: (deltaCoins: number, deltaXp: number, reason: string) => void;
  onGrantItem: (itemId: string, reason: string) => void;
  onRevokeItem: (itemId: string, reason: string) => void;
  onGrantBadge: (badgeId: string, reason: string) => void;
  onRevokeBadge: (badgeId: string, reason: string) => void;
  pending: boolean;
}) {
  const [suspendDuration, setSuspendDuration] = useState("7d");
  const [displayName, setDisplayName] = useState(detail.displayName);
  const [bio, setBio] = useState(detail.bio ?? "");
  const [profileReason, setProfileReason] = useState("");
  const [deltaCoins, setDeltaCoins] = useState("0");
  const [deltaXp, setDeltaXp] = useState("0");
  const [adjustReason, setAdjustReason] = useState("");
  const [selectedItemId, setSelectedItemId] = useState("");
  const [selectedBadgeId, setSelectedBadgeId] = useState("");
  const [grantReason, setGrantReason] = useState("Quà hỗ trợ từ quản trị viên");

  useEffect(() => {
    setDisplayName(detail.displayName);
    setBio(detail.bio ?? "");
  }, [detail.id, detail.displayName, detail.bio]);

  function computeSuspendedUntil(): string | null {
    const now = Date.now();
    if (suspendDuration === "24h") return new Date(now + 24 * 3600_000).toISOString();
    if (suspendDuration === "7d") return new Date(now + 7 * 24 * 3600_000).toISOString();
    if (suspendDuration === "30d") return new Date(now + 30 * 24 * 3600_000).toISOString();
    return null;
  }

  return (
    <>
      <section className="admin-inspector-section">
        <div className="admin-row">
          <AdminStatusPill tone={detail.role === "ADMIN" ? "accent" : "neutral"}>
            {detail.role === "ADMIN" ? "Quản trị viên" : "Người dùng"}
          </AdminStatusPill>
          <AdminStatusPill tone={detail.status === "SUSPENDED" ? "danger" : "ok"}>
            {detail.status === "SUSPENDED" ? "Đang bị khóa" : "Đang hoạt động"}
          </AdminStatusPill>
          {isSelf && <AdminStatusPill tone="accent">Tài khoản của bạn</AdminStatusPill>}
        </div>
        <dl className="admin-kv">
          <dt>Level</dt>
          <dd>Lv {detail.level} ({detail.levelTitle})</dd>
          <dt>Tổng XP</dt>
          <dd>{adminFormat.number(detail.totalXp)}</dd>
          <dt>Xu tập trung</dt>
          <dd>{adminFormat.number(detail.focusCoins)}</dd>
          <dt>Chuỗi học</dt>
          <dd>{detail.currentStreak} ngày (cao nhất {detail.longestStreak})</dd>
          <dt>Tổng thời gian</dt>
          <dd>{adminFormat.hours(detail.totalMinutes)} ({detail.completedSessions} phiên)</dd>
          <dt>Ngày tham gia</dt>
          <dd>{adminFormat.dateTime(detail.createdAt)}</dd>
        </dl>
        {detail.status === "SUSPENDED" && detail.suspensionReason && (
          <p className="admin-inline-error">
            Lý do khóa: {detail.suspensionReason}
            {detail.suspendedUntil ? ` (đến ${adminFormat.dateTime(detail.suspendedUntil)})` : " (vĩnh viễn)"}
          </p>
        )}
      </section>

      {/* Role & Status */}
      <section className="admin-inspector-section">
        <h3 className="admin-section-title">Quyền và trạng thái tài khoản</h3>
        <AdminReasonAction
          triggerLabel={detail.role === "ADMIN" ? "Hạ xuống User" : "Nâng lên Admin"}
          confirmLabel={detail.role === "ADMIN" ? "Xác nhận hạ quyền" : "Xác nhận nâng quyền"}
          prompt="Thay đổi vai trò sẽ thu hồi phiên đăng nhập hiện tại của người dùng này."
          variant="neutral"
          disabled={isSelf && detail.role === "ADMIN"}
          pending={pending}
          onConfirm={(reason) => onChangeRole(detail.role === "ADMIN" ? "USER" : "ADMIN", reason)}
        />

        {detail.status === "ACTIVE" ? (
          <>
            <div className="admin-field">
              <label htmlFor="suspend-dur">Thời hạn khóa</label>
              <select
                id="suspend-dur"
                className="admin-select"
                style={{ width: "100%" }}
                value={suspendDuration}
                onChange={(e) => setSuspendDuration(e.target.value)}
              >
                <option value="24h">Tạm khóa 24 giờ</option>
                <option value="7d">Tạm khóa 7 ngày</option>
                <option value="30d">Tạm khóa 30 ngày</option>
                <option value="perm">Khóa vĩnh viễn</option>
              </select>
            </div>
            <AdminReasonAction
              triggerLabel="Khóa tài khoản"
              confirmLabel="Xác nhận khóa"
              prompt="Người dùng sẽ bị đăng xuất khỏi REST, phòng học và bàn chơi ngay lập tức."
              variant="danger"
              disabled={isSelf}
              pending={pending}
              onConfirm={(reason) => onChangeStatus("SUSPENDED", computeSuspendedUntil(), reason)}
            />
          </>
        ) : (
          <AdminReasonAction
            triggerLabel="Mở khóa tài khoản"
            confirmLabel="Xác nhận mở khóa"
            prompt="Khôi phục quyền đăng nhập cho tài khoản này."
            variant="neutral"
            pending={pending}
            onConfirm={(reason) => onChangeStatus("ACTIVE", null, reason)}
          />
        )}
      </section>

      {/* Profile moderation */}
      <section className="admin-inspector-section">
        <h3 className="admin-section-title">Kiểm duyệt hồ sơ</h3>
        <div className="admin-field">
          <label htmlFor="admin-u-name">Tên hiển thị</label>
          <input id="admin-u-name" className="admin-input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={50} />
        </div>
        <div className="admin-field">
          <label htmlFor="admin-u-bio">Tiểu sử</label>
          <textarea id="admin-u-bio" className="admin-textarea" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={200} />
        </div>
        <div className="admin-field">
          <label htmlFor="admin-u-profreason">Lý do sửa (tối thiểu 5 ký tự)</label>
          <input id="admin-u-profreason" className="admin-input" value={profileReason} onChange={(e) => setProfileReason(e.target.value)} placeholder="VD: Tên vi phạm quy định cộng đồng" />
        </div>
        <button
          type="button"
          className="admin-btn admin-btn--primary"
          disabled={pending || profileReason.trim().length < 5}
          onClick={() => {
            onSaveProfile(displayName, bio, profileReason.trim());
            setProfileReason("");
          }}
        >
          Lưu hồ sơ
        </button>
      </section>

      {/* Gamification adjust */}
      <section className="admin-inspector-section">
        <h3 className="admin-section-title">Điều chỉnh Xu và XP</h3>
        <div className="admin-grid-2">
          <div className="admin-field">
            <label htmlFor="adj-coins">Cộng / trừ Xu</label>
            <input id="adj-coins" type="number" className="admin-input admin-num" value={deltaCoins} onChange={(e) => setDeltaCoins(e.target.value)} />
          </div>
          <div className="admin-field">
            <label htmlFor="adj-xp">Cộng / trừ XP</label>
            <input id="adj-xp" type="number" className="admin-input admin-num" value={deltaXp} onChange={(e) => setDeltaXp(e.target.value)} />
          </div>
        </div>
        <div className="admin-field">
          <label htmlFor="adj-reason">Lý do điều chỉnh</label>
          <input id="adj-reason" className="admin-input" value={adjustReason} onChange={(e) => setAdjustReason(e.target.value)} placeholder="VD: Đền bù sự cố hoặc thu hồi gian lận" />
        </div>
        <button
          type="button"
          className="admin-btn admin-btn--primary"
          disabled={
            pending ||
            adjustReason.trim().length < 5 ||
            (Number(deltaCoins) === 0 && Number(deltaXp) === 0)
          }
          onClick={() => {
            onAdjustGamification(Number(deltaCoins) || 0, Number(deltaXp) || 0, adjustReason.trim());
            setDeltaCoins("0");
            setDeltaXp("0");
            setAdjustReason("");
          }}
        >
          Áp dụng điều chỉnh
        </button>
      </section>

      {/* Grant/Revoke items & badges */}
      <section className="admin-inspector-section">
        <h3 className="admin-section-title">Cấp hoặc thu hồi vật phẩm và huy hiệu</h3>
        <div className="admin-field">
          <label htmlFor="grant-reason">Lý do ghi nhật ký</label>
          <input id="grant-reason" className="admin-input" value={grantReason} onChange={(e) => setGrantReason(e.target.value)} />
        </div>
        <div className="admin-row">
          <select className="admin-select" style={{ flex: 1 }} value={selectedItemId} onChange={(e) => setSelectedItemId(e.target.value)}>
            <option value="">Chọn vật phẩm...</option>
            {shopItems.map((it) => (
              <option key={it.id} value={it.id}>{it.name} ({it.category})</option>
            ))}
          </select>
          <button
            type="button"
            className="admin-btn admin-btn--sm admin-btn--primary"
            disabled={!selectedItemId || grantReason.trim().length < 5}
            onClick={() => onGrantItem(selectedItemId, grantReason.trim())}
          >
            Cấp
          </button>
        </div>
        {detail.characterItems?.length > 0 && (
          <div className="admin-chip-list">
            {detail.characterItems.map((it: { id: string; name: string }) => (
              <button
                key={it.id}
                type="button"
                className="admin-btn admin-btn--sm"
                title="Bấm để thu hồi vật phẩm"
                onClick={() => onRevokeItem(it.id, grantReason.trim().length >= 5 ? grantReason.trim() : "Thu hồi vật phẩm bởi quản trị viên")}
              >
                {it.name} ×
              </button>
            ))}
          </div>
        )}

        <div className="admin-row" style={{ marginTop: 6 }}>
          <select className="admin-select" style={{ flex: 1 }} value={selectedBadgeId} onChange={(e) => setSelectedBadgeId(e.target.value)}>
            <option value="">Chọn huy hiệu...</option>
            {badges.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
          <button
            type="button"
            className="admin-btn admin-btn--sm admin-btn--primary"
            disabled={!selectedBadgeId || grantReason.trim().length < 5}
            onClick={() => onGrantBadge(selectedBadgeId, grantReason.trim())}
          >
            Cấp
          </button>
        </div>
        {detail.badges?.length > 0 && (
          <div className="admin-chip-list">
            {detail.badges.map((b: { id: string; name: string }) => (
              <button
                key={b.id}
                type="button"
                className="admin-btn admin-btn--sm"
                title="Bấm để thu hồi huy hiệu"
                onClick={() => onRevokeBadge(b.id, grantReason.trim().length >= 5 ? grantReason.trim() : "Thu hồi huy hiệu bởi quản trị viên")}
              >
                {b.name} ×
              </button>
            ))}
          </div>
        )}
      </section>

      {detail.ownedRooms?.length > 0 && (
        <section className="admin-inspector-section">
          <h3 className="admin-section-title">Phòng riêng sở hữu ({detail.ownedRooms.length})</h3>
          {detail.ownedRooms.map((r: { id: string; name: string; inviteCode: string | null; active: boolean }) => (
            <div key={r.id} className="admin-list-card">
              <div>
                <strong>{r.name}</strong>
                {r.inviteCode && <span className="admin-cell-sub">Mã mời: {r.inviteCode}</span>}
              </div>
              <AdminStatusPill tone={r.active ? "ok" : "neutral"}>{r.active ? "Đang mở" : "Đã đóng"}</AdminStatusPill>
            </div>
          ))}
        </section>
      )}
    </>
  );
}
