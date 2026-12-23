import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { adminApi, type AdminMediaPreset } from "./adminApi";
import { adminKeys } from "./adminQueries";
import { useAdminContext } from "./AdminLayout";
import { AdminInspector } from "./components/AdminInspector";
import { AdminEmptyState, AdminStatusPill } from "./components/AdminControls";

export function AdminMediaPage() {
  const { notify } = useAdminContext();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<AdminMediaPreset | null>(null);
  const [creating, setCreating] = useState(false);

  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Lofi");
  const [sortOrder, setSortOrder] = useState("10");

  const { data, isLoading } = useQuery({
    queryKey: adminKeys.media(),
    queryFn: ({ signal }) => adminApi.listMediaPresets(signal),
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: adminKeys.media() });
    void qc.invalidateQueries({ queryKey: ["admin", "audit"] });
  };

  const createMutation = useMutation({
    mutationFn: adminApi.createMediaPreset,
    onSuccess: (created) => {
      notify("Đã thêm playlist vào kho nhạc");
      setCreating(false);
      setUrl("");
      setTitle("");
      setSelected(created);
      refresh();
    },
    onError: (e: Error) => notify(e.message, "error"),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Parameters<typeof adminApi.updateMediaPreset>[1] }) =>
      adminApi.updateMediaPreset(id, payload),
    onSuccess: (updated) => {
      notify("Đã cập nhật playlist");
      setSelected(updated);
      refresh();
    },
    onError: (e: Error) => notify(e.message, "error"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminApi.deleteMediaPreset(id),
    onSuccess: () => {
      notify("Đã xóa playlist khỏi kho nhạc");
      setSelected(null);
      refresh();
    },
    onError: (e: Error) => notify(e.message, "error"),
  });

  const showInspector = creating || selected !== null;

  return (
    <>
      <header className="admin-page-head">
        <div>
          <h1 className="admin-page-title">Kho nhạc học tập</h1>
          <p className="admin-page-desc">
            Quản lý danh sách phát gợi ý trong phòng học. Hệ thống tự kiểm tra liên kết YouTube, Spotify và SoundCloud qua oEmbed.
          </p>
        </div>
        <button type="button" className="admin-btn admin-btn--primary" onClick={() => { setSelected(null); setCreating(true); }}>
          <Plus size={16} aria-hidden="true" />
          <span>Thêm playlist</span>
        </button>
      </header>

      <div className={`admin-split${showInspector ? " admin-split--open" : ""}`}>
        <section className="admin-panel">
          <div className="admin-table-wrap">
            {isLoading ? (
              <AdminEmptyState title="Đang tải kho nhạc..." />
            ) : (data?.length ?? 0) === 0 ? (
              <AdminEmptyState title="Chưa có playlist nào" />
            ) : (
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Tiêu đề</th>
                    <th>Nguồn</th>
                    <th>Danh mục</th>
                    <th className="is-right">Thứ tự</th>
                    <th>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {data?.map((p) => (
                    <tr key={p.id} data-selected={!creating && selected?.id === p.id} onClick={() => { setCreating(false); setSelected(p); }}>
                      <td>
                        <span className="admin-cell-primary">{p.title}</span>
                        <span className="admin-cell-sub">{p.authorName ?? p.canonicalUrl}</span>
                      </td>
                      <td><AdminStatusPill tone="accent">{p.provider}</AdminStatusPill></td>
                      <td>{p.category ?? "—"}</td>
                      <td className="is-right">{p.sortOrder}</td>
                      <td>
                        <AdminStatusPill tone={p.active ? "ok" : "neutral"}>
                          {p.active ? "Đang hiện" : "Đã ẩn"}
                        </AdminStatusPill>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {creating && (
          <AdminInspector title="Thêm playlist mới" subtitle="Dán liên kết YouTube, Spotify hoặc SoundCloud" onClose={() => setCreating(false)}>
            <div className="admin-field">
              <label htmlFor="mp-url">Đường dẫn gốc</label>
              <input id="mp-url" className="admin-input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=..." />
            </div>
            <div className="admin-field">
              <label htmlFor="mp-title">Tiêu đề (để trống để tự lấy từ oEmbed)</label>
              <input id="mp-title" className="admin-input" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="admin-grid-2">
              <div className="admin-field">
                <label htmlFor="mp-cat">Danh mục</label>
                <input id="mp-cat" className="admin-input" value={category} onChange={(e) => setCategory(e.target.value)} />
              </div>
              <div className="admin-field">
                <label htmlFor="mp-order">Thứ tự</label>
                <input id="mp-order" type="number" className="admin-input admin-num" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
              </div>
            </div>
            <button
              type="button"
              className="admin-btn admin-btn--primary"
              disabled={createMutation.isPending || !url.trim()}
              onClick={() =>
                createMutation.mutate({
                  url: url.trim(),
                  title: title.trim() || undefined,
                  category: category.trim() || "Tập trung",
                  sortOrder: Number(sortOrder) || 10,
                })
              }
            >
              {createMutation.isPending ? "Đang kiểm tra link..." : "Thêm playlist"}
            </button>
          </AdminInspector>
        )}

        {!creating && selected && (
          <AdminInspector title={selected.title} subtitle={selected.provider} onClose={() => setSelected(null)}>
            <MediaEditForm
              preset={selected}
              pending={updateMutation.isPending || deleteMutation.isPending}
              onSave={(payload) => updateMutation.mutate({ id: selected.id, payload })}
              onDelete={() => deleteMutation.mutate(selected.id)}
            />
          </AdminInspector>
        )}
      </div>
    </>
  );
}

function MediaEditForm({
  preset,
  pending,
  onSave,
  onDelete,
}: {
  preset: AdminMediaPreset;
  pending: boolean;
  onSave: (payload: Parameters<typeof adminApi.updateMediaPreset>[1]) => void;
  onDelete: () => void;
}) {
  const [title, setTitle] = useState(preset.title);
  const [category, setCategory] = useState(preset.category ?? "");
  const [sortOrder, setSortOrder] = useState(String(preset.sortOrder));
  const [active, setActive] = useState(preset.active);

  useEffect(() => {
    setTitle(preset.title);
    setCategory(preset.category ?? "");
    setSortOrder(String(preset.sortOrder));
    setActive(preset.active);
  }, [preset]);

  return (
    <section className="admin-inspector-section">
      <div className="admin-field">
        <label htmlFor="ed-mp-title">Tiêu đề</label>
        <input id="ed-mp-title" className="admin-input" value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="admin-grid-2">
        <div className="admin-field">
          <label htmlFor="ed-mp-cat">Danh mục</label>
          <input id="ed-mp-cat" className="admin-input" value={category} onChange={(e) => setCategory(e.target.value)} />
        </div>
        <div className="admin-field">
          <label htmlFor="ed-mp-order">Thứ tự</label>
          <input id="ed-mp-order" type="number" className="admin-input admin-num" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
        </div>
      </div>
      <label className="admin-switch">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
        Hiển thị trong trình phát nhạc phòng học
      </label>
      <a href={preset.canonicalUrl} target="_blank" rel="noreferrer" className="admin-inline-note" style={{ color: "#1d4ed8", textDecoration: "underline" }}>
        Mở liên kết gốc trên {preset.provider}
      </a>
      <div className="admin-row">
        <button
          type="button"
          className="admin-btn admin-btn--primary"
          disabled={pending}
          onClick={() => onSave({ title: title.trim(), category: category.trim(), sortOrder: Number(sortOrder) || 0, active })}
        >
          Lưu thay đổi
        </button>
        <button type="button" className="admin-btn admin-btn--danger" disabled={pending} onClick={onDelete}>
          <Trash2 size={14} aria-hidden="true" />
          <span>Xóa playlist</span>
        </button>
      </div>
    </section>
  );
}
