import "./pagoResultado.css";

// ─────────────────────────────────────────────────────────────────────────────
// Página a la que vuelve el cliente después de pagar con el QR de Stripe.
// Solo muestra un mensaje: NO confirma nada (el cobro lo confirma el servidor
// con el webhook firmado de Stripe) y no lee ni muestra datos del pago, así
// que cambiar la URL a mano no sirve para nada. Ruta: /pago?estado=ok|cancelado
// ─────────────────────────────────────────────────────────────────────────────
const TEXTS = {
    es: { ok: "Pago recibido", okSub: "Gracias. Ya podés guardar el celular: el personal ve el pago en su pantalla.", cancel: "Pago cancelado", cancelSub: "No se cobró nada. Podés volver a escanear el QR o pagar de otra forma." },
    en: { ok: "Payment received", okSub: "Thank you. You can put your phone away: the staff can see the payment on their screen.", cancel: "Payment cancelled", cancelSub: "Nothing was charged. You can scan the QR again or pay another way." },
    de: { ok: "Zahlung erhalten", okSub: "Vielen Dank. Das Personal sieht die Zahlung auf seinem Bildschirm.", cancel: "Zahlung abgebrochen", cancelSub: "Es wurde nichts belastet. Sie können den QR-Code erneut scannen oder anders bezahlen." },
};

export default function PagoResultado() {
    const lang = (typeof navigator !== "undefined" ? navigator.language : "es").slice(0, 2).toLowerCase();
    const t = TEXTS[lang as keyof typeof TEXTS] ?? TEXTS.es;
    const ok = new URLSearchParams(window.location.search).get("estado") !== "cancelado";
    return (
        <main className="pr" lang={lang in TEXTS ? lang : "es"}>
            <span className={`pr-mark ${ok ? "pr-mark--ok" : ""}`} aria-hidden="true" />
            <h1 className="pr-title">{ok ? t.ok : t.cancel}</h1>
            <p className="pr-sub">{ok ? t.okSub : t.cancelSub}</p>
        </main>
    );
}