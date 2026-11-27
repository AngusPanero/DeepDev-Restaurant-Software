import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import axios, { type AxiosResponse } from "axios";
import Loader from "../loader/Loader";
import { UseTheme } from "../contexts/ThemeContext";
import {
    UseLanguage,
    pickOnboarding,
    type OnbFieldKey,
    type OnbReason,
    type OnbReview,
    type OnbStage,
    type OnboardingTexts,
} from "../contexts/LanguageContext";
import {
    BELL_REFRESH_EVENT,
    BellIcon,
    PALETTES,
    PalettePreview,
    bellPanelPos,
    SECTION_DEFS,
    STAGE_ORDER,
    checklist,
    fill,
    formatDate,
    isHttpsUrl,
    lineLabel,
    type FieldDef,
    type OnbData,
    type OnbValue,
} from "./ProjectOnboarding";
import "./AdminProjects.css";

// ═══════════════════════════════════════════════════════════════════════════════
//  INICIO DE PROYECTOS — panel del admin (/admin → pestaña Proyectos)
// ═══════════════════════════════════════════════════════════════════════════════
// - Las lecturas pasan por adminMiddleware + requireFreshAdmin.
// - TODA acción (estado, revisión, mensaje, borrar, restaurar, recordatorios,
//   exportar, marcar avisos) va firmada: el back verifica la clave en cada pedido.
// - La clave se recuerda solo en memoria (nunca en storage) durante SIGN_TTL_MS
//   para no pedirla en cada tilde de un recordatorio. Con 0 se pide siempre.

const API = import.meta.env.VITE_API_URL;
const SIGN_TTL_MS = 5 * 60 * 1000;
const POLL_MS = 60000;
const TAB_KEY = "dd_admin_onboarding_tab";

type Tab = OnbStage | "deleted";
const TABS: Tab[] = ["deposit", "development", "final", "done", "deleted"];
const REASONS: OnbReason[] = ["budget", "design", "scope", "incomplete", "other"];

interface ListItem {
    id: string;
    clientName: string;
    projectName: string;
    clientEmail: string;
    stage: OnbStage;
    reviewStatus: OnbReview;
    adminUnread: boolean;
    submittedAt: string | null;
    updatedAt: string;
    createdAt: string;
    deletedAt: string | null;
    progress: number;
}
interface Submission {
    id: string;
    at: string;
    changed: OnbFieldKey[];
    data: OnbData;
    review: { status: "pending" | "accepted" | "rejected"; reason: OnbReason | null; message: string | null; at: string | null };
}
interface Task { id: string; title: string; description: string; done: boolean; createdAt: string; doneAt: string | null }
export interface AdminProject {
    id: string;
    clientUid: string;
    clientEmail: string;
    clientName: string;
    projectName: string;
    language: string;
    stage: OnbStage;
    deletedAt: string | null;
    deleteReason: string | null;
    submitted: OnbData | null;
    submittedAt: string | null;
    draftUpdatedAt: string | null;
    reviewStatus: OnbReview;
    adminUnread: boolean;
    submissions: Submission[];
    terms: { version: string; acceptedAt: string; ip: string | null; language: string | null }[];
    messages: { id: string; text: string; at: string }[];
    tasks?: Task[];
    createdAt: string;
    updatedAt: string;
}
interface InboxEvent { id: string; projectId: string; projectName: string; clientName: string; type: "submitted" | "created"; at: string; unread: boolean }

const readTab = (): Tab => {
    try {
        const v = localStorage.getItem(TAB_KEY);
        return TABS.includes(v as Tab) ? (v as Tab) : "deposit";
    } catch {
        return "deposit";
    }
};

// ─── Formato de valores (pantalla y exportación) ─────────────────────────────
const FIELD_DEFS: Partial<Record<OnbFieldKey, FieldDef>> = Object.fromEntries(
    SECTION_DEFS.flatMap((s) => s.fields.map((f) => [f.key, f]))
);

function plainValue(key: OnbFieldKey, value: OnbValue | undefined, T: OnboardingTexts): string {
    const def = FIELD_DEFS[key];
    if (value === undefined || value === "" || (Array.isArray(value) && value.length === 0)) return "";
    if (key === "paletteId" && typeof value === "string") {
        const i = PALETTES.findIndex((p) => p.id === value);
        return i >= 0 ? `${T.palettes.names[i]} (${PALETTES[i].colors.join(" · ")})` : value;
    }
    if (def?.group) {
        const labels = T.options[def.group] as Record<string, string>;
        return Array.isArray(value) ? value.map((v) => labels[v] ?? v).join(", ") : labels[value] ?? value;
    }
    return Array.isArray(value) ? value.join(", ") : value;
}

function ValueView({ k, value, T }: { k: OnbFieldKey; value: OnbValue | undefined; T: OnboardingTexts }) {
    const text = plainValue(k, value, T);
    if (!text) return <span className="ap-value is-empty">{T.admin.noValue}</span>;
    if (FIELD_DEFS[k]?.type === "url") {
        return isHttpsUrl(value)
            ? <a className="ap-value ap-value-link" href={value} target="_blank" rel="noopener noreferrer nofollow">{value} ↗</a>
            : <span className="ap-value">{text}</span>;
    }
    if (k === "paletteId" && typeof value === "string") {
        const p = PALETTES.find((x) => x.id === value);
        return (
            <span className="ap-value">
                {p && <span className="ap-sw" aria-hidden="true">{p.colors.map((c) => <i key={c} style={{ background: c }} />)}</span>}
                {text}
            </span>
        );
    }
    return <span className="ap-value">{text}</span>;
}

const labelOf = (k: OnbFieldKey, T: OnboardingTexts) => T.fields[k]?.label ?? k;

const escapeHtml = (s: string) =>
    s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));

// ─── Documento exportable (HTML autocontenido, se imprime a PDF) ─────────────
function buildDossier(p: AdminProject, T: OnboardingTexts, language: string): string {
    const e = escapeHtml;
    const data = p.submitted ?? {};
    const t = T.admin;
    const row = (k: OnbFieldKey) => {
        const v = data[k];
        const txt = plainValue(k, v, T);
        const cell = FIELD_DEFS[k]?.type === "url" && isHttpsUrl(v)
            ? `<a href="${e(v)}">${e(v)}</a>`
            : e(txt || "—").replace(/\n/g, "<br>");
        return `<tr><th>${e(labelOf(k, T))}</th><td>${cell}</td></tr>`;
    };
    const sections = SECTION_DEFS.map((s, i) => {
        const keys = s.fields.map((f) => f.key);
        if (s.id === "identity") keys.push("customPalette");
        const pal = s.id === "identity" ? PALETTES.find((x) => x.id === data.paletteId) : null;
        const sw = pal ? `<p class="sw">${pal.colors.map((c) => `<span style="background:${c}"></span>${c}`).join("")}</p>` : "";
        return `<section><h2><span>${String(i + 1).padStart(2, "0")}</span>${e(T.sections[s.id].title)}</h2><table>${keys.map(row).join("")}</table>${sw}</section>`;
    }).join("");
    const subs = p.submissions.map((s, i) =>
        `<tr><td>${i + 1}</td><td>${e(formatDate(s.at, language))}</td><td>${s.changed.length}</td><td>${e(T.review[s.review.status])}</td><td>${e(s.review.reason ? T.reasons[s.review.reason] : "")}</td><td>${e(s.review.message ?? "").replace(/\n/g, "<br>")}</td></tr>`
    ).join("");
    const terms = p.terms.map((x) => `<tr><td>v${e(x.version)}</td><td>${e(formatDate(x.acceptedAt, language))}</td><td>${e(x.ip ?? "")}</td><td>${e(x.language ?? "")}</td></tr>`).join("");
    const msgs = p.messages.map((m) => `<tr><td>${e(formatDate(m.at, language))}</td><td>${e(m.text).replace(/\n/g, "<br>")}</td></tr>`).join("");
    const checks = checklist(data).map((ok, i) => `<li class="${ok ? "ok" : ""}"><span>${String(i + 1).padStart(2, "0")}</span>${e(T.checklist[i])}</li>`).join("");

    return `<!doctype html><html lang="${e(language)}"><head><meta charset="utf-8"><title>${e(p.projectName)} · ${e(t.exportDoc.title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<link href="https://fonts.googleapis.com/css2?family=Funnel+Display:wght@500;600&family=Geist:wght@400;500&display=swap" rel="stylesheet">
<style>
body{margin:0;padding:48px clamp(20px,5vw,72px);font:15px/1.55 Geist,system-ui,sans-serif;color:#0A1421;background:#fff}
header{border-bottom:1px solid #0A142124;padding-bottom:28px;margin-bottom:12px}
.brand{font:600 20px/1 'Funnel Display',Geist,sans-serif;letter-spacing:-.03em;margin:0 0 36px}.brand b{color:#2F78E8;font-weight:600}
.k{color:#2F78E8;font-size:13px;margin:0 0 8px}h1{font:500 44px/.95 'Funnel Display',Geist,sans-serif;letter-spacing:-.045em;margin:0 0 18px}
.meta{display:flex;flex-wrap:wrap;gap:6px 28px;color:#0A1421A0;font-size:14px;margin:0}
h2{font:500 22px/1.1 'Funnel Display',Geist,sans-serif;letter-spacing:-.02em;margin:40px 0 12px;display:flex;gap:14px;align-items:baseline}h2 span{color:#2F78E8;font-size:14px}
table{width:100%;border-collapse:collapse}th,td{text-align:left;vertical-align:top;padding:10px 12px 10px 0;border-bottom:1px solid #0A142120;font-weight:400}
th{width:32%;color:#0A1421A0;font-size:13px}td{word-break:break-word}a{color:#2F78E8}
.sw{display:flex;gap:18px;font-size:13px;color:#0A1421A0}.sw span{display:inline-block;width:12px;height:12px;margin-right:6px;vertical-align:-1px;box-shadow:inset 0 0 0 1px #0002}
ol{list-style:none;padding:0;margin:0;columns:2 260px}li{padding:8px 0;border-bottom:1px solid #0A142120;color:#0A142180;break-inside:avoid}li span{color:#0A142150;margin-right:10px;font-size:12px}li.ok{color:#0A1421}li.ok span{color:#2F78E8}
thead td{color:#0A1421A0;font-size:12px}footer{margin-top:48px;color:#0A142170;font-size:12px}
@media print{body{padding:0}a{color:#0A1421}section{break-inside:avoid-page}}
</style></head><body>
<header><p class="brand">Deep<b>Dev</b></p><p class="k">${e(t.exportDoc.title)}</p><h1>${e(p.projectName)}</h1>
<p class="meta"><span>${e(t.exportDoc.client)}: ${e(p.clientName)} · ${e(p.clientEmail)}</span><span>${e(t.exportDoc.stage)}: ${e(T.stages[p.stage])}</span><span>${e(T.review[p.reviewStatus])}</span><span>${e(fill(t.exportDoc.generated, { date: formatDate(new Date().toISOString(), language) }))}</span></p></header>
<section><h2><span>✓</span>${e(T.client.checklistTitle)}</h2><ol>${checks}</ol></section>
${sections}
<section><h2><span>·</span>${e(t.exportDoc.submissions)}</h2><table><thead><tr><td>#</td><td></td><td>±</td><td></td><td></td><td></td></tr></thead>${subs}</table></section>
<section><h2><span>·</span>${e(t.exportDoc.terms)}</h2><table>${terms}</table></section>
${msgs ? `<section><h2><span>·</span>${e(t.exportDoc.messages)}</h2><table>${msgs}</table></section>` : ""}
<footer>DeepDev Studio · www.deepdev.com.ar</footer>
</body></html>`;
}

// ═══════════════════════════════════════════════════════════════════════════════
//  FIRMA (SignPin) — pide la clave y reintenta si es incorrecta
// ═══════════════════════════════════════════════════════════════════════════════
type PinPrompt = { resolve: (pin: string | null) => void; error?: string };

function useSigner(t: OnboardingTexts["admin"], language: string) {
    const cache = useRef<{ pin: string; until: number } | null>(null);
    const [prompt, setPrompt] = useState<PinPrompt | null>(null);
    const tRef = useRef(t);
    tRef.current = t;

    const ask = (error?: string) => new Promise<string | null>((resolve) => setPrompt({ resolve, error }));

    const run = useCallback(async <R,>(fn: (pin: string) => Promise<R>): Promise<R | null> => {
        let error: string | undefined;
        for (let attempt = 0; attempt < 6; attempt++) {
            let pin = !error && cache.current && cache.current.until > Date.now() ? cache.current.pin : null;
            if (!pin) {
                pin = await ask(error);
                setPrompt(null);
                if (!pin) return null;
            }
            try {
                const out = await fn(pin);
                cache.current = SIGN_TTL_MS > 0 ? { pin, until: Date.now() + SIGN_TTL_MS } : null;
                return out;
            } catch (err) {
                const data = axios.isAxiosError(err) ? err.response?.data : null;
                if (data?.message === "CLAVE_INCORRECTA") {
                    cache.current = null;
                    error = typeof data.remaining === "number" ? fill(tRef.current.pinWrongLeft, { n: data.remaining }) : tRef.current.pinWrong;
                    continue;
                }
                if (data?.message === "CLAVE_BLOQUEADA") {
                    cache.current = null;
                    const time = data.lockedUntil
                        ? new Intl.DateTimeFormat(language, { hour: "2-digit", minute: "2-digit" }).format(new Date(data.lockedUntil))
                        : "—";
                    throw new Error(fill(tRef.current.pinLocked, { time }));
                }
                if (data?.message === "CLAVE_NO_CONFIGURADA" || data?.message === "ERROR_INTERNO") {
                    throw new Error(tRef.current.pinError);
                }
                throw err;
            }
        }
        return null;
    }, [language]);

    // Al desmontar el panel se olvida la clave
    useEffect(() => () => { cache.current = null; }, []);

    return { run, prompt };
}

function PinDialog({ prompt, t }: { prompt: PinPrompt; t: OnboardingTexts["admin"] }) {
    const [pin, setPin] = useState("");
    const id = useId();
    const inputRef = useRef<HTMLInputElement | null>(null);
    useEffect(() => { inputRef.current?.focus(); }, []);
    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (/^\d{4}$/.test(pin)) prompt.resolve(pin);
    };
    return (
        <div className="ap-pin-layer" role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} onKeyDown={(e) => { if (e.key === "Escape") prompt.resolve(null); }}>
            <form className="ap-pin" onSubmit={submit}>
                <p className="ap-pin-title" id={`${id}-t`}>{t.signTitle}</p>
                <p className="ap-pin-hint">{t.signHint}</p>
                <input
                    ref={inputRef}
                    className="ap-pin-input"
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    pattern="\d{4}"
                    maxLength={4}
                    value={pin}
                    aria-label={t.signTitle}
                    aria-invalid={prompt.error ? true : undefined}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                />
                {prompt.error && <p className="ap-pin-error" role="alert">{prompt.error}</p>}
                <div className="ap-pin-actions">
                    <button type="submit" className="ap-line" aria-label={t.signConfirm} disabled={pin.length !== 4}>{lineLabel(t.signConfirm, "ap-line-txt")}</button>
                    <button type="button" className="ap-text-btn" onClick={() => prompt.resolve(null)}>{t.signCancel}</button>
                </div>
            </form>
        </div>
    );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  BLOQUES DEL DETALLE
// ═══════════════════════════════════════════════════════════════════════════════
function ReviewPanel({ project, T, language, busy, onReview }: {
    project: AdminProject;
    T: OnboardingTexts;
    language: string;
    busy: boolean;
    onReview: (submissionId: string, status: "accepted" | "rejected", reason: OnbReason | null, message: string) => Promise<boolean>;
}) {
    const t = T.admin;
    const subs = project.submissions;
    const [idx, setIdx] = useState(subs.length - 1);
    const [status, setStatus] = useState<"accepted" | "rejected" | "">("");
    const [reason, setReason] = useState<OnbReason | "">("");
    const [message, setMessage] = useState("");
    const msgId = useId();

    useEffect(() => { setIdx(project.submissions.length - 1); }, [project.id, project.submissions.length]);

    if (!subs.length) return <p className="ap-muted">{t.noSubmission}</p>;
    const sub = subs[Math.min(Math.max(idx, 0), subs.length - 1)];
    const prev = idx > 0 ? subs[idx - 1].data : {};
    const canSend = status === "accepted" || (status === "rejected" && reason !== "" && (reason !== "other" || message.trim().length > 0));

    const send = async (e: FormEvent) => {
        e.preventDefault();
        if (!canSend || !status) return;
        const ok = await onReview(sub.id, status, status === "rejected" ? (reason as OnbReason) : null, message.trim());
        if (ok) { setStatus(""); setReason(""); setMessage(""); }
    };

    return (
        <div className="ap-review">
            <ul className="ap-subs">
                {[...subs].map((s, i) => ({ s, i })).reverse().map(({ s, i }) => (
                    <li key={s.id}>
                        <button type="button" className={`ap-sub ${i === idx ? "is-on" : ""}`} aria-pressed={i === idx} onClick={() => setIdx(i)}>
                            <span className="ap-sub-n">{fill(t.submission, { n: i + 1 })}</span>
                            <span className="ap-sub-date">{formatDate(s.at, language)}</span>
                            <span className="ap-sub-ch">{fill(t.changedFields, { n: s.changed.length })}</span>
                            <span className={`ap-sub-st is-${s.review.status}`}>{T.review[s.review.status]}</span>
                        </button>
                    </li>
                ))}
            </ul>

            <div className="ap-diff">
                <div className="ap-diff-head" aria-hidden="true">
                    <span />
                    <span>{t.before}</span>
                    <span>{t.after}</span>
                </div>
                {sub.changed.map((k) => (
                    <div key={k} className="ap-diff-row">
                        <span className="ap-diff-label">{labelOf(k, T)}</span>
                        <span className="ap-diff-before"><ValueView k={k} value={prev[k]} T={T} /></span>
                        <span className="ap-diff-after"><ValueView k={k} value={sub.data[k]} T={T} /></span>
                    </div>
                ))}
            </div>

            {sub.review.status !== "pending" && (
                <p className="ap-review-done">
                    <span className="ap-dash" aria-hidden="true" />
                    {T.review[sub.review.status]}
                    {sub.review.reason ? ` · ${T.reasons[sub.review.reason]}` : ""}
                    {sub.review.at ? ` · ${formatDate(sub.review.at, language)}` : ""}
                    {sub.review.message && <span className="ap-review-msg">{sub.review.message}</span>}
                </p>
            )}

            <form className="ap-review-form" onSubmit={send}>
                <div className="ap-choice" role="radiogroup" aria-label={t.reviewTitle}>
                    {(["accepted", "rejected"] as const).map((s) => (
                        <button key={s} type="button" role="radio" aria-checked={status === s} className={`ap-choice-opt ${status === s ? "is-on" : ""} is-${s}`} onClick={() => setStatus(s)}>
                            {s === "accepted" ? t.accept : t.reject}
                        </button>
                    ))}
                </div>
                {status === "rejected" && (
                    <div className="ap-field">
                        <span className="ap-field-label">{t.reasonLabel}</span>
                        <div className="ap-choice ap-choice--rows" role="radiogroup" aria-label={t.reasonLabel}>
                            {REASONS.map((r, i) => (
                                <button key={r} type="button" role="radio" aria-checked={reason === r} className={`ap-choice-opt ${reason === r ? "is-on" : ""}`} onClick={() => setReason(r)}>
                                    <span className="ap-choice-num">{String(i + 1).padStart(2, "0")}</span>{T.reasons[r]}
                                </button>
                            ))}
                        </div>
                    </div>
                )}
                {status && (
                    <label className="ap-field" htmlFor={msgId}>
                        <span className="ap-field-label">{t.messageLabel}</span>
                        <textarea id={msgId} className="ap-input ap-input--area" rows={3} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} />
                    </label>
                )}
                {status && (
                    <button type="submit" className="ap-line" aria-label={t.send} disabled={!canSend || busy}>
                        {lineLabel(t.send, "ap-line-txt")}
                    </button>
                )}
            </form>
        </div>
    );
}

function TasksBoard({ tasks, t, busy, onAdd, onToggle, onDelete }: {
    tasks: Task[];
    t: OnboardingTexts["admin"];
    busy: boolean;
    onAdd: (title: string, description: string) => Promise<boolean>;
    onToggle: (task: Task) => void;
    onDelete: (task: Task) => void;
}) {
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const id = useId();
    const todo = tasks.filter((x) => !x.done);
    const done = tasks.filter((x) => x.done);

    const add = async (e: FormEvent) => {
        e.preventDefault();
        if (!title.trim()) return;
        if (await onAdd(title.trim(), description.trim())) { setTitle(""); setDescription(""); }
    };

    const column = (label: string, items: Task[]) => (
        <div className="ap-col">
            <p className="ap-col-title">{label}<sup>{items.length}</sup></p>
            {items.length === 0 ? <p className="ap-muted">{t.noTasks}</p> : (
                <ul className="ap-tasks">
                    {items.map((task) => (
                        <li key={task.id} className={`ap-task ${task.done ? "is-done" : ""}`}>
                            <button type="button" className="ap-task-check" role="checkbox" aria-checked={task.done} aria-label={task.title} disabled={busy} onClick={() => onToggle(task)}>
                                <span aria-hidden="true" />
                            </button>
                            <div className="ap-task-body">
                                <p className="ap-task-title">{task.title}</p>
                                {task.description && <p className="ap-task-desc">{task.description}</p>}
                            </div>
                            <button type="button" className="ap-text-btn ap-task-del" disabled={busy} onClick={() => onDelete(task)}>{t.deleteTask}</button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );

    return (
        <div className="ap-board">
            <form className="ap-task-form" onSubmit={add}>
                <label className="ap-field" htmlFor={`${id}-t`}>
                    <span className="ap-field-label">{t.taskTitle}</span>
                    <input id={`${id}-t`} className="ap-input" maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)} />
                </label>
                <label className="ap-field" htmlFor={`${id}-d`}>
                    <span className="ap-field-label">{t.taskDescription}</span>
                    <input id={`${id}-d`} className="ap-input" maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} />
                </label>
                <button type="submit" className="ap-line" aria-label={t.addTask} disabled={busy || !title.trim()}>{lineLabel(t.addTask, "ap-line-txt")}</button>
            </form>
            <div className="ap-cols">
                {column(t.todo, todo)}
                {column(t.done, done)}
            </div>
        </div>
    );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  CAMPANA DE AVISOS DEL ADMIN — vive en la barra del AdminDashboard y se ve
//  en todas las secciones. "Marcar como vistos" también va firmado.
// ═══════════════════════════════════════════════════════════════════════════════
export function AdminBell({ onOpenProject }: { onOpenProject?: (projectId: string) => void }) {
    const { theme } = UseTheme();
    const { texts, language } = UseLanguage();
    const t = pickOnboarding(texts, language).admin;
    const signer = useSigner(t, language);
    const [events, setEvents] = useState<InboxEvent[]>([]);
    const [open, setOpen] = useState(false);
    const [pos, setPos] = useState({ top: 0, right: 12 });
    const [ring, setRing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const btnRef = useRef<HTMLButtonElement | null>(null);
    const panelRef = useRef<HTMLDivElement | null>(null);
    const prevUnread = useRef(0);
    const panelId = useId();

    const load = useCallback(async () => {
        try {
            const res = await axios.get(`${API}/admin/onboarding/inbox`, { withCredentials: true, timeout: 60000 });
            setEvents(res.data.events ?? []);
        } catch {
            /* silencioso: se reintenta en el próximo ciclo */
        }
    }, []);

    useEffect(() => {
        load();
        const id = window.setInterval(() => { if (document.visibilityState === "visible") load(); }, POLL_MS);
        const onVisible = () => { if (document.visibilityState === "visible") load(); };
        document.addEventListener("visibilitychange", onVisible);
        window.addEventListener(BELL_REFRESH_EVENT, load);
        return () => {
            window.clearInterval(id);
            document.removeEventListener("visibilitychange", onVisible);
            window.removeEventListener(BELL_REFRESH_EVENT, load);
        };
    }, [load]);

    const unread = events.filter((e) => e.unread).length;

    useEffect(() => {
        if (unread > prevUnread.current) {
            setRing(true);
            const id = window.setTimeout(() => setRing(false), 1200);
            prevUnread.current = unread;
            return () => window.clearTimeout(id);
        }
        prevUnread.current = unread;
    }, [unread]);

    // Click afuera (salvo en el diálogo de firma), Escape y redimensionar
    useEffect(() => {
        if (!open) return;
        const onDown = (e: PointerEvent) => {
            const target = e.target as Node;
            if (btnRef.current?.contains(target) || panelRef.current?.contains(target)) return;
            if ((target as HTMLElement).closest?.(".ap-pin-layer")) return;
            setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !signer.prompt) { setOpen(false); btnRef.current?.focus(); } };
        const onMove = () => setPos(bellPanelPos(btnRef.current));
        document.addEventListener("pointerdown", onDown);
        window.addEventListener("keydown", onKey);
        window.addEventListener("resize", onMove);
        window.addEventListener("scroll", onMove, { passive: true });
        return () => {
            document.removeEventListener("pointerdown", onDown);
            window.removeEventListener("keydown", onKey);
            window.removeEventListener("resize", onMove);
            window.removeEventListener("scroll", onMove);
        };
    }, [open, signer.prompt]);

    const markSeen = async () => {
        setError(null);
        try {
            const res = await signer.run((pin) =>
                axios.post(`${API}/admin/onboarding/inbox/seen`, { pin }, { withCredentials: true, timeout: 30000 })
            );
            if (res) setEvents((list) => list.map((e) => ({ ...e, unread: false })));
        } catch (err) {
            setError(err instanceof Error && !axios.isAxiosError(err) ? err.message : t.actionError);
        }
    };

    const themeClass = theme === "light" ? "is-light" : "is-dark";

    return (
        <>
            <button
                ref={btnRef}
                type="button"
                className={`ap-bell ${themeClass} ${ring ? "is-ringing" : ""} ${unread > 0 ? "has-new" : ""}`}
                aria-label={unread > 0 ? `${t.inbox} (${unread})` : t.inbox}
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => { setPos(bellPanelPos(btnRef.current)); setOpen((o) => !o); }}
            >
                <BellIcon />
                {unread > 0 && <span className="ap-bell-count" aria-hidden="true">{unread > 9 ? "9+" : unread}</span>}
            </button>
            {open && typeof document !== "undefined" && createPortal(
                <div ref={panelRef} id={panelId} className={`ap-bell-panel ${themeClass}`} style={{ top: pos.top, right: pos.right }} role="region" aria-label={t.inbox}>
                    <p className="ap-bell-title">{t.inbox}{unread > 0 && <sup>{unread}</sup>}</p>
                    {events.length === 0 ? (
                        <p className="ap-bell-empty">{t.inboxEmpty}</p>
                    ) : (
                        <ul className="ap-bell-list">
                            {events.map((ev) => (
                                <li key={ev.id}>
                                    <button type="button" className={`ap-bell-item ${ev.unread ? "is-new" : ""}`} onClick={() => { setOpen(false); onOpenProject?.(ev.projectId); }}>
                                        <span className="ap-bell-txt">{fill(t.inboxTypes[ev.type], { client: ev.clientName })} · {ev.projectName}</span>
                                        <span className="ap-bell-meta">{formatDate(ev.at, language)}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                    {error && <p className="ap-bell-error" role="alert">{error}</p>}
                    {unread > 0 && <button type="button" className="ap-bell-read" onClick={markSeen}>{t.markSeen}</button>}
                </div>,
                document.body
            )}
            {signer.prompt && createPortal(
                <div className={`ap ${theme === "light" ? "ap--light" : "ap--dark"} ap-pin-host`}>
                    <PinDialog key={signer.prompt.error ?? "pin"} prompt={signer.prompt} t={t} />
                </div>,
                document.body
            )}
        </>
    );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  COMPONENTE
// ═══════════════════════════════════════════════════════════════════════════════
export default function AdminProjects({ onNewClient, openProjectId, onOpened }: {
    onNewClient?: () => void;
    openProjectId?: string | null;   // lo manda la campana del AdminDashboard
    onOpened?: () => void;
}) {
    const { theme } = UseTheme();
    const { texts, language } = UseLanguage();
    const T = pickOnboarding(texts, language);
    const t = T.admin;
    const signer = useSigner(t, language);

    const [tab, setTab] = useState<Tab>(readTab);
    const [list, setList] = useState<ListItem[]>([]);
    const [counts, setCounts] = useState<Record<Tab, number>>({ deposit: 0, development: 0, final: 0, done: 0, deleted: 0 });
    const [unreadTabs, setUnreadTabs] = useState<Record<Tab, number>>({ deposit: 0, development: 0, final: 0, done: 0, deleted: 0 });
    const [listState, setListState] = useState<"loading" | "ok" | "error">("loading");
    const [selected, setSelected] = useState<string | null>(null);
    const [detail, setDetail] = useState<AdminProject | null>(null);
    const [detailState, setDetailState] = useState<"idle" | "loading" | "ok" | "error">("idle");
    const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [confirmRemove, setConfirmRemove] = useState(false);
    const [removeReason, setRemoveReason] = useState("");
    const [message, setMessage] = useState("");
    const baseId = useId();

    const loadList = useCallback(async (which: Tab, quiet = false) => {
        if (!quiet) setListState("loading");
        try {
            const res = await axios.get(`${API}/admin/onboarding/projects`, { params: { tab: which }, withCredentials: true, timeout: 60000 });
            setList(res.data.projects ?? []);
            setCounts(res.data.counts);
            setUnreadTabs(res.data.unread);
            setListState("ok");
        } catch {
            if (!quiet) setListState("error");
        }
    }, []);

    const loadDetail = useCallback(async (id: string) => {
        setDetailState("loading");
        try {
            const res = await axios.get(`${API}/admin/onboarding/projects/${id}`, { withCredentials: true, timeout: 60000 });
            setDetail(res.data.project);
            setDetailState("ok");
        } catch {
            setDetailState("error");
        }
    }, []);

    useEffect(() => { loadList(tab); }, [tab, loadList]);
    useEffect(() => {
        const id = window.setInterval(() => {
            if (document.visibilityState === "visible") loadList(tab, true);
        }, POLL_MS);
        return () => window.clearInterval(id);
    }, [tab, loadList]);

    // Click en un aviso de la campana: abre ese proyecto
    useEffect(() => {
        if (!openProjectId) return;
        open(openProjectId);
        onOpened?.();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [openProjectId]);

    const selectTab = (next: Tab) => {
        setTab(next);
        setSelected(null);
        setDetail(null);
        try { localStorage.setItem(TAB_KEY, next); } catch { /* sin storage */ }
    };

    const open = (id: string) => {
        setSelected(id);
        setNotice(null);
        setConfirmRemove(false);
        setMessage("");
        loadDetail(id);
        window.scrollTo({ top: 0, behavior: "smooth" });
    };

    const close = () => {
        setSelected(null);
        setDetail(null);
        setDetailState("idle");
        loadList(tab, true);
    };

    // ── Acciones firmadas ────────────────────────────────────────────────────
    const errText = (err: unknown) => (err instanceof Error && !axios.isAxiosError(err) ? err.message : t.actionError);
    const send = (method: "post" | "patch", path: string, body: Record<string, unknown> = {}) =>
        (pin: string) => axios[method](`${API}${path}`, { ...body, pin }, { withCredentials: true, timeout: 30000 });

    const act = async (key: string, call: (pin: string) => Promise<AxiosResponse>, okText?: string): Promise<AxiosResponse | null> => {
        setBusy(key);
        setNotice(null);
        try {
            const res = await signer.run(call);
            if (!res) return null;
            if (res.data?.project) setDetail(res.data.project);
            if (okText) setNotice({ text: okText });
            loadList(tab, true);
            window.dispatchEvent(new Event(BELL_REFRESH_EVENT)); // la campana se actualiza
            return res;
        } catch (err) {
            setNotice({ text: errText(err), error: true });
            return null;
        } finally {
            setBusy(null);
        }
    };

    const pid = detail?.id ?? "";
    const moveStage = (stage: OnbStage) => act(`stage-${stage}`, send("post", `/admin/onboarding/projects/${pid}/stage`, { stage }), `${t.moveTo}: ${T.stages[stage]}`);
    const review = async (submissionId: string, status: "accepted" | "rejected", reason: OnbReason | null, msg: string) =>
        !!(await act("review", send("post", `/admin/onboarding/projects/${pid}/review`, { submissionId, status, reason, message: msg }), t.sent));
    const sendMessage = async (e: FormEvent) => {
        e.preventDefault();
        if (!message.trim()) return;
        if (await act("message", send("post", `/admin/onboarding/projects/${pid}/message`, { text: message.trim() }), t.messageSent)) setMessage("");
    };
    const remove = async () => {
        if (await act("remove", send("post", `/admin/onboarding/projects/${pid}/delete`, { reason: removeReason.trim() }))) {
            setConfirmRemove(false);
            setRemoveReason("");
        }
    };
    const restore = () => act("restore", send("post", `/admin/onboarding/projects/${pid}/restore`));
    const addTask = async (title: string, description: string) =>
        !!(await act("task", send("post", `/admin/onboarding/projects/${pid}/tasks`, { title, description })));
    const toggleTask = (task: Task) => act("task", send("patch", `/admin/onboarding/projects/${pid}/tasks/${task.id}`, { done: !task.done }));
    const deleteTask = (task: Task) => act("task", send("post", `/admin/onboarding/projects/${pid}/tasks/${task.id}/delete`));

    const exportDoc = async () => {
        if (!detail) return;
        const res = await act("export", send("post", `/admin/onboarding/projects/${pid}/export`));
        if (!res?.data?.project) return;
        const html = buildDossier(res.data.project as AdminProject, T, language);
        const blob = new Blob([html], { type: "text/html;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        const slug = detail.projectName.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "proyecto";
        a.href = url;
        a.download = `deepdev-onboarding-${slug}-${new Date().toISOString().slice(0, 10)}.html`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    };

    const latestChanged = useMemo(() => {
        const s = detail?.submissions;
        return new Set(s && s.length ? s[s.length - 1].changed : []);
    }, [detail]);

    const themeClass = theme === "light" ? "ap--light" : "ap--dark";

    // ── Render ───────────────────────────────────────────────────────────────
    const header = (
        <header className="ap-head">
            <div className="ap-head-top">
                <p className="ap-label">
                    <span className="ap-label-num">02</span>
                    <span className="ap-label-slash" aria-hidden="true">/</span>
                    {t.kicker}
                </p>
                <div className="ap-head-actions">
                    {onNewClient && (
                        <button type="button" className="ap-line" aria-label={t.newClient} onClick={onNewClient}>
                            {lineLabel(t.newClient, "ap-line-txt")}
                            <svg className="ap-line-arrow" viewBox="0 0 26 26" aria-hidden="true"><path d="M4 13h18M15 6l7 7-7 7" /></svg>
                        </button>
                    )}
                </div>
            </div>
            <h1 className="ap-title">{t.title}</h1>

            <nav className="ap-tabs" role="tablist" aria-label={t.kicker}>
                {TABS.map((x) => (
                    <button key={x} type="button" role="tab" aria-selected={tab === x} className={`ap-tab ${tab === x ? "is-on" : ""}`} onClick={() => selectTab(x)}>
                        {t.tabs[x]}
                        <sup className="ap-tab-count">{counts[x]}</sup>
                        {unreadTabs[x] > 0 && <span className="ap-tab-new" aria-label={t.changed} />}
                    </button>
                ))}
            </nav>
        </header>
    );

    const noticeNode = notice && (
        <p className={`ap-notice ${notice.error ? "is-error" : ""}`} role={notice.error ? "alert" : "status"}>
            <span className="ap-dash" aria-hidden="true" />{notice.text}
        </p>
    );

    let body: ReactNode;
    if (selected) {
        if (detailState === "loading" || (detailState !== "error" && !detail)) body = <Loader />;
        else if (detailState === "error" || !detail) body = <p className="ap-muted">{t.loadError}</p>;
        else {
            const d = detail;
            const data = d.submitted ?? {};
            const pal = PALETTES.find((p) => p.id === data.paletteId);
            const history = [
                ...d.submissions.map((s, i) => ({ at: s.at, text: `${fill(t.submission, { n: i + 1 })} · ${fill(t.changedFields, { n: s.changed.length })} · ${T.review[s.review.status]}` })),
                ...d.terms.map((x) => ({ at: x.acceptedAt, text: `${fill(t.termsAccepted, { v: x.version })}${x.ip ? ` · IP ${x.ip}` : ""}` })),
                ...d.messages.map((m) => ({ at: m.at, text: `${t.messageTitle}: ${m.text}` })),
            ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

            body = (
                <article className="ap-detail" aria-labelledby={`${baseId}-name`}>
                    <button type="button" className="ap-text-btn ap-back" onClick={close}>← {t.back}</button>

                    <div className="ap-detail-head">
                        <h2 className="ap-detail-title" id={`${baseId}-name`}>{d.projectName}</h2>
                        <p className="ap-detail-meta">
                            <span>{d.clientName}</span>
                            <a href={`mailto:${d.clientEmail}`}>{d.clientEmail}</a>
                            <span>{T.stages[d.stage]}</span>
                            <span>{T.review[d.reviewStatus]}</span>
                            {d.deletedAt && <span className="is-error">{fill(t.deletedOn, { date: formatDate(d.deletedAt, language, false) })}</span>}
                        </p>
                    </div>

                    {noticeNode}

                    {/* Acciones */}
                    <div className="ap-actions">
                        {!d.deletedAt && (
                            <div className="ap-actions-group">
                                <span className="ap-field-label">{t.moveTo}</span>
                                <div className="ap-stage-row">
                                    {STAGE_ORDER.map((s, i) => (
                                        <button
                                            key={s}
                                            type="button"
                                            className={`ap-stage ${s === d.stage ? "is-now" : ""}`}
                                            disabled={s === d.stage || busy !== null}
                                            aria-current={s === d.stage ? "step" : undefined}
                                            onClick={() => moveStage(s)}
                                        >
                                            <span className="ap-choice-num">{String(i + 1).padStart(2, "0")}</span>{T.stages[s]}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                        <div className="ap-actions-row">
                            <button type="button" className="ap-line" aria-label={t.export} disabled={busy !== null} onClick={exportDoc}>
                                {lineLabel(busy === "export" ? t.exporting : t.export, "ap-line-txt")}
                                <svg className="ap-line-arrow" viewBox="0 0 26 26" aria-hidden="true"><path d="M13 4v16M6 13l7 7 7-7" /></svg>
                            </button>
                            {d.deletedAt ? (
                                <button type="button" className="ap-line" aria-label={t.restore} disabled={busy !== null} onClick={restore}>{lineLabel(t.restore, "ap-line-txt")}</button>
                            ) : !confirmRemove ? (
                                <button type="button" className="ap-text-btn ap-danger" onClick={() => setConfirmRemove(true)}>{t.remove}</button>
                            ) : null}
                        </div>
                        {confirmRemove && !d.deletedAt && (
                            <div className="ap-remove">
                                <p className="ap-muted">{t.removeConfirm}</p>
                                <label className="ap-field" htmlFor={`${baseId}-rr`}>
                                    <span className="ap-field-label">{t.removeReason}</span>
                                    <input id={`${baseId}-rr`} className="ap-input" maxLength={500} value={removeReason} onChange={(e) => setRemoveReason(e.target.value)} />
                                </label>
                                <div className="ap-actions-row">
                                    <button type="button" className="ap-line ap-line--danger" aria-label={t.confirm} disabled={busy !== null} onClick={remove}>{lineLabel(t.confirm, "ap-line-txt")}</button>
                                    <button type="button" className="ap-text-btn" onClick={() => setConfirmRemove(false)}>{t.cancel}</button>
                                </div>
                            </div>
                        )}
                        {d.deleteReason && <p className="ap-muted">{t.removeReason}: {d.deleteReason}</p>}
                    </div>

                    {/* Revisión */}
                    <section className="ap-block">
                        <h3 className="ap-block-title"><span>01</span>{t.reviewTitle}</h3>
                        <ReviewPanel project={d} T={T} language={language} busy={busy !== null} onReview={review} />
                    </section>

                    {/* Recordatorios (solo en desarrollo) */}
                    {d.stage === "development" && !d.deletedAt && (
                        <section className="ap-block">
                            <h3 className="ap-block-title"><span>02</span>{t.tasksTitle}</h3>
                            <TasksBoard tasks={d.tasks ?? []} t={t} busy={busy !== null} onAdd={addTask} onToggle={toggleTask} onDelete={deleteTask} />
                        </section>
                    )}

                    {/* Mensaje */}
                    {!d.deletedAt && (
                        <section className="ap-block">
                            <h3 className="ap-block-title"><span>{d.stage === "development" ? "03" : "02"}</span>{t.messageTitle}</h3>
                            <form className="ap-message" onSubmit={sendMessage}>
                                <label className="ap-field" htmlFor={`${baseId}-msg`}>
                                    <span className="ap-field-label">{t.messagePlaceholder}</span>
                                    <textarea id={`${baseId}-msg`} className="ap-input ap-input--area" rows={3} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} />
                                </label>
                                <button type="submit" className="ap-line" aria-label={t.send} disabled={busy !== null || !message.trim()}>{lineLabel(t.send, "ap-line-txt")}</button>
                            </form>
                        </section>
                    )}

                    {/* Documentación */}
                    <section className="ap-block">
                        <h3 className="ap-block-title"><span>·</span>{t.dataTitle}</h3>
                        <ol className="ap-check">
                            {checklist(data).map((ok, i) => (
                                <li key={i} className={ok ? "is-done" : ""}><span className="ap-choice-num">{String(i + 1).padStart(2, "0")}</span>{T.checklist[i]}</li>
                            ))}
                        </ol>
                        {SECTION_DEFS.map((s, i) => {
                            const keys: OnbFieldKey[] = s.fields.map((f) => f.key);
                            if (s.id === "identity") keys.push("customPalette");
                            return (
                                <div key={s.id} className="ap-data-sec">
                                    <p className="ap-data-title"><span>{String(i + 1).padStart(2, "0")}</span>{T.sections[s.id].title}</p>
                                    <dl className="ap-data">
                                        {keys.map((k) => (
                                            <div key={k} className={`ap-data-row ${latestChanged.has(k) ? "is-changed" : ""}`}>
                                                <dt>{labelOf(k, T)}{latestChanged.has(k) && <em>{t.changedMark}</em>}</dt>
                                                <dd><ValueView k={k} value={data[k]} T={T} /></dd>
                                            </div>
                                        ))}
                                    </dl>
                                    {s.id === "identity" && pal && (
                                        <div className="ap-pal">
                                            <PalettePreview colors={pal.colors} mode="light" mock={T.palettes.mock} title={T.palettes.preview} />
                                            <PalettePreview colors={pal.colors} mode="dark" mock={T.palettes.mock} title={T.palettes.preview} />
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </section>

                    {/* Historial */}
                    <section className="ap-block">
                        <h3 className="ap-block-title"><span>·</span>{t.historyTitle}</h3>
                        <ul className="ap-history">
                            {history.map((h, i) => (
                                <li key={i}><span className="ap-history-date">{formatDate(h.at, language)}</span><span>{h.text}</span></li>
                            ))}
                        </ul>
                    </section>
                </article>
            );
        }
    } else if (listState === "loading") body = <Loader />;
    else if (listState === "error") body = <p className="ap-muted">{t.loadError}</p>;
    else if (list.length === 0) body = <p className="ap-empty">{t.empty}</p>;
    else body = (
        <ul className="ap-list" role="list">
            <li className="ap-list-head" aria-hidden="true">
                <span />
                <span>{t.cols.project}</span>
                <span>{t.cols.progress}</span>
                <span>{t.cols.review}</span>
                <span>{t.cols.updated}</span>
            </li>
            {list.map((p, i) => (
                <li key={p.id}>
                    <button type="button" className={`ap-row ${p.adminUnread ? "is-new" : ""}`} onClick={() => open(p.id)}>
                        <span className="ap-row-n">{String(i + 1).padStart(2, "0")}</span>
                        <span className="ap-row-main">
                            <span className="ap-row-name">{p.projectName}</span>
                            <span className="ap-row-sub">{p.clientName} · {p.clientEmail}</span>
                        </span>
                        <span className="ap-row-progress">
                            <span className="ap-row-num">{p.progress}<small>/10</small></span>
                            <span className="ap-row-bar" aria-hidden="true"><i style={{ transform: `scaleX(${p.progress / 10})` }} /></span>
                        </span>
                        <span className={`ap-row-review is-${p.reviewStatus}`}>
                            {p.adminUnread ? <><span className="ap-dash" aria-hidden="true" />{t.changed}</> : T.review[p.reviewStatus]}
                        </span>
                        <span className="ap-row-date">{formatDate(p.deletedAt ?? p.updatedAt, language, false)}</span>
                    </button>
                </li>
            ))}
        </ul>
    );

    return (
        <section className={`ap ${themeClass}`}>
            {header}
            {!selected && noticeNode}
            {body}
            {signer.prompt && <PinDialog key={signer.prompt.error ?? "pin"} prompt={signer.prompt} t={t} />}
        </section>
    );
}