import { useCallback, useEffect, useState } from "react";
import { NET_EVENT, hhmm, isNetOnline, messageFor, signedFetch } from "./deviceApi";
import { PinModal } from "./PinModal";
import { Sheet } from "./Sheet";
import "./conflicts.css";

// ─────────────────────────────────────────────────────────────────────────────
// Conflictos del modo sin internet (encargado, caja y dueño).
//
// Arriba, al lado del nombre: "Conflictos · 3", que titila mientras quede algo
// sin revisar y no se puede ocultar. Adentro, cada caso con la mesa, quién lo
// cargó, la hora y qué pasó; se marca como revisado con la clave de quien está
// en el equipo (y una nota opcional). Lo que se hace después (anular, sumar,
// avisar a cocina) se hace en la mesa, como siempre.
// ─────────────────────────────────────────────────────────────────────────────
export interface Conflict {
    id: string; kind: string; tableKey: string | null; tableLabel: string | null; summary: string; code: string | null;
    lines: { name: string; qty: number }[]; by: string; deviceName: string; at: string;
    status: "open" | "resolved"; resolvedBy: string | null; resolvedAt: string | null; note: string;
}
const KIND_LABELS: Record<string, string> = {
    duplicate_offline: "Posible pedido doble",
    after_receipt: "Sumado después del recibo",
    void_offline: "Anulado sin internet",
    table_merged: "Mesa abierta en dos equipos",
    op_failed: "No se pudo subir",
    op_dropped: "Quitado antes de subir",
    seq_gap: "Faltan operaciones de un equipo",
};
const POLL_MS = 30_000;

export function ConflictsBadge({ keys }: { keys: CryptoKeyPair }) {
    const [count, setCount] = useState(0);
    const [open, setOpen] = useState(false);
    const load = useCallback(() => {
        if (!isNetOnline()) return;
        signedFetch<{ open: number }>(keys, "GET", "/device/conflicts?count=1").then((d) => setCount(d.open)).catch(() => { /* se reintenta */ });
    }, [keys]);
    useEffect(() => {
        load();
        const id = window.setInterval(() => { if (document.visibilityState === "visible") load(); }, POLL_MS);
        // Al volver la conexión suben las colas y pueden aparecer conflictos nuevos
        const onNet = () => window.setTimeout(load, 4000);
        window.addEventListener(NET_EVENT, onNet);
        return () => { window.clearInterval(id); window.removeEventListener(NET_EVENT, onNet); };
    }, [load]);
    return (
        <>
            <button type="button" className={`lc-line lc-cf-badge${count ? " lc-cf-badge--on" : ""}`} onClick={() => setOpen(true)} aria-label={count ? `Conflictos: ${count} sin revisar` : "Conflictos: ninguno"}>
                Conflictos{count ? <span className="lc-cf-count">{count}</span> : null}
            </button>
            {open && <ConflictsSheet keys={keys} onClose={() => { setOpen(false); load(); }} onCount={setCount} />}
        </>
    );
}

function ConflictsSheet({ keys, onClose, onCount }: { keys: CryptoKeyPair; onClose: () => void; onCount: (n: number) => void }) {
    const [data, setData] = useState<{ items: Conflict[]; recent: Conflict[] } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [resolving, setResolving] = useState<Conflict | null>(null);
    const [note, setNote] = useState("");
    const load = useCallback(() => {
        signedFetch<{ open: number; items: Conflict[]; recent: Conflict[] }>(keys, "GET", "/device/conflicts")
            .then((d) => { setData(d); onCount(d.open); setError(null); })
            .catch((e) => setError(messageFor(e)));
    }, [keys, onCount]);
    useEffect(load, [load]);

    return (
        <Sheet title="Conflictos" aside={data ? `${data.items.length} sin revisar` : undefined} onClose={onClose}>
            <div className="lc-cf">
                {error && <p className="lc-notice" role="alert">{error}</p>}
                {!data && !error && <p className="lc-meta">Cargando…</p>}
                {data && !data.items.length && <p className="lc-text">No hay nada para revisar.</p>}
                {data && data.items.length > 0 && (
                    <ul className="lc-cf-list">
                        {data.items.map((c) => (
                            <li key={c.id} className="lc-cf-item">
                                <p className="lc-cf-head">
                                    <span className="lc-cf-kind">{KIND_LABELS[c.kind] ?? c.kind}</span>
                                    <span className="lc-meta">{c.tableLabel ? `Mesa ${c.tableLabel} · ` : ""}{hhmm(c.at)}{c.by ? ` · ${c.by}` : ""}{c.deviceName ? ` · ${c.deviceName}` : ""}</span>
                                </p>
                                <p className="lc-cf-text">{c.summary}</p>
                                {c.lines.length > 0 && <p className="lc-meta">{c.lines.map((l) => `${l.qty}× ${l.name}`).join(" · ")}</p>}
                                <button type="button" className="lc-tp-act" onClick={() => { setResolving(c); setNote(""); }}>Marcar revisado</button>
                            </li>
                        ))}
                    </ul>
                )}
                {data && data.recent.length > 0 && (
                    <details className="lc-cf-recent">
                        <summary>Revisados en las últimas 24 h ({data.recent.length})</summary>
                        <ul className="lc-cf-list">
                            {data.recent.map((c) => (
                                <li key={c.id} className="lc-cf-item lc-cf-item--done">
                                    <p className="lc-cf-head"><span>{KIND_LABELS[c.kind] ?? c.kind}</span><span className="lc-meta">{c.tableLabel ? `Mesa ${c.tableLabel} · ` : ""}revisó {c.resolvedBy} {c.resolvedAt ? `a las ${hhmm(c.resolvedAt)}` : ""}</span></p>
                                    <p className="lc-cf-text">{c.summary}</p>
                                    {c.note && <p className="lc-meta">Nota: {c.note}</p>}
                                </li>
                            ))}
                        </ul>
                    </details>
                )}
            </div>
            {resolving && (
                <PinModal
                    title="Marcar como revisado"
                    detail={`${KIND_LABELS[resolving.kind] ?? ""}${resolving.tableLabel ? ` · mesa ${resolving.tableLabel}` : ""}`}
                    confirmLabel="Revisado"
                    onConfirm={async (pin) => {
                        await signedFetch(keys, "POST", `/device/conflicts/${encodeURIComponent(resolving.id)}/resolve`, { pin, ...(note.trim() ? { note: note.trim() } : {}) });
                        setResolving(null);
                        load();
                    }}
                    onClose={() => setResolving(null)}
                >
                    <label className="lc-cf-note">
                        <span className="lc-meta">Nota (opcional): qué se hizo</span>
                        <input type="text" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej.: se anuló el café repetido" />
                    </label>
                </PinModal>
            )}
        </Sheet>
    );
}