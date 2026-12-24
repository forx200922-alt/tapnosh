/** @jsxImportSource react */
import { ReactUiIcon } from "../shared/react-ui-icon";
import { useEffect, useState, type FormEvent } from "react";
import { api, PanelApiError } from "./main";
import { prepareImage } from "../admin/prepare-image";
import { DISH_TAGS, RELATED_DISH_LIMIT } from "../shared/constants";

type Category = { id: string; nameEn: string; nameRu: string; sort: number };
type Dish = { id: string; categoryId: string; nameEn: string; nameRu: string; descriptionEn: string; descriptionRu: string; priceRs: number; photoKey480: string | null; photoKey960: string | null; tags: string[]; bestSeller: boolean; available: boolean; relatedDishIds: string[]; sort: number };
type MenuData = { categories: Category[]; dishes: Dish[] };
type DishForm = Omit<Dish, "id" | "sort">;

const emptyDish = (categoryId: string): DishForm => ({ categoryId, nameEn: "", nameRu: "", descriptionEn: "", descriptionRu: "", priceRs: 1, photoKey480: null, photoKey960: null, tags: [], bestSeller: false, available: true, relatedDishIds: [] });

export function MenuPanel({ restaurantId, t, toast }: { restaurantId: string; t: (key: string, values?: Record<string, string>) => string; toast: (message: string) => void }) {
  const [data, setData] = useState<MenuData>({ categories: [], dishes: [] });
  const [categoryId, setCategoryId] = useState("");
  const [newEn, setNewEn] = useState(""); const [newRu, setNewRu] = useState("");
  const [editEn, setEditEn] = useState(""); const [editRu, setEditRu] = useState("");
  const [dish, setDish] = useState<Dish | null>(null);
  const [form, setForm] = useState<DishForm>(emptyDish(""));
  const [photo, setPhoto] = useState<File | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [dragged, setDragged] = useState("");
  const load = async () => {
    const result = await api<{ data: MenuData }>("/api/panel/restaurants/" + restaurantId + "/menu");
    setData(result.data);
    if (!categoryId && result.data.categories[0]) setCategoryId(result.data.categories[0].id);
  };
  useEffect(() => { setCategoryId(""); void load().catch(() => setData({ categories: [], dishes: [] })); }, [restaurantId]);
  const activeCategory = data.categories.find((item) => item.id === categoryId) ?? data.categories[0];
  useEffect(() => { setEditEn(activeCategory?.nameEn ?? ""); setEditRu(activeCategory?.nameRu ?? ""); }, [activeCategory?.id]);
  const items = data.dishes.filter((item) => item.categoryId === activeCategory?.id);

  const addCategory = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true);
    try { await api("/api/panel/restaurants/" + restaurantId + "/categories", { method: "POST", body: JSON.stringify({ nameEn: newEn, nameRu: newRu }) }); setNewEn(""); setNewRu(""); await load(); toast(t("saved")); }
    catch { toast(t("invalidRequest")); }
    finally { setBusy(false); }
  };
  const saveCategory = async () => {
    if (!activeCategory) return;
    try { await api("/api/panel/restaurants/" + restaurantId + "/categories/" + activeCategory.id, { method: "PUT", body: JSON.stringify({ nameEn: editEn, nameRu: editRu }) }); await load(); toast(t("saved")); }
    catch { toast(t("invalidRequest")); }
  };
  const removeCategory = async () => {
    if (!activeCategory || !window.confirm(t("confirmDelete"))) return;
    try { await api("/api/panel/restaurants/" + restaurantId + "/categories/" + activeCategory.id, { method: "DELETE" }); setCategoryId(""); await load(); toast(t("saved")); }
    catch { toast(t("categoryHasDishes")); }
  };
  const moveCategory = async (targetId: string) => {
    const ids = data.categories.map(({ id }) => id); const from = ids.indexOf(dragged); const to = ids.indexOf(targetId);
    if (from < 0 || to < 0 || from === to) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]!);
    try { await api("/api/panel/restaurants/" + restaurantId + "/categories/reorder", { method: "POST", body: JSON.stringify({ ids }) }); await load(); }
    catch { toast(t("invalidRequest")); }
  };
  const moveDish = async (targetId: string) => {
    if (!activeCategory) return;
    const ids = items.map(({ id }) => id); const from = ids.indexOf(dragged); const to = ids.indexOf(targetId);
    if (from < 0 || to < 0 || from === to) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]!);
    try { await api("/api/panel/restaurants/" + restaurantId + "/dishes/reorder", { method: "POST", body: JSON.stringify({ categoryId: activeCategory.id, ids }) }); await load(); }
    catch { toast(t("invalidRequest")); }
  };
  const shiftCategory = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= data.categories.length) return;
    const ids = data.categories.map(({ id }) => id); ids.splice(target, 0, ids.splice(index, 1)[0]!);
    try { await api("/api/panel/restaurants/" + restaurantId + "/categories/reorder", { method: "POST", body: JSON.stringify({ ids }) }); await load(); }
    catch { toast(t("invalidRequest")); }
  };
  const shiftDish = async (index: number, delta: -1 | 1) => {
    if (!activeCategory) return;
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const ids = items.map(({ id }) => id); ids.splice(target, 0, ids.splice(index, 1)[0]!);
    try { await api("/api/panel/restaurants/" + restaurantId + "/dishes/reorder", { method: "POST", body: JSON.stringify({ categoryId: activeCategory.id, ids }) }); await load(); }
    catch { toast(t("invalidRequest")); }
  };
  const openDish = (item: Dish | null) => {
    setFormError("");
    setDish(item);
    if (item) {
      const { categoryId, nameEn, nameRu, descriptionEn, descriptionRu, priceRs, photoKey480, photoKey960, tags, bestSeller, available } = item;
      setForm({ categoryId, nameEn, nameRu, descriptionEn, descriptionRu, priceRs, photoKey480, photoKey960, tags, bestSeller, available, relatedDishIds: item.relatedDishIds ?? [] });
    } else setForm(emptyDish(activeCategory?.id ?? ""));
    setPhoto(null); setShowForm(true);
  };
  const saveDish = async (event: FormEvent) => {
    event.preventDefault(); if (!activeCategory) return; setBusy(true); setFormError("");
    let uploading = false;
    try {
      let payload = { ...form, categoryId: activeCategory.id };
      if (photo) {
        uploading = true;
        const variants = await prepareImage(photo, "dish");
        const data = new FormData(); data.set("restaurant_id", restaurantId); data.set("kind", "dish");
        for (const variant of variants) data.set(variant.width === 480 ? "w480" : "w960", variant.file);
        const uploaded = await api<{ data: { keys: { w480: string; w960: string } } }>("/api/panel/uploads", { method: "POST", body: data });
        payload = { ...payload, photoKey480: uploaded.data.keys.w480, photoKey960: uploaded.data.keys.w960 };
        uploading = false;
      }
      await api(dish ? "/api/panel/restaurants/" + restaurantId + "/dishes/" + dish.id : "/api/panel/restaurants/" + restaurantId + "/dishes", { method: dish ? "PUT" : "POST", body: JSON.stringify(payload) });
      setShowForm(false); toast(t("saved")); await load().catch(() => toast(t("serverError")));
    } catch (error) {
      const key = error instanceof PanelApiError ? ({ invalid_category: "invalidCategory", dish_limit_reached: "dishLimitReached", invalid_image: "invalidImage", image_dimensions_invalid: "imageDimensionsInvalid", pack_required: "packRequired", server_features_disabled: "serverFeaturesDisabled" } as Record<string, string>)[error.code ?? ""] ?? (uploading ? "imageUploadFailed" : "invalidRequest")
        : error instanceof Error ? ({ image_dimensions_too_small: "imageDimensionsTooSmall", image_original_too_large: "imageOriginalTooLarge", image_compressed_too_large: "imageCompressedTooLarge", image_type_invalid: "invalidImage", image_prepare_failed: "imageUploadFailed" } as Record<string, string>)[error.message] ?? "serverError" : "serverError";
      setFormError(t(key));
    }
    finally { setBusy(false); }
  };
  const deleteDish = async () => {
    if (!dish || !window.confirm(t("confirmDelete"))) return;
    try { await api("/api/panel/restaurants/" + restaurantId + "/dishes/" + dish.id, { method: "DELETE" }); setShowForm(false); await load(); toast(t("saved")); }
    catch { toast(t("invalidRequest")); }
  };
  const toggleDish = async (item: Dish, field: "availability" | "best-seller") => {
    const key = field === "availability" ? "available" : "bestSeller";
    try { await api("/api/panel/restaurants/" + restaurantId + "/dishes/" + item.id + "/" + field, { method: "PATCH", body: JSON.stringify({ value: !item[key] }) }); await load(); }
    catch { toast(t("invalidRequest")); }
  };
  const updateForm = <K extends keyof DishForm>(key: K, value: DishForm[K]) => setForm((current) => ({ ...current, [key]: value }));
  return <>
    <div className="panel-heading-row"><h1>{t("menu")}</h1>{activeCategory && <button className="panel-primary" onClick={() => openDish(null)}>{t("addDish")}</button>}</div>
    <form className="panel-card panel-form" onSubmit={(event) => void addCategory(event)}><h2>{t("addCategory")}</h2><label className="panel-field">{t("categoryNameEnglish")}<input value={newEn} maxLength={60} onChange={(event) => setNewEn(event.target.value)} required /></label><label className="panel-field">{t("categoryNameRomanUrdu")}<input value={newRu} maxLength={60} onChange={(event) => setNewRu(event.target.value)} /></label><button className="panel-secondary" disabled={busy}>{t("addCategory")}</button></form>
    {!data.categories.length && <p>{t("noCategories")}</p>}
    {!!data.categories.length && <div className="panel-category-list">{data.categories.map((item, index) => <div className="panel-category-item" key={item.id} draggable onDragStart={() => setDragged(item.id)} onDragOver={(event) => event.preventDefault()} onDrop={() => void moveCategory(item.id)}><button aria-current={item.id === activeCategory?.id ? "true" : undefined} onClick={() => setCategoryId(item.id)}>{item.nameEn}</button><span><button className="panel-icon-button" aria-label={t("moveUp")} disabled={index === 0} onClick={() => void shiftCategory(index, -1)}><ReactUiIcon name="arrow-right" className="panel-arrow-up" size={18} /></button><button className="panel-icon-button" aria-label={t("moveDown")} disabled={index === data.categories.length - 1} onClick={() => void shiftCategory(index, 1)}><ReactUiIcon name="arrow-right" className="panel-arrow-down" size={18} /></button></span></div>)}</div>}
    {activeCategory && <section className="panel-card">
      <div className="panel-heading-row"><h2>{activeCategory.nameEn}</h2><button className="panel-danger" onClick={() => void removeCategory()}>{t("delete")}</button></div>
      <div className="panel-form-grid"><label className="panel-field">{t("categoryNameEnglish")}<input value={editEn} maxLength={60} onChange={(event) => setEditEn(event.target.value)} /></label><label className="panel-field">{t("categoryNameRomanUrdu")}<input value={editRu} maxLength={60} onChange={(event) => setEditRu(event.target.value)} /></label></div><button className="panel-secondary" onClick={() => void saveCategory()}>{t("saveChanges")}</button>
      {!items.length && <p>{t("noDishes")}</p>}
      <div className="panel-dish-list">{items.map((item, index) => <article className="panel-dish-row" key={item.id} draggable onDragStart={() => setDragged(item.id)} onDragOver={(event) => event.preventDefault()} onDrop={() => void moveDish(item.id)}>
        {item.photoKey480 ? <img src={imageUrl(item.photoKey480, 480)} alt="" /> : <span className="panel-dish-placeholder" />}
        <button className="panel-dish-info" onClick={() => openDish(item)}><strong>{item.nameEn}</strong><small>Rs {item.priceRs} · {t(item.available ? "available" : "soldOut")}</small></button>
        <label className="panel-switch"><input type="checkbox" checked={item.available} onChange={() => void toggleDish(item, "availability")} /><span /></label>
        <button className="panel-icon-button" aria-label={t("bestSeller")} aria-pressed={item.bestSeller} onClick={() => void toggleDish(item, "best-seller")}><ReactUiIcon name="star" size={20} /></button>
        <button className="panel-icon-button" aria-label={t("moveUp")} disabled={index === 0} onClick={() => void shiftDish(index, -1)}><ReactUiIcon name="arrow-up" size={18} /></button><button className="panel-icon-button" aria-label={t("moveDown")} disabled={index === items.length - 1} onClick={() => void shiftDish(index, 1)}><ReactUiIcon name="arrow-down" size={18} /></button>
      </article>)}</div>
    </section>}
    {showForm && activeCategory && <div className="panel-modal-backdrop"><form className="panel-modal panel-form" onSubmit={(event) => void saveDish(event)}>
      <div className="panel-heading-row"><h2>{t(dish ? "editDish" : "addDish")}</h2><button type="button" className="panel-icon-button" onClick={() => setShowForm(false)} aria-label={t("close")}><ReactUiIcon name="close" size={18} /></button></div>
      <label className="panel-field">{t("dishNameEnglish")}<input value={form.nameEn} maxLength={60} onChange={(event) => updateForm("nameEn", event.target.value)} required /></label>
      <label className="panel-field">{t("dishNameRomanUrdu")}<input value={form.nameRu} maxLength={60} onChange={(event) => updateForm("nameRu", event.target.value)} /></label>
      <label className="panel-field">{t("descriptionEnglish")}<textarea value={form.descriptionEn} maxLength={200} onChange={(event) => updateForm("descriptionEn", event.target.value)} /></label>
      <label className="panel-field">{t("descriptionRomanUrdu")}<textarea value={form.descriptionRu} maxLength={200} onChange={(event) => updateForm("descriptionRu", event.target.value)} /></label>
      <label className="panel-field">{t("price")}<input type="number" min="1" max="100000" step="1" value={form.priceRs} onChange={(event) => updateForm("priceRs", Number(event.target.value))} required /></label>
      <label className="panel-field">{t("uploadDishPhoto")}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setPhoto(event.currentTarget.files?.[0] ?? null)} /></label><p>{t("dishPhotoUploadHelp")}</p>
      <fieldset className="panel-tag-grid"><legend>{t("tags")}</legend>{DISH_TAGS.map((tag) => <label key={tag}><input type="checkbox" checked={form.tags.includes(tag)} onChange={() => updateForm("tags", form.tags.includes(tag) ? form.tags.filter((value) => value !== tag) : form.tags.length < 6 ? [...form.tags, tag] : form.tags)} />{t(tag)}</label>)}</fieldset>
      <fieldset className="panel-tag-grid"><legend>{t("relatedProducts")}</legend><p className="panel-related-hint">{t("relatedProductsHelp", { count: String(RELATED_DISH_LIMIT) })}</p>
        {data.dishes.filter((item) => item.id !== dish?.id).map((item) => <label key={item.id}><input type="checkbox" checked={form.relatedDishIds.includes(item.id)} disabled={!form.relatedDishIds.includes(item.id) && form.relatedDishIds.length >= RELATED_DISH_LIMIT} onChange={(e) => updateForm("relatedDishIds", e.target.checked ? [...form.relatedDishIds, item.id] : form.relatedDishIds.filter((id) => id !== item.id))} />{item.nameEn}</label>)}
      </fieldset>
      <label className="panel-check"><input type="checkbox" checked={form.bestSeller} onChange={(event) => updateForm("bestSeller", event.target.checked)} />{t("bestSeller")}</label><label className="panel-check"><input type="checkbox" checked={form.available} onChange={(event) => updateForm("available", event.target.checked)} />{t("available")}</label>
      {formError && <p className="panel-error" role="alert">{formError}</p>}
      <div className="panel-form-actions">{dish && <button type="button" className="panel-danger" onClick={() => void deleteDish()}>{t("delete")}</button>}<button className="panel-primary" disabled={busy}>{t("saveChanges")}</button></div>
    </form></div>}
  </>;
}

function imageUrl(key: string, width: 480 | 960): string {
  const base = key.replace(/-\d+\.webp$/u, "");
  return "/img/" + base.split("/").map(encodeURIComponent).join("/") + "-" + width + ".webp";
}
