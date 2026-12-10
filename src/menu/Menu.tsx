import { Fragment, useEffect, useRef, useState } from "react";
import {
  AnimatePresence, motion, useInView, useMotionValue, useScroll, useSpring, useTransform,
} from "framer-motion";
import "./menu.css";
import { UseTheme } from "../contexts/ThemeContext";
import ossoBuccoImg from "/menu/osso.jpg";

// ═════════════════════════════════════════════════════════════════
// CONFIG
// ═════════════════════════════════════════════════════════════════
const RESERVATION_PATH = "/reservations";
const PHONE_DISPLAY    = "0291 474-5321";
const PHONE_HREF       = "tel:+542914745321";
const CURRENCY         = "$";

/** Muestra "$ 12.500" · si el plato no tiene precio cargado, "Consultar" */
const fmtPrice = (price: string) => (price ? `${CURRENCY} ${price}` : "Consultar");

// ═════════════════════════════════════════════════════════════════
// TYPES
// ═════════════════════════════════════════════════════════════════
interface DishItem {
  name  : string;
  desc ?: string;
  price : string;
  photo?: string;
}

interface MenuSection {
  title : string;
  intro : string;
  dishes: DishItem[];
}

/** accent: "gold" = color dorado · "outline" = texto contorneado */
interface Line { text: string; accent?: "gold" | "outline" }

// ═════════════════════════════════════════════════════════════════
// DATA
// ═════════════════════════════════════════════════════════════════
// ⚠ Platos tomados de la propuesta de Wallace y de las reseñas de Google.
//   Completá `price` (ej. "12.500") y revisá descripciones contra la carta real.
//   `photo` usa una imagen de ejemplo: reemplazala por la foto de cada plato o borrala.
const MENU_SECTIONS: MenuSection[] = [
  {
    title : "Entradas",
    intro : "Para abrir la mesa y compartir: clásicos de la casa que no pueden faltar.",
    dishes: [
      { name: "Churros salados",         desc: "Churros de papa, la entrada más pedida de Wallace", price: "", photo: ossoBuccoImg },
      { name: "Bastones de mozzarella",  desc: "Crocantes por fuera, bien cremosos por dentro",     price: "", photo: ossoBuccoImg },
      { name: "Nuggets caseros",         desc: "Ideales para picar y compartir",                    price: "", photo: ossoBuccoImg },
      { name: "Papas",                   desc: "Para acompañar una cerveza artesanal bien fría",    price: "", photo: ossoBuccoImg },
    ],
  },
  {
    title : "Pastas",
    intro : "Pastas caseras, amasadas en Wallace con el cuidado de siempre.",
    dishes: [
      { name: "Sorrentinos de jabalí",   desc: "Rellenos de jabalí, con salsa al Malbec",           price: "", photo: ossoBuccoImg },
      { name: "Sorrentinos de calabaza", desc: "Con abundante muzzarella gratinada",                price: "", photo: ossoBuccoImg },
      { name: "Pastas sin TACC",         desc: "Consultá las variedades del día",                   price: "", photo: ossoBuccoImg },
    ],
  },
  {
    title : "Pizzas",
    intro : "Masa casera y los ingredientes de siempre, recién salidas del horno.",
    dishes: [
      { name: "Rúcula y crudo",          desc: "Con jamón crudo, rúcula fresca y parmesano",        price: "", photo: ossoBuccoImg },
      { name: "Napolitana",              desc: "Tomate, muzzarella, ajo y albahaca",                price: "", photo: ossoBuccoImg },
    ],
  },
  {
    title : "Principales",
    intro : "El corazón de nuestra cocina: platos abundantes, caseros y preparados en el momento.",
    dishes: [
      { name: "Hamburguesa La Wallace",  desc: "100% casera, con blend de carnes y pan elaborado por nosotros", price: "", photo: ossoBuccoImg },
      { name: "Bondiola a la cerveza",   desc: "Cocción lenta con cerveza, bien tierna",            price: "", photo: ossoBuccoImg },
      { name: "Pamplona de pollo",       desc: "Un clásico de la casa",                             price: "", photo: ossoBuccoImg },
      { name: "Sándwich serrano",        desc: "Con jamón crudo y pan casero",                      price: "", photo: ossoBuccoImg },
      { name: "Ensaladas",               desc: "Frescas y de estación, con opciones vegetarianas",  price: "", photo: ossoBuccoImg },
    ],
  },
  {
    title : "Postres",
    intro : "Un cierre dulce y artesanal para acompañar la sobremesa con un buen café.",
    dishes: [
      { name: "Flan mixto",              desc: "Con dulce de leche y crema",                        price: "", photo: ossoBuccoImg },
      { name: "Crumble de manzana",      desc: "Tibio, con crocante de manteca",                    price: "", photo: ossoBuccoImg },
      { name: "Waffles",                 desc: "Recién hechos",                                     price: "", photo: ossoBuccoImg },
      { name: "Helado",                  desc: "Consultá los gustos disponibles",                   price: "", photo: ossoBuccoImg },
    ],
  },
];

const MARQUEE_ITEMS = [
  "Churros salados",
  "Sorrentinos de jabalí",
  "Hamburguesa La Wallace",
  "Bondiola a la cerveza",
  "Pastas caseras",
  "Flan mixto",
];

const TOTAL_DISHES = MENU_SECTIONS.reduce((n, s) => n + s.dishes.length, 0);

// ═════════════════════════════════════════════════════════════════
// HELPERS + MOTION
// ═════════════════════════════════════════════════════════════════
const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

const pad = (n: number) => String(n).padStart(2, "0");

const slug = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, "-");

const scrollToId = (id: string) =>
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

const fadeUp = (delay = 0) => ({
  initial    : { opacity: 0, y: 28 },
  whileInView: { opacity: 1, y: 0 },
  viewport   : { once: true, amount: 0.2 },
  transition : { duration: 1, ease: EASE, delay },
});

// ═════════════════════════════════════════════════════════════════
// PAGE
// ═════════════════════════════════════════════════════════════════
export default function Menu() {
  const { theme } = UseTheme();
  const [active,   setActive]   = useState(slug(MENU_SECTIONS[0].title));
  const [preview,  setPreview]  = useState<DishItem | null>(null);
  const [lightbox, setLightbox] = useState<DishItem | null>(null);
  const [canHover, setCanHover] = useState(false);

  // sólo mostramos la preview flotante en dispositivos con mouse
  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    setCanHover(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setCanHover(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // sección activa para la navegación sticky
  useEffect(() => {
    const els = MENU_SECTIONS
      .map(s => document.getElementById(slug(s.title)))
      .filter((el): el is HTMLElement => !!el);

    const obs = new IntersectionObserver(
      entries => entries.forEach(e => { if (e.isIntersecting) setActive(e.target.id); }),
      { rootMargin: "-45% 0px -50% 0px" },
    );
    els.forEach(el => obs.observe(el));
    return () => obs.disconnect();
  }, []);

  const openDish = (d: DishItem) => {
    if (!d.photo) return;
    setPreview(null);
    setLightbox(d);
  };

  return (
    <main className={`mn-root ${theme}`}>
      <div className="mn-grain" aria-hidden="true" />

      <Hero />
      <Marquee />
      <Feature />

      <CategoryNav active={active} />

      <div className="mn-sections" onMouseLeave={() => setPreview(null)}>
        {MENU_SECTIONS.map((section, si) => (
          <MenuSectionBlock
            key={section.title}
            section={section}
            index={si}
            onHover={canHover ? setPreview : undefined}
            onOpen={openDish}
          />
        ))}
      </div>

      <MenuNotes />
      <Closing />

      {canHover && <CursorPreview dish={lightbox ? null : preview} />}
      <Lightbox dish={lightbox} onClose={() => setLightbox(null)} />
    </main>
  );
}

// ═════════════════════════════════════════════════════════════════
// TEXT REVEAL
// El observer va sobre la línea completa (siempre tiene caja visible),
// no sobre cada palabra: la palabra arranca desplazada dentro de una
// máscara con overflow hidden y su área visible es ~0.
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
          <RevealLine
            key={li}
            line={line}
            startIndex={start}
            delay={delay}
            stagger={stagger}
            immediate={immediate}
          />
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
  const inView = useInView(ref, { once: true, amount: 0.2 });
  const show   = immediate || inView;
  const cls    = line.accent ? `mn-word mn-word--${line.accent}` : "mn-word";
  const words  = line.text.split(" ");

  return (
    <span className="mn-line" ref={ref}>
      {words.map((word, wi) => (
        <Fragment key={wi}>
          <span className="mn-mask">
            <motion.span
              className={cls}
              initial={{ y: "110%" }}
              animate={{ y: show ? "0%" : "110%" }}
              transition={{ duration: 1.1, ease: EASE, delay: delay + (startIndex + wi) * stagger }}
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

// ═════════════════════════════════════════════════════════════════
// HERO
// ═════════════════════════════════════════════════════════════════
function Hero() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const titleY = useTransform(scrollYProgress, [0, 1], ["0%", "30%"]);

  return (
    <section className="mn-hero" ref={ref}>
      <motion.div
        className="mn-hero__top"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1.2, delay: 0.2 }}
      >
        <span>Wallace Restaurante</span>
        <span className="mn-hero__top-mid">Carta 2026</span>
        <span>Villa Ventana</span>
      </motion.div>

      <motion.div className="mn-hero__head" style={{ y: titleY }}>
        <motion.span
          className="mn-index"
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 1, ease: EASE, delay: 0.2 }}
        >
          (01) — Carta
        </motion.span>
        <h1 className="mn-hero__title">
          <RevealLines
            immediate
            delay={0.3}
            stagger={0.12}
            lines={[{ text: "Nuestra" }, { text: "carta", accent: "gold" }]}
          />
        </h1>
      </motion.div>

      <div className="mn-hero__bottom">
        <motion.p
          className="mn-hero__desc"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, ease: EASE, delay: 0.9 }}
        >
          En Wallace cocinamos con el corazón. Nuestra cocina es 100% casera, hecha con
          ingredientes frescos y el cuidado de siempre: pastas, pizzas, hamburguesas,
          platos para compartir y opciones vegetarianas y sin TACC.
        </motion.p>

        <motion.nav
          className="mn-hero__index"
          aria-label="Categorías"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, ease: EASE, delay: 1.05 }}
        >
          {MENU_SECTIONS.map((s, i) => (
            <button key={s.title} className="mn-hero__index-row" onClick={() => scrollToId(slug(s.title))}>
              <span className="mn-hero__index-num">{pad(i + 1)}</span>
              <span className="mn-hero__index-name">{s.title}</span>
              <span className="mn-hero__index-count">{pad(s.dishes.length)}</span>
            </button>
          ))}
        </motion.nav>

        <motion.div
          className="mn-hero__total"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1, delay: 1.2 }}
        >
          <span className="mn-hero__total-num">{TOTAL_DISHES}</span>
          <span className="mn-hero__total-label">Platos<br />{MENU_SECTIONS.length} categorías</span>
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
    <div className="mn-marquee" aria-hidden="true">
      <div className="mn-marquee__track">
        {items.map((t, i) => (
          <span className="mn-marquee__item" key={i}>{t}</span>
        ))}
      </div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════
// FEATURE — OSSOBUCO
// ═════════════════════════════════════════════════════════════════
/** Precio del plato destacado · vacío = no se muestra */
const FEATURE_PRICE = "";

function Feature() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const imgY = useTransform(scrollYProgress, [0, 1], ["-10%", "10%"]);

  return (
    <section className="mn-feature">
      <div className="mn-feature__media" ref={ref}>
        <motion.img
          src={ossoBuccoImg}
          alt="Sorrentinos de jabalí al Malbec"
          className="mn-feature__img"
          style={{ y: imgY, scale: 1.22 }}
          draggable={false}
          decoding="async"
        />
        <motion.span
          className="mn-curtain"
          aria-hidden="true"
          initial={{ scaleY: 1 }}
          whileInView={{ scaleY: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 1.5, ease: EASE }}
        />
        <RotatingBadge />
      </div>

      <div className="mn-feature__content">
        <motion.span className="mn-index" {...fadeUp(0)}>(02) — El favorito de la casa</motion.span>

        <h2 className="mn-feature__title">
          <RevealLines
            lines={[
              { text: "Sorrentinos" },
              { text: "de jabalí", accent: "outline" },
              { text: "al Malbec", accent: "gold" },
            ]}
          />
        </h2>

        <motion.p className="mn-feature__desc" {...fadeUp(0.15)}>
          Pasta casera rellena de jabalí, con una salsa al Malbec intensa y
          perfumada. Es uno de los platos que más recomiendan quienes nos visitan:
          un sabor de la sierra que tenés que probar al menos una vez.
        </motion.p>

        <motion.dl className="mn-feature__specs" {...fadeUp(0.25)}>
          <div><dt>Pasta</dt><dd>100% casera</dd></div>
          <div><dt>Salsa</dt><dd>Al Malbec</dd></div>
        </motion.dl>

        {FEATURE_PRICE && (
          <motion.div className="mn-feature__price" {...fadeUp(0.35)}>
            <span className="mn-feature__cur">{CURRENCY}</span>
            <span className="mn-feature__amount">{FEATURE_PRICE}</span>
          </motion.div>
        )}
      </div>
    </section>
  );
}

function RotatingBadge() {
  return (
    <div className="mn-badge" aria-hidden="true">
      <svg viewBox="0 0 200 200" className="mn-badge__ring">
        <defs>
          <path id="mn-badge-circle" d="M100,100 m-76,0 a76,76 0 1,1 152,0 a76,76 0 1,1 -152,0" />
        </defs>
        <text>
          <textPath href="#mn-badge-circle" textLength="472">
            El favorito de la casa · Pasta casera ·
          </textPath>
        </text>
      </svg>
      <span className="mn-badge__center">02</span>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════
// CATEGORY NAV (sticky)
// ═════════════════════════════════════════════════════════════════
function CategoryNav({ active }: { active: string }) {
  return (
    <nav className="mn-nav" aria-label="Categorías de la carta">
      {MENU_SECTIONS.map((s, i) => {
        const id = slug(s.title);
        const isActive = active === id;
        return (
          <button
            key={id}
            className={`mn-nav__btn ${isActive ? "is-active" : ""}`}
            onClick={() => scrollToId(id)}
            aria-current={isActive ? "true" : undefined}
          >
            <span className="mn-nav__num">{pad(i + 1)}</span>
            <span className="mn-nav__label">{s.title}</span>
            {isActive && (
              <motion.span
                className="mn-nav__indicator"
                layoutId="mn-nav-indicator"
                transition={{ duration: 0.6, ease: EASE }}
              />
            )}
          </button>
        );
      })}
    </nav>
  );
}

// ═════════════════════════════════════════════════════════════════
// MENU SECTION
// ═════════════════════════════════════════════════════════════════
function MenuSectionBlock({
  section, index, onHover, onOpen,
}: {
  section : MenuSection;
  index   : number;
  onHover?: (d: DishItem | null) => void;
  onOpen  : (d: DishItem) => void;
}) {
  return (
    <section className="mn-section" id={slug(section.title)}>
      <header className="mn-section__head">
        <motion.span className="mn-section__num" {...fadeUp(0)}>{pad(index + 1)}</motion.span>
        <h2 className="mn-section__title">
          <RevealLines lines={[{ text: section.title }]} />
        </h2>
        <motion.div className="mn-section__meta" {...fadeUp(0.15)}>
          <span className="mn-section__count">{pad(section.dishes.length)} {section.dishes.length === 1 ? "plato" : "platos"}</span>
          <p className="mn-section__intro">{section.intro}</p>
        </motion.div>
      </header>

      <ul className="mn-list">
        {section.dishes.map((dish, di) => (
          <DishRow key={dish.name} dish={dish} index={di} onHover={onHover} onOpen={onOpen} />
        ))}
      </ul>
    </section>
  );
}

function DishRow({
  dish, index, onHover, onOpen,
}: {
  dish    : DishItem;
  index   : number;
  onHover?: (d: DishItem | null) => void;
  onOpen  : (d: DishItem) => void;
}) {
  return (
    <motion.li
      className={`mn-dish ${dish.photo ? "is-clickable" : ""}`}
      onMouseEnter={() => onHover?.(dish)}
      onMouseLeave={() => onHover?.(null)}
      onClick={() => onOpen(dish)}
      {...fadeUp(Math.min(index * 0.05, 0.3))}
    >
      <span className="mn-dish__idx">{pad(index + 1)}</span>

      {dish.photo && (
        <button
          type="button"
          className="mn-dish__thumb"
          aria-label={`Ver foto de ${dish.name}`}
          onClick={e => { e.stopPropagation(); onOpen(dish); }}
        >
          <img src={dish.photo} alt="" draggable={false} decoding="async" loading="lazy" />
          <span className="mn-dish__zoom" aria-hidden="true"><ZoomIcon /></span>
        </button>
      )}

      <div className="mn-dish__body">
        <h3 className="mn-dish__name">{dish.name}</h3>
        {dish.desc && <p className="mn-dish__desc">{dish.desc}</p>}
      </div>

      <span className="mn-dish__price">
        {dish.price ? (
          <>
            <span className="mn-dish__cur">{CURRENCY}</span>
            {dish.price}
          </>
        ) : (
          <span className="mn-dish__cur">Consultar</span>
        )}
      </span>

      <span className="mn-dish__sweep" aria-hidden="true" />
    </motion.li>
  );
}

// ═════════════════════════════════════════════════════════════════
// LIGHTBOX
// ═════════════════════════════════════════════════════════════════
function Lightbox({ dish, onClose }: { dish: DishItem | null; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!dish) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [dish, onClose]);

  return (
    <AnimatePresence>
      {dish?.photo && (
        <motion.div
          className="mn-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={dish.name}
          onClick={onClose}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35, ease: EASE }}
        >
          <button
            ref={closeRef}
            type="button"
            className="mn-lightbox__close"
            onClick={onClose}
            aria-label="Cerrar"
          >
            ×
          </button>

          <motion.figure
            className="mn-lightbox__figure"
            onClick={e => e.stopPropagation()}
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.5, ease: EASE }}
          >
            <div className="mn-lightbox__media">
              <img src={dish.photo} alt={dish.name} className="mn-lightbox__img" draggable={false} />
            </div>

            <figcaption className="mn-lightbox__caption">
              <span className="mn-lightbox__name">{dish.name}</span>
              {dish.desc && <span className="mn-lightbox__desc">{dish.desc}</span>}
              <span className="mn-lightbox__price">
                {dish.price ? (
                  <>
                    <span className="mn-lightbox__cur">{CURRENCY}</span>
                    {dish.price}
                  </>
                ) : (
                  <span className="mn-lightbox__cur">Consultar precio</span>
                )}
              </span>
            </figcaption>
          </motion.figure>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ═════════════════════════════════════════════════════════════════
// CURSOR PREVIEW — foto que sigue al mouse
// ═════════════════════════════════════════════════════════════════
function CursorPreview({ dish }: { dish: DishItem | null }) {
  const x  = useMotionValue(-400);
  const y  = useMotionValue(-400);
  const sx = useSpring(x, { stiffness: 260, damping: 28, mass: 0.5 });
  const sy = useSpring(y, { stiffness: 260, damping: 28, mass: 0.5 });

  useEffect(() => {
    const move = (e: MouseEvent) => { x.set(e.clientX); y.set(e.clientY); };
    window.addEventListener("mousemove", move);
    return () => window.removeEventListener("mousemove", move);
  }, [x, y]);

  return (
    <motion.div className="mn-preview" style={{ x: sx, y: sy }} aria-hidden="true">
      <AnimatePresence>
        {dish?.photo && (
          <motion.div
            key="frame"
            className="mn-preview__frame"
            initial={{ opacity: 0, scale: 0.8, rotate: -6 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            exit={{ opacity: 0, scale: 0.8, rotate: 6 }}
            transition={{ duration: 0.45, ease: EASE }}
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.img
                key={dish.name}
                src={dish.photo}
                alt=""
                className="mn-preview__img"
                initial={{ opacity: 0, scale: 1.15 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.5, ease: EASE }}
              />
            </AnimatePresence>
            <span className="mn-preview__tag">{fmtPrice(dish.price)}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ═════════════════════════════════════════════════════════════════
// NOTES + CLOSING
// ═════════════════════════════════════════════════════════════════
function MenuNotes() {
  const notes = [
    { k: "Precios",      v: "Todos los precios están expresados en pesos argentinos y pueden actualizarse sin previo aviso." },
    { k: "Sin TACC",     v: "Contamos con opciones vegetarianas y sin TACC. Consultá a nuestro equipo y te recomendamos." },
    { k: "Alergias",     v: "Si tenés alguna alergia o intolerancia, avisanos al pedir y adaptamos tu plato." },
    { k: "Plato del día", v: "Además de la carta, todos los días tenemos sugerencias de la casa. Preguntá por ellas." },
  ];
  return (
    <section className="mn-notes">
      {notes.map((n, i) => (
        <motion.div className="mn-note" key={n.k} {...fadeUp(i * 0.08)}>
          <span className="mn-note__k">{pad(i + 1)} · {n.k}</span>
          <p className="mn-note__v">{n.v}</p>
        </motion.div>
      ))}
    </section>
  );
}

function Closing() {
  return (
    <section className="mn-closing">
      <motion.span className="mn-index" {...fadeUp(0)}>(03) — Reservas</motion.span>
      <h2 className="mn-closing__title">
        <RevealLines
          lines={[
            { text: "¿Se te abrió" },
            { text: "el apetito?", accent: "gold" },
          ]}
        />
      </h2>
      <motion.div className="mn-closing__actions" {...fadeUp(0.2)}>
        <a href={RESERVATION_PATH} className="mn-btn mn-btn--gold">
          <span>Reservar mesa</span>
          <ArrowIcon />
        </a>
        <a href={PHONE_HREF} className="mn-btn mn-btn--ghost">
          <span>{PHONE_DISPLAY}</span>
          <ArrowIcon />
        </a>
      </motion.div>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════
// ICONS
// ═════════════════════════════════════════════════════════════════
function ArrowIcon() {
  return (
    <svg className="mn-arrow" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M4 12h16M14 6l6 6-6 6" />
    </svg>
  );
}

function ZoomIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" />
    </svg>
  );
}