import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AnimatePresence, motion, useMotionValue, useMotionValueEvent,
  useScroll, useSpring, useTransform,
} from "framer-motion";
import "./home.css";
import "./homeAdditions.css";
import { UseTheme } from "../contexts/ThemeContext";
import GoogleReviews from "./GoogleReviews";

// ── ASSET IMPORTS ────────────────────────────────────────────────
import heroBg     from "/home/pexels-arthur-swiffen-172080999-28052916.jpg";
import heroVideo  from "/home/TOMA NOCHE FRENTE - K.mp4";
import featureImg from "/home/pexels-bulat-4563687.jpg";
import gallery01  from "/home/pexels-efeburakbaydar-35290662.jpg";
import gallery02  from "/home/pexels-javierbalseiro-6617983.jpg";
import gallery03  from "/home/pexels-nano-erdozain-120534369-31961238.jpg";
import gallery04  from "/home/pexels-reneterp-1327393.jpg";
import gallery05  from "/home/pexels-yente-van-eynde-1263034-2403392.jpg";
import gallery06  from "/home/pexels-gonuldenbirkare-2148244190-37113988.jpg";

// ═════════════════════════════════════════════════════════════════
// CONFIG
// ═════════════════════════════════════════════════════════════════
const MENU_PATH        = "/menu";
const RESERVATION_PATH = "/reservations";
const PHONE_DISPLAY    = "0291 474-5321";
const PHONE_HREF       = "tel:+542914745321";
const EMAIL            = "wallacevillaventana@gmail.com";
const ADDRESS          = "Av cruz del sur s/n Paseo sierras al sur local 9";
const TIMEZONE         = "America/Argentina/Buenos_Aires";
const DIRECTIONS_URL   = "https://www.google.com/maps/place/Wallace+Restaurante/@-38.0778765,-61.9313656,17z/data=!3m1!4b1!4m6!3m5!1s0x95ecf2d6362beded:0x5f08d87f620f8900!8m2!3d-38.0778808!4d-61.9287907!16s%2Fg%2F11dz5qj_lh?entry=ttu&g_ep=EgoyMDI2MTAxOS4wIKXMDSoASAFQAw%3D%3D";
const MAP_EMBED        = "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3140.678124621841!2d-61.93136562332922!3d-38.077876549179926!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x95ecf2d6362beded%3A0x5f08d87f620f8900!2sWallace%20Restaurante!5e0!3m2!1ses-419!2sar!4v1792772627414!5m2!1ses-419!2sar";

// ═════════════════════════════════════════════════════════════════
// TYPES
// ═════════════════════════════════════════════════════════════════
interface GalleryItem {
  src  : string;
  alt  : string;
  title: string;
  tag  : string;
  shape: "tall" | "wide";
}

interface MenuItem {
  name : string;
  desc : string;
  price: string;
}

interface Line { text: string; accent?: "gold" | "outline" }

/** hours = [apertura, cierre] en minutos desde medianoche · null = cerrado */
interface DaySchedule {
  short: string;
  label: string;
  hours: [number, number] | null;
}

interface OpenStatus {
  open       : boolean;
  label      : string;
  todayIndex : number;
  progress   : number;
  minutesLeft: number | null;
}

// ═════════════════════════════════════════════════════════════════
// DATA
// ═════════════════════════════════════════════════════════════════
const GALLERY_ITEMS: GalleryItem[] = [
  { src: gallery01, alt: "Interior del salón principal",  tag: "Interior", title: "Salón principal", shape: "tall" },
  { src: gallery02, alt: "Mise en place en la cocina",    tag: "Cocina",   title: "Mise en place",   shape: "wide" },
  { src: gallery03, alt: "Amuse-bouche",                  tag: "Signature", title: "Amuse-bouche",   shape: "tall" },
  { src: gallery04, alt: "Selección de vinos en la cava", tag: "Cava",     title: "Selección de vinos", shape: "wide" },
  { src: gallery05, alt: "Mesa servida",                  tag: "Detalle",  title: "Arte de la mesa", shape: "tall" },
  { src: gallery06, alt: "Fachada de la casa",            tag: "Fachada",  title: "Wil Sankt Gallen", shape: "wide" },
];

const MENU_ITEMS: MenuItem[] = [
  { name: "Vitello Tonnato",                       desc: "Ternera cocida a punto en una delicada crema de atún y alcaparras", price: "35" },
  { name: "Vieiras con trufa negra",               desc: "Vieiras finamente salteadas con puntas de espárrago, holandesa aireada y cremoso puré de remolacha", price: "29" },
  { name: "Tagliolini frescos",                    desc: "Con espárragos verdes y atún fresco en una suave salsa de azafrán", price: "39" },
  { name: "Filete de lubina a la plancha",         desc: "Sobre salsa de curry rojo, acompañado de gnocchi de ajo silvestre y jengibre encurtido", price: "49" },
  { name: "Medallón de res con trufa negra",       desc: "Langostino a la parrilla y remolacha grillada con intensa salsa de oporto", price: "65" },
];

const MARQUEE_ITEMS = ["Cocina casera", "Cerveza artesanal", "Buena música", "Desde 2017", "Sierra de la Ventana", "Villa Ventana"];

/** Semana de lunes a domingo · 12:00 = 720 · 23:30 = 1410 */
const WEEK: DaySchedule[] = [
  { short: "Lun", label: "Lunes",     hours: [720, 1410] },
  { short: "Mar", label: "Martes",    hours: [720, 1410] },
  { short: "Mié", label: "Miércoles", hours: [720, 1410] },
  { short: "Jue", label: "Jueves",    hours: [720, 1410] },
  { short: "Vie", label: "Viernes",   hours: [720, 1410] },
  { short: "Sáb", label: "Sábado",    hours: [720, 1410] },
  { short: "Dom", label: "Domingo",   hours: [720, 1410] },
];

const WEEKDAY_INDEX: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

// ═════════════════════════════════════════════════════════════════
// HELPERS + MOTION
// ═════════════════════════════════════════════════════════════════
const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

/** Variantes por palabra — el disparo lo hace el contenedor (ver RevealLines) */
const WORD_VARIANTS = {
  hidden : { y: "110%" },
  visible: (d: number) => ({ y: "0%", transition: { duration: 1.15, ease: EASE, delay: d } }),
};

const pad = (n: number) => String(n).padStart(2, "0");

const fmtMin = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;

const fmtLeft = (m: number) => {
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h > 0 ? `${h} h ${pad(r)} min` : `${r} min`;
};

const fadeUp = (delay = 0) => ({
  initial    : { opacity: 0, y: 28 },
  whileInView: { opacity: 1, y: 0 },
  viewport   : { once: true, amount: 0.25 },
  transition : { duration: 1, ease: EASE, delay },
});

/** Estado de apertura calculado en hora de Argentina */
function getOpenStatus(now: Date = new Date()): OpenStatus {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone : TIMEZONE,
    weekday  : "short",
    hour     : "numeric",
    minute   : "numeric",
    hourCycle: "h23",
  }).formatToParts(now);

  const get        = (t: string) => parts.find(p => p.type === t)?.value ?? "";
  const todayIndex = WEEKDAY_INDEX[get("weekday")] ?? 0;
  const mins       = (Number(get("hour")) % 24) * 60 + Number(get("minute"));
  const today      = WEEK[todayIndex].hours;

  if (today && mins >= today[0] && mins < today[1]) {
    return {
      open       : true,
      todayIndex,
      label      : `Abierto ahora · cierra a las ${fmtMin(today[1])}`,
      progress   : (mins - today[0]) / (today[1] - today[0]),
      minutesLeft: today[1] - mins,
    };
  }

  const base = { open: false, todayIndex, progress: 0, minutesLeft: null };

  if (today && mins < today[0]) return { ...base, label: `Cerrado · abre hoy a las ${fmtMin(today[0])}` };

  for (let i = 1; i <= 7; i++) {
    const d = WEEK[(todayIndex + i) % 7];
    if (d.hours) {
      return {
        ...base,
        label: i === 1
          ? `Cerrado · abre mañana a las ${fmtMin(d.hours[0])}`
          : `Cerrado · abre el ${d.label.toLowerCase()} a las ${fmtMin(d.hours[0])}`,
      };
    }
  }

  return { ...base, label: "Cerrado temporalmente" };
}

/** Agrupa días consecutivos con el mismo horario → "Todos los días", "Lunes a Viernes", etc. */
function groupWeek(week: DaySchedule[]) {
  const groups: { from: number; to: number; hours: DaySchedule["hours"] }[] = [];

  week.forEach((d, i) => {
    const last = groups[groups.length - 1];
    if (last && String(last.hours) === String(d.hours)) last.to = i;
    else groups.push({ from: i, to: i, hours: d.hours });
  });

  return groups.map(g => ({
    days: g.from === 0 && g.to === week.length - 1
      ? "Todos los días"
      : g.from === g.to
        ? week[g.from].label
        : `${week[g.from].label} a ${week[g.to].label}`,
    time  : g.hours ? `${fmtMin(g.hours[0])} — ${fmtMin(g.hours[1])}` : "Cerrado",
    closed: !g.hours,
  }));
}

function useOpenStatus() {
  const [status, setStatus] = useState(() => getOpenStatus());
  useEffect(() => {
    const id = window.setInterval(() => setStatus(getOpenStatus()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return status;
}

function useMedia(query: string) {
  const [match, setMatch] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    setMatch(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setMatch(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [query]);
  return match;
}

// ═════════════════════════════════════════════════════════════════
// PAGE
// ═════════════════════════════════════════════════════════════════
export default function Home() {
  const { theme } = UseTheme();
  const [lbIndex,     setLbIndex]     = useState<number | null>(null);
  const [lbDirection, setLbDirection] = useState(1);

  const openLightbox = (i: number) => { setLbDirection(1); setLbIndex(i); };
  const closeLightbox = () => setLbIndex(null);

  const navigate = (dir: number) => {
    setLbDirection(dir);
    setLbIndex(prev => (prev === null ? null : (prev + dir + GALLERY_ITEMS.length) % GALLERY_ITEMS.length));
  };

  const goTo = (i: number) => {
    if (lbIndex === null || lbIndex === i) return;
    setLbDirection(i > lbIndex ? 1 : -1);
    setLbIndex(i);
  };

  // teclado
  useEffect(() => {
    if (lbIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") navigate(1);
      if (e.key === "ArrowLeft")  navigate(-1);
      if (e.key === "Escape")     closeLightbox();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lbIndex]);

  // bloquear scroll del body
  useEffect(() => {
    document.body.style.overflow = lbIndex !== null ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [lbIndex]);

  return (
    <main className={`hm-root ${theme}`}>
      <Cursor />
      <div className="hm-grain" aria-hidden="true" />

      <Hero />
      <Marquee />
      <Intro />
      <Gallery onOpen={openLightbox} />
      <Recommendation />
      <Feature />
      <GoogleReviews index="(04)" />
      <Reservation />
      <Location />

      <AnimatePresence>
        {lbIndex !== null && (
          <Lightbox
            index={lbIndex}
            direction={lbDirection}
            onClose={closeLightbox}
            onNavigate={navigate}
            onGoTo={goTo}
          />
        )}
      </AnimatePresence>
    </main>
  );
}

// ═════════════════════════════════════════════════════════════════
// CURSOR (sólo dispositivos con mouse — ver CSS)
// ═════════════════════════════════════════════════════════════════
function Cursor() {
  const dot  = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let rx = -100, ry = -100, mx = -100, my = -100;
    let raf = 0;
    const onMove = (e: MouseEvent) => { mx = e.clientX; my = e.clientY; };
    const tick = () => {
      if (dot.current)  dot.current.style.transform  = `translate3d(${mx}px, ${my}px, 0)`;
      rx += (mx - rx) * 0.14;
      ry += (my - ry) * 0.14;
      if (ring.current) ring.current.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
      raf = requestAnimationFrame(tick);
    };
    document.addEventListener("mousemove", onMove);
    raf = requestAnimationFrame(tick);
    return () => { document.removeEventListener("mousemove", onMove); cancelAnimationFrame(raf); };
  }, []);

  return (
    <>
      <div ref={dot}  className="hm-cursor hm-cursor--dot"  aria-hidden="true" />
      <div ref={ring} className="hm-cursor hm-cursor--ring" aria-hidden="true">
        <span className="hm-cursor__label">Ver</span>
      </div>
    </>
  );
}

// ═════════════════════════════════════════════════════════════════
// TEXT REVEAL
// ═════════════════════════════════════════════════════════════════
function RevealLines({
  lines, delay = 0, stagger = 0.07, mount = false, ready = true,
}: {
  lines   : Line[];
  delay?  : number;
  stagger?: number;
  /** true = anima al montar (con `ready`), false = al entrar en viewport */
  mount?  : boolean;
  ready?  : boolean;
}) {
  let counter = 0;
  return (
    <motion.span
      className="hm-reveal"
      initial="hidden"
      animate={mount ? (ready ? "visible" : "hidden") : undefined}
      whileInView={mount ? undefined : "visible"}
      viewport={{ once: true, amount: 0.2 }}
    >
      {lines.map((line, li) => (
        <span className="hm-line" key={li}>
          {line.text.split(" ").map((word, wi, arr) => {
            const i = counter++;
            const cls = line.accent ? `hm-word hm-word--${line.accent}` : "hm-word";
            return (
              <Fragment key={wi}>
                <span className="hm-mask">
                  <motion.span
                    className={cls}
                    variants={WORD_VARIANTS}
                    custom={delay + i * stagger}
                  >
                    {word}
                  </motion.span>
                </span>
                {wi < arr.length - 1 && " "}
              </Fragment>
            );
          })}
        </span>
      ))}
    </motion.span>
  );
}

// ═════════════════════════════════════════════════════════════════
// HERO — video intacto, capa tipográfica nueva
// ═════════════════════════════════════════════════════════════════
function Hero() {
  const [curtainDone, setCurtainDone] = useState(false);
  const status = useOpenStatus();
  const ref = useRef<HTMLElement>(null);

  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const mediaScale = useTransform(scrollYProgress, [0, 1], [1, 1.12]);
  const contentY   = useTransform(scrollYProgress, [0, 1], ["0%", "30%"]);
  const contentO   = useTransform(scrollYProgress, [0, 0.6], [1, 0]);

  useEffect(() => {
    const t = window.setTimeout(() => setCurtainDone(true), 300);
    return () => window.clearTimeout(t);
  }, []);

  const show = (delay: number) => ({
    initial   : { opacity: 0, y: 24 },
    animate   : curtainDone ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 },
    transition: { duration: 1, ease: EASE, delay },
  });

  return (
    <section className="hm-hero" ref={ref}>
      <motion.div className="hm-hero__media" style={{ scale: mediaScale }}>
        <img className="hm-hero__img" src={heroBg} alt="" aria-hidden="true" />
        <video className="hm-hero__video" autoPlay muted loop playsInline poster={heroBg}>
          <source src={heroVideo} type="video/mp4" />
        </video>
      </motion.div>

      <div className="hm-hero__overlay" />

      <AnimatePresence>
        {!curtainDone && (
          <motion.div
            className="hm-hero__curtain"
            initial={{ scaleY: 1 }}
            exit={{ scaleY: 0, transition: { duration: 1.6, ease: EASE } }}
          />
        )}
      </AnimatePresence>

      <motion.div className="hm-hero__frame" style={{ y: contentY, opacity: contentO }}>
        <motion.div className="hm-hero__top" {...show(0.3)}>
          <span>Alta cocina</span>
          <span className="hm-hero__top-mid">38.08° S — 61.93° O</span>
          <span>Villa Ventana · Argentina</span>
        </motion.div>

        <div className="hm-hero__main">
          <h1 className="hm-hero__title">
            <RevealLines
              mount
              ready={curtainDone}
              delay={0.5}
              stagger={0.1}
              lines={[
                { text: "Wallace" },
                { text: "Villa", accent: "gold" },
                { text: "Ventana" },
              ]}
            />
          </h1>

          <motion.p className="hm-hero__subtitle" {...show(1.1)}>
            Un homenaje a la buena cocina.
            <span>Casero. Fresco. Con amor.</span>
          </motion.p>
        </div>

        <motion.div className="hm-hero__bottom" {...show(1.3)}>
          <span className={`hm-status ${status.open ? "is-open" : ""}`}>
            <span className="hm-status__dot" />
            {status.label}
          </span>

          <span className="hm-hero__scroll" aria-hidden="true">
            <span className="hm-hero__scroll-line" />
            Deslizar
          </span>

          <a href={RESERVATION_PATH} className="hm-hero__cta">
            <span>Reservar mesa</span>
            <ArrowIcon />
          </a>
        </motion.div>
      </motion.div>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════
// MARQUEE
// ═════════════════════════════════════════════════════════════════
function Marquee() {
  const items = [...MARQUEE_ITEMS, ...MARQUEE_ITEMS];
  return (
    <div className="hm-marquee" aria-hidden="true">
      <div className="hm-marquee__track">
        {items.map((t, i) => <span className="hm-marquee__item" key={i}>{t}</span>)}
      </div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════
// INTRO — nuestra historia
// ═════════════════════════════════════════════════════════════════
function Intro() {
  const openDays = WEEK.filter(d => d.hours).length;

  const facts = [
    { v: "2017",          k: "Abrimos nuestras puertas en Villa Ventana" },
    { v: `${openDays}/7`, k: "Te recibimos todos los días de la semana" },
  ];

  const pillars = [
    { k: "Cocina casera",     v: "Cada plato se prepara en el momento, con buenos ingredientes, dedicación y simpleza." },
    { k: "Cerveza artesanal", v: "Una propuesta pensada para acompañar cada plato y cada encuentro." },
    { k: "Buena música",      v: "La música y la ambientación son parte esencial de nuestra identidad." },
  ];

  return (
    <section className="hm-intro" id="nosotros">
      <motion.span className="hm-index" {...fadeUp(0)}>(01) — Nuestra historia</motion.span>

      <h2 className="hm-intro__text">
        <RevealLines
          stagger={0.035}
          lines={[
            { text: "Más que un restaurante," },
            { text: "un proyecto que nació" },
            { text: "en familia —", accent: "gold" },
            { text: "y creció en equipo." },
          ]}
        />
      </h2>

      <div className="hm-story">
        <div className="hm-story__facts">
          {facts.map((f, i) => (
            <motion.div className="hm-fact" key={f.k} {...fadeUp(0.1 + i * 0.1)}>
              <span className="hm-fact__v">{f.v}</span>
              <span className="hm-fact__k">{f.k}</span>
            </motion.div>
          ))}
        </div>

        <div className="hm-story__body">
          <motion.p className="hm-story__lead" {...fadeUp(0.1)}>
            Wallace abrió sus puertas en 2017, fruto del esfuerzo compartido entre
            familia y amigos. Con los años el equipo creció y, aunque no todos
            llevamos el mismo apellido, el trabajo diario nos unió como si lo
            fuéramos: compartimos una misma forma de hacer las cosas y un mismo horizonte.
          </motion.p>

          <motion.p className="hm-story__p" {...fadeUp(0.15)}>
            En el corazón de Villa Ventana somos un punto de encuentro donde la
            cocina casera, la cerveza artesanal y la buena música se combinan para
            crear experiencias auténticas. Nuestra visión es clara: ofrecer calidad
            en un ambiente cálido y relajado, cuidando cada detalle — desde los
            ingredientes que elegimos hasta la forma en que te recibimos.
          </motion.p>

          <motion.p className="hm-story__p" {...fadeUp(0.2)}>
            Creemos que una buena cocina nace del cariño y la dedicación. Por eso
            cada plato se prepara en el momento, con productos nobles y sin
            artificios. La música, la ambientación y cada rincón de la casa fueron
            pensados para acompañar tu visita.
          </motion.p>

          <motion.div className="hm-story__sign" {...fadeUp(0.25)}>
            <p>
              Nos enorgullece recibir a quienes nos eligen y devolver esa confianza
              con calidez, atención y una propuesta honesta. Te esperamos para vivir
              la experiencia Wallace.
            </p>
            <span>— Equipo Wallace</span>
          </motion.div>
        </div>
      </div>

      <div className="hm-intro__pillars">
        {pillars.map((p, i) => (
          <motion.div className="hm-pillar" key={p.k} {...fadeUp(0.1 + i * 0.1)}>
            <span className="hm-pillar__num">{pad(i + 1)}</span>
            <span className="hm-pillar__k">{p.k}</span>
            <p className="hm-pillar__v">{p.v}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════
// GALLERY — scroll horizontal en desktop, swipe nativo en mobile
// ═════════════════════════════════════════════════════════════════
function Gallery({ onOpen }: { onOpen: (i: number) => void }) {
  const isDesktop  = useMedia("(min-width: 1025px)");
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef   = useRef<HTMLDivElement>(null);
  const distance   = useMotionValue(0);
  const [distPx, setDistPx]   = useState(0);
  const [current, setCurrent] = useState(0);

  useLayoutEffect(() => {
    const measure = () => {
      const t = trackRef.current;
      if (!t) return;
      const d = Math.max(0, t.scrollWidth - window.innerWidth);
      distance.set(d);
      setDistPx(d);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (trackRef.current) ro.observe(trackRef.current);
    window.addEventListener("resize", measure);
    return () => { ro.disconnect(); window.removeEventListener("resize", measure); };
  }, [distance, isDesktop]);

  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start start", "end end"] });
  const x        = useTransform([scrollYProgress, distance], ([p, d]: number[]) => -p * d);
  const smoothX  = useSpring(x, { stiffness: 120, damping: 30, mass: 0.4 });
  const barScale = useSpring(scrollYProgress, { stiffness: 120, damping: 30 });

  useMotionValueEvent(scrollYProgress, "change", v => {
    setCurrent(Math.min(GALLERY_ITEMS.length - 1, Math.round(v * (GALLERY_ITEMS.length - 1))));
  });

  const cards = GALLERY_ITEMS.map((item, i) => (
    <button
      key={item.title}
      className={`hm-gcard hm-gcard--${item.shape}`}
      onClick={() => onOpen(i)}
      aria-label={`Ampliar ${item.title}`}
    >
      <span className="hm-gcard__media">
        <img src={item.src} alt={item.alt} className="hm-gcard__img" draggable={false} decoding="async" />
      </span>
      <span className="hm-gcard__cap">
        <span className="hm-gcard__num">{pad(i + 1)}</span>
        <span className="hm-gcard__title">{item.title}</span>
        <span className="hm-gcard__tag">{item.tag}</span>
      </span>
    </button>
  ));

  return (
    <section
      ref={sectionRef}
      className={`hm-gallery ${isDesktop ? "is-pinned" : ""}`}
      style={isDesktop ? { height: `calc(100vh + ${distPx}px)` } : undefined}
    >
      <div className="hm-gallery__sticky">
        <header className="hm-gallery__head">
          <div>
            <span className="hm-index">(02) — Atmósfera</span>
            <h2 className="hm-gallery__title">
              <RevealLines lines={[{ text: "Miradas" }]} />
            </h2>
          </div>
          <div className="hm-gallery__counter" aria-hidden="true">
            <span className="hm-gallery__counter-cur">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={current}
                  initial={{ y: "100%" }}
                  animate={{ y: "0%" }}
                  exit={{ y: "-100%" }}
                  transition={{ duration: 0.45, ease: EASE }}
                >
                  {pad(current + 1)}
                </motion.span>
              </AnimatePresence>
            </span>
            <span className="hm-gallery__counter-sep" />
            <span>{pad(GALLERY_ITEMS.length)}</span>
          </div>
        </header>

        {isDesktop ? (
          <motion.div ref={trackRef} className="hm-gallery__track" style={{ x: smoothX }}>
            {cards}
          </motion.div>
        ) : (
          <div ref={trackRef} className="hm-gallery__track hm-gallery__track--native">
            {cards}
          </div>
        )}

        {isDesktop && (
          <div className="hm-gallery__bar" aria-hidden="true">
            <motion.span className="hm-gallery__bar-fill" style={{ scaleX: barScale }} />
          </div>
        )}
      </div>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════
// RECOMENDACIÓN DE FRANCO
// ═════════════════════════════════════════════════════════════════
function Recommendation() {
  return (
    <section className="hm-reco">
      <div className="hm-reco__left">
        <motion.span className="hm-index" {...fadeUp(0)}>(03) — La recomendación de Franco</motion.span>

        <h2 className="hm-reco__title">
          <RevealLines
            lines={[
              { text: "Nuestra." },
              { text: "Selección", accent: "gold" },
              { text: "de Platos." },
            ]}
          />
        </h2>

        <motion.p className="hm-reco__desc" {...fadeUp(0.1)}>
          Déjese inspirar por las recomendaciones de Franco. Nuestras propuestas
          se preparan a diario con productos frescos de temporada.
        </motion.p>

        <motion.div className="hm-lunch" {...fadeUp(0.2)}>
          <div className="hm-lunch__head">
            <span className="hm-lunch__label">Menú del mediodía</span>
            <span className="hm-lunch__meta">3 menús cada día</span>
          </div>
          <p className="hm-lunch__text">Ensalada o sopa del día, plato principal y postre. ¡Déjese sorprender!</p>
          <div className="hm-lunch__price">
            <span className="hm-lunch__from">desde $</span>
            <span className="hm-lunch__amount">20.500</span>
          </div>
        </motion.div>

        <motion.a href={MENU_PATH} className="hm-link" {...fadeUp(0.3)}>
          <span>Carta completa</span>
          <ArrowIcon />
        </motion.a>
      </div>

      <ul className="hm-reco__list">
        {MENU_ITEMS.map((item, i) => (
          <motion.li className="hm-dish" key={item.name} {...fadeUp(i * 0.06)}>
            <span className="hm-dish__idx">{pad(i + 1)}</span>
            <div className="hm-dish__body">
              <h3 className="hm-dish__name">{item.name}</h3>
              <p className="hm-dish__desc">{item.desc}</p>
            </div>
            <span className="hm-dish__price">
              <span className="hm-dish__cur">CHF</span>
              {item.price}
            </span>
            <span className="hm-dish__sweep" aria-hidden="true" />
          </motion.li>
        ))}
      </ul>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════
// FEATURE — imagen a sangre con cita
// ═════════════════════════════════════════════════════════════════
function Feature() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const imgY = useTransform(scrollYProgress, [0, 1], ["-10%", "10%"]);

  return (
    <section className="hm-feature" ref={ref}>
      <motion.img
        src={featureImg}
        alt="Comedor del Goldenes Rössli"
        className="hm-feature__img"
        style={{ y: imgY, scale: 1.22 }}
        draggable={false}
        decoding="async"
      />
      <div className="hm-feature__overlay" />

      <figure className="hm-feature__quote">
        <blockquote>
          <RevealLines
            stagger={0.05}
            lines={[
              { text: "La belleza está" },
              { text: "en el amor", accent: "gold" },
              { text: "a cada plato." },
            ]}
          />
        </blockquote>
        <motion.figcaption {...fadeUp(0.4)}>Cocina casera, Wallace Villa Ventana</motion.figcaption>
      </figure>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════
// RESERVATION
// ═════════════════════════════════════════════════════════════════
function Reservation() {
  const status = useOpenStatus();
  const groups = groupWeek(WEEK);

  return (
    <section className="hm-res" id="reservations">
      <div className="hm-res__left">
        <motion.span className="hm-index" {...fadeUp(0)}>(05) — Reservas</motion.span>
        <h2 className="hm-res__title">
          <RevealLines
            lines={[
              { text: "Reservá" },
              { text: "Tu mesa.", accent: "gold" },
            ]}
          />
        </h2>

        <motion.div className="hm-res__contact" {...fadeUp(0.15)}>
          <a href={PHONE_HREF} className="hm-res__phone">{PHONE_DISPLAY}</a>
          <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
          <a href={DIRECTIONS_URL} target="_blank" rel="noreferrer">{ADDRESS}</a>
        </motion.div>
      </div>

      <motion.div className="hm-res__card" {...fadeUp(0.1)}>
        <div className="hm-res__card-head">
          <span className="hm-res__card-label">Horarios</span>
          <span className={`hm-status hm-status--dark ${status.open ? "is-open" : ""}`}>
            <span className="hm-status__dot" />
            {status.label}
          </span>
        </div>

        <div className="hm-sched">
          {groups.map(g => (
            <div className={`hm-sched__row ${g.closed ? "is-closed" : ""}`} key={g.days}>
              <span className="hm-sched__days">{g.days}</span>
              <span className="hm-sched__time">{g.time}</span>
            </div>
          ))}

          <ul className="hm-week" aria-label="Días de apertura">
            {WEEK.map((d, i) => {
              const isToday = i === status.todayIndex;
              return (
                <li
                  key={d.short}
                  className={`hm-week__day ${isToday ? "is-today" : ""} ${!d.hours ? "is-closed" : ""}`}
                  aria-current={isToday ? "date" : undefined}
                  title={`${d.label}: ${d.hours ? `${fmtMin(d.hours[0])} — ${fmtMin(d.hours[1])}` : "Cerrado"}`}
                >
                  {d.short}
                </li>
              );
            })}
          </ul>

          {status.open && (
            <div className="hm-sched__bar" aria-hidden="true">
              <motion.span
                className="hm-sched__bar-fill"
                initial={{ scaleX: 0 }}
                animate={{ scaleX: status.progress }}
                transition={{ duration: 1.2, ease: EASE }}
              />
            </div>
          )}

          <div className="hm-sched__meta">
            <span>Hora de Argentina (GMT-3)</span>
            {status.open && status.minutesLeft !== null && (
              <span className="hm-sched__left">Cierra en {fmtLeft(status.minutesLeft)}</span>
            )}
          </div>
        </div>

        <p className="hm-res__desc">
          Reservá tu mesa online en pocos pasos. Para celebraciones privadas,
          grupos o eventos especiales, escribinos y armamos una propuesta a medida.
        </p>

        <a href={RESERVATION_PATH} className="hm-btn">
          <span>Reservar mesa</span>
          <ArrowIcon />
        </a>
      </motion.div>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════
// LOCATION
// ═════════════════════════════════════════════════════════════════
function Location() {
  return (
    <section className="hm-loc" id="location">
      <motion.div
        className="hm-loc__map"
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 1.2 }}
      >
        <iframe src={MAP_EMBED} allowFullScreen loading="lazy" title="Ubicación de Wallace" />
      </motion.div>

      <div className="hm-loc__info">
        <motion.span className="hm-index" {...fadeUp(0)}>(06) — Cómo llegar</motion.span>
        <h2 className="hm-loc__title">
          <RevealLines lines={[{ text: "En el corazón" }, { text: "de Villa.", accent: "gold" }]} />
        </h2>

        <motion.dl className="hm-loc__list" {...fadeUp(0.15)}>
          <div><dt>Dirección</dt><dd>Wallace<br />Av cruz del sur s/n Paseo sierras al sur local 9<br />Villa Ventana, Código Postal 8163</dd></div>
          <div><dt>Teléfono</dt><dd><a href={PHONE_HREF}>{PHONE_DISPLAY}</a></dd></div>
          <div><dt>Estacionamiento</dt><dd>Gratuito frente al local</dd></div>
        </motion.dl>

        <motion.a href={DIRECTIONS_URL} target="_blank" rel="noreferrer" className="hm-link" {...fadeUp(0.25)}>
          <span>Cómo llegar</span>
          <ArrowIcon />
        </motion.a>
      </div>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════
// LIGHTBOX
// ═════════════════════════════════════════════════════════════════
const slideVariants = {
  enter : (dir: number) => ({ x: dir > 0 ? "60%" : "-60%", opacity: 0, scale: 0.94 }),
  center: { x: 0, opacity: 1, scale: 1, transition: { duration: 0.8, ease: EASE } },
  exit  : (dir: number) => ({
    x: dir > 0 ? "-40%" : "40%", opacity: 0, scale: 0.96,
    transition: { duration: 0.45, ease: [0.4, 0, 1, 1] as [number, number, number, number] },
  }),
};

function Lightbox({
  index, direction, onClose, onNavigate, onGoTo,
}: {
  index     : number;
  direction : number;
  onClose   : () => void;
  onNavigate: (dir: number) => void;
  onGoTo    : (i: number) => void;
}) {
  const item = GALLERY_ITEMS[index];

  return (
    <motion.div
      className="hm-lb"
      role="dialog"
      aria-modal="true"
      aria-label="Galería de imágenes"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4 }}
    >
      <div className="hm-lb__top">
        <div className="hm-lb__counter">
          <span className="hm-lb__counter-cur">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={index}
                initial={{ y: "100%" }}
                animate={{ y: "0%" }}
                exit={{ y: "-100%" }}
                transition={{ duration: 0.45, ease: EASE }}
              >
                {pad(index + 1)}
              </motion.span>
            </AnimatePresence>
          </span>
          <span className="hm-lb__counter-sep" />
          <span>{pad(GALLERY_ITEMS.length)}</span>
        </div>
        <span className="hm-lb__brand">Miradas — Goldenes Rössli</span>
        <button className="hm-lb__close" onClick={onClose} aria-label="Cerrar">
          <span>Cerrar</span>
          <span className="hm-lb__close-x" aria-hidden="true" />
        </button>
      </div>

      <div className="hm-lb__stage" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
        <AnimatePresence custom={direction} mode="popLayout" initial={false}>
          <motion.div
            key={index}
            className="hm-lb__slide"
            custom={direction}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.5}
            onDragEnd={(_, info) => {
              if (info.offset.x < -80) onNavigate(1);
              else if (info.offset.x > 80) onNavigate(-1);
            }}
            onClick={e => { if (e.target === e.currentTarget) onClose(); }}
          >
            <img src={item.src} alt={item.alt} className="hm-lb__img" draggable={false} />
          </motion.div>
        </AnimatePresence>

        <button className="hm-lb__nav hm-lb__nav--prev" onClick={() => onNavigate(-1)} aria-label="Imagen anterior">
          <ArrowIcon flip />
        </button>
        <button className="hm-lb__nav hm-lb__nav--next" onClick={() => onNavigate(1)} aria-label="Imagen siguiente">
          <ArrowIcon />
        </button>
      </div>

      <div className="hm-lb__bottom">
        <AnimatePresence mode="wait">
          <motion.div
            key={index}
            className="hm-lb__caption"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.4, ease: EASE }}
          >
            <span className="hm-lb__tag">{item.tag}</span>
            <h3 className="hm-lb__title">{item.title}</h3>
          </motion.div>
        </AnimatePresence>

        <div className="hm-lb__thumbs">
          {GALLERY_ITEMS.map((g, i) => (
            <button
              key={g.title}
              className={`hm-lb__thumb ${i === index ? "is-active" : ""}`}
              onClick={() => onGoTo(i)}
              aria-label={`Imagen ${i + 1}: ${g.title}`}
              aria-current={i === index}
            >
              <img src={g.src} alt="" draggable={false} />
            </button>
          ))}
        </div>

        <div className="hm-lb__progress" aria-hidden="true">
          <motion.span
            className="hm-lb__progress-fill"
            animate={{ scaleX: (index + 1) / GALLERY_ITEMS.length }}
            transition={{ duration: 0.8, ease: EASE }}
          />
        </div>
      </div>
    </motion.div>
  );
}

// ═════════════════════════════════════════════════════════════════
// ICONS
// ═════════════════════════════════════════════════════════════════
function ArrowIcon({ flip }: { flip?: boolean }) {
  return (
    <svg
      className="hm-arrow"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      aria-hidden="true"
      style={flip ? { transform: "scaleX(-1)" } : undefined}
    >
      <path d="M4 12h16M14 6l6 6-6 6" />
    </svg>
  );
}