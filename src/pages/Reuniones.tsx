import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { GOOGLE_CONNECT_URL, api, errorText, isNotConnected } from "./lib/googleApi";
import type { Meeting } from "./lib/googleApi";
import { UseTheme } from "../contexts/ThemeContext"; // TODO (Angus): ajustá la ruta si tu contexto está en otro lado
import { PalettePicker, usePalette } from "./Drive";
import "./reuniones.css";

const timeFmt = new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
const dayFmt = new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long" });
const shortDayFmt = new Intl.DateTimeFormat("es-AR", { weekday: "short", day: "numeric", month: "short" });

const STATUS: Record<string, string> = {
  accepted: "Acepta",
  declined: "No va",
  tentative: "Quizás",
  needsAction: "Sin respuesta",
};

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

function dayLabel(d: Date, now: Date) {
  const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86_400_000);
  if (diff === 0) return "Hoy";
  if (diff === 1) return "Mañana";
  return shortDayFmt.format(d);
}

function relative(m: Meeting, now: number) {
  const start = new Date(m.start.at).getTime();
  const end = new Date(m.end.at).getTime();
  if (now >= start && now < end) return "Ahora";
  if (now >= end) return "Terminó";
  const min = Math.round((start - now) / 60_000);
  if (min < 60) return `En ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `En ${h} h${min % 60 ? ` ${min % 60} min` : ""}`;
  const d = Math.round(h / 24);
  return `En ${d} ${d === 1 ? "día" : "días"}`;
}

function Pane({ meeting, slot, focused, split, now, onFocus }: {
  meeting: Meeting | null;
  slot: number;
  focused: boolean;
  split: boolean;
  now: number;
  onFocus: () => void;
}) {
  const cls = `mt-pane ${focused && split ? "is-focus" : ""}`;
  if (!meeting) {
    return (
      <section className={`${cls} is-empty`} onClick={onFocus} aria-label={`Panel ${slot + 1} vacío`}>
        <p className="mt-empty-n">{String(slot + 1).padStart(2, "0")}</p>
        <p className="mt-empty-t">
          {split ? "Tocá este panel y elegí una reunión de la lista." : "Elegí una reunión de la lista."}
        </p>
      </section>
    );
  }

  const start = new Date(meeting.start.at);
  const end = new Date(meeting.end.at);
  const rel = relative(meeting, now);

  return (
    <section className={cls} onClick={onFocus} aria-label={`Panel ${slot + 1}: ${meeting.title}`}>
      <p className="mt-pane-label">
        {split && <b>{String(slot + 1).padStart(2, "0")}</b>}
        {split && <span>/</span>}
        <span className={rel === "Ahora" ? "is-now" : ""}>{rel}</span>
      </p>

      {meeting.start.allDay ? (
        <p className="mt-time">Todo el día</p>
      ) : (
        <p className="mt-time">
          {timeFmt.format(start)}
          <span>{timeFmt.format(end)}</span>
        </p>
      )}

      <h2 className="mt-title">{meeting.title}</h2>
      <p className="mt-date">{dayFmt.format(start)}</p>

      <dl className="mt-rows">
        {meeting.joinUrl && (
          <div>
            <dt>Enlace</dt>
            <dd>
              <a className="mt-link" href={meeting.joinUrl} target="_blank" rel="noopener noreferrer">
                Unirse a la videollamada <span aria-hidden="true">↗</span>
              </a>
            </dd>
          </div>
        )}
        {meeting.organizer && (
          <div>
            <dt>Organiza</dt>
            <dd>{meeting.organizer.name || meeting.organizer.email}</dd>
          </div>
        )}
        {meeting.location && (
          <div>
            <dt>Lugar</dt>
            <dd>{meeting.location}</dd>
          </div>
        )}
        {meeting.myStatus && (
          <div>
            <dt>Tu respuesta</dt>
            <dd className="mt-accent">{STATUS[meeting.myStatus] ?? meeting.myStatus}</dd>
          </div>
        )}
        {meeting.attendees.length > 0 && (
          <div>
            <dt>Personas · {meeting.attendees.length}</dt>
            <dd>
              <ul className="mt-people">
                {meeting.attendees.map((a) => (
                  <li key={a.email || a.name}>
                    <span>
                      {a.name || a.email}
                      {a.self && " (vos)"}
                    </span>
                    <span className="mt-accent">{a.organizer ? "Organiza" : STATUS[a.status] ?? a.status}</span>
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        )}
        {meeting.description && (
          <div>
            <dt>Descripción</dt>
            <dd className="mt-desc">{meeting.description}</dd>
          </div>
        )}
      </dl>

      {meeting.calendarUrl && (
        <a className="mt-link mt-cal" href={meeting.calendarUrl} target="_blank" rel="noopener noreferrer">
          Abrir en Google Calendar <span aria-hidden="true">↗</span>
        </a>
      )}
    </section>
  );
}

// Panel de Reuniones. No se usa suelto: lo monta Sistema.tsx (ruta /sistema), que
// confirma el acceso con el servidor, le pasa su cabecera (pestañas y acciones) y
// maneja la pantalla dividida entre paneles.
export default function Reuniones({ tabs }: { tabs?: ReactNode }) {
  const { theme } = UseTheme();
  const tone = theme === "light" ? "light" : "dark";
  const pal = usePalette();
  const rootProps = pal.rootProps("mt", tone);
  const [meetings, setMeetings] = useState<Meeting[] | null>(null);
  const [needsGoogle, setNeedsGoogle] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(() => {
    setError(null);
    api
      .meetings(30)
      .then((r) => {
        setNeedsGoogle(false);
        setMeetings(r.meetings);
        setSelected((cur) => (cur && r.meetings.some((m) => m.id === cur) ? cur : r.meetings[0]?.id ?? null));
      })
      .catch((err) => {
        if (isNotConnected(err)) setNeedsGoogle(true);
        else setError(errorText(err));
      });
  }, []);

  useEffect(load, [load]);

  // El tiempo relativo se recalcula una vez por minuto.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  const byId = useMemo(() => new Map((meetings ?? []).map((m) => [m.id, m])), [meetings]);
  const groups = useMemo(() => {
    const out: { key: string; label: string; items: Meeting[] }[] = [];
    const nowDate = new Date(now);
    for (const m of meetings ?? []) {
      const d = new Date(m.start.at);
      const k = dayKey(d);
      let g = out[out.length - 1];
      if (!g || g.key !== k) {
        g = { key: k, label: dayLabel(d, nowDate), items: [] };
        out.push(g);
      }
      g.items.push(m);
    }
    return out;
  }, [meetings, now]);

  if (needsGoogle) {
    return (
      <section {...rootProps}>
        {tabs}
        <header className="mt-head">
          <div>
            <p className="mt-label">
              <b>02</b>
              <span>/</span>
              Reuniones de Google Calendar
            </p>
            <h1 className="mt-h1">Conectá tu calendario</h1>
          </div>
        </header>
        <div className="mt-connect">
          <p>Las invitaciones que te llegan a Gmail se guardan en tu Google Calendar. Conectá tu cuenta una sola vez para verlas acá.</p>
          <a className="mt-link mt-link--xl" href={GOOGLE_CONNECT_URL}>
            Conectar Google <span aria-hidden="true">→</span>
          </a>
        </div>
      </section>
    );
  }

  return (
    <section {...rootProps}>
      {tabs}
      <header className="mt-head">
        <div>
          <p className="mt-label">
            <b>02</b>
            <span>/</span>
            Reuniones de los próximos 30 días
          </p>
          <h1 className="mt-h1">Reuniones</h1>
        </div>
        <div className="mt-modes" role="group" aria-label="Opciones">
          <PalettePicker pal={pal} />
          <button type="button" className="mt-refresh" onClick={load}>
            Actualizar
          </button>
        </div>
      </header>

      {error && (
        <p className="mt-state is-error" role="alert">
          {error}
        </p>
      )}
      {!meetings && !error && <p className="mt-state">Cargando reuniones</p>}
      {meetings && meetings.length === 0 && <p className="mt-state">No tenés reuniones agendadas en los próximos 30 días.</p>}

      {meetings && meetings.length > 0 && (
        <div className="mt-body">
          <nav className="mt-list" aria-label="Lista de reuniones">
            {groups.map((g) => (
              <div key={g.key} className="mt-day">
                <p className="mt-day-t">{g.label}</p>
                <ol>
                  {g.items.map((m) => {
                    const open = m.id === selected;
                    return (
                      <li key={m.id}>
                        <button
                          type="button"
                          className={`mt-item ${open ? "is-open" : ""} ${new Date(m.end.at).getTime() < now ? "is-past" : ""}`}
                          onClick={() => setSelected(m.id)}
                          aria-current={open ? "true" : undefined}
                        >
                          <span className="mt-item-time">{m.start.allDay ? "Día" : timeFmt.format(new Date(m.start.at))}</span>
                          <span className="mt-item-name">{m.title}</span>
                          <span className="mt-item-slot" />
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
          </nav>

          <div className="mt-stage">
            <Pane meeting={selected ? byId.get(selected) ?? null : null} slot={0} focused split={false} now={now} onFocus={() => undefined} />
          </div>
        </div>
      )}
    </section>
  );
}