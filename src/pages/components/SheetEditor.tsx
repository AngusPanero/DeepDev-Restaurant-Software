import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { api, errorText } from "../lib/googleApi";
import type { CellChange, EditorProps, Sheet } from "../lib/googleApi";

const MAX_ROWS = 500;
const MAX_COLS = 40;

const colName = (c: number) => {
  let n = c + 1;
  let s = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
};

const key = (s: number, r: number, c: number) => `${s}:${r}:${c}`;

interface RowProps {
  r: number;
  values: string[];
  changed: boolean[];
  selC: number;
  editC: number;
  draft: string;
  onSelect: (r: number, c: number) => void;
  onEdit: (r: number, c: number) => void;
  onDraft: (v: string) => void;
  onCommit: (move: "down" | "right" | "none") => void;
  onCancel: () => void;
}

const sameArr = <T,>(a: T[], b: T[]) => a.length === b.length && a.every((v, i) => v === b[i]);

const Row = memo(
  function Row({ r, values, changed, selC, editC, draft, onSelect, onEdit, onDraft, onCommit, onCancel }: RowProps) {
    return (
      <tr>
        <th scope="row">{r + 1}</th>
        {values.map((v, c) => (
          <td
            key={c}
            className={`${c === selC ? "is-sel" : ""} ${changed[c] ? "is-changed" : ""}`}
            onMouseDown={() => onSelect(r, c)}
            onDoubleClick={() => onEdit(r, c)}
          >
            {c === editC ? (
              <input
                className="sh-input"
                autoFocus
                value={draft}
                aria-label={`Celda ${colName(c)}${r + 1}`}
                onChange={(e) => onDraft(e.target.value)}
                onBlur={() => onCommit("none")}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    onCommit("down");
                  } else if (e.key === "Tab") {
                    e.preventDefault();
                    onCommit("right");
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    onCancel();
                  }
                }}
              />
            ) : (
              <span>{v}</span>
            )}
          </td>
        ))}
      </tr>
    );
  },
  (a, b) =>
    a.r === b.r &&
    a.selC === b.selC &&
    a.editC === b.editC &&
    (a.editC < 0 || a.draft === b.draft) &&
    a.onCommit === b.onCommit &&
    sameArr(a.values, b.values) &&
    sameArr(a.changed, b.changed)
);

export default function SheetEditor({ file, editable, onDirty, handleRef }: EditorProps) {
  const [sheets, setSheets] = useState<Sheet[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const [changes, setChanges] = useState<Map<string, string>>(new Map());
  const [sel, setSel] = useState({ r: 0, c: 0 });
  const [edit, setEdit] = useState<{ r: number; c: number } | null>(null);
  const [draft, setDraft] = useState("");
  const [version, setVersion] = useState(0);
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    setError(null);
    api
      .sheet(file.id)
      .then((res) => {
        if (!alive) return;
        setSheets(res.sheets);
        setChanges(new Map());
        setActive((a) => Math.min(a, Math.max(res.sheets.length - 1, 0)));
      })
      .catch((err) => alive && setError(errorText(err)));
    return () => {
      alive = false;
    };
  }, [file.id, version]);

  const sheet = sheets?.[active];
  const rowsN = sheet ? Math.min(Math.max(sheet.rows.length + 20, 40), MAX_ROWS) : 0;
  const colsN = sheet ? Math.min(Math.max((sheet.rows[0]?.length ?? 0) + 4, 12), MAX_COLS) : 0;

  const display = useCallback(
    (r: number, c: number) => changes.get(key(active, r, c)) ?? sheet?.rows[r]?.[c] ?? "",
    [changes, active, sheet]
  );
  const rawValue = (r: number, c: number) =>
    changes.get(key(active, r, c)) ?? sheet?.formulas[`${r}:${c}`] ?? sheet?.rows[r]?.[c] ?? "";

  const startEdit = (r: number, c: number, initial?: string) => {
    if (!editable) return;
    setSel({ r, c });
    setEdit({ r, c });
    setDraft(initial ?? rawValue(r, c));
  };

  const move = (dr: number, dc: number) =>
    setSel((s) => ({ r: Math.min(Math.max(s.r + dr, 0), rowsN - 1), c: Math.min(Math.max(s.c + dc, 0), colsN - 1) }));

  const commit = useCallback(
    (dir: "down" | "right" | "none") => {
      setEdit((cur) => {
        if (!cur) return null;
        const original = sheet?.formulas[`${cur.r}:${cur.c}`] ?? sheet?.rows[cur.r]?.[cur.c] ?? "";
        setChanges((prev) => {
          const next = new Map(prev);
          const k = key(active, cur.r, cur.c);
          if (draft === original) next.delete(k);
          else next.set(k, draft.slice(0, 32767));
          onDirty(next.size > 0);
          return next;
        });
        return null;
      });
      if (dir === "down") move(1, 0);
      if (dir === "right") move(0, 1);
      if (dir !== "none") requestAnimationFrame(() => gridRef.current?.focus());
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [draft, active, sheet, rowsN, colsN]
  );

  const cancel = useCallback(() => {
    setEdit(null);
    gridRef.current?.focus();
  }, []);
  const select = useCallback((r: number, c: number) => setSel({ r, c }), []);
  const editCell = useCallback(
    (r: number, c: number) => startEdit(r, c),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [editable, changes, sheet, active]
  );

  const onGridKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (edit) return;
    const map: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (map[e.key]) {
      e.preventDefault();
      move(...map[e.key]);
    } else if (e.key === "Enter" || e.key === "F2") {
      e.preventDefault();
      startEdit(sel.r, sel.c);
    } else if ((e.key === "Delete" || e.key === "Backspace") && editable) {
      e.preventDefault();
      setChanges((prev) => {
        const next = new Map(prev).set(key(active, sel.r, sel.c), "");
        onDirty(true);
        return next;
      });
    } else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey && editable) {
      e.preventDefault();
      startEdit(sel.r, sel.c, e.key);
    }
  };

  useEffect(() => {
    handleRef.current = {
      save: async (mode, name) => {
        const list: CellChange[] = [...changes].map(([k, v]) => {
          const [s, r, c] = k.split(":").map(Number);
          return { s, r, c, v };
        });
        if (!list.length && mode === "overwrite") return file;
        const res = await api.saveSheet(file.id, { changes: list, mode, name, modifiedTime: file.modifiedTime });
        onDirty(false);
        if (mode === "overwrite") setVersion((v) => v + 1);
        return res.file;
      },
    };
    return () => {
      handleRef.current = null;
    };
  });

  const rows = useMemo(() => {
    if (!sheet) return [];
    return Array.from({ length: rowsN }, (_, r) => ({
      values: Array.from({ length: colsN }, (_, c) => display(r, c)),
      changed: Array.from({ length: colsN }, (_, c) => changes.has(key(active, r, c))),
    }));
  }, [sheet, rowsN, colsN, display, changes, active]);

  if (error) return <p className="fv-state is-error">{error}</p>;
  if (!sheets) return <p className="fv-state">Leyendo la planilla</p>;
  if (!sheet) return <p className="fv-state">La planilla no tiene hojas.</p>;

  const selFormula = sheet.formulas[`${sel.r}:${sel.c}`];

  return (
    <div className="sh">
      <div className="sh-bar">
        <span className="sh-ref">
          {colName(sel.c)}
          {sel.r + 1}
        </span>
        <span className="sh-val">{changes.get(key(active, sel.r, sel.c)) ?? selFormula ?? display(sel.r, sel.c)}</span>
        {sheet.truncated && <span className="sh-note">Se muestran las primeras 500 filas y 40 columnas</span>}
      </div>

      <div
        ref={gridRef}
        className="sh-grid"
        tabIndex={0}
        role="grid"
        aria-label={`Hoja ${sheet.name}`}
        aria-readonly={!editable}
        onKeyDown={onGridKey}
      >
        <table>
          <thead>
            <tr>
              <th aria-hidden="true" />
              {Array.from({ length: colsN }, (_, c) => (
                <th key={c} scope="col" className={c === sel.c ? "is-sel" : ""}>
                  {colName(c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <Row
                key={r}
                r={r}
                values={row.values}
                changed={row.changed}
                selC={sel.r === r ? sel.c : -1}
                editC={edit?.r === r ? edit.c : -1}
                draft={draft}
                onSelect={select}
                onEdit={editCell}
                onDraft={setDraft}
                onCommit={commit}
                onCancel={cancel}
              />
            ))}
          </tbody>
        </table>
      </div>

      {sheets.length > 1 && (
        <nav className="sh-tabs" aria-label="Hojas">
          {sheets.map((s, i) => (
            <button
              key={s.name + i}
              type="button"
              className={i === active ? "is-on" : ""}
              aria-current={i === active ? "true" : undefined}
              onClick={() => {
                setEdit(null);
                setActive(i);
                setSel({ r: 0, c: 0 });
              }}
            >
              {s.name}
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}