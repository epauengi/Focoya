import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, RefreshCw, Search, Trash2, UserX } from "lucide-react";
import { adminApi, type AdminRoomItem } from "./adminApi";
import { adminFormat, adminKeys } from "./adminQueries";
import { useAdminContext } from "./AdminLayout";
import { AdminInspector } from "./components/AdminInspector";
import { AdminReasonAction } from "./components/AdminReasonAction";
import { AdminEmptyState, AdminPagination, AdminStatusPill } from "./components/AdminControls";

const SCENES = [
  { label: "Quán cà phê mưa", value: "/room-assets/rainy.jpg" },
  { label: "Vườn anh đào", value: "/room-assets/sakura-garden.jpg" },
  { label: "Trạm vũ trụ", value: "/room-assets/space-station.jpg" },
  { label: "Góc học ấm", value: "/room-assets/study-corner.jpg" },
  { label: "Hoàng hôn", value: "/room-assets/sunset.jpg" },
  { label: "Rừng thu", value: "/room-assets/autumn.png" },
  { label: "Đêm tĩnh lặng", value: "/room-assets/midnight.png" },
];

export function AdminRoomsPage() {
  const { notify } = useAdminContext();
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [visibility, setVisibility] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<AdminRoomItem | null>(null);
  const [creating, setCreating] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<"edit" | "live">("edit");

  const [newName, setNewName] = useState("");
  const [newTheme, setNewTheme] = useState("Café");
  const [newScene, setNewScene] = useState(SCENES[0].value);
  const [newSlots, setNewSlots] = useState("16");
  const [newDesc, setNewDesc] = useState("");

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQ(q.trim());
      setPage(0);
    }, 260);
    return () => clearTimeout(t);
  }, [q]);

  const params = { visibility, active: activeFilter, q: debouncedQ, page, size: 20 };
  const { data, isLoading } = useQuery({
    queryKey: adminKeys.rooms(params),
    queryFn: ({ signal }) => adminApi.listRooms(params, signal),
    refetchInterval: 20_000,
  });

  const liveQuery = useQuery({
    queryKey: adminKeys.roomLive(selected?.id ?? ""),
    queryFn: ({ signal }) => adminApi.getRoomLive(selected!.id, signal),
    enabled: selected !== null && inspectorTab === "live",
    refetchInterval: 8_000,
  });

  const refreshAll = () => {
    void qc.invalidateQueries({ queryKey: ["admin", "rooms"] });
    void qc.invalidateQueries({ queryKey: ["admin", "overview"] });
    void qc.invalidateQueries({ queryKey: ["admin", "audit"] });
    if (selected) void qc.invalidateQueries({ queryKey: adminKeys.roomLive(selected.id) });
  };

  const createMutation = useMutation({
    mutationFn: adminApi.createPublicRoom,
    onSuccess: (created) => {
      notify("Đã tạo phòng học công khai");
      setCreating(false);
      setNewName("");
      setNewDesc("");
      setSelected(created);
      refreshAll();
    },
    onError: (e: Error) => notify(e.message, "error"),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Parameters<typeof adminApi.updateRoom>[1] }) =>
      adminApi.updateRoom(id, payload),
    onSuccess: (updated) => {
      notify(updated.active ? "Đã cập nhật phòng học" : "Đã đóng phòng học");
      setSelected(updated);
      refreshAll();
    },
    onError: (e: Error) => notify(e.message, "error"),
  });

  const kickMutation = useMutation({
    mutationFn: ({ roomId, userId, reason }: { roomId: string; userId: string; reason: string }) =>
      adminApi.kickRoomUser(roomId, userId, reason),
    onSuccess: () => {
      notify("Đã đưa thành viên ra khỏi phòng");
      refreshAll();
    },
    onError: (e: Error) => notify(e.message, "error"),
  });

  const clearChatMutation = useMutation({
    mutationFn: ({ roomId, reason }: { roomId: string; reason: string }) =>
      adminApi.clearRoomChat(roomId, reason),
    onSuccess: (res) => {
      notify(`Đã dọn ${res.clearedCount} tin nhắn trong phòng`);
      refreshAll();
    },
    onError: (e: Error) => notify(e.message, "error"),
  });

  const showInspector = creating || selected !== null;

  return (
    <>
      <header className="admin-page-head">
        <div>
          <h1 className="admin-page-title">Phòng học và kiểm duyệt trực tiếp</h1>
          <p className="admin-page-desc">
            Tạo hoặc chỉnh sửa phòng công khai, giám sát phòng riêng, đưa thành viên vi phạm ra khỏi phòng và dọn chat trực tiếp.
          </p>
        </div>
        <div className="admin-head-actions">
          <button
            type="button"
            className="admin-btn admin-btn--primary"
            onClick={() => {
              setSelected(null);
              setCreating(true);
            }}
          >
            <Plus size={16} aria-hidden="true" />
            <span>Tạo phòng công khai</span>
          </button>
        </div>
      </header>

      <div className={`admin-split${showInspector ? " admin-split--open" : ""}`}>
        <section className="admin-panel">
          <div className="admin-toolbar">
            <div className="admin-search">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                className="admin-input"
                placeholder="Tìm tên phòng hoặc mã mời..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <select className="admin-select" value={visibility} onChange={(e) => { setVisibility(e.target.value); setPage(0); }}>
              <option value="">Mọi loại phòng</option>
              <option value="PUBLIC">Công khai</option>
              <option value="PRIVATE">Riêng tư</option>
            </select>
            <select className="admin-select" value={activeFilter} onChange={(e) => { setActiveFilter(e.target.value); setPage(0); }}>
              <option value="">Mọi trạng thái</option>
              <option value="true">Đang mở</option>
              <option value="false">Đã đóng</option>
            </select>
          </div>

          <div className="admin-table-wrap">
            {isLoading ? (
              <AdminEmptyState title="Đang tải danh sách phòng..." />
            ) : !data || data.items.length === 0 ? (
              <AdminEmptyState title="Không có phòng học phù hợp" />
            ) : (
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Phòng học</th>
                    <th>Loại</th>
                    <th>Chủ đề</th>
                    <th className="is-right">Trực tuyến</th>
                    <th>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((room) => (
                    <tr
                      key={room.id}
                      data-selected={!creating && selected?.id === room.id}
                      onClick={() => {
                        setCreating(false);
                        setSelected(room);
                        setInspectorTab("edit");
                      }}
                    >
                      <td>
                        <span className="admin-cell-primary">{room.name}</span>
                        <span className="admin-cell-sub">
                          {room.visibility === "PRIVATE"
                            ? `Chủ: ${room.ownerDisplayName ?? "—"} (Mã ${room.inviteCode ?? "—"})`
                            : "Phòng hệ thống Focoya"}
                        </span>
                      </td>
                      <td>
                        <AdminStatusPill tone={room.visibility === "PUBLIC" ? "accent" : "neutral"}>
                          {room.visibility === "PUBLIC" ? "Công khai" : "Riêng tư"}
                        </AdminStatusPill>
                      </td>
                      <td>{room.themeKey}</td>
                      <td className="is-right">
                        {room.onlineCount} / {room.maxSlots}
                      </td>
                      <td>
                        <AdminStatusPill tone={room.active ? "ok" : "danger"}>
                          {room.active ? "Đang mở" : "Đã đóng"}
                        </AdminStatusPill>
                      </td>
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

        {creating && (
          <AdminInspector
            title="Tạo phòng công khai mới"
            subtitle="Phòng sẽ hiển thị ngay tại trang Khám phá"
            onClose={() => setCreating(false)}
          >
            <div className="admin-field">
              <label htmlFor="new-room-name">Tên phòng</label>
              <input id="new-room-name" className="admin-input" value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={100} placeholder="VD: Thư viện đêm thi" />
            </div>
            <div className="admin-grid-2">
              <div className="admin-field">
                <label htmlFor="new-room-theme">Chủ đề</label>
                <input id="new-room-theme" className="admin-input" value={newTheme} onChange={(e) => setNewTheme(e.target.value)} maxLength={50} />
              </div>
              <div className="admin-field">
                <label htmlFor="new-room-slots">Số chỗ tối đa</label>
                <input id="new-room-slots" type="number" min={2} max={200} className="admin-input admin-num" value={newSlots} onChange={(e) => setNewSlots(e.target.value)} />
              </div>
            </div>
            <div className="admin-field">
              <label htmlFor="new-room-scene">Ảnh nền không gian</label>
              <select id="new-room-scene" className="admin-select" style={{ width: "100%" }} value={newScene} onChange={(e) => setNewScene(e.target.value)}>
                {SCENES.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </div>
            <div className="admin-field">
              <label htmlFor="new-room-desc">Mô tả</label>
              <textarea id="new-room-desc" className="admin-textarea" value={newDesc} onChange={(e) => setNewDesc(e.target.value)} />
            </div>
            <button
              type="button"
              className="admin-btn admin-btn--primary"
              disabled={createMutation.isPending || newName.trim().length < 2}
              onClick={() =>
                createMutation.mutate({
                  name: newName.trim(),
                  description: newDesc.trim() || undefined,
                  themeKey: newTheme.trim() || "Study",
                  sceneKey: newScene,
                  maxSlots: Math.max(2, Math.min(200, Number(newSlots) || 16)),
                })
              }
            >
              {createMutation.isPending ? "Đang tạo..." : "Tạo phòng học"}
            </button>
          </AdminInspector>
        )}

        {!creating && selected && (
          <AdminInspector
            title={selected.name}
            subtitle={selected.visibility === "PUBLIC" ? "Phòng công khai" : `Phòng riêng (Mã ${selected.inviteCode ?? "—"})`}
            onClose={() => setSelected(null)}
          >
            <div className="admin-tabs" role="tablist">
              <button type="button" role="tab" className="admin-tab" aria-selected={inspectorTab === "edit"} onClick={() => setInspectorTab("edit")}>
                Thông tin phòng
              </button>
              <button type="button" role="tab" className="admin-tab" aria-selected={inspectorTab === "live"} onClick={() => setInspectorTab("live")}>
                Trực tiếp ({selected.onlineCount})
              </button>
            </div>

            {inspectorTab === "edit" ? (
              <RoomEditForm
                room={selected}
                pending={updateMutation.isPending}
                onUpdate={(payload) => updateMutation.mutate({ id: selected.id, payload })}
              />
            ) : (
              <section className="admin-inspector-section">
                <div className="admin-row" style={{ justifyContent: "space-between" }}>
                  <h3 className="admin-section-title">Thành viên đang có mặt</h3>
                  <button type="button" className="admin-btn admin-btn--sm" onClick={() => { void liveQuery.refetch(); }}>
                    <RefreshCw size={13} aria-hidden="true" />
                    <span>Tải lại</span>
                  </button>
                </div>
                {liveQuery.isLoading ? (
                  <p className="admin-inline-note">Đang tải dữ liệu trực tiếp...</p>
                ) : (liveQuery.data?.onlineMembers.length ?? 0) === 0 ? (
                  <p className="admin-inline-note">Hiện chưa có ai trong phòng này.</p>
                ) : (
                  liveQuery.data?.onlineMembers.map((m) => (
                    <div key={m.userId} className="admin-list-card">
                      <div>
                        <strong>{m.displayName}</strong>
                        <span className="admin-cell-sub">Trạng thái: {m.status}</span>
                      </div>
                      <button
                        type="button"
                        className="admin-btn admin-btn--sm admin-btn--danger"
                        disabled={kickMutation.isPending}
                        onClick={() =>
                          kickMutation.mutate({
                            roomId: selected.id,
                            userId: m.userId,
                            reason: "Đưa ra khỏi phòng từ trang kiểm duyệt trực tiếp",
                          })
                        }
                      >
                        <UserX size={13} aria-hidden="true" />
                        <span>Đưa ra</span>
                      </button>
                    </div>
                  ))
                )}

                <div className="admin-row" style={{ justifyContent: "space-between", marginTop: 10 }}>
                  <h3 className="admin-section-title">
                    Tin nhắn gần nhất ({liveQuery.data?.recentMessages.length ?? 0})
                  </h3>
                  {(liveQuery.data?.recentMessages.length ?? 0) > 0 && (
                    <button
                      type="button"
                      className="admin-btn admin-btn--sm admin-btn--danger"
                      disabled={clearChatMutation.isPending}
                      onClick={() =>
                        clearChatMutation.mutate({
                          roomId: selected.id,
                          reason: "Dọn dẹp nội dung chat vi phạm",
                        })
                      }
                    >
                      <Trash2 size={13} aria-hidden="true" />
                      <span>Dọn chat</span>
                    </button>
                  )}
                </div>
                {(liveQuery.data?.recentMessages.length ?? 0) === 0 ? (
                  <p className="admin-inline-note">Bộ đệm chat RAM đang trống.</p>
                ) : (
                  <div className="admin-chat-log">
                    {liveQuery.data?.recentMessages.map((msg) => (
                      <div key={msg.id} className="admin-chat-msg">
                        <strong>{msg.senderDisplayName}</strong>{" "}
                        <span className="admin-inline-note">({adminFormat.dateTime(msg.sentAt)})</span>
                        <div>{msg.content}</div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </AdminInspector>
        )}
      </div>
    </>
  );
}

function RoomEditForm({
  room,
  pending,
  onUpdate,
}: {
  room: AdminRoomItem;
  pending: boolean;
  onUpdate: (payload: Parameters<typeof adminApi.updateRoom>[1]) => void;
}) {
  const [name, setName] = useState(room.name);
  const [themeKey, setThemeKey] = useState(room.themeKey);
  const [sceneKey, setSceneKey] = useState(room.sceneKey ?? SCENES[0].value);
  const [maxSlots, setMaxSlots] = useState(String(room.maxSlots));
  const [description, setDescription] = useState(room.description ?? "");

  useEffect(() => {
    setName(room.name);
    setThemeKey(room.themeKey);
    setSceneKey(room.sceneKey ?? SCENES[0].value);
    setMaxSlots(String(room.maxSlots));
    setDescription(room.description ?? "");
  }, [room.id, room.name, room.themeKey, room.sceneKey, room.maxSlots, room.description]);

  return (
    <section className="admin-inspector-section">
      <div className="admin-field">
        <label htmlFor="ed-room-name">Tên phòng</label>
        <input id="ed-room-name" className="admin-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
      </div>
      <div className="admin-grid-2">
        <div className="admin-field">
          <label htmlFor="ed-room-theme">Chủ đề</label>
          <input id="ed-room-theme" className="admin-input" value={themeKey} onChange={(e) => setThemeKey(e.target.value)} />
        </div>
        <div className="admin-field">
          <label htmlFor="ed-room-slots">Số chỗ tối đa</label>
          <input id="ed-room-slots" type="number" min={2} max={200} className="admin-input admin-num" value={maxSlots} onChange={(e) => setMaxSlots(e.target.value)} />
        </div>
      </div>
      <div className="admin-field">
        <label htmlFor="ed-room-scene">Ảnh nền</label>
        <select id="ed-room-scene" className="admin-select" style={{ width: "100%" }} value={sceneKey} onChange={(e) => setSceneKey(e.target.value)}>
          {SCENES.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
      </div>
      <div className="admin-field">
        <label htmlFor="ed-room-desc">Mô tả</label>
        <textarea id="ed-room-desc" className="admin-textarea" value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      <button
        type="button"
        className="admin-btn admin-btn--primary"
        disabled={pending || name.trim().length < 2}
        onClick={() =>
          onUpdate({
            name: name.trim(),
            themeKey: themeKey.trim(),
            sceneKey,
            maxSlots: Math.max(2, Math.min(200, Number(maxSlots) || room.maxSlots)),
            description: description.trim(),
          })
        }
      >
        Lưu thay đổi
      </button>

      <div style={{ marginTop: 10 }}>
        {room.active ? (
          <AdminReasonAction
            triggerLabel="Đóng phòng học"
            confirmLabel="Xác nhận đóng phòng"
            prompt="Phòng sẽ ngừng nhận thành viên và đẩy những người đang có mặt ra ngoài. Lịch sử phiên học vẫn được giữ lại."
            variant="danger"
            pending={pending}
            onConfirm={(reason) => onUpdate({ active: false, reason })}
          />
        ) : (
          <button
            type="button"
            className="admin-btn"
            disabled={pending}
            onClick={() => onUpdate({ active: true, reason: "Mở lại phòng học" })}
          >
            Mở lại phòng học
          </button>
        )}
      </div>
    </section>
  );
}
