import { useEffect, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from "react";
import "./sheet.css";

// ─────────────────────────────────────────────────────────────────────────────
// Hoja que sube desde abajo (bottom sheet) para elegir opciones de un plato o
// armar un menú. Se cierra con "Cerrar", tocando el fondo, con Escape o
// deslizándola hacia abajo desde la barra de arriba. Con confirmClose pregunta
// antes de descartar lo que ya se eligió (un deslizamiento sin querer no borra nada).
// ─────────────────────────────────────────────────────────────────────────────
export function Sheet({ title, aside, onClose, confirmClose = false, children }: {
    title: string; aside?: ReactNode; onClose: () => void; confirmClose?: boolean; children: ReactNode;
}) {
    const panel = useRef<HTMLDivElement>(null);
    const drag = useRef<{ y: number; t: number } | null>(null);
    const [dy, setDy] = useState(0);
    const [dragging, setDragging] = useState(false);
    const [shown, setShown] = useState(false);
    const [asking, setAsking] = useState(false);

    const tryClose = useRef(() => {});
    tryClose.current = () => (confirmClose ? setAsking(true) : onClose());

    useEffect(() => {
        const raf = requestAnimationFrame(() => setShown(true));
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        panel.current?.focus({ preventScroll: true });
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") tryClose.current(); };
        window.addEventListener("keydown", onKey);
        return () => { cancelAnimationFrame(raf); document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
    }, []);

    const down = (e: RPointerEvent<HTMLDivElement>) => {
        if ((e.target as HTMLElement).closest("button")) return; // "Cerrar" sigue siendo un botón
        drag.current = { y: e.clientY, t: performance.now() };
        setDragging(true);
        e.currentTarget.setPointerCapture(e.pointerId);
    };
    const move = (e: RPointerEvent<HTMLDivElement>) => {
        if (drag.current) setDy(Math.max(0, e.clientY - drag.current.y));
    };
    const up = () => {
        if (!drag.current) return;
        const v = dy / Math.max(1, performance.now() - drag.current.t); // px/ms
        drag.current = null;
        setDragging(false);
        setDy(0);
        if (dy > 110 || (dy > 40 && v > 0.6)) tryClose.current();
    };

    return (
        <div className={`lc-sheet-root ${shown ? "lc-sheet-root--in" : ""}`}>
            <div className="lc-sheet-backdrop" onClick={() => tryClose.current()} aria-hidden="true" />
            <div ref={panel} className={`lc-sheet ${dragging ? "lc-sheet--drag" : ""}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}
                style={dy ? { transform: `translateY(${dy}px)` } : undefined}>
                <div className="lc-sheet-grab" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
                    <span className="lc-sheet-handle" aria-hidden="true" />
                    <div className="lc-sheet-head">
                        <h3 className="lc-sheet-title">{title}</h3>
                        {aside && <span className="lc-sheet-aside">{aside}</span>}
                        <button type="button" className="lc-sheet-close" onClick={() => tryClose.current()}>Cerrar</button>
                    </div>
                </div>
                {asking && (
                    <div className="lc-sheet-ask" role="alert">
                        <span>¿Descartar lo que elegiste?</span>
                        <button type="button" className="lc-line lc-line--danger" onClick={onClose}>Sí, descartar</button>
                        <button type="button" className="lc-line" onClick={() => setAsking(false)}>Seguir eligiendo</button>
                    </div>
                )}
                <div className="lc-sheet-body">{children}</div>
            </div>
        </div>
    );
}