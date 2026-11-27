import { useId, useState, type FormEvent } from "react";
import axios from "axios";
import { UseTheme } from "../contexts/ThemeContext";
import { LANDING_LOCALES, UseLanguage, pickOnboarding, type LandingLocale } from "../contexts/LanguageContext";
import { lineLabel } from "./ProjectOnboarding";
import "./adminClientRegister.css";

// ═══════════════════════════════════════════════════════════════════════════════
//  ALTA DE CLIENTE — sección del AdminDashboard (no tiene ruta propia)
// ═══════════════════════════════════════════════════════════════════════════════
// - Solo se renderiza dentro del AdminDashboard, que ya confirmó con el servidor
//   que la cuenta es admin antes de mostrar cualquier sección.
// - El back vuelve a validar todo: adminMiddleware + requireFreshAdmin + origen
//   + firma (requireSignature("onboarding-alta")) + rate limit.

const API = import.meta.env.VITE_API_URL;

type Result = { kind: "ok" | "existing"; mailSent: boolean } | null;

const REQS: ((p: string) => boolean)[] = [
    (p) => p.length >= 10,
    (p) => /[A-Z]/.test(p),
    (p) => /\d/.test(p),
    (p) => /[^A-Za-z0-9]/.test(p),
];

// Contraseña aleatoria con crypto (no Math.random), que cumple las 4 reglas
function generatePassword(length = 14): string {
    const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnopqrstuvwxyz", "23456789", "!@#$%*?&-_"];
    const all = sets.join("");
    const rand = (n: number) => {
        const buf = new Uint32Array(1);
        crypto.getRandomValues(buf);
        return buf[0] % n;
    };
    const chars = sets.map((s) => s[rand(s.length)]);
    while (chars.length < length) chars.push(all[rand(all.length)]);
    for (let i = chars.length - 1; i > 0; i--) {
        const j = rand(i + 1);
        [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join("");
}

export default function AdminClientRegister({ onGoProjects }: { onGoProjects?: () => void }) {
    const { theme } = UseTheme();
    const { texts, language } = UseLanguage();
    const T = pickOnboarding(texts, language);
    const t = T.register;
    const id = useId();

    const [clientName, setClientName] = useState("");
    const [projectName, setProjectName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPass, setShowPass] = useState(false);
    const [locale, setLocale] = useState<LandingLocale>(
        (LANDING_LOCALES.find((l) => l.code === language)?.code ?? "es-AR")
    );
    const [pin, setPin] = useState("");
    const [sending, setSending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [result, setResult] = useState<Result>(null);


    const reqs = REQS.map((fn) => fn(password));
    const emailOk = /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,24}$/i.test(email.trim());

    const reset = () => {
        setClientName("");
        setProjectName("");
        setEmail("");
        setPassword("");
        setPin("");
        setResult(null);
        setError(null);
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setError(null);
        if (clientName.trim().length < 2) return setError(t.errors.name);
        if (projectName.trim().length < 2) return setError(t.errors.project);
        if (!emailOk) return setError(t.errors.email);
        if (!reqs.every(Boolean)) return setError(t.errors.password);
        if (!/^\d{4}$/.test(pin)) return setError(t.errors.pin);

        setSending(true);
        try {
            const res = await axios.post(
                `${API}/admin/onboarding/clients`,
                { clientName: clientName.trim(), projectName: projectName.trim(), email: email.trim(), password, language: locale, pin },
                { withCredentials: true, timeout: 45000 }
            );
            setResult({ kind: res.data?.existing ? "existing" : "ok", mailSent: res.data?.mailSent === true });
            setPassword("");
            setPin("");
        } catch (err) {
            const data = axios.isAxiosError(err) ? err.response?.data : null;
            const status = axios.isAxiosError(err) ? err.response?.status : null;
            setPin("");
            if (data?.message === "CLAVE_INCORRECTA") {
                setError(typeof data.remaining === "number" ? T.admin.pinWrongLeft.replace("{n}", String(data.remaining)) : T.admin.pinWrong);
            } else if (data?.message === "CLAVE_BLOQUEADA") {
                const time = data.lockedUntil ? new Intl.DateTimeFormat(language, { hour: "2-digit", minute: "2-digit" }).format(new Date(data.lockedUntil)) : "—";
                setError(T.admin.pinLocked.replace("{time}", time));
            } else if (data?.code === "INVALID_EMAIL") setError(t.errors.email);
            else if (data?.code === "INVALID_PASSWORD") setError(t.errors.password);
            else if (data?.code === "INVALID_NAME") setError(t.errors.name);
            else if (data?.code === "INVALID_PROJECT") setError(t.errors.project);
            else if (data?.code === "EMAIL_IS_ADMIN") setError(t.errors.admin);
            else if (data?.code === "USER_BANNED") setError(t.errors.banned);
            else if (status === 429 || data?.code === "TOO_MANY") setError(t.errors.tooMany);
            else setError(t.errors.generic);
        } finally {
            setSending(false);
        }
    };


    return (
        <section className={`acr ${theme === "light" ? "acr--light" : "acr--dark"}`}>
            <p className="acr-label">
                <span className="acr-label-num">03</span>
                <span className="acr-label-slash" aria-hidden="true">/</span>
                {t.kicker}
            </p>
            <h1 className="acr-title">{t.title}</h1>
            <p className="acr-lead">{t.text}</p>

            {result ? (
                <div className="acr-done" role="status">
                    <p className="acr-done-text"><span className="acr-dash" aria-hidden="true" />{result.kind === "existing" ? t.okExisting : t.ok}</p>
                    {!result.mailSent && <p className="acr-error">{t.mailFailed}</p>}
                    <div className="acr-actions">
                        {onGoProjects && (
                            <button type="button" className="acr-line" aria-label={t.toProjects} onClick={onGoProjects}>
                                {lineLabel(t.toProjects, "acr-line-txt")}
                                <svg className="acr-line-arrow" viewBox="0 0 26 26" aria-hidden="true"><path d="M4 13h18M15 6l7 7-7 7" /></svg>
                            </button>
                        )}
                        <button type="button" className="acr-text-btn" onClick={reset}>{t.another}</button>
                    </div>
                </div>
            ) : (
                <form className="acr-form" onSubmit={submit} noValidate autoComplete="off">
                    <label className="acr-field" htmlFor={`${id}-c`}>
                        <span className="acr-field-label">{t.clientName}</span>
                        <input id={`${id}-c`} className="acr-input" maxLength={120} value={clientName} onChange={(e) => setClientName(e.target.value)} />
                    </label>
                    <label className="acr-field" htmlFor={`${id}-p`}>
                        <span className="acr-field-label">{t.projectName}</span>
                        <input id={`${id}-p`} className="acr-input" maxLength={120} value={projectName} onChange={(e) => setProjectName(e.target.value)} />
                    </label>
                    <label className="acr-field acr-field--wide" htmlFor={`${id}-e`}>
                        <span className="acr-field-label">{t.email}</span>
                        <input id={`${id}-e`} className="acr-input" type="email" inputMode="email" autoComplete="off" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
                    </label>

                    <div className="acr-field acr-field--wide">
                        <label className="acr-field-label" htmlFor={`${id}-pw`}>{t.password}</label>
                        <span className="acr-field-hint">{t.passwordNote}</span>
                        <div className="acr-pass">
                            <input
                                id={`${id}-pw`}
                                className="acr-input"
                                type={showPass ? "text" : "password"}
                                autoComplete="new-password"
                                maxLength={128}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                            />
                            <button type="button" className="acr-text-btn" onClick={() => setShowPass((s) => !s)}>{showPass ? t.hide : t.show}</button>
                            <button type="button" className="acr-text-btn" onClick={() => { setPassword(generatePassword()); setShowPass(true); }}>{t.generate}</button>
                        </div>
                        <ul className="acr-reqs">
                            {t.reqs.map((r, i) => <li key={r} className={reqs[i] ? "is-ok" : ""}>{r}</li>)}
                        </ul>
                    </div>

                    <div className="acr-field acr-field--wide">
                        <span className="acr-field-label" id={`${id}-l`}>{t.language}</span>
                        <div className="acr-choice" role="radiogroup" aria-labelledby={`${id}-l`}>
                            {LANDING_LOCALES.map((l) => (
                                <button key={l.code} type="button" role="radio" aria-checked={locale === l.code} className={`acr-choice-opt ${locale === l.code ? "is-on" : ""}`} onClick={() => setLocale(l.code)}>
                                    <span className="acr-choice-tag">{l.tag}</span>{l.name}
                                </button>
                            ))}
                        </div>
                    </div>

                    <label className="acr-field" htmlFor={`${id}-pin`}>
                        <span className="acr-field-label">{t.pin}</span>
                        <input
                            id={`${id}-pin`}
                            className="acr-input acr-input--pin"
                            type="password"
                            inputMode="numeric"
                            autoComplete="off"
                            maxLength={4}
                            value={pin}
                            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                        />
                    </label>

                    <div className="acr-submit">
                        <button type="submit" className="acr-line acr-line--xl" aria-label={sending ? t.submitting : t.submit} disabled={sending}>
                            {lineLabel(sending ? t.submitting : t.submit, "acr-line-txt")}
                            <svg className="acr-line-arrow" viewBox="0 0 26 26" aria-hidden="true"><path d="M4 13h18M15 6l7 7-7 7" /></svg>
                        </button>
                        {error && <p className="acr-error" role="alert">{error}</p>}
                    </div>
                </form>
            )}
        </section>
    );
}