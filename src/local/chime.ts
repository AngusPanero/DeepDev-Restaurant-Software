import { useCallback, useEffect, useState } from "react";

// ─────────────────────────────────────────────────────────────────────────────
// Aviso sonoro (caja, cocina y camarero). El sonido se genera con Web Audio
// (sin archivos).
//
// Los navegadores no tienen un "permiso de sonido": no dejan sonar nada hasta
// que la persona toca la pantalla, y en el celular (sobre todo iPhone) además
// hay que "destrabar" el audio dentro de ese toque. Por eso el botón de sonido
// funciona como el consentimiento: al tocarlo se destraba el audio, suena una
// prueba y queda activado en el equipo. En iPhone se pide además el modo
// "reproducción" para que suene aunque el teléfono esté en silencio (iOS 17+).
// ─────────────────────────────────────────────────────────────────────────────
type Ctx = AudioContext;
let ctx: Ctx | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((f) => f());

const audio = (): Ctx | null => {
    if (ctx) return ctx;
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    try {
        ctx = new AC();
        ctx.addEventListener?.("statechange", notify);
    } catch { ctx = null; }
    return ctx;
};

// WAV vacío de un instante: reproducirlo con <audio> dentro del toque pasa el
// audio del iPhone a modo "reproducción" (suena con el botón de silencio puesto)
const SILENT_WAV = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

// Destrabar el audio: SIEMPRE dentro de un toque o tecla (si no, el navegador lo ignora)
export function unlockAudio() {
    try {
        const s = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
        if (s) s.type = "playback"; // iOS 17+: suena aunque el teléfono esté en silencio
    } catch { /* no disponible */ }
    const c = audio();
    if (!c) return false;
    if (c.state !== "running") c.resume().then(notify).catch(() => undefined);
    try {
        // Un buffer mudo de una muestra: en Safari es lo que realmente habilita el audio
        const b = c.createBuffer(1, 1, 22050);
        const src = c.createBufferSource();
        src.buffer = b; src.connect(c.destination); src.start(0);
    } catch { /* nada */ }
    try {
        const el = new Audio(SILENT_WAV);
        el.setAttribute("playsinline", "");
        el.volume = 0;
        el.play().catch(() => undefined);
    } catch { /* nada */ }
    notify();
    return true;
}
export const audioReady = () => !!ctx && ctx.state === "running";

let readyBeforeTap = false;
// Cualquier toque o tecla también destraba (por si nunca tocan el botón)
if (typeof window !== "undefined") {
    // Se guarda si ya sonaba ANTES del toque: si ese mismo toque es el que destraba,
    // el botón no debe además apagar el sonido
    const once = () => { readyBeforeTap = audioReady(); unlockAudio(); };
    window.addEventListener("pointerdown", once, { passive: true, capture: true });
    window.addEventListener("touchend", () => unlockAudio(), { passive: true });
    window.addEventListener("keydown", once, { capture: true });
}

// Campanita: notas cortas con ataque rápido y caída suave
function bell(c: Ctx, freq: number, start: number, dur: number, gain: number) {
    const o = c.createOscillator();
    const o2 = c.createOscillator();
    const g = c.createGain();
    o.type = "sine"; o.frequency.value = freq;
    o2.type = "sine"; o2.frequency.value = freq * 2.01; // brillo
    const g2 = c.createGain(); g2.gain.value = 0.25;
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(c.destination);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(gain, start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.start(start); o2.start(start); o.stop(start + dur + 0.05); o2.stop(start + dur + 0.05);
}

// caja: dos notas suaves · cocina: tres notas más fuertes (ambiente ruidoso) · listo: aviso al camarero
export function playChime(kind: "caja" | "cocina" | "listo" = "caja") {
    const c = audio();
    if (!c) return;
    if (c.state === "suspended") c.resume().catch(() => undefined);
    // En Android además vibra (en iPhone el navegador no lo permite)
    try { navigator.vibrate?.(kind === "cocina" ? [180, 80, 180] : [120, 60, 120]); } catch { /* nada */ }
    const t = c.currentTime + 0.02;
    if (kind === "listo") {
        bell(c, 1319, t, 0.35, 0.4); bell(c, 1047, t + 0.14, 0.35, 0.4); bell(c, 1319, t + 0.28, 0.35, 0.4); bell(c, 1760, t + 0.42, 0.9, 0.45);
        return;
    }
    if (kind === "cocina") {
        bell(c, 880, t, 0.5, 0.5); bell(c, 1175, t + 0.16, 0.5, 0.5); bell(c, 1568, t + 0.32, 0.9, 0.55);
    } else {
        bell(c, 784, t, 0.55, 0.3); bell(c, 1047, t + 0.18, 0.9, 0.3);
    }
}

// Preferencia del equipo (activado / silenciado) + si el navegador ya dejó sonar
const KEY = (scope: string) => `dd_local_sound:${scope}`;
const kindFor = (scope: string) => (scope === "cocina" ? "cocina" : scope === "sala" ? "listo" : "caja") as "caja" | "cocina" | "listo";

export function useSound(scope: string) {
    const [on, setOn] = useState(() => { try { return localStorage.getItem(KEY(scope)) !== "off"; } catch { return true; } });
    const [ready, setReady] = useState(audioReady);
    useEffect(() => {
        const f = () => setReady(audioReady());
        listeners.add(f);
        f();
        return () => { listeners.delete(f); };
    }, []);

    // El botón: si está activado pero el navegador todavía no dejó sonar, destraba (sin apagar).
    // Si está silenciado, activa: destraba, guarda y suena una prueba (el "consentimiento").
    const toggle = useCallback(() => {
        if (on && (!audioReady() || !readyBeforeTap)) {
            unlockAudio();
            window.setTimeout(() => playChime(kindFor(scope)), 60);
            return;
        }
        const next = !on;
        setOn(next);
        try { localStorage.setItem(KEY(scope), next ? "on" : "off"); } catch { /* sin storage */ }
        if (next) { unlockAudio(); window.setTimeout(() => playChime(kindFor(scope)), 60); }
    }, [on, scope]);

    // Texto del botón según el estado
    const label = !on ? "Sonido silenciado · tocar para activar" : ready ? "Sonido activado" : "Tocá para habilitar el sonido";
    return { on, ready, toggle, label, needsTap: on && !ready };
}