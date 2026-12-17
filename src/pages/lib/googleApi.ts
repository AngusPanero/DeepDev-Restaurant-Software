// Cliente del sistema de Drive y reuniones. Tu sesión de Firebase viaja en tu cookie httpOnly
// y el token de Google nunca llega al navegador: queda cifrado en el back.
// TODO (Angus): usá la misma variable de la URL del back que ya tenés en el proyecto.
export const API = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");
export const GOOGLE_CONNECT_URL = `${API}/api/google/connect`;

export type Kind = "doc" | "sheet" | "pdf" | "folder";
export type SaveMode = "overwrite" | "new";

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string;
  size: number | null;
  canEdit: boolean;
  kind: Kind | null;
}

export interface SaveOptions {
  mode: SaveMode;
  name?: string;
  modifiedTime: string;
}

export interface Sheet {
  name: string;
  rows: string[][];
  formulas: Record<string, string>;
  truncated: boolean;
}

export interface CellChange {
  s: number;
  r: number;
  c: number;
  v: string;
}

export interface PdfField {
  name: string;
  type: "text" | "check";
  value: string | boolean;
}

export interface PdfText {
  page: number;
  x: number;
  y: number;
  size: number;
  text: string;
}

export interface PdfOps {
  texts: PdfText[];
  rotate: { page: number; deg: number }[];
  remove: number[];
  fields: Record<string, string | boolean>;
}

export interface Meeting {
  id: string;
  title: string;
  start: { at: string; allDay: boolean };
  end: { at: string; allDay: boolean };
  location: string;
  description: string;
  joinUrl: string | null;
  calendarUrl: string | null;
  organizer: { email: string; name: string } | null;
  myStatus: string | null;
  attendees: { email: string; name: string; status: string; organizer: boolean; self: boolean }[];
}

// Contrato común de los tres editores (Word, Excel, PDF).
export interface EditorHandle {
  save: (mode: SaveMode, name?: string) => Promise<DriveFile>;
}

export interface EditorProps {
  file: DriveFile;
  editable: boolean;
  onDirty: (dirty: boolean) => void;
  handleRef: { current: EditorHandle | null };
}

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

async function raw(path: string, init: RequestInit = {}): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, { credentials: "include", ...init });
  } catch {
    throw new ApiError(0, "network");
  }
  if (!res.ok) {
    let code = "unknown";
    try {
      code = ((await res.json()) as { code?: string }).code ?? code;
    } catch {
      /* respuesta sin JSON */
    }
    throw new ApiError(res.status, code);
  }
  return res;
}

const get = async <T,>(path: string) => (await raw(path)).json() as Promise<T>;
const post = async <T,>(path: string, body: unknown) =>
  (await raw(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })).json() as Promise<T>;

const enc = encodeURIComponent;

export const api = {
  status: () => get<{ connected: boolean; email: string | null }>("/api/google/status"),
  disconnect: () => raw("/api/google/disconnect", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }),

  list: (p: { scope: string; folder?: string; q?: string; pageToken?: string | null }) => {
    const qs = new URLSearchParams({ scope: p.scope });
    if (p.folder) qs.set("folder", p.folder);
    if (p.q) qs.set("q", p.q);
    if (p.pageToken) qs.set("pageToken", p.pageToken);
    return get<{ files: DriveFile[]; nextPageToken: string | null }>(`/api/google/drive/files?${qs}`);
  },

  meta: (id: string) => get<{ file: DriveFile }>(`/api/google/drive/files/${enc(id)}`),
  doc: (id: string) => get<{ file: DriveFile; html: string }>(`/api/google/drive/files/${enc(id)}/doc`),
  saveDoc: (id: string, body: SaveOptions & { html: string }) =>
    post<{ file: DriveFile }>(`/api/google/drive/files/${enc(id)}/doc`, body),

  sheet: (id: string) => get<{ file: DriveFile; sheets: Sheet[] }>(`/api/google/drive/files/${enc(id)}/sheet`),
  saveSheet: (id: string, body: SaveOptions & { changes: CellChange[] }) =>
    post<{ file: DriveFile }>(`/api/google/drive/files/${enc(id)}/sheet`, body),

  pdfInfo: (id: string) =>
    get<{ file: DriveFile; pageCount: number; fields: PdfField[] }>(`/api/google/drive/files/${enc(id)}/pdf`),
  pdfBytes: async (id: string) => (await raw(`/api/google/drive/files/${enc(id)}/raw`)).arrayBuffer(),
  savePdf: (id: string, body: SaveOptions & { ops: PdfOps }) =>
    post<{ file: DriveFile }>(`/api/google/drive/files/${enc(id)}/pdf`, body),

  exportFile: async (id: string, format: string, fallbackName: string) => {
    const res = await raw(`/api/google/drive/files/${enc(id)}/export?format=${enc(format)}`);
    const cd = res.headers.get("Content-Disposition") ?? "";
    const star = /filename\*=UTF-8''([^;]+)/i.exec(cd);
    let name = `${fallbackName}.${format}`;
    if (star) {
      try {
        name = decodeURIComponent(star[1]);
      } catch {
        /* nombre por defecto */
      }
    }
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  },

  meetings: (days = 30) => get<{ meetings: Meeting[] }>(`/api/google/meetings?days=${days}`),
};

// Mensajes en castellano para los códigos que devuelve el back.
const MESSAGES: Record<string, string> = {
  network: "No hay conexión con el servidor.",
  "google/not-connected": "Tu cuenta de Google no está conectada.",
  "auth/required": "Tu sesión venció. Volvé a iniciar sesión.",
  "drive/conflict": "El archivo cambió en Drive desde que lo abriste. Recargalo antes de sobrescribir.",
  "drive/read-only": "No tenés permiso para editar este archivo. Guardalo como nuevo.",
  "drive/too-large": "El archivo supera los 20 MB.",
  "drive/not-found": "No se encontró el archivo.",
  "drive/unsupported": "Este tipo de archivo no se puede abrir acá.",
  "google/forbidden": "Google no permitió la operación.",
  "google/rate-limit": "Google está limitando los pedidos. Probá en un rato.",
  "sheet/unreadable": "No se pudo leer la planilla.",
  "pdf/encrypted": "El PDF está protegido con contraseña.",
  "pdf/unreadable": "No se pudo leer el PDF.",
  "pdf/unsupported-char": "Hay caracteres que la fuente del PDF no admite (emojis o alfabetos no latinos).",
  "pdf/no-pages-left": "No podés quitar todas las páginas.",
  "rate-limit": "Demasiados pedidos seguidos. Esperá un minuto.",
};

export const isNotConnected = (err: unknown) => err instanceof ApiError && err.code === "google/not-connected";

// Resultado de la vuelta de Google (?google=...)
export const CONNECT_RESULT: Record<string, string> = {
  connected: "Cuenta de Google conectada.",
  denied: "Cancelaste el acceso en Google.",
  state: "La conexión venció o no es válida. Probá de nuevo.",
  token: "Google no confirmó la conexión. Probá de nuevo.",
  scopes: "Hace falta aceptar los permisos de Drive y Calendar.",
  offline: "Google no dio acceso permanente. Quitá la app en myaccount.google.com/permissions y conectá de nuevo.",
};

export const errorText = (err: unknown) =>
  err instanceof ApiError ? MESSAGES[err.code] ?? "Algo salió mal. Probá de nuevo." : "Algo salió mal. Probá de nuevo.";