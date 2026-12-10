import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import {
  AnimatePresence, animate, motion, useInView, useScroll, useTransform,
} from "framer-motion";
import "./companyInfo.css";
import { UseTheme } from "../contexts/ThemeContext";

// ── ASSET IMPORTS ────────────────────────────────────────────────
import gallery01 from "/company/food1.jpg";
import gallery02 from "/company/food2.jpg";
import gallery03 from "/company/food3.jpg";
import gallery04 from "/company/food4.jpg";
import gallery05 from "/company/food5.jpg";
import gallery06 from "/company/food6.jpg";
import gallery07 from "/company/food7.jpg";
import gallery08 from "/company/food8.jpg";
import chefImg   from "/company/chef.jpg";

// ═════════════════════════════════════════════════════════════════
// CONFIG
// ═════════════════════════════════════════════════════════════════
const PHONE_DISPLAY    = "0291 474-5321";
const PHONE_HREF       = "tel:+542914745321";
const WP_HREF          = "https://wa.me/5492914745321"; // ← mismo número que en Reservas
const RESERVATION_PATH = "/reservations";

// ═════════════════════════════════════════════════════════════════
// TYPES
// ═════════════════════════════════════════════════════════════════
interface GalleryPhoto {
  src  : string;
  title: string;
  desc : string;
}

interface Line { text: string; accent?: boolean }

// ═════════════════════════════════════════════════════════════════
// DATA
// ═════════════════════════════════════════════════════════════════
// ← reemplazá las fotos de /assets por las reales de Wallace (mismo orden)
const GALLERY_PHOTOS: GalleryPhoto[] = [
  { src: gallery01, title: "Wallace por fuera",       desc: "En el Paseo Sierras al Sur, en el corazón de Villa Ventana." },
  { src: gallery02, title: "El salón",                desc: "Ambientación cálida, objetos con historia y buena música de fondo." },
  { src: gallery03, title: "La cocina",               desc: "Todo se prepara en el momento, con dedicación y simpleza." },
  { src: gallery04, title: "Sorrentinos de jabalí",   desc: "Pasta casera al Malbec: uno de los platos más elegidos de la casa." },
  { src: gallery05, title: "Cerveza artesanal",       desc: "Bien fría y tirada, para acompañar cada plato y cada encuentro." },
  { src: gallery06, title: "Eventos privados",        desc: "Cumpleaños, aniversarios y reuniones especiales con atención a medida." },
  { src: gallery07, title: "Cena Show",               desc: "Los sábados: covers en vivo, bandas locales, karaoke y baile." },
  { src: gallery08, title: "Postres caseros",         desc: "Flan mixto, crumble de manzana y waffles recién hechos para la sobremesa." },
];

const MARQUEE_ITEMS = [
  "Cocina casera",
  "Cerveza artesanal",
  "Buena música",
  "Desde 2017",
  "Cena Show",
  "Villa Ventana",
];

const FACTS = [
  { value: 2017, suffix: "",  label: "Año de apertura",    note: "Villa Ventana"             },
  { value: 7,    suffix: "",  label: "Días a la semana",   note: "De 12:00 a 23:30"          },
  { value: 100,  suffix: "%", label: "Cocina casera",      note: "Todo hecho en el momento"  },
  { value: 1,    suffix: "",  label: "Noche de show",      note: "Todos los sábados"         },
];

const CREDENTIALS = [
  { place: "Cocina casera",     loc: "Platos preparados en el momento"  },
  { place: "Cerveza artesanal", loc: "Bien fría y tirada"               },
  { place: "Buena música",      loc: "Parte de nuestra identidad"       },
  { place: "Atención cálida",   loc: "Como en casa"                     },
];

// ═════════════════════════════════════════════════════════════════
// MOTION
// ═════════════════════════════════════════════════════════════════
const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

const fadeUp = (delay = 0) => ({
  initial    : { opacity: 0, y: 28, filter: "blur(6px)" },
  whileInView: { opacity: 1, y: 0, filter: "blur(0px)" },
  viewport   : { once: true, amount: 0.25 },
  transition : { duration: 1.1, ease: EASE, delay },
});

const slideVariants = {
  enter : (dir: number) => ({ x: dir > 0 ? "60%" : "-60%", opacity: 0, scale: 0.94 }),
  center: { x: 0, opacity: 1, scale: 1, transition: { duration: 0.8, ease: EASE } },
  exit  : (dir: number) => ({
    x: dir > 0 ? "-40%" : "40%", opacity: 0, scale: 0.96,
    transition: { duration: 0.45, ease: [0.4, 0, 1, 1] as [number, number, number, number] },
  }),
};

const pad = (n: number) => String(n).padStart(2, "0");

// ═════════════════════════════════════════════════════════════════
// PAGE
// ═════════════════════════════════════════════════════════════════
export default function CompanyInfo() {
  const { theme } = UseTheme();
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [direction,     setDirection]     = useState(1);

  const openLightbox  = useCallback((i: number) => { setDirection(1); setLightboxIndex(i); }, []);
  const closeLightbox = useCallback(() => setLightboxIndex(null), []);

  const navigate = useCallback((dir: number) => {
    setDirection(dir);
    setLightboxIndex(prev => {
      if (prev === null) return null;
      const total = GALLERY_PHOTOS.length;
      return (prev + dir + total) % total;
    });
  }, []);

  const goTo = useCallback((i: number) => {
    setLightboxIndex(prev => {
      if (prev === null || prev === i) return prev;
      setDirection(i > prev ? 1 : -1);
      return i;
    });
  }, []);

  // teclado
  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") navigate(1);
      if (e.key === "ArrowLeft")  navigate(-1);
      if (e.key === "Escape")     closeLightbox();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxIndex, navigate, closeLightbox]);

  // bloquear scroll del body
  useEffect(() => {
    document.body.style.overflow = lightboxIndex !== null ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [lightboxIndex]);

  return (
    <main className={`ci-root ${theme}`}>
      <div className="ci-grain" aria-hidden="true" />

      <Hero onOpen={openLightbox} />
      <Manifesto />
      <Marquee />

      {/* ── CAPÍTULO I · LA CASA ── */}
      <section className="ci-chapter ci-ch1">
        <ChapterMeta num="I" label="La casa" />
        <div className="ci-chapter__body">
          <h2 className="ci-chapter__title">
            <RevealLines lines={[{ text: "Un punto" }, { text: "de encuentro.", accent: true }]} />
          </h2>
          <motion.p className="ci-chapter__text" {...fadeUp(0.15)}>
            En el corazón de Villa Ventana, Wallace es un lugar donde la comida casera,
            la cerveza artesanal y la buena música se encuentran. Cada rincón fue pensado
            para acompañar el momento: la ambientación, los objetos con historia y la
            música forman parte esencial de nuestra identidad.
          </motion.p>
          <motion.p className="ci-chapter__text" {...fadeUp(0.25)}>
            Un almuerzo después de recorrer la sierra o una cena larga con amigos:
            queremos que te sientas como en casa desde el primer momento.
          </motion.p>
        </div>
        <Figure index={1} onOpen={openLightbox} ratio={1.25} className="ci-ch1__fig" />
      </section>

      {/* ── CAPÍTULO II · LA COCINA ── */}
      <section className="ci-chapter ci-ch2">
        <ChapterMeta num="II" label="La cocina" />
        <Figure index={2} onOpen={openLightbox} ratio={0.6875} className="ci-ch2__figA" />
        <div className="ci-chapter__body ci-ch2__body">
          <h2 className="ci-chapter__title ci-chapter__title--sm">
            <RevealLines lines={[{ text: "Casero," }, { text: "en el momento.", accent: true }]} />
          </h2>
          <motion.p className="ci-chapter__text" {...fadeUp(0.15)}>
            Creemos que la base de una buena cocina está en el amor y la dedicación que le
            damos a cada plato. Por eso todo es 100% casero y se prepara en el momento,
            con ingredientes frescos y simpleza.
          </motion.p>
        </div>
        <div className="ci-ch2__side">
          <Figure index={3} onOpen={openLightbox} ratio={1.3333} speed={0.08} />
          <motion.p className="ci-chapter__text ci-chapter__text--note" {...fadeUp(0.2)}>
            Pastas caseras, pizzas, sándwiches serranos y hamburguesas con blend de carnes
            y pan elaborado por nosotros. Y opciones vegetarianas y sin TACC, para que
            todos puedan disfrutar de la mesa.
          </motion.p>
        </div>
      </section>

      {/* ── CAPÍTULO III · LA BARRA ── */}
      <section className="ci-chapter ci-ch3">
        <ChapterMeta num="III" label="La barra" />
        <div className="ci-chapter__body ci-ch3__body">
          <motion.span
            className="ci-ch3__big"
            initial={{ opacity: 0, x: -40 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 1.4, ease: EASE }}
            aria-hidden="true"
          >
            ¡Salud!
          </motion.span>
          <h2 className="ci-chapter__title ci-chapter__title--sm">
            <RevealLines lines={[{ text: "Bien fría" }, { text: "y tirada.", accent: true }]} />
          </h2>
          <motion.p className="ci-chapter__text" {...fadeUp(0.15)}>
            Nuestra cerveza artesanal es protagonista: bien fría, tirada y pensada para
            acompañar cada plato y cada encuentro.
          </motion.p>
          <motion.p className="ci-chapter__text" {...fadeUp(0.25)}>
            Si la idea es brindar, también hay tragos clásicos, aperitivos y vinos. Y para
            la sobremesa, una cafetería completa.
          </motion.p>
        </div>
        <Figure index={4} onOpen={openLightbox} ratio={1.3333} className="ci-ch3__fig" />
      </section>

      {/* ── FACTS ── */}
      <Facts />

      {/* ── CAPÍTULO IV · LAS NOCHES ── */}
      <section className="ci-chapter ci-ch4">
        <ChapterMeta num="IV" label="Las noches" />
        <h2 className="ci-chapter__title ci-ch4__title">
          <RevealLines lines={[{ text: "Para festejar" }, { text: "con los tuyos.", accent: true }]} />
        </h2>
        <motion.p className="ci-chapter__text ci-ch4__text" {...fadeUp(0.15)}>
          Los sábados, la noche se convierte en Cena Show: covers en vivo, bandas locales
          de Villa Ventana, karaoke y baile. Y si tenés algo para celebrar, organizamos tu
          evento privado con un espacio cálido y atención personalizada.
        </motion.p>
        <Figure index={5} onOpen={openLightbox} ratio={1.25} className="ci-ch4__figA" speed={0.1} />
        <Figure index={6} onOpen={openLightbox} ratio={0.6667} className="ci-ch4__figB" />
      </section>

      {/* ── CAPÍTULO V · LA SOBREMESA ── */}
      <section className="ci-chapter ci-ch5">
        <ChapterMeta num="V" label="La sobremesa" />
        <blockquote className="ci-ch5__quote">
          <RevealLines
            stagger={0.05}
            lines={[
              { text: "Una buena noche" },
              { text: "no termina", accent: true },
              { text: "con el postre." },
            ]}
          />
        </blockquote>
        <Figure index={7} onOpen={openLightbox} ratio={0.4286} className="ci-ch5__fig" />
        <motion.p className="ci-chapter__text ci-ch5__text" {...fadeUp(0.1)}>
          Postres artesanales, waffles recién hechos y un buen café para estirar la
          charla. Porque en Wallace, la sobremesa también es parte de la experiencia.
        </motion.p>
      </section>

      <Chef />
      <Closing />

      {/* ── LIGHTBOX ── */}
      <AnimatePresence>
        {lightboxIndex !== null && (
          <Lightbox
            photos={GALLERY_PHOTOS}
            index={lightboxIndex}
            direction={direction}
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
// TEXT REVEAL
// ═════════════════════════════════════════════════════════════════
function RevealLines({
  lines, delay = 0, stagger = 0.06, immediate = false,
}: {
  lines     : Line[];
  delay?    : number;
  stagger?  : number;
  immediate?: boolean;
}) {
  let counter = 0;
  return (
    <>
      {lines.map((line, li) => (
        <span className="ci-line" key={li}>
          {line.text.split(" ").map((word, wi, arr) => {
            const i = counter++;
            return (
              <Fragment key={wi}>
                <span className="ci-mask">
                  <motion.span
                    className={line.accent ? "ci-word ci-word--em" : "ci-word"}
                    style={line.accent ? { fontStyle: "normal" } : undefined}
                    initial={{ y: "115%", rotate: 4 }}
                    animate={immediate ? { y: "0%", rotate: 0 } : undefined}
                    whileInView={immediate ? undefined : { y: "0%", rotate: 0 }}
                    viewport={{ once: true, amount: 0.8 }}
                    transition={{ duration: 1.2, ease: EASE, delay: delay + i * stagger }}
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
    </>
  );
}

// ═════════════════════════════════════════════════════════════════
// MEDIA — revelado con clip-path + parallax interno
// ═════════════════════════════════════════════════════════════════
function ParallaxImage({
  photo, index, onOpen, ratio, speed = 0.12, className, eager,
}: {
  photo     : GalleryPhoto;
  index     : number;
  onOpen    : (i: number) => void;
  /** alto / ancho — ej. 1.25 = 4:5 vertical, 0.66 = 3:2 horizontal */
  ratio?    : number;
  speed?    : number;
  className?: string;
  eager?    : boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [`-${speed * 100}%`, `${speed * 100}%`]);

  return (
    <div
      ref={ref}
      className={`ci-media ${className ?? ""}`}
      style={ratio ? { paddingTop: `${ratio * 100}%` } : undefined}
    >
      <motion.img
        src={photo.src}
        alt={photo.title}
        className="ci-media__img"
        style={{ y, scale: 1 + speed * 2.2 }}
        draggable={false}
        decoding="async"
      />

      {/* cortina que se retira — no recorta la imagen, así siempre carga */}
      <motion.span
        className="ci-media__curtain"
        aria-hidden="true"
        initial={{ scaleY: 1 }}
        animate={eager ? { scaleY: 0 } : undefined}
        whileInView={eager ? undefined : { scaleY: 0 }}
        viewport={{ once: true, amount: 0.15 }}
        transition={{ duration: 1.4, ease: EASE, delay: eager ? 0.5 : 0 }}
      />

      <button
        type="button"
        className="ci-media__btn"
        onClick={() => onOpen(index)}
        aria-label={`Ampliar ${photo.title}`}
      >
        <span className="ci-media__badge" aria-hidden="true">Ver</span>
      </button>
    </div>
  );
}

function Figure({
  index, onOpen, ratio, speed, className,
}: {
  index     : number;
  onOpen    : (i: number) => void;
  ratio?    : number;
  speed?    : number;
  className?: string;
}) {
  const photo = GALLERY_PHOTOS[index];
  return (
    <figure className={`ci-figure ${className ?? ""}`}>
      <ParallaxImage photo={photo} index={index} onOpen={onOpen} ratio={ratio} speed={speed} />
      <motion.figcaption className="ci-figure__cap" {...fadeUp(0.3)}>
        <span className="ci-figure__num">{pad(index + 1)} / {pad(GALLERY_PHOTOS.length)}</span>
        <span className="ci-figure__title">{photo.title}</span>
      </motion.figcaption>
    </figure>
  );
}

function ChapterMeta({ num, label }: { num: string; label: string }) {
  return (
    <motion.div
      className="ci-chapter__meta"
      initial={{ opacity: 0 }}
      whileInView={{ opacity: 1 }}
      viewport={{ once: true, amount: 0.5 }}
      transition={{ duration: 1 }}
    >
      <span className="ci-chapter__num">Capítulo {num}</span>
      <motion.span
        className="ci-chapter__rule"
        initial={{ scaleX: 0 }}
        whileInView={{ scaleX: 1 }}
        viewport={{ once: true, amount: 0.5 }}
        transition={{ duration: 1.4, ease: EASE, delay: 0.1 }}
      />
      <span className="ci-chapter__label">{label}</span>
    </motion.div>
  );
}

// ═════════════════════════════════════════════════════════════════
// HERO
// ═════════════════════════════════════════════════════════════════
function Hero({ onOpen }: { onOpen: (i: number) => void }) {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const titleY = useTransform(scrollYProgress, [0, 1], ["0%", "40%"]);
  const fade   = useTransform(scrollYProgress, [0, 0.7], [1, 0]);

  return (
    <section className="ci-hero" ref={ref}>
      <motion.div
        className="ci-hero__top"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1.4, delay: 0.2 }}
      >
        <span>Wallace Restaurante</span>
        <span className="ci-hero__coords">38.08° S — 61.93° O</span>
        <span>Villa Ventana</span>
      </motion.div>

      <div className="ci-hero__grid">
        <motion.div className="ci-hero__text" style={{ y: titleY, opacity: fade }}>
          <motion.span
            className="ci-index"
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 1, ease: EASE, delay: 0.2 }}
          >
            (01) — Nosotros
          </motion.span>
          <h1 className="ci-hero__title">
            <RevealLines
              immediate
              delay={0.3}
              stagger={0.12}
              lines={[{ text: "Nuestra" }, { text: "historia", accent: true }]}
            />
          </h1>
          <motion.p
            className="ci-hero__lead"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1.1, ease: EASE, delay: 1 }}
          >
            Un emprendimiento familiar en el corazón de Villa Ventana: cocina casera,
            cerveza artesanal, buena música y un equipo que te recibe como en casa.
          </motion.p>
        </motion.div>

        <figure className="ci-hero__media">
          <ParallaxImage photo={GALLERY_PHOTOS[0]} index={0} onOpen={onOpen} speed={0.1} eager />
          <motion.figcaption
            className="ci-figure__cap"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1, delay: 1.4 }}
          >
            <span className="ci-figure__num">01 / {pad(GALLERY_PHOTOS.length)}</span>
            <span className="ci-figure__title">{GALLERY_PHOTOS[0].title}</span>
          </motion.figcaption>
        </figure>
      </div>

      <motion.div
        className="ci-hero__scroll"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.6, duration: 1 }}
        aria-hidden="true"
      >
        <span>Deslizá</span>
        <span className="ci-hero__scroll-line" />
      </motion.div>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════
// MANIFESTO
// ═════════════════════════════════════════════════════════════════
function Manifesto() {
  return (
    <section className="ci-manifesto">
      <motion.span className="ci-index ci-manifesto__index" {...fadeUp(0)}>
        (02) — Bienvenidos
      </motion.span>

      <h2 className="ci-manifesto__title">
        <RevealLines
          lines={[
            { text: "Más que" },
            { text: "un restaurante,", accent: true },
            { text: "una familia." },
          ]}
        />
      </h2>

      <div className="ci-manifesto__cols">
        <motion.p className="ci-manifesto__text ci-manifesto__text--lead" {...fadeUp(0.1)}>
          Wallace abrió sus puertas en 2017, fruto del esfuerzo compartido entre familia
          y amigos. Con los años el equipo creció y, aunque no todos llevamos el mismo
          apellido, el trabajo diario nos unió como si lo fuéramos: compartimos una misma
          forma de hacer las cosas y un mismo horizonte.
        </motion.p>
        <motion.p className="ci-manifesto__text" {...fadeUp(0.2)}>
          Nuestra visión es clara: ofrecer calidad en un ambiente cálido y relajado,
          donde cada detalle cuenta. Desde los ingredientes que elegimos hasta la forma
          en que te recibimos, buscamos que cada visita a Wallace sea algo para recordar.
        </motion.p>

        <motion.div className="ci-manifesto__contacts" {...fadeUp(0.3)}>
          <a href={PHONE_HREF} className="ci-contact">
            <span className="ci-contact__label">Reservas</span>
            <span className="ci-contact__value ci-link">{PHONE_DISPLAY}</span>
          </a>
          <a href={WP_HREF} target="_blank" rel="noopener noreferrer" className="ci-contact">
            <span className="ci-contact__label">WhatsApp</span>
            <span className="ci-contact__value ci-link">Escribinos</span>
          </a>
        </motion.div>
      </div>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════
// MARQUEE
// ═════════════════════════════════════════════════════════════════
function Marquee() {
  const items = [...MARQUEE_ITEMS, ...MARQUEE_ITEMS];
  return (
    <div className="ci-marquee" aria-hidden="true">
      <div className="ci-marquee__track">
        {items.map((t, i) => (
          <span className="ci-marquee__item" key={i}>{t}</span>
        ))}
      </div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════
// FACTS — contador animado
// ═════════════════════════════════════════════════════════════════
function CountUp({ to, suffix = "" }: { to: number; suffix?: string }) {
  const ref    = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const [val, setVal] = useState(0);

  useEffect(() => {
    if (!inView) return;
    const controls = animate(0, to, {
      duration: 2.2,
      ease    : EASE,
      onUpdate: v => setVal(Math.round(v)),
    });
    return () => controls.stop();
  }, [inView, to]);

  return <span ref={ref}>{val}{suffix}</span>;
}

function Facts() {
  return (
    <section className="ci-facts">
      {FACTS.map((f, i) => (
        <motion.div className="ci-fact" key={f.label} {...fadeUp(i * 0.1)}>
          <span className="ci-fact__value"><CountUp to={f.value} suffix={f.suffix} /></span>
          <span className="ci-fact__label">{f.label}</span>
          <span className="ci-fact__note">{f.note}</span>
        </motion.div>
      ))}
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════
// CHEF
// ═════════════════════════════════════════════════════════════════
function Chef() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const imgY = useTransform(scrollYProgress, [0, 1], ["-8%", "8%"]);

  return (
    <section className="ci-chef">
      <div className="ci-chef__media-col">
        <div ref={ref} className="ci-chef__media">
          <motion.img
            src={chefImg}
            alt="Equipo de Wallace"
            className="ci-chef__img"
            style={{ y: imgY, scale: 1.18 }}
            draggable={false}
            decoding="async"
          />
          <div className="ci-chef__img-caption">
            <span>Equipo Wallace</span>
            <span>Desde 2017</span>
          </div>
          <motion.span
            className="ci-media__curtain ci-media__curtain--x"
            aria-hidden="true"
            initial={{ scaleX: 1 }}
            whileInView={{ scaleX: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 1.6, ease: EASE }}
          />
        </div>
      </div>

      <div className="ci-chef__content">
        <motion.span className="ci-index" {...fadeUp(0)}>(03) — El equipo</motion.span>

        <h2 className="ci-chef__title">
          <RevealLines lines={[{ text: "Familia" }, { text: "y amigos", accent: true }]} />
        </h2>

        <motion.p className="ci-chef__text" {...fadeUp(0.1)}>
          Wallace nació con mucho esfuerzo y trabajo en equipo entre
          <strong> familia y amigos</strong>. Hoy somos un grupo que comparte el mismo
          horizonte: recibir a quienes nos eligen y devolver esa confianza con
          <strong> calidez, servicio atento y una propuesta honesta</strong>.
        </motion.p>

        <blockquote className="ci-chef__quote">
          <span className="ci-chef__quote-mark" aria-hidden="true">“</span>
          <RevealLines
            stagger={0.04}
            lines={[
              { text: "La base de una buena cocina está en el amor y la dedicación" },
              { text: "que le damos a cada uno de nuestros platos.", accent: true },
            ]}
          />
        </blockquote>

        <motion.span className="ci-chef__list-label" {...fadeUp(0)}>Lo que nos define</motion.span>
        <ol className="ci-chef__list">
          {CREDENTIALS.map((c, i) => (
            <motion.li className="ci-chef__item" key={c.place} {...fadeUp(i * 0.08)}>
              <span className="ci-chef__item-num">{pad(i + 1)}</span>
              <span className="ci-chef__item-place">{c.place}</span>
              <span className="ci-chef__item-loc">{c.loc}</span>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════
// CLOSING
// ═════════════════════════════════════════════════════════════════
function Closing() {
  return (
    <section className="ci-closing">
      <motion.span className="ci-index" {...fadeUp(0)}>(04) — Visitanos</motion.span>
      <h2 className="ci-closing__title">
        <RevealLines
          lines={[
            { text: "Te esperamos" },
            { text: "en Wallace.", accent: true },
          ]}
        />
      </h2>
      <motion.p className="ci-closing__text" {...fadeUp(0.15)}>
        Todos los días de 12:00 a 23:30, y los sábados, Cena Show. Reservá tu mesa
        por WhatsApp o llamanos: te esperamos para que vivas la experiencia Wallace.
      </motion.p>
      <motion.div className="ci-closing__actions" {...fadeUp(0.25)}>
        <a href={RESERVATION_PATH} className="ci-btn ci-btn--gold">
          <span>Reservar mesa</span>
          <ArrowIcon />
        </a>
        <a href={PHONE_HREF} className="ci-btn ci-btn--ghost">
          <span>{PHONE_DISPLAY}</span>
          <ArrowIcon />
        </a>
      </motion.div>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════
// LIGHTBOX
// ═════════════════════════════════════════════════════════════════
function Lightbox({
  photos, index, direction, onClose, onNavigate, onGoTo,
}: {
  photos    : GalleryPhoto[];
  index     : number;
  direction : number;
  onClose   : () => void;
  onNavigate: (dir: number) => void;
  onGoTo    : (i: number) => void;
}) {
  const photo = photos[index];

  return (
    <motion.div
      className="ci-lb"
      role="dialog"
      aria-modal="true"
      aria-label="Galería de imágenes"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4 }}
    >
      {/* top bar */}
      <motion.div
        className="ci-lb__top"
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.7, ease: EASE, delay: 0.1 }}
      >
        <div className="ci-lb__counter">
          <span className="ci-lb__counter-current">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={index}
                initial={{ y: "100%" }}
                animate={{ y: "0%" }}
                exit={{ y: "-100%" }}
                transition={{ duration: 0.5, ease: EASE }}
              >
                {pad(index + 1)}
              </motion.span>
            </AnimatePresence>
          </span>
          <span className="ci-lb__counter-sep" />
          <span>{pad(photos.length)}</span>
        </div>
        <span className="ci-lb__brand">Miradas — Wallace</span>
        <button className="ci-lb__close" onClick={onClose} aria-label="Cerrar">
          <span>Cerrar</span>
          <span className="ci-lb__close-x" aria-hidden="true" />
        </button>
      </motion.div>

      {/* stage */}
      <div
        className="ci-lb__stage"
        onClick={e => { if (e.target === e.currentTarget) onClose(); }}
      >
        <AnimatePresence custom={direction} mode="popLayout" initial={false}>
          <motion.div
            key={index}
            className="ci-lb__slide"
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
            <img src={photo.src} alt={photo.title} className="ci-lb__img" draggable={false} />
          </motion.div>
        </AnimatePresence>

        <button className="ci-lb__nav ci-lb__nav--prev" onClick={() => onNavigate(-1)} aria-label="Imagen anterior">
          <ArrowIcon flip />
        </button>
        <button className="ci-lb__nav ci-lb__nav--next" onClick={() => onNavigate(1)} aria-label="Imagen siguiente">
          <ArrowIcon />
        </button>
      </div>

      {/* bottom */}
      <motion.div
        className="ci-lb__bottom"
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.7, ease: EASE, delay: 0.15 }}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={index}
            className="ci-lb__caption"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.4, ease: EASE }}
          >
            <h3 className="ci-lb__title">{photo.title}</h3>
            <p className="ci-lb__desc">{photo.desc}</p>
          </motion.div>
        </AnimatePresence>

        <div className="ci-lb__thumbs">
          {photos.map((p, i) => (
            <button
              key={i}
              className={`ci-lb__thumb ${i === index ? "is-active" : ""}`}
              onClick={() => onGoTo(i)}
              aria-label={`Imagen ${i + 1}: ${p.title}`}
              aria-current={i === index}
            >
              <img src={p.src} alt="" draggable={false} />
            </button>
          ))}
        </div>

        <div className="ci-lb__progress" aria-hidden="true">
          <motion.span
            className="ci-lb__progress-fill"
            animate={{ scaleX: (index + 1) / photos.length }}
            transition={{ duration: 0.8, ease: EASE }}
          />
        </div>
      </motion.div>
    </motion.div>
  );
}

// ═════════════════════════════════════════════════════════════════
// ICONS
// ═════════════════════════════════════════════════════════════════
function ArrowIcon({ flip }: { flip?: boolean }) {
  return (
    <svg
      className="ci-arrow"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      aria-hidden="true"
      style={flip ? { transform: "scaleX(-1)" } : undefined}
    >
      <path d="M4 12h16M14 6l6 6-6 6" />
    </svg>
  );
}