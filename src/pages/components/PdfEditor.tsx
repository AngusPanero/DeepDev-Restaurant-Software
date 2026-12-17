import { memo, useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import * as pdfjs from "pdfjs-dist";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { api, errorText } from "../lib/googleApi";
import type { EditorProps, PdfField, PdfText } from "../lib/googleApi";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const MAX_PREVIEW = 200;

type Note = PdfText & { id: number };
interface Base {
  w: number;
  h: number;
}

interface PageProps {
  index: number;
  doc: PDFDocumentProxy;
  base: Base;
  width: number;
  rotation: number;
  removed: boolean;
  notes: Note[];
  editable: boolean;
  adding: boolean;
  textSize: number;
  lastId: number;
  onAdd: (page: number, x: number, y: number) => void;
  onNote: (id: number, text: string) => void;
  onDrop: (id: number) => void;
  onRotate: (page: number) => void;
  onToggleRemove: (page: number) => void;
}

const PageView = memo(function PageView(p: PageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  // Solo se dibujan las páginas que están por entrar en pantalla.
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setVisible(true), { rootMargin: "800px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || !p.width) return;
    let task: RenderTask | null = null;
    let cancelled = false;
    (async () => {
      const page = await p.doc.getPage(p.index + 1);
      if (cancelled || !canvasRef.current) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vp = page.getViewport({ scale: (p.width / p.base.w) * dpr });
      const canvas = canvasRef.current;
      canvas.width = Math.floor(vp.width);
      canvas.height = Math.floor(vp.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      task = page.render({ canvas, canvasContext: ctx, viewport: vp });
      await task.promise.catch(() => undefined);
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [visible, p.width, p.doc, p.index, p.base.w]);

  const scale = p.width / p.base.w;
  const height = p.base.h * scale;
  const fit = p.rotation % 180 ? Math.min(1, p.base.w / p.base.h) : 1;
  const canPlace = p.editable && p.adding && !p.rotation && !p.removed;

  const place = (e: MouseEvent<HTMLDivElement>) => {
    if (!canPlace || e.target !== e.currentTarget) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top - (p.textSize * scale) / 2) / r.height;
    p.onAdd(p.index, Math.min(Math.max(x, 0), 0.98), Math.min(Math.max(y, 0), 0.98));
  };

  return (
    <figure className={`pdf-page ${p.removed ? "is-removed" : ""}`} ref={boxRef}>
      <figcaption className="pdf-cap">
        <span>
          <b>{String(p.index + 1).padStart(2, "0")}</b>
          {p.removed ? " Se quita al guardar" : p.rotation ? ` Girada ${p.rotation}°` : ""}
        </span>
        {p.editable && (
          <span className="pdf-acts">
            <button type="button" onClick={() => p.onRotate(p.index)} disabled={p.removed}>
              Girar
            </button>
            <button type="button" onClick={() => p.onToggleRemove(p.index)}>
              {p.removed ? "Restaurar" : "Quitar"}
            </button>
          </span>
        )}
      </figcaption>
      <div className="pdf-sheet" style={{ width: p.width, height }}>
        <div
          className={`pdf-turn ${canPlace ? "is-placing" : ""}`}
          style={{ transform: `rotate(${p.rotation}deg) scale(${fit})` }}
          onClick={place}
        >
          <canvas ref={canvasRef} aria-label={`Página ${p.index + 1}`} role="img" />
          {p.notes.map((n) => (
            <span key={n.id} className="pdf-note" style={{ left: `${n.x * 100}%`, top: `${n.y * 100}%` }}>
              <input
                value={n.text}
                readOnly={!p.editable}
                autoFocus={n.id === p.lastId}
                maxLength={500}
                aria-label="Texto agregado"
                style={{ fontSize: n.size * scale, width: `${Math.max(n.text.length, 6) + 1}ch` }}
                onChange={(e) => p.onNote(n.id, e.target.value)}
              />
              {p.editable && (
                <button type="button" aria-label="Quitar texto" onClick={() => p.onDrop(n.id)}>
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
      </div>
    </figure>
  );
});

export default function PdfEditor({ file, editable, onDirty, handleRef }: EditorProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [bases, setBases] = useState<Base[]>([]);
  const [fields, setFields] = useState<PdfField[]>([]);
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [notes, setNotes] = useState<Note[]>([]);
  const [rotation, setRotation] = useState<Record<number, number>>({});
  const [removed, setRemoved] = useState<Set<number>>(new Set());
  const [adding, setAdding] = useState(false);
  const [textSize, setTextSize] = useState(12);
  const [width, setWidth] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const lastId = useRef(0);

  useEffect(() => {
    let alive = true;
    // En pdf.js 6 se destruye la tarea de carga (libera el worker y la memoria).
    let task: PDFDocumentLoadingTask | null = null;
    setDoc(null);
    setError(null);
    Promise.all([api.pdfBytes(file.id), api.pdfInfo(file.id)])
      .then(async ([bytes, info]) => {
        if (!alive) return;
        task = pdfjs.getDocument({ data: new Uint8Array(bytes), enableXfa: false });
        const loaded = await task.promise;
        const n = Math.min(loaded.numPages, MAX_PREVIEW);
        const sizes: Base[] = [];
        for (let i = 1; i <= n; i++) {
          const vp = (await loaded.getPage(i)).getViewport({ scale: 1 });
          sizes.push({ w: vp.width, h: vp.height });
        }
        if (!alive) return;
        setBases(sizes);
        setFields(info.fields);
        setValues({});
        setNotes([]);
        setRotation({});
        setRemoved(new Set());
        setDoc(loaded);
      })
      .catch((err) => alive && setError(errorText(err)));
    return () => {
      alive = false;
      task?.destroy();
    };
  }, [file.id, version]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.min(Math.floor(e.contentRect.width), 920)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [doc]);

  const dirty = () => onDirty(true);

  useEffect(() => {
    handleRef.current = {
      save: async (mode, name) => {
        const ops = {
          texts: notes.filter((n) => n.text.trim()).map(({ page, x, y, size, text }) => ({ page, x, y, size, text })),
          rotate: Object.entries(rotation)
            .filter(([, deg]) => deg)
            .map(([page, deg]) => ({ page: Number(page), deg })),
          remove: [...removed],
          fields: values,
        };
        const res = await api.savePdf(file.id, { ops, mode, name, modifiedTime: file.modifiedTime });
        onDirty(false);
        if (mode === "overwrite") setVersion((v) => v + 1);
        return res.file;
      },
    };
    return () => {
      handleRef.current = null;
    };
  });

  if (error) return <p className="fv-state is-error">{error}</p>;
  if (!doc) return <p className="fv-state">Abriendo el PDF</p>;

  return (
    <div className="pdf">
      {editable && (
        <div className="pdf-tools" role="toolbar" aria-label="Herramientas del PDF">
          <button type="button" className={adding ? "is-on" : ""} aria-pressed={adding} onClick={() => setAdding((a) => !a)}>
            {adding ? "Tocá la página para escribir" : "Agregar texto"}
          </button>
          <label className="pdf-size">
            Tamaño
            <input
              type="number"
              min={6}
              max={72}
              value={textSize}
              onChange={(e) => setTextSize(Math.min(Math.max(Number(e.target.value) || 12, 6), 72))}
            />
          </label>
        </div>
      )}

      <div className="pdf-body">
        <div className="pdf-pages" ref={wrapRef}>
          {doc.numPages > MAX_PREVIEW && <p className="fv-state">Se muestran las primeras {MAX_PREVIEW} páginas.</p>}
          {width > 0 &&
            bases.map((base, i) => (
              <PageView
                key={`${version}-${i}`}
                index={i}
                doc={doc}
                base={base}
                width={width}
                rotation={rotation[i] ?? 0}
                removed={removed.has(i)}
                notes={notes.filter((n) => n.page === i)}
                editable={editable}
                adding={adding}
                textSize={textSize}
                lastId={lastId.current}
                onAdd={(page, x, y) => {
                  lastId.current += 1;
                  setNotes((ns) => [...ns, { id: lastId.current, page, x, y, size: textSize, text: "" }]);
                  dirty();
                }}
                onNote={(id, text) => {
                  setNotes((ns) => ns.map((n) => (n.id === id ? { ...n, text } : n)));
                  dirty();
                }}
                onDrop={(id) => setNotes((ns) => ns.filter((n) => n.id !== id))}
                onRotate={(page) => {
                  setRotation((r) => ({ ...r, [page]: ((r[page] ?? 0) + 90) % 360 }));
                  dirty();
                }}
                onToggleRemove={(page) => {
                  setRemoved((s) => {
                    const next = new Set(s);
                    if (next.has(page)) next.delete(page);
                    else next.add(page);
                    return next;
                  });
                  dirty();
                }}
              />
            ))}
        </div>

        {fields.length > 0 && (
          <aside className="pdf-fields" aria-label="Campos del formulario">
            <p className="pdf-fields-t">Campos del formulario</p>
            {fields.map((f) => (
              <label key={f.name} className={`pdf-field ${f.type === "check" ? "is-check" : ""}`}>
                <span>{f.name}</span>
                {f.type === "text" ? (
                  <input
                    value={String(values[f.name] ?? f.value)}
                    readOnly={!editable}
                    maxLength={2000}
                    onChange={(e) => {
                      setValues((v) => ({ ...v, [f.name]: e.target.value }));
                      dirty();
                    }}
                  />
                ) : (
                  <input
                    type="checkbox"
                    checked={Boolean(values[f.name] ?? f.value)}
                    disabled={!editable}
                    onChange={(e) => {
                      setValues((v) => ({ ...v, [f.name]: e.target.checked }));
                      dirty();
                    }}
                  />
                )}
              </label>
            ))}
          </aside>
        )}
      </div>
    </div>
  );
}