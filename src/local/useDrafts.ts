import { useCallback, useEffect, useState } from "react";
import type { DraftLine } from "./deviceApi";

// ─────────────────────────────────────────────────────────────────────────────
// Vistas previas sin enviar, por mesa. Viven en memoria y además se guardan en
// el equipo (localStorage) como máximo 5 minutos desde el último cambio: si el
// camarero sale de la mesa, se recarga la página o se le cierra la sesión, al
// volver se le pregunta si la conserva o la borra. Pasados los 5 minutos se
// borran solas (otro turno puede usar el mismo equipo). Es solo un borrador:
// precios y permisos los vuelve a validar el back al enviar.
// ─────────────────────────────────────────────────────────────────────────────
export const DRAFT_TTL_MS = 5 * 60 * 1000;
const PREFIX = "dd_local_draft:";
const TABLE_KEY = /^[a-z0-9-]{1,24}$/;

export interface SavedDraft { lines: DraftLine[]; savedAt: number; by: string }

// Solo se acepta lo que tiene forma de borrador (lo que haya en el storage no es confiable)
const validLine = (l: unknown): l is DraftLine => {
    const x = l as DraftLine;
    return !!x && typeof x.uid === "string" && typeof x.itemId === "string" && /^[a-f0-9]{24}$/i.test(x.itemId)
        && Number.isInteger(x.qty) && x.qty >= 1 && x.qty <= 50 && Array.isArray(x.options) && typeof x.note === "string" && x.note.length <= 200
        && (x.res === undefined || (!!x.res && typeof x.res.itemKey === "string" && /^[a-z0-9-]{1,24}$/.test(x.res.itemKey)
            && typeof x.res.name === "string" && x.res.name.length <= 90 && Number.isInteger(x.res.unitCents) && x.res.unitCents >= 0));
};
const readAll = (): Record<string, SavedDraft> => {
    const out: Record<string, SavedDraft> = {};
    try {
        const now = Date.now();
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const k = localStorage.key(i);
            if (!k?.startsWith(PREFIX)) continue;
            const table = k.slice(PREFIX.length);
            try {
                const v = JSON.parse(localStorage.getItem(k) || "null") as SavedDraft | null;
                const ok = v && TABLE_KEY.test(table) && typeof v.savedAt === "number" && now - v.savedAt < DRAFT_TTL_MS
                    && Array.isArray(v.lines) && v.lines.length > 0 && v.lines.length <= 150 && v.lines.every(validLine);
                if (ok) out[table] = { lines: v!.lines, savedAt: v!.savedAt, by: String(v!.by || "").slice(0, 60) };
                else localStorage.removeItem(k);
            } catch { localStorage.removeItem(k); }
        }
    } catch { /* sin storage: solo memoria */ }
    return out;
};
const write = (table: string, lines: DraftLine[], by: string) => {
    try {
        if (!lines.length) localStorage.removeItem(PREFIX + table);
        else localStorage.setItem(PREFIX + table, JSON.stringify({ lines, savedAt: Date.now(), by }));
    } catch { /* sin storage o lleno: queda en memoria */ }
};
const drop = (table: string) => { try { localStorage.removeItem(PREFIX + table); } catch { /* nada */ } };

export function useDrafts(byName: string) {
    const [drafts, setDrafts] = useState<Record<string, DraftLine[]>>({});
    // Lo que quedó guardado de antes y todavía no se decidió (conservar o borrar)
    const [saved, setSaved] = useState<Record<string, SavedDraft>>(readAll);

    // Vencen solas: cada 20 s se limpia lo que pasó los 5 minutos
    useEffect(() => {
        const id = window.setInterval(() => setSaved(readAll()), 20_000);
        return () => window.clearInterval(id);
    }, []);

    const setDraft = useCallback((table: string, lines: DraftLine[]) => {
        setDrafts((all) => ({ ...all, [table]: lines }));
        write(table, lines, byName);
        setSaved((s) => { if (!s[table]) return s; const { [table]: _drop, ...rest } = s; return rest; });
    }, [byName]);
    const keepSaved = useCallback((table: string) => {
        const d = saved[table];
        if (d) { setDrafts((all) => ({ ...all, [table]: d.lines })); write(table, d.lines, byName); }
        setSaved((s) => { const { [table]: _drop, ...rest } = s; return rest; });
    }, [saved, byName]);
    const discardSaved = useCallback((table: string) => {
        drop(table);
        setSaved((s) => { const { [table]: _drop, ...rest } = s; return rest; });
    }, []);

    return { drafts, setDraft, saved, keepSaved, discardSaved };
}