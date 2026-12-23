import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { adminApi, type AdminCharacterItem, type ItemRarity } from "./adminApi";
import { adminFormat, adminKeys } from "./adminQueries";
import { useAdminContext } from "./AdminLayout";
import { AdminInspector } from "./components/AdminInspector";
import { AdminEmptyState, AdminStatusPill } from "./components/AdminControls";

const CATEGORY_LABEL: Record<string, string> = {
  SKIN: "Nhân vật mẫu",
  BODY_TONE: "Tông da",
  HEADGEAR: "Mũ và tóc",
  OUTFIT: "Trang phục",
  ACCESSORY: "Phụ kiện",
  AURA: "Hào quang",
  AVATAR_FRAME: "Khung ảnh",
};

const RARITY_LABEL: Record<ItemRarity, string> = {
  COMMON: "Phổ thông",
  RARE: "Hiếm",
  LEGENDARY: "Huyền thoại",
};

export function AdminShopPage() {
  const { notify } = useAdminContext();
  const qc = useQueryClient();
  const [category, setCategory] = useState("");
  const [rarity, setRarity] = useState("");
  const [available, setAvailable] = useState("");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<AdminCharacterItem | null>(null);

  const params = { category, rarity, available, q: q.trim() };
  const { data, isLoading } = useQuery({
    queryKey: adminKeys.shop(params),
    queryFn: ({ signal }) => adminApi.listShopItems(params, signal),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Parameters<typeof adminApi.updateShopItem>[1] }) =>
      adminApi.updateShopItem(id, payload),
    onSuccess: (updated) => {
      notify("Đã cập nhật vật phẩm cửa hàng");
      setSelected(updated);
      void qc.invalidateQueries({ queryKey: ["admin", "shop"] });
      void qc.invalidateQueries({ queryKey: ["admin", "audit"] });
    },
    onError: (e: Error) => notify(e.message, "error"),
  });

  return (
    <>
      <header className="admin-page-head">
        <div>
          <h1 className="admin-page-title">Tủ đồ và kinh tế Xu</h1>
          <p className="admin-page-desc">
            Chỉnh giá bán, độ hiếm, đánh dấu nổi bật hoặc tạm ngừng mở bán vật phẩm. Mọi thay đổi được giữ nguyên sau khi khởi động lại máy chủ.
          </p>
        </div>
      </header>

      <div className={`admin-split${selected ? " admin-split--open" : ""}`}>
        <section className="admin-panel">
          <div className="admin-toolbar">
            <div className="admin-search">
              <Search size={15} aria-hidden="true" />
              <input type="search" className="admin-input" placeholder="Tìm tên hoặc mã vật phẩm..." value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <select className="admin-select" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">Tất cả nhóm</option>
              {Object.entries(CATEGORY_LABEL).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <select className="admin-select" value={rarity} onChange={(e) => setRarity(e.target.value)}>
              <option value="">Mọi độ hiếm</option>
              <option value="COMMON">Phổ thông</option>
              <option value="RARE">Hiếm</option>
              <option value="LEGENDARY">Huyền thoại</option>
            </select>
            <select className="admin-select" value={available} onChange={(e) => setAvailable(e.target.value)}>
              <option value="">Mọi trạng thái</option>
              <option value="true">Đang bán</option>
              <option value="false">Tạm ẩn</option>
            </select>
          </div>

          <div className="admin-table-wrap">
            {isLoading ? (
              <AdminEmptyState title="Đang tải danh mục vật phẩm..." />
            ) : !data || data.length === 0 ? (
              <AdminEmptyState title="Không có vật phẩm phù hợp" />
            ) : (
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Vật phẩm</th>
                    <th>Nhóm</th>
                    <th>Độ hiếm</th>
                    <th className="is-right">Giá Xu</th>
                    <th className="is-right">Người sở hữu</th>
                    <th>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((item) => (
                    <tr key={item.id} data-selected={selected?.id === item.id} onClick={() => setSelected(item)}>
                      <td>
                        <span className="admin-cell-primary">{item.name}</span>
                        <span className="admin-cell-sub">{item.code}</span>
                      </td>
                      <td>{CATEGORY_LABEL[item.category] ?? item.category}</td>
                      <td>
                        <AdminStatusPill tone={item.rarity === "LEGENDARY" ? "warn" : item.rarity === "RARE" ? "accent" : "neutral"}>
                          {RARITY_LABEL[item.rarity]}
                        </AdminStatusPill>
                      </td>
                      <td className="is-right">{item.isDefault ? "Mặc định" : adminFormat.number(item.priceCoins)}</td>
                      <td className="is-right">{adminFormat.number(item.ownerCount)}</td>
                      <td>
                        {!item.available ? (
                          <AdminStatusPill tone="danger">Tạm ẩn</AdminStatusPill>
                        ) : item.featured ? (
                          <AdminStatusPill tone="ok">Nổi bật</AdminStatusPill>
                        ) : (
                          <AdminStatusPill tone="neutral">Đang bán</AdminStatusPill>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {selected && (
          <AdminInspector
            title={selected.name}
            subtitle={`${selected.code} (${CATEGORY_LABEL[selected.category] ?? selected.category})`}
            onClose={() => setSelected(null)}
          >
            <ShopItemEditForm
              item={selected}
              pending={updateMutation.isPending}
              onSave={(payload) => updateMutation.mutate({ id: selected.id, payload })}
            />
          </AdminInspector>
        )}
      </div>
    </>
  );
}

function ShopItemEditForm({
  item,
  pending,
  onSave,
}: {
  item: AdminCharacterItem;
  pending: boolean;
  onSave: (payload: Parameters<typeof adminApi.updateShopItem>[1]) => void;
}) {
  const [name, setName] = useState(item.name);
  const [description, setDescription] = useState(item.description ?? "");
  const [priceCoins, setPriceCoins] = useState(String(item.priceCoins));
  const [rarity, setRarity] = useState<ItemRarity>(item.rarity);
  const [sortOrder, setSortOrder] = useState(String(item.sortOrder));
  const [featured, setFeatured] = useState(item.featured);
  const [available, setAvailable] = useState(item.available);
  const [isDefault, setIsDefault] = useState(item.isDefault);

  useEffect(() => {
    setName(item.name);
    setDescription(item.description ?? "");
    setPriceCoins(String(item.priceCoins));
    setRarity(item.rarity);
    setSortOrder(String(item.sortOrder));
    setFeatured(item.featured);
    setAvailable(item.available);
    setIsDefault(item.isDefault);
  }, [item]);

  return (
    <section className="admin-inspector-section">
      <div className="admin-field">
        <label htmlFor="it-name">Tên vật phẩm</label>
        <input id="it-name" className="admin-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
      </div>
      <div className="admin-field">
        <label htmlFor="it-desc">Mô tả</label>
        <textarea id="it-desc" className="admin-textarea" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={220} />
      </div>
      <div className="admin-grid-2">
        <div className="admin-field">
          <label htmlFor="it-price">Giá bán (Xu)</label>
          <input id="it-price" type="number" min={0} className="admin-input admin-num" value={priceCoins} onChange={(e) => setPriceCoins(e.target.value)} />
        </div>
        <div className="admin-field">
          <label htmlFor="it-rarity">Độ hiếm</label>
          <select id="it-rarity" className="admin-select" style={{ width: "100%" }} value={rarity} onChange={(e) => setRarity(e.target.value as ItemRarity)}>
            <option value="COMMON">Phổ thông</option>
            <option value="RARE">Hiếm</option>
            <option value="LEGENDARY">Huyền thoại</option>
          </select>
        </div>
      </div>
      <div className="admin-field">
        <label htmlFor="it-order">Thứ tự hiển thị</label>
        <input id="it-order" type="number" className="admin-input admin-num" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
      </div>

      <label className="admin-switch">
        <input type="checkbox" checked={available} onChange={(e) => setAvailable(e.target.checked)} />
        Đang mở bán trên Cửa hàng
      </label>
      <label className="admin-switch">
        <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
        Đánh dấu nổi bật
      </label>
      <label className="admin-switch">
        <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
        Vật phẩm mặc định (miễn phí cho mọi người)
      </label>

      <button
        type="button"
        className="admin-btn admin-btn--primary"
        disabled={pending}
        onClick={() =>
          onSave({
            name: name.trim(),
            description: description.trim(),
            priceCoins: Math.max(0, Number(priceCoins) || 0),
            rarity,
            sortOrder: Number(sortOrder) || 0,
            featured,
            available,
            isDefault,
          })
        }
      >
        {pending ? "Đang lưu..." : "Lưu vật phẩm"}
      </button>
    </section>
  );
}
