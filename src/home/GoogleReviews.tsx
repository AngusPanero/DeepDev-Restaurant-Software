import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { animate, motion, useInView, useMotionValue, useReducedMotion } from "framer-motion";
import "./googleReviews.css";

// ═════════════════════════════════════════════════════════════════
// CONFIG
// ═════════════════════════════════════════════════════════════════
const GAP         = 24;
const AUTOPLAY_MS = 6500;
const CLAMP_CHARS = 240;
const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

// ═════════════════════════════════════════════════════════════════
// TYPES
// ═════════════════════════════════════════════════════════════════
export interface GoogleReview {
  author      : string;
  authorUrl?  : string;
  photo?      : string;
  rating      : number;
  text        : string;
  relativeTime: string;
  publishTime?: string;
}

export interface GoogleReviewsPayload {
  name          : string;
  rating        : number;
  total         : number;
  mapsUrl       : string;
  writeReviewUrl: string;
  reviews       : GoogleReview[];
}

// ═════════════════════════════════════════════════════════════════
// DATOS — copiados a mano de Google Maps
// Para actualizar: abrí la ficha de Wallace en Maps → Reseñas,
// copiá nombre, estrellas, fecha y texto de las que quieras mostrar.
// ═════════════════════════════════════════════════════════════════
const MAPS_URL = "https://www.google.com/maps/place/Wallace+Restaurante/@-38.0778808,-61.9313656,17z/data=!4m6!3m5!1s0x95ecf2d6362beded:0x5f08d87f620f8900!8m2!3d-38.0778808!4d-61.9287907!16s%2Fg%2F11dz5qj_lh";

const DATA: GoogleReviewsPayload = {
  name          : "Wallace Restaurante",
  rating        : 4.6,   // ← poné la nota que muestra Google
  total         : 1000,  // ← poné la cantidad de opiniones
  mapsUrl       : MAPS_URL,
  writeReviewUrl: MAPS_URL,
  reviews: [
    // Copiadas de la ficha de Google Maps (texto completo, sin editar).
    // ⚠ Las estrellas no venían en lo copiado: verificá cada una en Maps y ajustá `rating`.
    {
      author: "Agustín Gaito", rating: 5, relativeTime: "hace 7 meses",
      text: "La atención es muy buena, uno se siente como es su propia casa, los platos excelentes, probamos los churros de papa (lo mejor que comí por lejos) y sorrentinos de jabalí al malbec espectacular, super recomendable si estas por zona vayan sin dudar, precios accesibles.",
    },
    {
      author: "Eugenia Giovine", rating: 5, relativeTime: "hace 7 meses",
      text: "Pedimos los churros salados como entrada y la bondiola como principal,todo riquísimo, abundante y bien presentado,el ambiente super cálido, con buena música y la atención excelente. Ademas de buenos precios. Super recomendable",
    },
    {
      author: "Eliana Prost", rating: 5, relativeTime: "hace 2 meses",
      text: "Excelente atención! Cada vez que visitamos Sierra de la Ventana, vamos a almorzar a Wallace! Nos encanta el lugar! Ambientación, comida, atención. Todo de excelencia!!!! Súper recomendable!!! Familia Aranda!!!",
    },
    {
      author: "Mica Benitez", rating: 5, relativeTime: "hace 3 años",
      text: "Tengo 31 años y hasta el día de hoy es el lugar más lindo y con comida más rica al que fui. Pedimos sorrentinos de jabalí (que son un viaje de ida) y una hamburguesa casera con churros salados de guarnición... Un espectáculo todo. La ambientación es tremenda. Los precios acordes. Nos encantó",
    },
    {
      author: "sol alvarez carusso", rating: 5, relativeTime: "hace 9 meses",
      text: "nos recibieron muy bien, éramos 11 personas y fuimos muy bien atendidos. comimos muy rico, los platos muy llenadores. todo el lugar estaba limpio y en buenas condiciones, linda decoración, música en volúmen muy ameno y los baños muy limpios también. gracias por la buena atención!!!",
    },
    {
      author: "ayelen mondillo", rating: 5, relativeTime: "hace un año",
      text: "Amamossss wallace ! Es visita obligada cada vez que venimos a Villa ! La comida excelente , la atención lo mismo ! Las pastas sin tacc TREMENDAS !!!!",
    },
    {
      author: "leo be", rating: 5, relativeTime: "hace 3 años",
      text: "Cinco estrellas es inmejorable, y siempre se puede mejorar. Muy bien ambientado, música suave y de nuestro agrado. Atención muy cordial. Buena pizza y cerveza. El flan mixto se llevó los laureles. Muy bueno.",
    },
    {
      author: "Delfina L. Hanak", rating: 5, relativeTime: "hace 3 meses",
      text: "Julio 2026. Llegamos a eso de las 17hs, tomamos un exquisito Gin Tonic y comimos papas y bastones de mozzarella. La atención excelente y la comida muy bien.",
    },
  ],
};

// ═════════════════════════════════════════════════════════════════
// HELPERS
// ═════════════════════════════════════════════════════════════════
const pad = (n: number) => String(n).padStart(2, "0");

const fadeUp = (delay = 0) => ({
  initial    : { opacity: 0, y: 28 },
  whileInView: { opacity: 1, y: 0 },
  viewport   : { once: true, amount: 0.25 },
  transition : { duration: 1, ease: EASE, delay },
});

// ═════════════════════════════════════════════════════════════════
// SECTION
// ═════════════════════════════════════════════════════════════════
export default function GoogleReviews({
  index = "(04)",
  minRating = 4,
}: {
  /** Número de sección que se muestra en el índice */
  index?    : string;
  /** Filtra reseñas por debajo de este puntaje (0 = mostrar todas) */
  minRating?: number;
}) {
  const data = DATA;

  const reviews = useMemo(
    () => data.reviews.filter(r => r.rating >= minRating),
    [data, minRating],
  );

  return (
    <section className="hm-rev" id="reviews" aria-labelledby="hm-rev-title">
      <header className="hm-rev__head">
        <div className="hm-rev__intro">
          <motion.span className="hm-index" {...fadeUp(0)}>{index} — Lo que dicen de nosotros</motion.span>
          <motion.h2 id="hm-rev-title" className="hm-rev__title" {...fadeUp(0.05)}>
            Reseñas
            <span className="hm-rev__title-accent">en Google.</span>
          </motion.h2>
        </div>

        {(
          <motion.div className="hm-rev__score" {...fadeUp(0.1)}>
            <span className="hm-rev__score-num">{data.rating.toFixed(1).replace(".", ",")}</span>
            <div className="hm-rev__score-meta">
              <Stars value={data.rating} size={18} />
              <span>{data.total.toLocaleString("es-AR")} opiniones en Google</span>
            </div>
            <div className="hm-rev__actions">
              <a href={data.mapsUrl} target="_blank" rel="noreferrer" className="hm-link">
                <span>Ver todas</span>
                <ArrowIcon />
              </a>
              <a href={data.writeReviewUrl} target="_blank" rel="noreferrer" className="hm-link hm-link--muted">
                <span>Dejar una reseña</span>
                <ArrowIcon />
              </a>
            </div>
          </motion.div>
        )}
      </header>

      {reviews.length > 0 && <Carousel reviews={reviews} />}
      {reviews.length === 0 && (
        <p className="hm-rev__empty">Todavía no hay reseñas para mostrar.</p>
      )}

      <p className="hm-rev__attr">Reseñas publicadas por usuarios en Google Maps.</p>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════
// CAROUSEL
// ═════════════════════════════════════════════════════════════════
function Carousel({ reviews }: { reviews: GoogleReview[] }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const inView      = useInView(viewportRef, { amount: 0.3 });
  const reduce      = useReducedMotion();
  const x           = useMotionValue(0);

  const [vw,       setVw]       = useState(0);
  const [index,    setIndex]    = useState(0);
  const [paused,   setPaused]   = useState(false);
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set());

  useLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const measure = () => setVw(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const perView  = vw >= 1100 ? 3 : vw >= 680 ? 2 : 1;
  const cardW    = vw ? (vw - GAP * (perView - 1)) / perView : 0;
  const step     = cardW + GAP;
  const maxIndex = Math.max(0, reviews.length - perView);
  const current  = Math.min(index, maxIndex);

  const snap = useCallback((i: number) => {
    const target = Math.max(0, Math.min(maxIndex, i));
    setIndex(target);
    animate(x, -target * step, { duration: reduce ? 0 : 0.9, ease: EASE });
  }, [maxIndex, step, x, reduce]);

  const next = () => snap(current >= maxIndex ? 0 : current + 1);
  const prev = () => snap(current <= 0 ? maxIndex : current - 1);

  // reacomodar al cambiar el tamaño
  useEffect(() => {
    x.set(-Math.min(index, maxIndex) * step);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, maxIndex]);

  // autoplay (se pausa en hover, foco, drag, fuera de viewport o con reduced-motion)
  useEffect(() => {
    if (reduce || paused || !inView || maxIndex === 0) return;
    const id = window.setTimeout(() => snap(current >= maxIndex ? 0 : current + 1), AUTOPLAY_MS);
    return () => window.clearTimeout(id);
  }, [current, paused, inView, maxIndex, reduce, snap]);

  const toggle = (i: number) =>
    setExpanded(prevSet => {
      const s = new Set(prevSet);
      if (s.has(i)) s.delete(i); else s.add(i);
      return s;
    });

  return (
    <div
      className="hm-rev__carousel"
      role="region"
      aria-roledescription="carrusel"
      aria-label="Reseñas de clientes"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div
        ref={viewportRef}
        className="hm-rev__viewport"
        tabIndex={0}
        onKeyDown={e => {
          if (e.key === "ArrowRight") { e.preventDefault(); next(); }
          if (e.key === "ArrowLeft")  { e.preventDefault(); prev(); }
        }}
      >
        <motion.div
          className="hm-rev__track"
          style={{ x, gap: GAP, visibility: vw ? "visible" : "hidden" }}
          drag={maxIndex > 0 ? "x" : false}
          dragConstraints={{ left: -maxIndex * step, right: 0 }}
          dragElastic={0.12}
          dragMomentum={false}
          onDragStart={() => setPaused(true)}
          onDragEnd={(_, info) => {
            setPaused(false);
            const projected = x.get() + info.velocity.x * 0.2;
            snap(Math.round(-projected / step));
          }}
        >
          {reviews.map((r, i) => {
            const isLong = r.text.length > CLAMP_CHARS;
            const open   = expanded.has(i);
            const visible = i >= current && i < current + perView;

            return (
              <article
                className="hm-rcard"
                key={`${r.author}-${i}`}
                style={{ width: cardW }}
                aria-roledescription="reseña"
                aria-label={`Reseña ${i + 1} de ${reviews.length}`}
                aria-hidden={!visible}
              >
                <div className="hm-rcard__top">
                  <Stars value={r.rating} />
                  <span className="hm-rcard__time">{r.relativeTime}</span>
                </div>

                <span className="hm-rcard__mark" aria-hidden="true">“</span>

                <p className={`hm-rcard__text ${isLong && !open ? "is-clamped" : ""}`}>{r.text}</p>

                {isLong && (
                  <button
                    className="hm-rcard__more"
                    onClick={() => toggle(i)}
                    tabIndex={visible ? 0 : -1}
                    aria-expanded={open}
                  >
                    {open ? "Leer menos" : "Leer más"}
                  </button>
                )}

                <footer className="hm-rcard__author">
                  <Avatar name={r.author} src={r.photo} />
                  <div className="hm-rcard__who">
                    {r.authorUrl ? (
                      <a href={r.authorUrl} target="_blank" rel="noreferrer" tabIndex={visible ? 0 : -1}>{r.author}</a>
                    ) : (
                      <span>{r.author}</span>
                    )}
                    <span className="hm-rcard__src">Reseña de Google</span>
                  </div>
                </footer>
              </article>
            );
          })}
        </motion.div>
      </div>

      {maxIndex > 0 && (
        <div className="hm-rev__controls">
          <div className="hm-rev__counter" aria-live="polite">
            <span className="hm-rev__counter-cur">{pad(current + 1)}</span>
            <span className="hm-rev__counter-sep" />
            <span>{pad(maxIndex + 1)}</span>
          </div>

          <div className="hm-rev__progress" aria-hidden="true">
            <motion.span
              className="hm-rev__progress-fill"
              animate={{ scaleX: (current + 1) / (maxIndex + 1) }}
              transition={{ duration: 0.8, ease: EASE }}
            />
          </div>

          <div className="hm-rev__nav">
            <button className="hm-rev__btn" onClick={prev} aria-label="Reseña anterior">
              <ArrowIcon flip />
            </button>
            <button className="hm-rev__btn" onClick={next} aria-label="Reseña siguiente">
              <ArrowIcon />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════
// PIEZAS
// ═════════════════════════════════════════════════════════════════
function Avatar({ name, src }: { name: string; src?: string }) {
  const [failed, setFailed] = useState(false);
  const initial = name.trim().charAt(0).toUpperCase() || "G";

  if (!src || failed) return <span className="hm-rcard__avatar hm-rcard__avatar--initial">{initial}</span>;

  return (
    <img
      className="hm-rcard__avatar"
      src={src}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}

function Stars({ value, size = 14 }: { value: number; size?: number }) {
  const pct = (Math.max(0, Math.min(5, value)) / 5) * 100;
  const row = Array.from({ length: 5 }, (_, i) => <StarIcon key={i} />);

  return (
    <span
      className="hm-stars"
      style={{ "--hm-star": `${size}px` } as CSSProperties}
      role="img"
      aria-label={`${value.toFixed(1)} de 5 estrellas`}
    >
      <span className="hm-stars__base">{row}</span>
      <span className="hm-stars__fill" style={{ width: `${pct}%` }}>{row}</span>
    </span>
  );
}

function StarIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M12 2.5l2.94 6.1 6.56.86-4.8 4.6 1.2 6.54L12 17.4l-5.9 3.2 1.2-6.54-4.8-4.6 6.56-.86L12 2.5z" />
    </svg>
  );
}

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