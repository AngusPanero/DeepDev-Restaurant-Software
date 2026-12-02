import { Sheet } from "./Sheet";
import { PAY_LABELS, money, type Receipt } from "./deviceApi";
import "./receiptView.css";

// ─────────────────────────────────────────────────────────────────────────────
// Recibo (precuenta) en pantalla, tal como va a salir en la impresora de caja.
// Mientras no haya comandera conectada, "Imprimir recibo" lo muestra acá y deja
// la mesa "esperando cobro" (así se prueba el circuito completo). El detalle lo
// arma el back; acá solo se dibuja. No es una factura.
// ─────────────────────────────────────────────────────────────────────────────
const dateIn = (iso: string, tz: string) => {
    try {
        return new Intl.DateTimeFormat("es-ES", { timeZone: tz, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
    } catch { return ""; }
};

export function ReceiptView({ receipt, printed, onClose }: { receipt: Receipt; printed: boolean; onClose: () => void }) {
    const r = receipt;
    const m = (c: number) => money(c, r.currency);
    return (
        <Sheet title={`Recibo · Mesa ${r.table}`} aside={m(r.dueCents)} onClose={onClose}>
            <div className="lc-rc">
                <p className="lc-rc-notice" role="status">
                    {printed
                        ? "Todavía no hay impresora conectada: así va a salir el recibo. La mesa ya quedó en “Esperando cobro”."
                        : "Vista del recibo (no se imprime ni cambia el estado de la mesa)."}
                </p>

                <article className="lc-rc-paper" aria-label="Recibo">
                    <header className="lc-rc-head">
                        <p className="lc-rc-brand">{r.restaurant}</p>
                        {r.legalName && r.legalName !== r.restaurant && <p className="lc-rc-small">{r.legalName}</p>}
                        <p className="lc-rc-small">{[r.branch, r.address].filter(Boolean).join(" · ")}</p>
                    </header>

                    <dl className="lc-rc-meta">
                        <div><dt>Mesa</dt><dd>{r.table}</dd></div>
                        <div><dt>Personas</dt><dd>{r.guests}</dd></div>
                        <div className="lc-rc-wide"><dt>Fecha</dt><dd>{dateIn(r.printedAt, r.timezone)}</dd></div>
                        <div><dt>Atendió</dt><dd>{r.printedBy}</dd></div>
                    </dl>
                    {r.copy && <p className="lc-rc-copy">Copia · impresión {r.printCount}</p>}

                    <ul className="lc-rc-lines">
                        {r.lines.map((l, i) => (
                            <li key={i}>
                                <div className="lc-rc-row">
                                    <span className="lc-rc-qty">{l.qty}</span>
                                    <span className="lc-rc-name">{l.name}</span>
                                    <span className="lc-rc-amount">{m(l.totalCents)}</span>
                                </div>
                                {l.qty > 1 && <p className="lc-rc-sub">{l.qty} × {m(l.unitCents)}</p>}
                                {l.options.length > 0 && <p className="lc-rc-sub">{l.options.join(" · ")}</p>}
                                {l.priceNote && <p className="lc-rc-sub">{l.priceNote}{l.fromCents !== null ? ` (antes ${m(l.fromCents)})` : ""}</p>}
                                {l.items.map((it, j) => (
                                    <div key={j} className="lc-rc-row lc-rc-row--sub">
                                        <span className="lc-rc-qty" />
                                        <span className="lc-rc-name">{it.step ? `${it.step}: ` : ""}{it.name}{it.options.length ? ` (${it.options.join(", ")})` : ""}</span>
                                        <span className="lc-rc-amount">{it.extraCents ? `+${m(it.extraCents)}` : ""}</span>
                                    </div>
                                ))}
                            </li>
                        ))}
                    </ul>

                    <dl className="lc-rc-totals">
                        {r.discount && (
                            <>
                                <div><dt>Subtotal</dt><dd>{m(r.subtotalCents ?? r.totalCents + r.discount.amountCents)}</dd></div>
                                <div><dt>{r.discount.label}{r.clubName ? ` · ${r.clubName}` : ""}</dt><dd>−{m(r.discount.amountCents)}</dd></div>
                            </>
                        )}
                        <div className="lc-rc-total"><dt>Total</dt><dd>{m(r.totalCents)}</dd></div>
                        {r.payments.map((p, i) => <div key={i}><dt>Pagado · {PAY_LABELS[p.method]}</dt><dd>−{m(p.amountCents)}</dd></div>)}
                        {r.paidCents > 0 && <div className="lc-rc-total"><dt>Resta</dt><dd>{m(r.dueCents)}</dd></div>}
                    </dl>
                    <p className="lc-rc-foot">Documento no válido como factura</p>
                </article>

                <div className="lc-foot">
                    <button type="button" className="lc-line lc-line--main" onClick={onClose}>Listo</button>
                </div>
            </div>
        </Sheet>
    );
}