import { useEffect, useRef, useState } from "react";
import DOMPurify from "dompurify";
import { api, errorText } from "../lib/googleApi";
import type { EditorProps } from "../lib/googleApi";

// El documento se edita dentro de un iframe aislado:
// - sandbox sin allow-scripts: ningún script del archivo se ejecuta (aunque alguien te comparta un doc armado).
// - CSP propia: no carga nada externo salvo las imágenes de Google.
// - Los estilos del documento no pisan los de la app.
const FRAME_CSP =
  "default-src 'none'; img-src https://*.googleusercontent.com data:; style-src 'unsafe-inline'; font-src 'none'";

const EDITOR_STYLE = `
html{background:#f4f9fb}
body{box-sizing:border-box;max-width:860px!important;min-height:100%;margin:0 auto!important;padding:56px clamp(20px,6vw,72px)!important;background:#fff;color:#0a1421;outline:none;caret-color:#2f78e8}
img{max-width:100%;height:auto}
::selection{background:#91bef6}
`;

const escapeAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

function buildSrcDoc(raw: string) {
  const clean = DOMPurify.sanitize(raw, {
    WHOLE_DOCUMENT: true,
    FORBID_TAGS: ["script", "iframe", "frame", "object", "embed", "form", "input", "button", "textarea", "select", "link", "meta", "base", "svg", "math", "template"],
    FORBID_ATTR: ["srcset", "action", "formaction", "ping"],
    ALLOW_DATA_ATTR: false,
  });
  const parsed = new DOMParser().parseFromString(clean, "text/html");
  const styles = [...parsed.querySelectorAll("style")].map((s) => s.textContent ?? "").join("\n");
  parsed.querySelectorAll("style").forEach((s) => s.remove());
  const bodyClass = escapeAttr(parsed.body.className || "");
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${FRAME_CSP}"><style>${styles}</style><style id="dds-editor">${EDITOR_STYLE}</style></head><body class="${bodyClass}">${parsed.body.innerHTML}</body></html>`;
}

function serialize(doc: Document) {
  const root = doc.documentElement.cloneNode(true) as HTMLElement;
  root.querySelector("#dds-editor")?.remove();
  root.querySelector('meta[http-equiv="Content-Security-Policy"]')?.remove();
  root.querySelector("body")?.removeAttribute("contenteditable");
  return `<!doctype html>${root.outerHTML}`;
}

const TOOLS: { label: string; cmd: string; value?: string; cls?: string }[] = [
  { label: "Título", cmd: "formatBlock", value: "<h1>" },
  { label: "Subtítulo", cmd: "formatBlock", value: "<h2>" },
  { label: "Párrafo", cmd: "formatBlock", value: "<p>" },
  { label: "Negrita", cmd: "bold", cls: "is-bold" },
  { label: "Cursiva", cmd: "italic" },
  { label: "Subrayado", cmd: "underline", cls: "is-under" },
  { label: "Lista", cmd: "insertUnorderedList" },
  { label: "Numerada", cmd: "insertOrderedList" },
  { label: "Deshacer", cmd: "undo" },
  { label: "Rehacer", cmd: "redo" },
];

export default function DocEditor({ file, editable, onDirty, handleRef }: EditorProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [srcDoc, setSrcDoc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const editableRef = useRef(editable);
  editableRef.current = editable;

  useEffect(() => {
    let alive = true;
    setSrcDoc(null);
    setError(null);
    api
      .doc(file.id)
      .then(({ html }) => alive && setSrcDoc(buildSrcDoc(html)))
      .catch((err) => alive && setError(errorText(err)));
    return () => {
      alive = false;
    };
  }, [file.id]);

  const getDoc = () => frame.current?.contentDocument ?? null;

  const applyMode = () => {
    const doc = getDoc();
    if (!doc?.body) return;
    doc.designMode = editable ? "on" : "off";
  };

  useEffect(applyMode, [editable, srcDoc]); // eslint-disable-line react-hooks/exhaustive-deps

  const onLoad = () => {
    const doc = getDoc();
    if (!doc) return;
    applyMode();
    doc.addEventListener("input", () => onDirty(true));
    // Los links del documento no navegan: se abren aparte y sin acceso a esta ventana.
    doc.addEventListener("click", (e) => {
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a) return;
      e.preventDefault();
      if (editableRef.current) return;
      const href = a.getAttribute("href") ?? "";
      if (/^https:\/\//i.test(href)) window.open(href, "_blank", "noopener,noreferrer");
    });
  };

  useEffect(() => {
    handleRef.current = {
      save: async (mode, name) => {
        const doc = getDoc();
        if (!doc) throw new Error("sin documento");
        const res = await api.saveDoc(file.id, { html: serialize(doc), mode, name, modifiedTime: file.modifiedTime });
        onDirty(false);
        return res.file;
      },
    };
    return () => {
      handleRef.current = null;
    };
  });

  const run = (cmd: string, value?: string) => {
    const doc = getDoc();
    if (!doc) return;
    frame.current?.contentWindow?.focus();
    doc.execCommand(cmd, false, value);
    onDirty(true);
  };

  if (error) return <p className="fv-state is-error">{error}</p>;
  if (!srcDoc) return <p className="fv-state">Convirtiendo el documento</p>;

  return (
    <div className="doc">
      {editable && (
        <div className="doc-tools" role="toolbar" aria-label="Formato">
          {TOOLS.map((t) => (
            <button
              key={t.label}
              type="button"
              className={`doc-tool ${t.cls ?? ""}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => run(t.cmd, t.value)}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
      <iframe
        ref={frame}
        className="doc-frame"
        title={`Documento ${file.name}`}
        sandbox="allow-same-origin"
        referrerPolicy="no-referrer"
        srcDoc={srcDoc}
        onLoad={onLoad}
      />
    </div>
  );
}