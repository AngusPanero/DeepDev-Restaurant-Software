import { useCallback, useEffect, useState } from "react";
import { http, readApiError, type Ctx } from "../shared/adminShared";

// ─────────────────────────────────────────────────────────────────────────────
// Datos de la carta compartidos por las pestañas Carta y Menús: tipos de lo que
// devuelve GET /admin/menu y el hook que lo carga. Los precios vienen en la
// unidad mínima de la moneda (céntimos) y así se mandan de vuelta.
// ─────────────────────────────────────────────────────────────────────────────
export type Lang = "es" | "en" | "de" | "it" | "fr";
export type I18n = Partial<Record<Lang, string>>;
// imageKey: foto de la variante (una de las fotos del plato). Se elige aparte, sin clave; el editor no la manda al guardar.
export interface Option { key: string; names: I18n; priceDeltaCents: number; imageKey?: string | null }
export interface ItemImage { key: string; url: string | null; thumbUrl: string | null }
export interface Group { key: string; names: I18n; min: number; max: number; options: Option[] }
export interface Category { id: string; names: I18n; active: boolean; position: number }
export interface Item {
    id: string; categoryId: string; names: I18n; descriptions: I18n; priceCents: number;
    course: string; station: string; allergens: string[];
    diet: { vegetarian: boolean; vegan: boolean; glutenFree: boolean };
    modifierGroups: Group[]; branchIds: string[]; active: boolean; position: number;
    imageUrl: string | null; hasImage: boolean;
    images: ItemImage[]; coverKey: string | null; // hasta images.max fotos; coverKey = portada
}
export interface Step { key: string; names: I18n; min: number; max: number; itemIds: string[] }
export interface MenuSet {
    id: string; names: I18n; descriptions: I18n; priceCents: number; steps: Step[];
    days: number[]; from: string | null; to: string | null; branchIds: string[]; active: boolean; position: number;
}
export interface MenuData {
    currency: string; languages: Lang[]; allergens: string[]; courses: string[]; stations: string[];
    limits: { categories: number; items: number; groups: number; options: number; sets: number; steps: number; itemsPerStep: number };
    images: { enabled: boolean; maxBytes: number; formats: string[]; max: number };
    categories: Category[]; items: Item[]; sets: MenuSet[];
}

export const LANG_LABELS: Record<Lang, string> = { es: "Español", en: "English", de: "Deutsch", it: "Italiano", fr: "Français" };
export const ALLERGEN_LABELS: Record<string, string> = {
    gluten: "Gluten", crustaceos: "Crustáceos", huevo: "Huevo", pescado: "Pescado", cacahuetes: "Cacahuetes",
    soja: "Soja", lacteos: "Lácteos", frutos_cascara: "Frutos de cáscara", apio: "Apio", mostaza: "Mostaza",
    sesamo: "Sésamo", sulfitos: "Sulfitos", altramuces: "Altramuces", moluscos: "Moluscos",
};
export const COURSE_LABELS: Record<string, string> = { bebida: "Bebida", entrante: "Entrante", principal: "Principal", postre: "Postre", otro: "Otro" };
export const STATION_LABELS: Record<string, string> = { cocina: "Cocina", barra: "Barra" };

// Primer nombre disponible, en el orden de idiomas del restaurante
export const nameOf = (t: I18n, langs: Lang[]) => langs.map((l) => t[l]).find(Boolean) ?? Object.values(t).find(Boolean) ?? "Sin nombre";
export const newKey = () => Math.random().toString(36).slice(2, 10) || "k";
// Solo los idiomas con texto (el back rechaza claves desconocidas)
export const cleanI18n = (t: I18n): I18n => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, (v ?? "").trim()]).filter(([, v]) => v));

export function useMenu(ctx: Ctx) {
    const [data, setData] = useState<MenuData | null>(null);
    const [error, setError] = useState<string | null>(null);
    const reload = useCallback(async () => {
        try {
            const { data } = await http.get<MenuData>("/admin/menu");
            setData(data);
            setError(null);
        } catch (err) {
            const e = readApiError(err);
            if (e.sessionLost) ctx.onApiError(e);
            else setError(e.message);
        }
    }, [ctx]);
    useEffect(() => { reload(); }, [reload]);
    // Ctx para useAction: después de cada acción recarga la carta, no el resumen
    const menuCtx: Ctx = { ...ctx, reload };
    return { data, error, reload, menuCtx };
}