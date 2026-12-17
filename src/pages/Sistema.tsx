import { Fragment, useEffect, useRef, useState } from "react";
import type { CSSProperties, ComponentType, KeyboardEvent, PointerEvent, ReactNode } from "react";
import Drive, { AccessMessage, useSistemaAccess } from "./Drive";
import Reuniones from "./Reuniones";
import Mindfulness from "./Mindfulness";
import "./sistema.css";

// ─────────────────────────────────────────────────────────────────────────────
// Ruta /sistema: paneles (Archivos, Reuniones y los que se sumen) en pantalla
// simple o dividida, con una línea vertical que se arrastra.
//
// Igual que el panel del superadmin: NO se renderiza ni se pide nada a Google
// hasta que el servidor confirme con el token firmado que la cuenta es la dueña
// (zona "sistema" de authRouter). Si alguien llega escribiendo la URL o rompiendo
// el PrivateRoute, el back registra el incidente y banea. No hay redirecciones.
// ─────────────────────────────────────────────────────────────────────────────

// Para sumar un panel: importarlo y agregar una línea acá (recibe la prop `tabs`
// y la dibuja arriba de todo, dentro de su raíz, para que tome su tema).
const PANELS: { id: string; label: string; Component: ComponentType<{ tabs?: ReactNode }> }[] = [
  { id: "drive", label: "Archivos", Component: Drive },
  { id: "reuniones", label: "Reuniones", Component: Reuniones },
  { id: "mindfulness", label: "Mindfulness", Component: Mindfulness },
];

const PANES_KEY = "dds_sistema_panes";
const RATIO_KEY = "dds_sistema_split";
const MIN = 25;
const MAX = 75;
const clamp = (n: number) => Math.min(MAX, Math.max(MIN, n));
const isPanel = (v: unknown): v is string => PANELS.some((p) => p.id === v);

function read<T>(key: string, parse: (raw: string) => T | null, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : parse(raw) ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* sin almacenamiento: funciona igual, solo no se recuerda */
  }
}

// Paneles abiertos: uno (simple) o dos distintos (dividida). Lo guardado se valida.
function readPanes(): string[] {
  const saved = read<string[]>(
    PANES_KEY,
    (raw) => {
      const v: unknown = JSON.parse(raw);
      if (!Array.isArray(v)) return null;
      const ids = [...new Set(v.filter(isPanel))].slice(0, 2);
      return ids.length ? ids : null;
    },
    [PANELS[0].id]
  );
  // Al volver de conectar Google (?google=...) se abre Archivos, que muestra el resultado
  if (new URLSearchParams(window.location.search).has("google") && !saved.includes("drive")) return ["drive", ...saved].slice(0, 2);
  return saved;
}

// ── Música de fondo ──────────────────────────────────────────────────
// Se genera en vivo con Web Audio (sin archivos ni servicios externos, sin
// derechos de autor): acordes suaves, bajo, piano eléctrico, batería muy baja
// y el "crujido" de vinilo del lo-fi. "Calma" es la versión sin batería y más lenta.
type MusicStyle = "lofi" | "calma";
const MUSIC_KEY = "dds_music";

const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
// Fmaj7 → Em7 → Dm7 → Cmaj7 (bajada tranquila), con novenas
const CHORDS = [
  [53, 57, 60, 64, 67],
  [52, 55, 59, 62, 66],
  [50, 53, 57, 60, 64],
  [48, 52, 55, 59, 62],
];
const PENTA = [72, 74, 76, 79, 81, 84];

class Lofi {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private bus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private crackle: AudioBufferSourceNode | null = null;
  private timer: number | null = null;
  private step = 0;
  private next = 0;
  style: MusicStyle = "lofi";
  volume = 0.5;

  private get spb() {
    return 60 / (this.style === "lofi" ? 72 : 56) / 4; // duración de una semicorchea
  }

  async start() {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const master = ctx.createGain();
      master.gain.value = 0;
      const warm = ctx.createBiquadFilter(); // tono cálido de lo-fi
      warm.type = "lowpass";
      warm.frequency.value = 3200;
      const bus = ctx.createGain();
      bus.connect(warm).connect(master).connect(ctx.destination);
      const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.ctx = ctx;
      this.master = master;
      this.bus = bus;
      this.noise = noise;
    }
    const ctx = this.ctx;
    await ctx.resume();
    this.startCrackle();
    this.master!.gain.cancelScheduledValues(ctx.currentTime);
    this.master!.gain.setTargetAtTime(this.volume * 1.6, ctx.currentTime, 0.8);
    this.step = 0;
    this.next = ctx.currentTime + 0.1;
    if (this.timer === null) this.timer = window.setInterval(() => this.schedule(), 90);
  }

  stop() {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    this.master.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    window.setTimeout(() => {
      this.crackle?.stop();
      this.crackle = null;
      if (this.timer === null) ctx.suspend();
    }, 1800);
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.ctx && this.master && this.timer !== null) this.master.gain.setTargetAtTime(v * 1.6, this.ctx.currentTime, 0.2);
  }

  close() {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.ctx?.close();
    this.ctx = null;
  }

  private startCrackle() {
    const ctx = this.ctx!;
    if (this.crackle) return;
    // Vinilo: soplido muy bajo + clics sueltos
    const buf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 0.006 + (Math.random() < 0.0004 ? (Math.random() - 0.5) * 0.5 : 0);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 900;
    const g = ctx.createGain();
    g.gain.value = 0.06;
    src.connect(hp).connect(g).connect(this.bus!);
    src.start();
    this.crackle = src;
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx) return;
    while (this.next < ctx.currentTime + 0.25) {
      this.play(this.step, this.next);
      this.step = (this.step + 1) % 64;
      this.next += this.spb;
    }
  }

  private env(t: number, peak: number, attack: number, hold: number, release: number) {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, t + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
    return g;
  }

  private tone(type: OscillatorType, freq: number, t: number, dur: number, out: AudioNode, detune = 0) {
    const o = this.ctx!.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    o.connect(out);
    o.start(t);
    o.stop(t + dur + 0.1);
  }

  private noiseHit(t: number, type: BiquadFilterType, freq: number, peak: number, decay: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = this.env(t, peak, 0.002, 0, decay);
    src.connect(f).connect(g).connect(this.bus!);
    src.start(t, Math.random());
    src.stop(t + decay + 0.05);
  }

  private play(step: number, t: number) {
    const ctx = this.ctx!;
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const chord = CHORDS[bar];
    const lofi = this.style === "lofi";
    const swing = s % 2 ? this.spb * 0.18 : 0;
    const at = t + swing;
    const barDur = this.spb * 16;

    if (s === 0) {
      // Colchón de acordes
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = lofi ? 900 : 700;
      const g = this.env(t, 0.028, 1.2, barDur - 2, 1.6);
      lp.connect(g).connect(this.bus!);
      chord.slice(0, 4).forEach((n) => {
        this.tone("triangle", midi(n), t, barDur + 1, lp, -5);
        this.tone("triangle", midi(n), t, barDur + 1, lp, 5);
      });
    }
    // Bajo
    if (s === 0 || (lofi && s === 10)) {
      const g = this.env(t, 0.11, 0.03, 0.3, 1.2);
      g.connect(this.bus!);
      this.tone("sine", midi(chord[0] - 12), t, 1.6, g);
    }
    // Piano eléctrico (acorde suave a contratiempo)
    if (s === 0 || s === (lofi ? 6 : 8) || (lofi && s === 11)) {
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 1800;
      const g = this.env(at, 0.035, 0.01, 0.05, lofi ? 1.3 : 2.2);
      lp.connect(g).connect(this.bus!);
      chord.slice(1).forEach((n, i) => this.tone("sine", midi(n + 12), at + i * 0.012, 2.4, lp));
    }
    // Melodía: notas sueltas de la escala pentatónica
    if (s % 2 === 0 && Math.random() < (lofi ? 0.16 : 0.1)) {
      const g = this.env(at, 0.03, 0.02, 0.1, 1.6);
      g.connect(this.bus!);
      this.tone("sine", midi(PENTA[Math.floor(Math.random() * PENTA.length)]), at, 2, g);
    }
    if (!lofi) return;
    // Batería muy baja: bombo, tambor con escobilla y hi-hat
    if (s === 0 || s === 7 || s === 10) {
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(110, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      const g = this.env(t, 0.22, 0.004, 0.02, 0.28);
      o.connect(g).connect(this.bus!);
      o.start(t);
      o.stop(t + 0.4);
    }
    if (s === 4 || s === 12) this.noiseHit(at, "bandpass", 1700, 0.045, 0.22);
    if (s % 2 === 0) this.noiseHit(at, "highpass", 7500, s % 4 === 0 ? 0.014 : 0.008, 0.05);
  }
}

function readMusicPrefs(): { style: MusicStyle; vol: number } {
  try {
    const v = JSON.parse(localStorage.getItem(MUSIC_KEY) ?? "{}") as { style?: unknown; vol?: unknown };
    return {
      style: v.style === "calma" ? "calma" : "lofi",
      vol: typeof v.vol === "number" && v.vol >= 0 && v.vol <= 1 ? v.vol : 0.5,
    };
  } catch {
    return { style: "lofi", vol: 0.5 };
  }
}

const line = (label: string) => (
  <span className="ss-line-txt" aria-hidden="true">
    {[...label].map((ch, i) => (
      <span key={i} style={{ "--i": i } as CSSProperties}>
        {ch === " " ? "\u00a0" : ch}
      </span>
    ))}
  </span>
);

export default function Sistema() {
  const [panes, setPanesState] = useState<string[]>(readPanes);
  const [ratio, setRatio] = useState(() => read(RATIO_KEY, (raw) => (Number.isFinite(Number(raw)) ? clamp(Number(raw)) : null), 50));
  const [dragging, setDragging] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const ratioRef = useRef(ratio);
  ratioRef.current = ratio;
  const gate = useSistemaAccess(panes.join("+"));
  const prefs = useRef(readMusicPrefs());
  const player = useRef<Lofi | null>(null);
  const [playing, setPlaying] = useState(false);
  const [musicStyle, setMusicStyle] = useState<MusicStyle>(prefs.current.style);
  const [volume, setVolume] = useState(prefs.current.vol);

  // Al salir de /sistema se apaga y se libera el audio
  useEffect(() => () => player.current?.close(), []);

  if (gate.access !== "ok") return <AccessMessage {...gate} />;

  // La música arranca solo con un clic (los navegadores no dejan reproducir solos)
  const saveMusic = (style: MusicStyle, vol: number) => write(MUSIC_KEY, JSON.stringify({ style, vol }));
  const toggleMusic = async () => {
    if (!player.current) player.current = new Lofi();
    const p = player.current;
    p.style = musicStyle;
    p.volume = volume;
    if (playing) {
      p.stop();
      setPlaying(false);
    } else {
      try {
        await p.start();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    }
  };
  const changeStyle = (style: MusicStyle) => {
    setMusicStyle(style);
    saveMusic(style, volume);
    if (player.current) player.current.style = style;
  };
  const changeVolume = (v: number) => {
    setVolume(v);
    saveMusic(musicStyle, v);
    player.current?.setVolume(v);
  };

  const split = panes.length === 2;
  const setPanes = (next: string[]) => {
    setPanesState(next);
    write(PANES_KEY, JSON.stringify(next));
  };

  // Elegir un panel en un lado: si ya está abierto en el otro, se intercambian.
  const choose = (slot: number, id: string) => {
    if (panes[slot] === id) return;
    const next = [...panes];
    const other = next.indexOf(id);
    if (other >= 0) next[other] = next[slot];
    next[slot] = id;
    setPanes(next);
  };
  const openSplit = () => {
    const second = PANELS.find((p) => p.id !== panes[0]);
    if (second) setPanes([panes[0], second.id]);
  };
  const closePane = (slot: number) => setPanes(panes.filter((_, i) => i !== slot));

  // ── Divisor ──
  const saveRatio = (v = ratioRef.current) => write(RATIO_KEY, v.toFixed(1));
  const fromX = (clientX: number) => {
    const r = stageRef.current?.getBoundingClientRect();
    if (r) setRatio(clamp(((clientX - r.left) / r.width) * 100));
  };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => dragging && fromX(e.clientX);
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    setDragging(false);
    saveRatio();
  };
  const onDividerKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 10 : 2;
    const v =
      e.key === "ArrowLeft" ? ratio - step : e.key === "ArrowRight" ? ratio + step : e.key === "Home" ? MIN : e.key === "End" ? MAX : e.key === "Enter" ? 50 : null;
    if (v === null) return;
    e.preventDefault();
    setRatio(clamp(v));
    saveRatio(clamp(v));
  };

  // Cabecera de cada panel: qué panel mostrar y dividir / cerrar.
  const header = (slot: number) => {
    const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
      const last = PANELS.length - 1;
      const next = e.key === "ArrowRight" ? (index === last ? 0 : index + 1) : e.key === "ArrowLeft" ? (index === 0 ? last : index - 1) : null;
      if (next === null) return;
      e.preventDefault();
      choose(slot, PANELS[next].id);
    };
    return (
      <div className="ss-head">
        <nav className="ss-tabs" role="tablist" aria-label={split ? `Panel ${slot === 0 ? "izquierdo" : "derecho"}` : "Secciones del sistema"}>
          {PANELS.map((p, i) => {
            const on = panes[slot] === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={on}
                aria-label={p.label}
                tabIndex={on ? 0 : -1}
                className={`ss-tab ${on ? "is-on" : ""}`}
                onClick={() => choose(slot, p.id)}
                onKeyDown={(e) => onTabKey(e, i)}
              >
                {line(p.label)}
                <sup className="ss-n">{String(i + 1).padStart(2, "0")}</sup>
              </button>
            );
          })}
        </nav>
        <div className="ss-actions">
          {slot === 0 && (
            <div className={`ss-music ${playing ? "is-on" : ""}`}>
              <button type="button" className="ss-act" onClick={toggleMusic} aria-pressed={playing} aria-label={playing ? "Apagar música" : "Prender música de fondo"}>
                <span className="ss-eq" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                {playing ? "Música" : "Música apagada"}
              </button>
              {playing && (
                <>
                  <span className="ss-music-styles" role="radiogroup" aria-label="Estilo de música">
                    {(["lofi", "calma"] as const).map((st) => (
                      <button key={st} type="button" role="radio" aria-checked={musicStyle === st} className={musicStyle === st ? "is-on" : ""} onClick={() => changeStyle(st)}>
                        {st === "lofi" ? "Lo-fi" : "Calma"}
                      </button>
                    ))}
                  </span>
                  <input
                    className="ss-vol"
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={volume}
                    aria-label="Volumen"
                    onChange={(e) => changeVolume(Number(e.target.value))}
                  />
                </>
              )}
            </div>
          )}
          {!split && PANELS.length > 1 && (
            <button type="button" className="ss-act" onClick={openSplit}>
              <span className="ss-split-ico" aria-hidden="true" />
              Dividir pantalla
            </button>
          )}
          {split && (
            <button type="button" className="ss-act" onClick={() => closePane(slot)} aria-label={`Cerrar este panel y volver a pantalla simple`}>
              <span className="ss-close-ico" aria-hidden="true" />
              Cerrar
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      ref={stageRef}
      className={`ss ${split ? "is-split" : ""} ${dragging ? "is-dragging" : ""}`}
      style={{ "--split": `${ratio}%` } as CSSProperties}
    >
      {panes.map((id, slot) => {
        const panel = PANELS.find((p) => p.id === id) ?? PANELS[0];
        const { Component } = panel;
        return (
          <Fragment key={`${slot}-${id}`}>
            {slot === 1 && (
              <div
                className="ss-divider"
                role="separator"
                aria-orientation="vertical"
                aria-label="Ancho de los paneles"
                aria-valuemin={MIN}
                aria-valuemax={MAX}
                aria-valuenow={Math.round(ratio)}
                tabIndex={0}
                onPointerDown={onDown}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onUp}
                onDoubleClick={() => {
                  setRatio(50);
                  saveRatio(50);
                }}
                onKeyDown={onDividerKey}
              >
              </div>
            )}
            <section className="ss-pane" aria-label={panel.label}>
              <div className="ss-scroll">
                <Component tabs={header(slot)} />
              </div>
            </section>
          </Fragment>
        );
      })}
    </div>
  );
}