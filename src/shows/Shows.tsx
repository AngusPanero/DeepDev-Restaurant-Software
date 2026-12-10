import { Fragment, useEffect, useRef, useState } from "react";
import type { MouseEvent as ReactMouseEvent } from "react";
import {
  motion, useInView, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform,
} from "framer-motion";
import type { MotionValue } from "framer-motion";
import "./shows.css";
import { UseTheme } from "../contexts/ThemeContext";

// ── ASSET IMPORTS ────────────────────────────────────────────────
// ← reemplazá por las fotos y videos reales de las Cenas Show
import heroImg    from "/shows/pexels-bulat-4563687.jpg";
import showVideo  from "/shows/TOMA NOCHE FRENTE - K.mp4";
import showPoster from "/shows/pexels-arthur-swiffen-172080999-28052916.jpg";
import bandImg    from "/shows/pexels-javierbalseiro-6617983.jpg";
import danceImg   from "/shows/pexels-reneterp-1327393.jpg";

// ═════════════════════════════════════════════════════════════════
// CONFIG
// ═════════════════════════════════════════════════════════════════
const RESERVATION_PATH = "/reservations";
const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

// ═════════════════════════════════════════════════════════════════
// TYPES
// ═════════════════════════════════════════════════════════════════
interface Line { text: string; accent?: "gold" | "outline" }

interface ShowMedia {
  type   : "image" | "video";
  src    : string;
  poster?: string;   // sólo video: imagen mientras carga
  alt    : string;
}

interface ShowItem {
  id     : string;
  kicker : string;
  title  : Line[];
  desc   : string;
  media  : ShowMedia;
  details: { k: string; v: string }[];
  tags   : string[];
}

// ═════════════════════════════════════════════════════════════════
// DATA — cada objeto es un capítulo de la página
// ═════════════════════════════════════════════════════════════════
const SHOWS: ShowItem[] = [
  {
    id    : "covers",
    kicker: "Covers en vivo",
    title : [{ text: "Cantá con" }, { text: "todo el salón.", accent: "gold" }],
    desc  : "Los mejores covers en vivo, esos temas que todos conocen y que nadie puede escuchar sentado. Una noche para cantar fuerte, aplaudir y terminar bailando junto a todos los presentes.",
    media : { type: "video", src: showVideo, poster: showPoster, alt: "Show de covers en vivo en Wallace" },
    details: [
      { k: "Cuándo", v: "Sábados por la noche" },
      { k: "Ideal",  v: "Con amigos o en pareja" },
    ],
    tags: ["En vivo", "Rock nacional", "Clásicos"],
  },
  {
    id    : "bandas",
    kicker: "Bandas locales",
    title : [{ text: "El sonido" }, { text: "de la sierra.", accent: "gold" }],
    desc  : "También nos visitan bandas locales de Villa Ventana. Música de acá, cerca y honesta, para descubrir artistas de la zona mientras disfrutás de una buena cena y una cerveza artesanal bien fría.",
    media : { type: "image", src: bandImg, alt: "Banda local tocando en Wallace" },
    details: [
      { k: "Artistas", v: "De Villa Ventana" },
      { k: "Ideal",    v: "Para descubrir música nueva" },
    ],
    tags: ["Bandas locales", "Música propia", "Cerveza artesanal"],
  },
  {
    id    : "karaoke",
    kicker: "Baile & karaoke",
    title : [{ text: "Que nadie" }, { text: "se quede sentado.", accent: "gold" }],
    desc  : "Desde noches de baile hasta sesiones de karaoke: el ambiente se llena de alegría, risas y buena música. Cercano, divertido y pensado para que te sientas como en casa… pero con música y ritmo.",
    media : { type: "image", src: danceImg, alt: "Noche de baile y karaoke en Wallace" },
    details: [
      { k: "Ambiente", v: "Familiar y vibrante" },
      { k: "Ideal",    v: "En familia o en grupo" },
    ],
    tags: ["Karaoke", "Baile", "Noche especial"],
  },
];

const MARQUEE_ITEMS = ["Cena Show", "Covers en vivo", "Bandas locales", "Karaoke", "Baile", "Sábados"];

const INTRO_TEXT =
  "En Wallace, cada noche se convierte en una experiencia inolvidable. Nuestra Cena Show combina lo mejor de la gastronomía con una atmósfera vibrante y familiar, donde la cocina casera, la cerveza artesanal y la buena música se encuentran en un mismo lugar.";

const pad = (n: number) => String(n).padStart(2, "0");

// ═════════════════════════════════════════════════════════════════
// PAGE
// ═════════════════════════════════════════════════════════════════
export default function Shows() {
  const { theme } = UseTheme();
  const [active, setActive] = useState(-1);

  // capítulo activo para el indicador lateral
  useEffect(() => {
    const els = SHOWS
      .map(s => document.getElementById(`show-${s.id}`))
      .filter((el): el is HTMLElement => !!el);

    const obs = new IntersectionObserver(
      entries => entries.forEach(e => {
        if (e.isIntersecting) setActive(SHOWS.findIndex(s => `show-${s.id}` === e.target.id));
      }),
      { rootMargin: "-45% 0px -45% 0px" },
    );
    els.forEach(el => obs.observe(el));
    return () => obs.disconnect();
  }, []);

  return (
    <main className={`sh-root ${theme}`}>
      <div className="sh-grain" aria-hidden="true" />

      <Hero />
      <Marquee />
      <Intro />

      <div className="sh-chapters">
        {SHOWS.map((show, i) => (
          <Chapter key={show.id} show={show} index={i} />
        ))}
      </div>

      <Events />
      <Closing />

      <Rail active={active} />
    </main>
  );
}

// ═════════════════════════════════════════════════════════════════
// TEXT REVEAL — por palabra, con máscara
// ═════════════════════════════════════════════════════════════════
function RevealLines({
  lines, delay = 0, stagger = 0.07, immediate = false,
}: {
  lines     : Line[];
  delay?    : number;
  stagger?  : number;
  immediate?: boolean;
}) {
  let offset = 0;
  return (
    <>
      {lines.map((line, li) => {
        const start = offset;
        offset += line.text.split(" ").length;
        return (
          <RevealLine key={li} line={line} startIndex={start} delay={delay} stagger={stagger} immediate={immediate} />
        );
      })}
    </>
  );
}

function RevealLine({
  line, startIndex, delay, stagger, immediate,
}: {
  line      : Line;
  startIndex: number;
  delay     : number;
  stagger   : number;
  immediate : boolean;
}) {
  const ref    = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.3 });
  const show   = immediate || inView;
  const cls    = line.accent ? `sh-word sh-word--${line.accent}` : "sh-word";
  const words  = line.text.split(" ");

  return (
    <span className="sh-line" ref={ref}>
      {words.map((word, wi) => (
        <Fragment key={wi}>
          <span className="sh-mask">
            <motion.span
              className={cls}
              initial={{ y: "115%", rotate: 3 }}
              animate={show ? { y: "0%", rotate: 0 } : { y: "115%", rotate: 3 }}
              transition={{ duration: 1.2, ease: EASE, delay: delay + (startIndex + wi) * stagger }}
            >
              {word}
            </motion.span>
          </span>
          {wi < words.length - 1 && " "}
        </Fragment>
      ))}
    </span>
  );
}

const fadeUp = (delay = 0) => ({
  initial    : { opacity: 0, y: 28 },
  whileInView: { opacity: 1, y: 0 },
  viewport   : { once: true, amount: 0.3 },
  transition : { duration: 1, ease: EASE, delay },
});

// ═════════════════════════════════════════════════════════════════
// HERO — título gigante + imagen que se abre al scrollear
// ═════════════════════════════════════════════════════════════════
function Hero() {
  const ref    = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const p = useSpring(scrollYProgress, { stiffness: 90, damping: 26, mass: 0.4 });

  const clip    = useTransform(p, [0, 0.6], ["inset(12% 18% 0% 18% round 10px)", "inset(0% 0% 0% 0% round 0px)"]);
  const imgS    = useTransform(p, [0, 1], [1.25, 1]);
  const titleY  = useTransform(p, [0, 1], ["0%", "-40%"]);
  const titleO  = useTransform(p, [0, 0.5], [1, 0]);

  return (
    <section className="sh-hero" ref={ref}>
      <div className="sh-hero__sticky">
        <motion.div
          className="sh-hero__top"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1.2, delay: 0.2 }}
        >
          <span>Wallace Restaurante</span>
          <span className="sh-hero__live"><span className="sh-dot" />Sábados · En vivo</span>
          <span>Villa Ventana</span>
        </motion.div>

        <motion.div
          className="sh-hero__media"
          style={reduce ? undefined : { clipPath: clip }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1.4, ease: EASE, delay: 0.3 }}
        >
          <motion.img
            src={heroImg}
            alt=""
            className="sh-hero__img"
            style={reduce ? undefined : { scale: imgS }}
            draggable={false}
          />
          <div className="sh-hero__shade" />
        </motion.div>

        <motion.div className="sh-hero__head" style={reduce ? undefined : { y: titleY, opacity: titleO }}>
          <motion.span
            className="sh-index"
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 1, ease: EASE, delay: 0.4 }}
          >
            (01) — Noches de show
          </motion.span>
          <h1 className="sh-hero__title">
            <RevealLines
              immediate
              delay={0.5}
              stagger={0.12}
              lines={[{ text: "Cena" }, { text: "Show", accent: "gold" }]}
            />
          </h1>
        </motion.div>

        <motion.span
          className="sh-hero__scroll"
          aria-hidden="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1, delay: 1.4 }}
        >
          <span className="sh-hero__scroll-line" />
          Deslizá
        </motion.span>
      </div>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════
// MARQUEE — velocidad ligada al scroll
// ═════════════════════════════════════════════════════════════════
function Marquee() {
  const items = [...MARQUEE_ITEMS, ...MARQUEE_ITEMS, ...MARQUEE_ITEMS];
  const { scrollYProgress } = useScroll();
  const x = useTransform(scrollYProgress, [0, 1], ["0%", "-45%"]);
  const sx = useSpring(x, { stiffness: 60, damping: 20 });

  return (
    <div className="sh-marquee" aria-hidden="true">
      <motion.div className="sh-marquee__track" style={{ x: sx }}>
        {items.map((t, i) => <span className="sh-marquee__item" key={i}>{t}</span>)}
      </motion.div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════
// INTRO — el texto se "enciende" palabra por palabra al scrollear
// ═════════════════════════════════════════════════════════════════
function Intro() {
  const ref = useRef<HTMLParagraphElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 85%", "end 45%"] });
  const words = INTRO_TEXT.split(" ");

  return (
    <section className="sh-intro">
      <motion.span className="sh-index" {...fadeUp(0)}>(02) — La experiencia</motion.span>
      <p className="sh-intro__text" ref={ref}>
        {words.map((w, i) => (
          <ScrollWord key={i} progress={scrollYProgress} range={[i / words.length, (i + 1) / words.length]}>
            {w}
          </ScrollWord>
        ))}
      </p>
      <div className="sh-intro__grid">
        {[
          { k: "Gastronomía", v: "Cocina casera preparada en el momento" },
          { k: "Música",      v: "Covers, bandas locales y karaoke" },
          { k: "Ambiente",    v: "Cercano, divertido y familiar" },
        ].map((it, i) => (
          <motion.div className="sh-intro__item" key={it.k} {...fadeUp(i * 0.1)}>
            <span className="sh-intro__num">{pad(i + 1)}</span>
            <span className="sh-intro__k">{it.k}</span>
            <span className="sh-intro__v">{it.v}</span>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

function ScrollWord({
  children, progress, range,
}: {
  children: string;
  progress: MotionValue<number>;
  range   : [number, number];
}) {
  const opacity = useTransform(progress, range, [0.14, 1]);
  return (
    <>
      <motion.span className="sh-intro__word" style={{ opacity }}>{children}</motion.span>{" "}
    </>
  );
}

// ═════════════════════════════════════════════════════════════════
// CHAPTER — un show por sección, media con reveal + parallax + tilt
// ═════════════════════════════════════════════════════════════════
function Chapter({ show, index }: { show: ShowItem; index: number }) {
  const ref     = useRef<HTMLElement>(null);
  const reduce  = useReducedMotion();
  const flipped = index % 2 === 1;

  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const p = useSpring(scrollYProgress, { stiffness: 80, damping: 24, mass: 0.4 });

  // reveal: la ventana se abre desde abajo
  const clip   = useTransform(p, [0.05, 0.4], ["inset(100% 0% 0% 0%)", "inset(0% 0% 0% 0%)"]);
  // parallax interno + zoom out
  const mediaY = useTransform(p, [0, 1], ["-14%", "14%"]);
  const mediaS = useTransform(p, [0.05, 0.55], [1.35, 1.08]);
  // el marco entero se desplaza un poco más lento que el scroll
  const frameY = useTransform(p, [0, 1], ["8%", "-8%"]);
  // número gigante cruzando la pantalla
  const numX   = useTransform(p, [0, 1], flipped ? ["-20%", "20%"] : ["20%", "-20%"]);
  // marco secundario (detalle) en sentido contrario
  const sideY  = useTransform(p, [0, 1], ["40%", "-40%"]);

  // tilt suave con el mouse
  const rx  = useMotionValue(0);
  const ry  = useMotionValue(0);
  const srx = useSpring(rx, { stiffness: 120, damping: 18 });
  const sry = useSpring(ry, { stiffness: 120, damping: 18 });

  const onMove = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (reduce) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    ry.set(px * 6);
    rx.set(-py * 6);
  };
  const onLeave = () => { rx.set(0); ry.set(0); };

  return (
    <section
      className={`sh-chapter ${flipped ? "is-flipped" : ""}`}
      id={`show-${show.id}`}
      ref={ref}
      aria-labelledby={`show-${show.id}-title`}
    >
      <motion.span className="sh-chapter__bignum" style={reduce ? undefined : { x: numX }} aria-hidden="true">
        {pad(index + 1)}
      </motion.span>

      <motion.div
        className="sh-chapter__frame"
        style={reduce ? undefined : { y: frameY }}
        onMouseMove={onMove}
        onMouseLeave={onLeave}
      >
        <motion.div
          className="sh-chapter__media"
          style={reduce ? undefined : { clipPath: clip, rotateX: srx, rotateY: sry }}
        >
          <motion.div
            className="sh-chapter__inner"
            style={reduce ? undefined : { y: mediaY, scale: mediaS }}
          >
            <Media media={show.media} />
          </motion.div>
          <div className="sh-chapter__shade" />

          <motion.span
            className="sh-chapter__badge"
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.6 }}
            transition={{ duration: 0.8, ease: EASE, delay: 0.6 }}
          >
            <span className="sh-dot" />{show.kicker}
          </motion.span>
        </motion.div>

        <motion.div className="sh-chapter__side" style={reduce ? undefined : { y: sideY }} aria-hidden="true">
          <span className="sh-chapter__side-num">{pad(index + 1)} / {pad(SHOWS.length)}</span>
          <span className="sh-chapter__side-line" />
          <span className="sh-chapter__side-label">{show.media.type === "video" ? "Video" : "Foto"}</span>
        </motion.div>
      </motion.div>

      <div className="sh-chapter__content">
        <motion.span className="sh-index" {...fadeUp(0)}>
          ({pad(index + 1)}) — {show.kicker}
        </motion.span>

        <h2 className="sh-chapter__title" id={`show-${show.id}-title`}>
          <RevealLines lines={show.title} stagger={0.06} />
        </h2>

        <motion.p className="sh-chapter__desc" {...fadeUp(0.15)}>{show.desc}</motion.p>

        <motion.dl className="sh-chapter__details" {...fadeUp(0.25)}>
          {show.details.map(d => (
            <div key={d.k}><dt>{d.k}</dt><dd>{d.v}</dd></div>
          ))}
        </motion.dl>

        <motion.ul className="sh-chapter__tags" {...fadeUp(0.35)}>
          {show.tags.map(t => <li key={t}>{t}</li>)}
        </motion.ul>
      </div>
    </section>
  );
}

function Media({ media }: { media: ShowMedia }) {
  const ref    = useRef<HTMLVideoElement>(null);
  const inView = useInView(ref, { amount: 0.25 });

  // el video sólo corre cuando está en pantalla
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (inView) v.play().catch(() => { /* autoplay bloqueado: queda el poster */ });
    else v.pause();
  }, [inView]);

  if (media.type === "video") {
    return (
      <video
        ref={ref}
        className="sh-media"
        src={media.src}
        poster={media.poster}
        muted
        loop
        playsInline
        preload="metadata"
        aria-label={media.alt}
      />
    );
  }

  return <img className="sh-media" src={media.src} alt={media.alt} loading="lazy" decoding="async" draggable={false} />;
}

// ═════════════════════════════════════════════════════════════════
// EVENTOS PRIVADOS
// ═════════════════════════════════════════════════════════════════
function Events() {
  return (
    <section className="sh-events">
      <div className="sh-events__head">
        <motion.span className="sh-index" {...fadeUp(0)}>(03) — Tu propia noche</motion.span>
        <h2 className="sh-events__title">
          <RevealLines lines={[{ text: "Celebrá" }, { text: "a lo grande.", accent: "gold" }]} />
        </h2>
      </div>

      <div className="sh-events__body">
        <motion.p className="sh-events__text" {...fadeUp(0.1)}>
          También podés organizar tu evento privado: cumpleaños, aniversario o reunión especial.
          Te ofrecemos un espacio acogedor y atención personalizada para que celebres una noche
          mágica junto a quienes más querés.
        </motion.p>

        <motion.ul className="sh-events__list" {...fadeUp(0.2)}>
          {["Cumpleaños", "Aniversarios", "Reuniones especiales"].map((t, i) => (
            <li key={t}>
              <span className="sh-events__num">{pad(i + 1)}</span>
              <span>{t}</span>
              <span className="sh-events__sweep" aria-hidden="true" />
            </li>
          ))}
        </motion.ul>
      </div>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════
// CLOSING — CTA con botón magnético
// ═════════════════════════════════════════════════════════════════
function Closing() {
  return (
    <section className="sh-closing">
      <motion.span className="sh-index" {...fadeUp(0)}>(04) — Reservas</motion.span>
      <h2 className="sh-closing__title">
        <RevealLines lines={[{ text: "Reservá" }, { text: "tu noche.", accent: "gold" }]} />
      </h2>
      <motion.p className="sh-closing__text" {...fadeUp(0.15)}>
        Ideal para venir en pareja, en familia o con amigos. Cada show en Wallace es único:
        los sábados se llenan rápido, así que te recomendamos reservar con anticipación.
      </motion.p>
      <motion.div {...fadeUp(0.25)}>
        <MagneticButton href={RESERVATION_PATH} label="Reservar mesa" />
      </motion.div>
    </section>
  );
}

function MagneticButton({ href, label }: { href: string; label: string }) {
  const reduce = useReducedMotion();
  const x  = useMotionValue(0);
  const y  = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 180, damping: 14, mass: 0.4 });
  const sy = useSpring(y, { stiffness: 180, damping: 14, mass: 0.4 });

  const onMove = (e: ReactMouseEvent<HTMLAnchorElement>) => {
    if (reduce) return;
    const r = e.currentTarget.getBoundingClientRect();
    x.set((e.clientX - r.left - r.width / 2) * 0.3);
    y.set((e.clientY - r.top - r.height / 2) * 0.3);
  };
  const onLeave = () => { x.set(0); y.set(0); };

  return (
    <motion.a
      href={href}
      className="sh-magnet"
      style={{ x: sx, y: sy }}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
    >
      <span className="sh-magnet__fill" aria-hidden="true" />
      <span className="sh-magnet__label">{label}</span>
      <ArrowIcon />
    </motion.a>
  );
}

// ═════════════════════════════════════════════════════════════════
// RAIL — indicador fijo del capítulo actual
// ═════════════════════════════════════════════════════════════════
function Rail({ active }: { active: number }) {
  const visible = active >= 0;
  return (
    <motion.nav
      className="sh-rail"
      aria-label="Shows"
      initial={false}
      animate={{ opacity: visible ? 1 : 0, x: visible ? 0 : 16 }}
      transition={{ duration: 0.5, ease: EASE }}
    >
      {SHOWS.map((s, i) => (
        <button
          key={s.id}
          type="button"
          className={`sh-rail__item ${i === active ? "is-active" : ""}`}
          onClick={() => document.getElementById(`show-${s.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })}
          aria-current={i === active ? "true" : undefined}
          tabIndex={visible ? 0 : -1}
        >
          <span className="sh-rail__label">{s.kicker}</span>
          <span className="sh-rail__num">{pad(i + 1)}</span>
        </button>
      ))}
    </motion.nav>
  );
}

// ═════════════════════════════════════════════════════════════════
// ICONS
// ═════════════════════════════════════════════════════════════════
function ArrowIcon() {
  return (
    <svg className="sh-arrow" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <path d="M4 12h16M14 6l6 6-6 6" />
    </svg>
  );
}