import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, FormEvent, ReactNode } from "react";
import { API, ApiError, CONNECT_RESULT, GOOGLE_CONNECT_URL, api, errorText, isNotConnected } from "./lib/googleApi";
import type { DriveFile, EditorHandle, SaveMode } from "./lib/googleApi";
// Los editores se cargan recién al abrir un archivo (pdf.js pesa).
const DocEditor = lazy(() => import("./components/DocEditor"));
const SheetEditor = lazy(() => import("./components/SheetEditor"));
const PdfEditor = lazy(() => import("./components/PdfEditor"));
import { UseTheme } from "../contexts/ThemeContext"; // TODO (Angus): ajustá la ruta si tu contexto está en otro lado
import axios from "axios";
import Loader from "../loader/Loader";
import ErrorMessage from "../processMessages/Error";
import "./drive.css";

const SCOPES = [
  { id: "mine", label: "Mi unidad" },
  { id: "shared", label: "Compartidos" },
  { id: "recent", label: "Recientes" },
] as const;
type Scope = (typeof SCOPES)[number]["id"];

const TYPE_LABEL: Record<string, string> = {
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "Word",
  "application/vnd.google-apps.document": "Doc",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "Excel",
  "application/vnd.google-apps.spreadsheet": "Sheet",
  "application/pdf": "PDF",
  "application/vnd.google-apps.folder": "Carpeta",
};

const EXPORTS: Record<string, string[]> = { doc: ["pdf", "docx", "txt"], sheet: ["pdf", "xlsx", "csv"], pdf: ["pdf"] };

const dateFmt = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", year: "numeric" });
const sizeFmt = (n: number | null) =>
  n == null ? "" : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
const baseName = (n: string) => n.replace(/\.(docx|xlsx|pdf)$/i, "");

const line = (label: string) => (
  <span className="dv-line-txt" aria-hidden="true">
    {[...label].map((ch, i) => (
      <span key={i} style={{ "--i": i } as CSSProperties}>
        {ch === " " ? "\u00a0" : ch}
      </span>
    ))}
  </span>
);

// ── Acceso: lo decide el servidor, no el PrivateRoute ────────────────────────
// Igual que el panel del superadmin: no se renderiza ni se pide nada hasta que el
// back confirme con el token firmado que la cuenta es admin. Si alguien llega
// escribiendo la URL o rompiendo el PrivateRoute (Burp), el back registra el
// incidente y banea. Acá no se redirige: solo se muestra el mensaje.
// La usa Sistema.tsx (una sola verificación para los dos paneles).
type AccessStatus = "checking" | "ok" | "threat" | "refresh" | "blocked" | "banned" | "not-verified" | "denied";

export function useSistemaAccess(tab: string) {
  const [access, setAccess] = useState<AccessStatus>("checking");
  const [incidentId, setIncidentId] = useState<string | null>(null);
  const [blockedMin, setBlockedMin] = useState<number | null>(null);
  const started = useRef(false);

  useEffect(() => {
    // Evita el doble pedido de React StrictMode en desarrollo
    if (started.current) return;
    started.current = true;
    axios
      .post(
        `${API}/security/verify-sistema-access`,
        { path: window.location.pathname, tab },
        { withCredentials: true, timeout: 60000 } // Render puede tardar en despertar
      )
      .then((res) => setAccess(res.data?.ok === true ? "ok" : "denied"))
      .catch((err) => {
        const data = err.response?.data;
        switch (data?.code) {
          case "SECURITY_THREAT":
            setIncidentId(typeof data.incidentId === "string" ? data.incidentId : null);
            setAccess("threat");
            return;
          case "SESSION_REFRESH_REQUIRED":
            setAccess("refresh");
            return;
          case "IP_BLOCKED":
            setBlockedMin(typeof data.retryAfterMinutes === "number" ? data.retryAfterMinutes : null);
            setAccess("blocked");
            return;
          case "USER_BANNED":
            setAccess("banned");
            return;
          case "auth/email-not-verified":
            setAccess("not-verified");
            return;
          default:
            setAccess("denied");
        }
      });
  }, [tab]);

  return { access, incidentId, blockedMin };
}

export function AccessMessage({ access, incidentId, blockedMin }: ReturnType<typeof useSistemaAccess>) {
  if (access === "checking") return <Loader />;
  if (access === "threat")
    return (
      <ErrorMessage
        errorMessage={
          "Amenaza de seguridad detectada: intento de acceso no autorizado a esta zona. " +
          "El incidente fue registrado con los datos de tu sesión y tu cuenta fue suspendida." +
          (incidentId ? ` Incidente: ${incidentId}` : "")
        }
      />
    );
  if (access === "refresh") return <ErrorMessage errorMessage="Tu cuenta se actualizó. Cerrá sesión y volvé a ingresar para acceder." />;
  if (access === "blocked")
    return (
      <ErrorMessage
        errorMessage={
          "Se detectaron demasiados intentos de acceso a esta zona desde tu conexión. El acceso quedó bloqueado temporalmente" +
          (blockedMin ? `: probá de nuevo en ${blockedMin} min.` : ".")
        }
      />
    );
  if (access === "banned") return <ErrorMessage errorMessage="Esta cuenta está suspendida. Contactate con DeepDev." />;
  if (access === "not-verified") return <ErrorMessage errorMessage="Verificá tu email antes de ingresar." />;
  return <ErrorMessage errorMessage="No autorizado, por favor inicia sesión." />;
}

// ── Paletas ─────────────────────────────────────────────────────────
// Cinco temas propios (con oscuro y claro pensados a mano en los CSS) + los temas
// personalizados que guarda el usuario (fondo, texto y acento elegidos por él).
// Tocar de nuevo el tema activo lo invierte. Todo queda en localStorage y lo
// comparten los paneles abiertos (también en pantalla dividida).
export const PRESETS = [
  { id: "azul", name: "Azul DeepDev", accent: "#4b92f4", bg: "#0a1421", fg: "#e7f3f7" },
  { id: "menta", name: "Menta", accent: "#2fbf8f", bg: "#0b1a16", fg: "#e3f4ec" },
  { id: "ambar", name: "Ámbar", accent: "#f2a33a", bg: "#1a130b", fg: "#f6ecdc" },
  { id: "coral", name: "Coral", accent: "#f2665b", bg: "#1e0f10", fg: "#f8e6e3" },
  { id: "violeta", name: "Violeta", accent: "#9b7bf4", bg: "#14102a", fg: "#ece8fb" },
] as const;

export interface CustomTheme {
  id: string;
  name: string;
  bg: string;
  fg: string;
  accent: string;
}

const ACTIVE_KEY = "dds_palette";
const THEMES_KEY = "dds_palettes";
const INVERT_KEY = "dds_accent_invert";
const SYNC_EVENT = "dds:palette";
const MAX_THEMES = 12;
// Solo se acepta #rrggbb: nada de lo guardado llega crudo a un style (evita inyección de CSS).
const HEX = /^#[0-9a-f]{6}$/i;
const ID_RE = /^[a-z0-9]{4,16}$/;

const readRaw = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const store = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* sin almacenamiento */
  }
  window.dispatchEvent(new Event(SYNC_EVENT));
};

const cleanName = (v: unknown) =>
  typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 24) : "";

// Lo guardado se valida campo por campo: si algo no cierra, se descarta.
function readThemes(): CustomTheme[] {
  try {
    const parsed: unknown = JSON.parse(readRaw(THEMES_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .slice(0, MAX_THEMES)
      .filter(
        (t): t is CustomTheme =>
          !!t && typeof t === "object" &&
          ID_RE.test(String((t as CustomTheme).id)) &&
          HEX.test(String((t as CustomTheme).bg)) &&
          HEX.test(String((t as CustomTheme).fg)) &&
          HEX.test(String((t as CustomTheme).accent))
      )
      .map((t) => ({ id: t.id, name: cleanName(t.name) || "Mi tema", bg: t.bg.toLowerCase(), fg: t.fg.toLowerCase(), accent: t.accent.toLowerCase() }));
  } catch {
    return [];
  }
}

function readActive(themes: CustomTheme[]): string {
  const v = readRaw(ACTIVE_KEY) ?? "";
  if (v.startsWith("preset:") && PRESETS.some((p) => `preset:${p.id}` === v)) return v;
  if (v.startsWith("custom:") && themes.some((t) => `custom:${t.id}` === v)) return v;
  return "preset:azul";
}

type Draft = Omit<CustomTheme, "id"> & { id: string | null };

export function usePalette() {
  const [themes, setThemes] = useState<CustomTheme[]>(readThemes);
  const [active, setActive] = useState<string>(() => readActive(readThemes()));
  const [inverted, setInvertedState] = useState<boolean>(() => readRaw(INVERT_KEY) === "1");
  const [preview, setPreview] = useState<Draft | null>(null);

  // Sincroniza con el otro panel (mismo documento) y con otras pestañas.
  useEffect(() => {
    const sync = () => {
      const t = readThemes();
      setThemes(t);
      setActive(readActive(t));
      setInvertedState(readRaw(INVERT_KEY) === "1");
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === ACTIVE_KEY || e.key === THEMES_KEY || e.key === INVERT_KEY) sync();
    };
    window.addEventListener(SYNC_EVENT, sync);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(SYNC_EVENT, sync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const setInverted = useCallback((on: boolean) => store(INVERT_KEY, on ? "1" : "0"), []);

  // Mismo tema: se invierte. Otro tema: arranca en su versión normal.
  const select = useCallback(
    (key: string) => {
      if (key === active) return setInverted(!inverted);
      store(INVERT_KEY, "0");
      store(ACTIVE_KEY, key);
    },
    [active, inverted, setInverted]
  );

  const saveTheme = useCallback(
    (d: Draft) => {
      if (![d.bg, d.fg, d.accent].every((c) => HEX.test(c))) return;
      const list = readThemes();
      const id = d.id && list.some((t) => t.id === d.id) ? d.id : Math.random().toString(36).slice(2, 10).padEnd(6, "0");
      const theme: CustomTheme = { id, name: cleanName(d.name) || "Mi tema", bg: d.bg.toLowerCase(), fg: d.fg.toLowerCase(), accent: d.accent.toLowerCase() };
      const next = list.some((t) => t.id === id) ? list.map((t) => (t.id === id ? theme : t)) : [...list, theme].slice(-MAX_THEMES);
      store(THEMES_KEY, JSON.stringify(next));
      store(INVERT_KEY, "0");
      store(ACTIVE_KEY, `custom:${id}`);
      setPreview(null);
    },
    []
  );

  const deleteTheme = useCallback((id: string) => {
    store(THEMES_KEY, JSON.stringify(readThemes().filter((t) => t.id !== id)));
    if (readRaw(ACTIVE_KEY) === `custom:${id}`) store(ACTIVE_KEY, "preset:azul");
    setPreview(null);
  }, []);

  const custom = active.startsWith("custom:") ? themes.find((t) => `custom:${t.id}` === active) ?? null : null;
  const preset = PRESETS.find((p) => `preset:${p.id}` === active) ?? PRESETS[0];

  // Props de la raíz de cada panel: clase de tema, paleta y variables (todas #rrggbb validadas).
  const rootProps = (base: string, tone: "dark" | "light") => {
    const c = preview ?? custom;
    return {
      className: `${base} theme-${tone}`,
      "data-palette": c ? "custom" : preset.id,
      "data-invert": inverted && !preview ? "true" : undefined,
      style: (c
        ? { "--accent-base": c.accent, "--c-bg": c.bg, "--c-fg": c.fg, "--c-accent": c.accent }
        : { "--accent-base": preset.accent }) as unknown as CSSProperties,
    };
  };

  return { themes, active, inverted, custom, preset, preview, setPreview, select, setInverted, saveTheme, deleteTheme, rootProps };
}

const toRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb: number[]) => `#${rgb.map((n) => Math.round(n).toString(16).padStart(2, "0")).join("")}`;

const FIELDS = [
  { key: "bg", label: "Fondo" },
  { key: "fg", label: "Texto" },
  { key: "accent", label: "Acento" },
] as const;
type FieldKey = (typeof FIELDS)[number]["key"];

export function PalettePicker({ pal }: { pal: ReturnType<typeof usePalette> }) {
  const [open, setOpen] = useState(false);
  const [field, setField] = useState<FieldKey>("accent");
  const box = useRef<HTMLDivElement>(null);
  const draft = pal.preview;

  const close = useCallback(() => {
    setOpen(false);
    pal.setPreview(null);
  }, [pal]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && close();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  // Abrir el editor: parte del tema personalizado activo o de la versión oscura del preset.
  const openEditor = (fromNew = false) => {
    const base = !fromNew && pal.custom ? pal.custom : null;
    pal.setPreview(
      base
        ? { ...base }
        : { id: null, name: "Mi tema", bg: pal.preset.bg, fg: pal.preset.fg, accent: pal.preset.accent }
    );
    setField("accent");
    setOpen(true);
  };

  const setColor = (k: FieldKey, hex: string) => {
    if (!draft || !HEX.test(hex)) return;
    pal.setPreview({ ...draft, [k]: hex.toLowerCase() });
  };

  const rgb = draft ? toRgb(draft[field]) : [0, 0, 0];

  return (
    <div className="ac" ref={box}>
      <span className="ac-t">Tema</span>
      <div className="ac-sw" role="radiogroup" aria-label="Tema de colores">
        {PRESETS.map((p) => {
          const key = `preset:${p.id}`;
          const on = pal.active === key;
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={on ? `${p.name}${pal.inverted ? ", invertido" : ""}. Tocá de nuevo para invertir` : p.name}
              title={on ? "Tocá de nuevo para invertir" : p.name}
              className={`ac-swatch ${on && pal.inverted ? "is-inv" : ""}`}
              style={{ "--c": p.accent, "--n": p.bg } as CSSProperties}
              onClick={() => pal.select(key)}
            />
          );
        })}
        {pal.themes.map((t) => {
          const key = `custom:${t.id}`;
          const on = pal.active === key;
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={on ? `${t.name}${pal.inverted ? ", invertido" : ""}. Tocá de nuevo para invertir` : t.name}
              title={on ? "Tocá de nuevo para invertir" : t.name}
              className={`ac-swatch ac-swatch--custom ${on && pal.inverted ? "is-inv" : ""}`}
              style={{ "--c": t.accent, "--n": t.bg, "--f": t.fg } as CSSProperties}
              onClick={() => pal.select(key)}
            />
          );
        })}
      </div>
      <button
        type="button"
        className={`ac-custom ${open ? "is-on" : ""}`}
        aria-expanded={open}
        onClick={() => (open ? close() : openEditor())}
      >
        {pal.custom ? "Editar" : "Personalizar"}
      </button>

      {open && draft && (
        <div className="ac-panel" role="dialog" aria-label="Tema personalizado">
          <label className="ac-name">
            <span>Nombre</span>
            <input value={draft.name} maxLength={24} onChange={(e) => pal.setPreview({ ...draft, name: e.target.value })} />
          </label>

          <div className="ac-fields" role="radiogroup" aria-label="Color a editar">
            {FIELDS.map((f) => (
              <div key={f.key} className={`ac-field ${field === f.key ? "is-on" : ""}`}>
                <button type="button" role="radio" aria-checked={field === f.key} onClick={() => setField(f.key)}>
                  {f.label}
                </button>
                <label className="ac-native">
                  <input type="color" value={draft[f.key]} onChange={(e) => setColor(f.key, e.target.value)} aria-label={`Selector de ${f.label.toLowerCase()}`} />
                  <span>{draft[f.key].toUpperCase()}</span>
                </label>
              </div>
            ))}
          </div>

          {(["R", "G", "B"] as const).map((ch, i) => (
            <label key={ch} className="ac-ch">
              <span>{ch}</span>
              <input
                type="range"
                min={0}
                max={255}
                value={rgb[i]}
                style={{ "--c": draft[field] } as CSSProperties}
                onChange={(e) => {
                  const next = [...rgb];
                  next[i] = Number(e.target.value);
                  setColor(field, toHex(next));
                }}
              />
              <output>{rgb[i]}</output>
            </label>
          ))}

          <div className="ac-foot">
            <button type="button" className="ac-act is-main" onClick={() => pal.saveTheme(draft)}>
              {draft.id ? "Guardar cambios" : "Guardar tema"}
            </button>
            {draft.id && (
              <button type="button" className="ac-act" onClick={() => openEditor(true)}>
                Nuevo
              </button>
            )}
            {draft.id && (
              <button
                type="button"
                className="ac-act is-danger"
                onClick={() => draft.id && window.confirm(`¿Borrar el tema «${draft.name}»?`) && pal.deleteTheme(draft.id)}
              >
                Borrar
              </button>
            )}
            <button type="button" className="ac-act" onClick={close}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Visor / editor a pantalla completa ───────────────────────────────
function FileViewer({
  initial,
  onClose,
  onReplace,
}: {
  initial: DriveFile;
  onClose: () => void;
  onReplace: (f: DriveFile) => void;
}) {
  const [file, setFile] = useState(initial);
  const [editable, setEditable] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; error?: boolean; conflict?: boolean } | null>(null);
  const [naming, setNaming] = useState(false);
  const [newName, setNewName] = useState(`${baseName(initial.name)} (copia)`);
  const [reloadKey, setReloadKey] = useState(0);
  const handle = useRef<EditorHandle | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dirtyRef = useRef(false);
  dirtyRef.current = dirty;

  const tryClose = useCallback(() => {
    if (dirtyRef.current && !window.confirm("Hay cambios sin guardar. ¿Cerrar igual?")) return;
    onClose();
  }, [onClose]);

  useEffect(() => {
    closeRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !naming && tryClose();
    const onUnload = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [tryClose, naming]);

  const save = async (mode: SaveMode, name?: string) => {
    if (!handle.current) return;
    setBusy(mode);
    setMsg(null);
    try {
      const saved = await handle.current.save(mode, name);
      setDirty(false);
      if (mode === "new") {
        setNaming(false);
        onReplace(saved);
        return;
      }
      setFile(saved);
      setMsg({ text: "Guardado en Drive. La versión anterior queda en el historial del archivo." });
    } catch (err) {
      setMsg({ text: errorText(err), error: true, conflict: err instanceof ApiError && err.code === "drive/conflict" });
    } finally {
      setBusy(null);
    }
  };

  const submitName = (e: FormEvent) => {
    e.preventDefault();
    const n = newName.trim();
    if (n) save("new", n);
  };

  const exportAs = async (format: string) => {
    setBusy(`export-${format}`);
    setMsg(null);
    try {
      await api.exportFile(file.id, format, baseName(file.name));
    } catch (err) {
      setMsg({ text: errorText(err), error: true });
    } finally {
      setBusy(null);
    }
  };

  const reload = () => {
    if (dirty && !window.confirm("Se pierden los cambios sin guardar. ¿Recargar?")) return;
    api
      .meta(file.id)
      .then((r) => setFile(r.file))
      .catch(() => undefined)
      .finally(() => {
        setDirty(false);
        setMsg(null);
        setReloadKey((k) => k + 1);
      });
  };

  const props = { file, editable, onDirty: setDirty, handleRef: handle };
  const kind = file.kind ?? "doc";

  return (
    <div className="fv" role="dialog" aria-modal="true" aria-label={file.name}>
      <header className="fv-head">
        <div className="fv-title">
          <p className="dv-label">
            <b>{TYPE_LABEL[file.mimeType] ?? "Archivo"}</b>
            <span>/</span>
            {file.canEdit ? "Podés editarlo" : "Solo lectura: se guarda como nuevo"}
            {dirty && <span className="fv-dirty"> · Cambios sin guardar</span>}
          </p>
          <h2>{file.name}</h2>
        </div>

        <div className="fv-actions">
          <div className="fv-mode" role="group" aria-label="Modo">
            <button type="button" className={!editable ? "is-on" : ""} aria-pressed={!editable} onClick={() => setEditable(false)}>
              Ver
            </button>
            <button type="button" className={editable ? "is-on" : ""} aria-pressed={editable} onClick={() => setEditable(true)}>
              Editar
            </button>
          </div>

          <button
            type="button"
            className="dv-line"
            disabled={!dirty || !file.canEdit || busy !== null}
            onClick={() => save("overwrite")}
            aria-label="Guardar sobrescribiendo"
          >
            {line(busy === "overwrite" ? "Guardando" : "Guardar")}
          </button>
          <button
            type="button"
            className="dv-line"
            disabled={busy !== null}
            onClick={() => setNaming((n) => !n)}
            aria-label="Guardar como nuevo"
            aria-expanded={naming}
          >
            {line("Guardar como nuevo")}
          </button>
          <span className="fv-export">
            <span className="fv-export-t">Exportar</span>
            {EXPORTS[kind].map((f) => (
              <button key={f} type="button" disabled={busy !== null} onClick={() => exportAs(f)}>
                {busy === `export-${f}` ? "…" : f}
              </button>
            ))}
          </span>
          <button ref={closeRef} type="button" className="fv-close" onClick={tryClose} aria-label="Cerrar">
            <span />
            <span />
          </button>
        </div>

        {naming && (
          <form className="fv-name" onSubmit={submitName}>
            <label htmlFor="fv-new-name">Nombre del archivo nuevo</label>
            <input id="fv-new-name" value={newName} maxLength={200} onChange={(e) => setNewName(e.target.value)} autoFocus />
            <button type="submit" className="dv-line" disabled={busy !== null || !newName.trim()} aria-label="Crear archivo">
              {line(busy === "new" ? "Creando" : "Crear en Drive")}
            </button>
          </form>
        )}

        {msg && (
          <p className={`fv-msg ${msg.error ? "is-error" : ""}`} role="status">
            {msg.text}
            {msg.conflict && (
              <button type="button" onClick={reload}>
                Recargar
              </button>
            )}
          </p>
        )}
      </header>

      <div className="fv-body">
        <Suspense fallback={<p className="fv-state">Preparando el editor</p>}>
        {kind === "doc" && <DocEditor key={reloadKey} {...props} />}
        {kind === "sheet" && <SheetEditor key={reloadKey} {...props} />}
        {kind === "pdf" && <PdfEditor key={reloadKey} {...props} />}
        </Suspense>
      </div>
    </div>
  );
}

// Lee ?google=... al volver de Google y lo saca de la URL.
function takeConnectResult() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("google");
  if (!code) return null;
  params.delete("google");
  const qs = params.toString();
  window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`);
  return CONNECT_RESULT[code] ? { text: CONNECT_RESULT[code], ok: code === "connected" } : null;
}

// ── Listado ──────────────────────────────────────────────────────────
// La ruta de esta página tiene que coincidir con GOOGLE_RETURN_PATH del back.
// Panel de Archivos. No se usa suelto: lo monta Sistema.tsx (ruta /sistema), que
// antes confirma el acceso con el servidor y le pasa la barra de pestañas.
export default function Drive({ tabs }: { tabs?: ReactNode }) {
  const { theme } = UseTheme();
  const tone = theme === "light" ? "light" : "dark";
  const pal = usePalette();
  const rootProps = pal.rootProps("dv", tone);
  const [notice] = useState(takeConnectResult);
  const [needsGoogle, setNeedsGoogle] = useState(false);
  const [scope, setScope] = useState<Scope>("mine");
  const [trail, setTrail] = useState([{ id: "root", name: "Mi unidad" }]);
  const [query, setQuery] = useState("");
  const [q, setQ] = useState("");
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<DriveFile | null>(null);
  const [refresh, setRefresh] = useState(0);
  const folder = trail[trail.length - 1].id;

  useEffect(() => {
    const t = setTimeout(() => setQ(query.trim()), 350);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    api
      .list({ scope, folder, q })
      .then((r) => {
        if (!alive) return;
        setNeedsGoogle(false);
        setFiles(r.files);
        setNext(r.nextPageToken);
      })
      .catch((err) => {
        if (!alive) return;
        if (isNotConnected(err)) setNeedsGoogle(true);
        else setError(errorText(err));
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [scope, folder, q, refresh]);

  const more = async () => {
    if (!next) return;
    setLoading(true);
    try {
      const r = await api.list({ scope, folder, q, pageToken: next });
      setFiles((f) => [...f, ...r.files]);
      setNext(r.nextPageToken);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  };

  const openItem = (f: DriveFile) => {
    if (f.kind === "folder") setTrail((t) => [...t, { id: f.id, name: f.name }]);
    else if (f.kind) setOpen(f);
  };

  const disconnect = async () => {
    if (!window.confirm("¿Desconectar tu cuenta de Google? Vas a tener que volver a conectarla para ver tus archivos.")) return;
    await api.disconnect().catch(() => undefined);
    setFiles([]);
    setNeedsGoogle(true);
  };

  const showTrail = scope === "mine" && !q;

  if (needsGoogle) {
    return (
      <section {...rootProps}>
        {tabs}
        <header className="dv-head">
          <p className="dv-label">
            <b>01</b>
            <span>/</span>
            Archivos de Google Drive
          </p>
          <h1 className="dv-title">Conectá tu Drive</h1>
        </header>
        <div className="dv-connect">
          <p>
            {notice && !notice.ok ? notice.text : "Para ver, editar y exportar tus Word, Excel y PDF, conectá tu cuenta de Google una sola vez. El acceso queda guardado cifrado y lo podés quitar cuando quieras."}
          </p>
          <a className="dv-line dv-line--xl" href={GOOGLE_CONNECT_URL} aria-label="Conectar Google">
            {line("Conectar Google")}
            <svg viewBox="0 0 26 26" aria-hidden="true">
              <path d="M4 13h18M15 6l7 7-7 7" />
            </svg>
          </a>
        </div>
      </section>
    );
  }

  return (
    <section {...rootProps}>
        {tabs}
      <header className="dv-head">
        <p className="dv-label">
          <b>01</b>
          <span>/</span>
          Archivos de Google Drive
        </p>
        <h1 className="dv-title">Archivos</h1>

        <div className="dv-tools">
          <nav className="dv-scopes" aria-label="Origen">
            {SCOPES.map((s) => (
              <button
                key={s.id}
                type="button"
                className={scope === s.id ? "is-on" : ""}
                aria-current={scope === s.id ? "true" : undefined}
                onClick={() => {
                  setScope(s.id);
                  setTrail([{ id: "root", name: "Mi unidad" }]);
                }}
              >
                {s.label}
              </button>
            ))}
          </nav>
          <PalettePicker pal={pal} />
          <button type="button" className="dv-disconnect" onClick={disconnect}>
            Desconectar Google
          </button>
          <label className="dv-search">
            <span>Buscar</span>
            <input
              type="search"
              value={query}
              maxLength={100}
              placeholder="Nombre del archivo"
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>

        {showTrail && trail.length > 1 && (
          <nav className="dv-trail" aria-label="Carpetas">
            {trail.map((t, i) => (
              <button
                key={t.id}
                type="button"
                disabled={i === trail.length - 1}
                onClick={() => setTrail((tr) => tr.slice(0, i + 1))}
              >
                {t.name}
              </button>
            ))}
          </nav>
        )}
      </header>

      {notice?.ok && <p className="dv-state">{notice.text}</p>}
      {error && (
        <p className="dv-state is-error" role="alert">
          {error}
        </p>
      )}

      <ol className="dv-list" aria-busy={loading}>
        {files.map((f, i) => (
          <li key={f.id}>
            <button type="button" className="dv-row" onClick={() => openItem(f)} disabled={!f.kind}>
              <span className="dv-n">{String(i + 1).padStart(2, "0")}</span>
              <span className="dv-type">{TYPE_LABEL[f.mimeType] ?? ""}</span>
              <span className="dv-name">{f.name}</span>
              <span className="dv-meta">{f.kind === "folder" ? "" : dateFmt.format(new Date(f.modifiedTime))}</span>
              <span className="dv-meta dv-size">{sizeFmt(f.size)}</span>
            </button>
          </li>
        ))}
      </ol>

      {!loading && !error && files.length === 0 && (
        <p className="dv-state">{q ? `No hay archivos que coincidan con «${q}».` : "No hay Word, Excel ni PDF acá."}</p>
      )}
      {loading && <p className="dv-state">Cargando</p>}
      {next && !loading && (
        <button type="button" className="dv-line dv-more" onClick={more} aria-label="Cargar más">
          {line("Cargar más")}
        </button>
      )}

      {open && (
        <FileViewer
          key={open.id}
          initial={open}
          onClose={() => {
            setOpen(null);
            setRefresh((r) => r + 1);
          }}
          onReplace={(f) => {
            setOpen(f);
            setRefresh((r) => r + 1);
          }}
        />
      )}
    </section>
  );
}