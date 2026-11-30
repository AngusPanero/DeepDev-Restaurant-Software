import { ROLE_LABELS, type Signer } from "../local/deviceApi";
import "./signerField.css";

// ─────────────────────────────────────────────────────────────────────────────
// En la caja: quién hace la acción. Por defecto la persona de caja (ya entró
// con su clave); si la hace un camarero, elige su nombre y escribe SU clave.
// El back verifica esa clave con el mismo bloqueo de 5 intentos.
// ─────────────────────────────────────────────────────────────────────────────
export interface SignerValue { employeeId: string; pin: string }

export function SignerField({ signers, currentId, value, onChange, label = "Lo hace" }: {
    signers: Signer[]; currentId: string; value: SignerValue; onChange: (v: SignerValue) => void; label?: string;
}) {
    const other = value.employeeId !== currentId;
    const person = signers.find((s) => s.id === value.employeeId);
    const ordered = [...signers].sort((a, b) => (a.id === currentId ? -1 : b.id === currentId ? 1 : a.name.localeCompare(b.name, "es")));
    return (
        <div className="lc-ed-signer">
            <label className="lc-pay-field"><span>{label}</span>
                <select value={value.employeeId} onChange={(e) => onChange({ employeeId: e.target.value, pin: "" })}>
                    {ordered.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}{s.id === currentId ? " (caja)" : ` · ${ROLE_LABELS[s.role] ?? s.role}`}</option>
                    ))}
                </select></label>
            {other && (
                <label className="lc-pay-field"><span>Clave de {person?.name ?? "esa persona"}</span>
                    <input type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={value.pin}
                        onChange={(e) => onChange({ ...value, pin: e.target.value.replace(/\D/g, "").slice(0, 6) })} /></label>
            )}
        </div>
    );
}

// Lo que se manda al back: nada si firma la caja; { employeeId, pin } si firma otro
export const signerBody = (v: SignerValue, currentId: string) =>
    v.employeeId && v.employeeId !== currentId ? { signer: { employeeId: v.employeeId, pin: v.pin } } : {};
export const signerReady = (v: SignerValue, currentId: string) => v.employeeId === currentId || /^\d{4,6}$/.test(v.pin);