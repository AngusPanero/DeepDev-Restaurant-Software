import { useCallback, useEffect, useMemo, useState } from "react";
import { FloorView, type PickedTable } from "./FloorView";
import { TablePanel } from "./TablePanel";
import { isFatal, signedFetch, type DeviceMenu, type DraftLine } from "./deviceApi";
import { useDrafts } from "./useDrafts";
import "./waiterView.css";

// ─────────────────────────────────────────────────────────────────────────────
// Pantalla de sala (camarero, encargado, dueño): plano + mesa elegida.
// En tablet apaisada van lado a lado; en el celular, la mesa ocupa la pantalla.
// Las vistas previas de cada mesa viven en memoria de este equipo y se borran
// al salir el empleado (otro no puede enviar lo que armó él).
// ─────────────────────────────────────────────────────────────────────────────
const MENU_REFRESH_MS = 5 * 60 * 1000;

export function WaiterView({ keys, employeeId, employeeName = "", onError }: { keys: CryptoKeyPair; employeeId: string; employeeName?: string; onError: (e: unknown) => void }) {
    const [table, setTable] = useState<PickedTable | null>(null);
    const [menu, setMenu] = useState<DeviceMenu | null>(null);
    // Vistas previas por mesa (también guardadas en el equipo hasta 5 min)
    const { drafts, setDraft: setDraftFor, saved, keepSaved, discardSaved } = useDrafts(employeeName);
    const [refreshToken, setRefreshToken] = useState(0);

    // Solo lo que saca al empleado de la pantalla sube a LocalDevice
    const fatal = useCallback((e: unknown) => { if (isFatal(e)) onError(e); }, [onError]);

    useEffect(() => {
        let alive = true;
        const load = () => signedFetch<DeviceMenu>(keys, "GET", "/device/menu").then((m) => { if (alive) setMenu(m); }).catch(fatal);
        load();
        const id = window.setInterval(load, MENU_REFRESH_MS);
        return () => { alive = false; window.clearInterval(id); };
    }, [keys, fatal]);

    const draft = table ? drafts[table.key] ?? [] : [];
    const setDraft = (d: DraftLine[]) => { if (table) setDraftFor(table.key, d); };
    // Mesas con comanda armada y sin enviar en ESTE equipo (en memoria o guardada hasta 5 min)
    const pendingKeys = useMemo(() => new Set([...Object.entries(drafts).filter(([, d]) => d.length).map(([k]) => k), ...Object.keys(saved)]), [drafts, saved]);

    return (
        <div className={`lc-wv ${table ? "lc-wv--table" : ""}`}>
            <div className="lc-wv-floor">
                <FloorView keys={keys} employeeId={employeeId} selectedKey={table?.key ?? null} refreshToken={refreshToken}
                    onPick={setTable} onError={fatal} pendingKeys={pendingKeys} />
            </div>
            <div className="lc-wv-panel">
                {table
                    ? <TablePanel keys={keys} table={table} menu={menu} draft={draft} setDraft={setDraft} prefKey={employeeId}
                        savedDraft={saved[table.key] ?? null} onKeepSaved={() => keepSaved(table.key)} onDiscardSaved={() => discardSaved(table.key)}
                        onChanged={() => setRefreshToken((n) => n + 1)} onClose={() => setTable(null)} onError={fatal} />
                    : <p className="lc-meta lc-wv-hint">Tocá una mesa para abrirla, sumar a la comanda o cobrar.</p>}
            </div>
        </div>
    );
}