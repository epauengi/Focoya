import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { adminApi, type AdminGameCatalogItem, type AdminLiveGameRoom } from "./adminApi";
import { adminFormat, adminKeys } from "./adminQueries";
import { useAdminContext } from "./AdminLayout";
import { AdminInspector } from "./components/AdminInspector";
import { AdminReasonAction } from "./components/AdminReasonAction";
import { AdminEmptyState, AdminStatusPill } from "./components/AdminControls";

export function AdminGamesPage() {
  const { notify } = useAdminContext();
  const qc = useQueryClient();
  const [tab, setTab] = useState<"live" | "catalog">("live");
  const [selectedRoom, setSelectedRoom] = useState<AdminLiveGameRoom | null>(null);
  const [selectedGame, setSelectedGame] = useState<AdminGameCatalogItem | null>(null);

  const liveQuery = useQuery({
    queryKey: adminKeys.liveGames(),
    queryFn: ({ signal }) => adminApi.listLiveGames(signal),
    refetchInterval: 10_000,
    enabled: tab === "live",
  });

  const catalogQuery = useQuery({
    queryKey: adminKeys.gameCatalog(),
    queryFn: ({ signal }) => adminApi.listGameCatalog(signal),
    enabled: tab === "catalog",
  });

  const closeRoomMutation = useMutation({
    mutationFn: ({ gameKey, roomId, reason }: { gameKey: string; roomId: string; reason: string }) =>
      adminApi.closeLiveGame(gameKey, roomId, reason),
    onSuccess: () => {
      notify("Đã đóng bàn chơi trực tiếp");
      setSelectedRoom(null);
      void qc.invalidateQueries({ queryKey: adminKeys.liveGames() });
      void qc.invalidateQueries({ queryKey: ["admin", "overview"] });
      void qc.invalidateQueries({ queryKey: ["admin", "audit"] });
    },
    onError: (e: Error) => notify(e.message, "error"),
  });

  const maintenanceMutation = useMutation({
    mutationFn: ({ gameKey, disabled, reason }: { gameKey: string; disabled: boolean; reason: string }) =>
      adminApi.setGameMaintenance(gameKey, disabled, reason),
    onSuccess: (_, vars) => {
      notify(vars.disabled ? "Đã bật chế độ bảo trì trò chơi" : "Đã mở lại trò chơi");
      setSelectedGame(null);
      void qc.invalidateQueries({ queryKey: adminKeys.gameCatalog() });
      void qc.invalidateQueries({ queryKey: ["admin", "audit"] });
    },
    onError: (e: Error) => notify(e.message, "error"),
  });

  const inspectorOpen =
    (tab === "live" && selectedRoom !== null) || (tab === "catalog" && selectedGame !== null);

  return (
    <>
      <header className="admin-page-head">
        <div>
          <h1 className="admin-page-title">Giải trí trực tiếp và bảo trì</h1>
          <p className="admin-page-desc">
            Giám sát các bàn chơi Mini-games đang mở trong bộ nhớ RAM, buộc đóng bàn kẹt và bật/tắt bảo trì từng trò chơi.
          </p>
        </div>
        <div className="admin-head-actions">
          <div className="admin-tabs" role="tablist">
            <button type="button" role="tab" className="admin-tab" aria-selected={tab === "live"} onClick={() => setTab("live")}>
              Bàn đang chạy
            </button>
            <button type="button" role="tab" className="admin-tab" aria-selected={tab === "catalog"} onClick={() => setTab("catalog")}>
              Danh mục và bảo trì
            </button>
          </div>
          <button
            type="button"
            className="admin-btn"
            onClick={() => {
              if (tab === "live") void liveQuery.refetch();
              else void catalogQuery.refetch();
            }}
          >
            <RefreshCw size={15} aria-hidden="true" />
            <span>Làm mới</span>
          </button>
        </div>
      </header>

      <div className={`admin-split${inspectorOpen ? " admin-split--open" : ""}`}>
        {tab === "live" ? (
          <section className="admin-panel">
            <div className="admin-table-wrap">
              {liveQuery.isLoading ? (
                <AdminEmptyState title="Đang kiểm tra bàn chơi trực tiếp..." />
              ) : (liveQuery.data?.length ?? 0) === 0 ? (
                <AdminEmptyState title="Hiện không có bàn chơi nào đang mở" description="Các bàn mới tạo sẽ tự động xuất hiện ở đây." />
              ) : (
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Bàn chơi</th>
                      <th>Trò chơi</th>
                      <th>Trạng thái</th>
                      <th className="is-right">Người chơi</th>
                      <th className="is-right">Tạo lúc</th>
                    </tr>
                  </thead>
                  <tbody>
                    {liveQuery.data?.map((r) => (
                      <tr key={r.id} data-selected={selectedRoom?.id === r.id} onClick={() => setSelectedRoom(r)}>
                        <td>
                          <span className="admin-cell-primary">{r.name}</span>
                          <span className="admin-cell-sub">
                            Chủ: {r.hostDisplayName} ({r.visibility === "PRIVATE" ? `Mã ${r.inviteCode}` : "Công khai"})
                          </span>
                        </td>
                        <td>{r.gameName}</td>
                        <td>
                          <AdminStatusPill tone={r.status === "PLAYING" ? "ok" : r.status === "WAITING" ? "accent" : "neutral"}>
                            {r.status}
                          </AdminStatusPill>
                        </td>
                        <td className="is-right">
                          {r.seatedCount}/{r.maxPlayers}
                          {r.botCount > 0 ? ` (${r.botCount} bot)` : ""}
                        </td>
                        <td className="is-right">{adminFormat.dateTime(r.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        ) : (
          <section className="admin-panel">
            <div className="admin-table-wrap">
              {catalogQuery.isLoading ? (
                <AdminEmptyState title="Đang tải danh mục trò chơi..." />
              ) : (
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Trò chơi</th>
                      <th>Thể loại</th>
                      <th className="is-right">Số bàn mở</th>
                      <th>Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {catalogQuery.data?.map((g) => (
                      <tr key={g.gameKey} data-selected={selectedGame?.gameKey === g.gameKey} onClick={() => setSelectedGame(g)}>
                        <td>
                          <span className="admin-cell-primary">{g.name}</span>
                          <span className="admin-cell-sub">{g.gameKey}</span>
                        </td>
                        <td>{g.category}</td>
                        <td className="is-right">{g.liveRoomCount}</td>
                        <td>
                          <AdminStatusPill tone={g.disabled ? "danger" : "ok"}>
                            {g.disabled ? "Đang bảo trì" : "Hoạt động"}
                          </AdminStatusPill>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        )}

        {tab === "live" && selectedRoom && (
          <AdminInspector
            title={selectedRoom.name}
            subtitle={selectedRoom.gameName}
            onClose={() => setSelectedRoom(null)}
          >
            <dl className="admin-kv">
              <dt>Chủ bàn</dt>
              <dd>{selectedRoom.hostDisplayName}</dd>
              <dt>Chế độ</dt>
              <dd>{selectedRoom.visibility}</dd>
              <dt>Mã mời</dt>
              <dd>{selectedRoom.inviteCode ?? "—"}</dd>
              <dt>Trạng thái</dt>
              <dd>{selectedRoom.status}</dd>
              <dt>Đã ngồi</dt>
              <dd>{selectedRoom.seatedCount} / {selectedRoom.maxPlayers} (Bot: {selectedRoom.botCount})</dd>
              <dt>Khán giả</dt>
              <dd>{selectedRoom.spectatorCount}</dd>
            </dl>
            <section className="admin-inspector-section">
              <AdminReasonAction
                triggerLabel="Đóng bàn chơi ngay"
                confirmLabel="Xác nhận đóng bàn"
                prompt="Tất cả người chơi và khán giả sẽ nhận thông báo bàn đã bị quản trị viên đóng."
                variant="danger"
                pending={closeRoomMutation.isPending}
                onConfirm={(reason) =>
                  closeRoomMutation.mutate({ gameKey: selectedRoom.gameKey, roomId: selectedRoom.id, reason })
                }
              />
            </section>
          </AdminInspector>
        )}

        {tab === "catalog" && selectedGame && (
          <AdminInspector
            title={selectedGame.name}
            subtitle={selectedGame.gameKey}
            onClose={() => setSelectedGame(null)}
          >
            <dl className="admin-kv">
              <dt>Thể loại</dt>
              <dd>{selectedGame.category}</dd>
              <dt>Số người</dt>
              <dd>{selectedGame.minPlayers} - {selectedGame.maxPlayers}</dd>
              <dt>Bàn đang mở</dt>
              <dd>{selectedGame.liveRoomCount}</dd>
              <dt>Trạng thái</dt>
              <dd>{selectedGame.disabled ? "Đang bảo trì" : "Hoạt động bình thường"}</dd>
            </dl>
            {selectedGame.maintenanceReason && (
              <p className="admin-inline-error">Lý do bảo trì: {selectedGame.maintenanceReason}</p>
            )}
            <section className="admin-inspector-section">
              {selectedGame.disabled ? (
                <button
                  type="button"
                  className="admin-btn admin-btn--primary"
                  disabled={maintenanceMutation.isPending}
                  onClick={() =>
                    maintenanceMutation.mutate({
                      gameKey: selectedGame.gameKey,
                      disabled: false,
                      reason: "Hoàn tất bảo trì, mở lại trò chơi",
                    })
                  }
                >
                  Mở lại trò chơi
                </button>
              ) : (
                <AdminReasonAction
                  triggerLabel="Bật chế độ bảo trì"
                  confirmLabel="Xác nhận bảo trì"
                  prompt="Người dùng sẽ không thể tạo bàn chơi mới cho trò chơi này cho tới khi bạn mở lại."
                  variant="danger"
                  pending={maintenanceMutation.isPending}
                  onConfirm={(reason) =>
                    maintenanceMutation.mutate({ gameKey: selectedGame.gameKey, disabled: true, reason })
                  }
                />
              )}
            </section>
          </AdminInspector>
        )}
      </div>
    </>
  );
}
