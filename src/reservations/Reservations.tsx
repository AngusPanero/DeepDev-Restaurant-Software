import { Fragment, useRef, useState } from "react";
import type { ChangeEvent, ReactNode } from "react";
import { AnimatePresence, motion, useScroll, useTransform } from "framer-motion";
import "./reservations.css";
import { UseTheme } from "../contexts/ThemeContext";

// ═════════════════════════════════════════════════════════════════
// CONFIG
// ═════════════════════════════════════════════════════════════════
const WP_NUMBER     = "5492914745321";        // ← confirmá el número de WhatsApp (549 + área sin 0 + número sin 15)
const PHONE_DISPLAY = "0291 474-5321";
const PHONE_HREF    = "tel:+542914745321";
const EMAIL         = "reservas@tu-dominio.com"; // ← reemplazá por el mail real de Wallace
const ADDRESS_LINE1 = "Av. Cruz del Sur s/n, Paseo Sierras al Sur, local 9";
const ADDRESS_LINE2 = "Villa Ventana (8163), Buenos Aires";

// ═════════════════════════════════════════════════════════════════
// TYPES
// ═════════════════════════════════════════════════════════════════
type Tab        = "reserva" | "evento";
type Seating    = "salon" | "exterior" | "";
type FormStatus = "idle" | "sent";
type Errors<T>  = Partial<Record<keyof T, string>>;

interface ReservationData {
  name   : string;
  email  : string;
  phone  : string;
  date   : string;
  time   : string;
  guests : string;
  seating: Seating;
  notes  : string;
}

interface EventData {
  name        : string;
  email       : string;
  phone       : string;
  eventType   : string;
  date        : string;
  guests      : string;
  /** Propuesta elegida */
  budget      : string;
  requirements: string;
}

interface Line { text: string; accent?: boolean }
interface SummaryRow { label: string; value: string }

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

// ═════════════════════════════════════════════════════════════════
// HELPERS
// ═════════════════════════════════════════════════════════════════

/** Turnos cada 30 min · abrimos 12:00 y cerramos 23:30 → última reserva 22:30 */
function generateTimeSlots(): string[] {
  const slots: string[] = [];
  for (let mins = 12 * 60; mins <= 22 * 60 + 30; mins += 30) {
    slots.push(`${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`);
  }
  return slots;
}

const TIME_SLOTS = generateTimeSlots();

/** Fecha local YYYY-MM-DD (evita el desfase UTC de toISOString) */
function localDateString(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function isSaturday(dateStr: string): boolean {
  if (!dateStr) return false;
  return new Date(dateStr + "T12:00:00").getDay() === 6;
}

/** Bloquea horarios ya pasados (+60 min de margen) si la fecha es hoy */
function isSlotPast(dateStr: string, slot: string): boolean {
  if (!dateStr || dateStr !== localDateString()) return false;
  const now = new Date();
  const [h, m] = slot.split(":").map(Number);
  return h * 60 + m <= now.getHours() * 60 + now.getMinutes() + 60;
}

function formatDate(dateStr: string): string {
  if (!dateStr) return "—";
  const s = new Date(dateStr + "T12:00:00").toLocaleDateString("es-AR", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function withOccasion(occasion: string, notes: string): string {
  if (!occasion) return notes;
  return notes ? `Ocasión: ${occasion} — ${notes}` : `Ocasión: ${occasion}`;
}

function scrollToFirstError() {
  window.setTimeout(() => {
    document
      .querySelector(".rv-booking .is-error")
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, 80);
}

function buildWhatsAppMessage(form: ReservationData): string {
  const lines = [
    `¡Hola Wallace! Quiero hacer una reserva 🙌`,
    ` `,
    `*Reserva de mesa*`,
    `👤 *Nombre:* ${form.name}`,
    form.email ? `📧 *Email:* ${form.email}` : "",
    form.phone ? `📞 *Teléfono:* ${form.phone}` : "",
    `📅 *Fecha:* ${formatDate(form.date)}`,
    `🕐 *Hora:* ${form.time} h`,
    `👥 *Personas:* ${form.guests}`,
    `🪑 *Lugar:* ${form.seating === "salon" ? "Salón" : "Exterior"}`,
    form.notes ? `📝 *Comentarios:* ${form.notes}` : "",
  ].filter(Boolean).join("\n");
  return `https://wa.me/${WP_NUMBER}?text=${encodeURIComponent(lines)}`;
}

function buildWhatsAppEventMessage(form: EventData): string {
  const lines = [
    `¡Hola Wallace! Quiero consultar por un evento privado 🎉`,
    ` `,
    `*Evento privado*`,
    `👤 *Nombre:* ${form.name}`,
    form.email ? `📧 *Email:* ${form.email}` : "",
    form.phone ? `📞 *Teléfono:* ${form.phone}` : "",
    `🎉 *Tipo de evento:* ${form.eventType}`,
    `📅 *Fecha:* ${formatDate(form.date)}`,
    `👥 *Personas:* ${form.guests}`,
    form.budget ? `🍽️ *Propuesta:* ${form.budget}` : "",
    form.requirements ? `📝 *Detalles:* ${form.requirements}` : "",
  ].filter(Boolean).join("\n");
  return `https://wa.me/${WP_NUMBER}?text=${encodeURIComponent(lines)}`;
}

function openWhatsApp(url: string) {
  const win = window.open(url, "_blank", "noopener");
  if (!win) window.location.href = url; // si el navegador bloquea la pestaña nueva
}

// ═════════════════════════════════════════════════════════════════
// CONTENT
// ═════════════════════════════════════════════════════════════════
const TABS: { id: Tab; num: string; label: string; meta: string }[] = [
  { id: "reserva", num: "01", label: "Reservar mesa",      meta: "Todos los días"         },
  { id: "evento",  num: "02", label: "Eventos privados",   meta: "Celebraciones y grupos" },
];

const MARQUEE_ITEMS = [
  "Reservas",
  "Cocina casera",
  "Cena Show",
  "Eventos privados",
  "Cerveza artesanal",
  "Villa Ventana",
];

/* const PILLARS = [
  {
    num  : "I",
    title: "Cocina casera",
    text : "Cocinamos con el corazón: todo es 100% casero, con ingredientes frescos y el cuidado de siempre. Pastas, pizzas, hamburguesas con blend de carnes y pan propio, y opciones vegetarianas y sin TACC para que nadie se quede afuera.",
  },
  {
    num  : "II",
    title: "Cena Show",
    text : "Cada sábado, la noche se convierte en experiencia. Covers en vivo, bandas locales de Villa Ventana, karaoke y baile: un ambiente cercano y divertido para cantar con todos los presentes.",
  },
  {
    num  : "III",
    title: "Tu evento",
    text : "Cumpleaños, aniversarios o reuniones especiales. Te ofrecemos un espacio cálido y atención personalizada para que celebres junto a quienes más querés, sin preocuparte por nada.",
  },
]; */

const SLOT_GROUPS = [
  { label: "Mediodía", hint: "12:00 – 15:30", slots: TIME_SLOTS.filter(t => t < "16:00") },
  { label: "Tarde",    hint: "16:00 – 19:30", slots: TIME_SLOTS.filter(t => t >= "16:00" && t < "20:00") },
  { label: "Noche",    hint: "20:00 – 22:30", slots: TIME_SLOTS.filter(t => t >= "20:00") },
];

const GUEST_OPTIONS = [...Array.from({ length: 20 }, (_, i) => String(i + 1)), "21+"];

const SEATING_OPTIONS: { id: Exclude<Seating, "">; key: string; title: string; desc: string }[] = [
  { id: "salon",    key: "A", title: "Salón",    desc: "Adentro, con toda la ambientación de Wallace y la mejor vista al show." },
  { id: "exterior", key: "B", title: "Exterior", desc: "Al aire libre, ideal para los días lindos de la sierra." },
];

const OCCASIONS = ["Cumpleaños", "Aniversario", "Cena en pareja", "Salida con amigos", "En familia"];

const EVENT_TYPES = [
  "Cumpleaños",
  "Aniversario",
  "Reunión familiar",
  "Encuentro de amigos",
  "Evento empresarial",
  "Otro",
];

const GUEST_RANGES = [
  { value: "10–20", label: "10 – 20" },
  { value: "20–30", label: "20 – 30" },
  { value: "30–50", label: "30 – 50" },
  { value: "50+",   label: "50 +"    },
];

const PROPOSALS = [
  { value: "Cena",               label: "Cena para el grupo"           },
  { value: "Cena + Show",        label: "Cena con show en vivo"        },
  { value: "Menú a medida",      label: "Menú armado a medida"         },
  { value: "Lo charlamos",       label: "Todavía no sé, lo charlamos"  },
];

const PROCESS = [
  { num: "01", title: "Consulta",  text: "Completá el formulario y se abre WhatsApp con tu consulta lista para enviar." },
  { num: "02", title: "Charla",    text: "Te respondemos por el mismo chat para definir el menú, la música y cada detalle." },
  { num: "03", title: "Propuesta", text: "Te enviamos una propuesta clara y a medida de tu celebración." },
  { num: "04", title: "A disfrutar", text: "El día del evento nos ocupamos de todo. Vos solo disfrutá con los tuyos." },
];

const FAQ_ITEMS = [
  {
    q: "¿Cuándo queda confirmada mi reserva?",
    a: "Al completar el formulario se abre WhatsApp con tu reserva ya escrita: solo tenés que enviar el mensaje. Tu reserva queda confirmada cuando te respondemos por ese mismo chat, normalmente en el día.",
  },
  {
    q: "¿Puedo modificar o cancelar mi reserva?",
    a: "Sí, claro. Solo te pedimos que nos avises con la mayor anticipación posible por WhatsApp o teléfono, así podemos ofrecerle la mesa a otra persona.",
  },
  {
    q: "¿Tienen opciones sin TACC o vegetarianas?",
    a: "Sí. Contamos con opciones vegetarianas y sin TACC, porque queremos que todos puedan disfrutar de la mesa. Indicalo al reservar y nuestra cocina se prepara para recibirte.",
  },
  {
    q: "¿Qué es la Cena Show de los sábados?",
    a: "Es nuestra propuesta de los sábados por la noche: cena con covers en vivo, bandas locales, karaoke y baile. Como es la noche más concurrida, te recomendamos reservar con anticipación.",
  },
  {
    q: "¿Qué pasa si somos un grupo grande?",
    a: "Para grupos de más de 10 personas te recomendamos escribirnos por WhatsApp o llamarnos. Así organizamos la mesa y la atención para que estén todos cómodos.",
  },
];

// ═════════════════════════════════════════════════════════════════
// PAGE
// ═════════════════════════════════════════════════════════════════
export default function Reservations() {
  const { theme } = UseTheme();
  const [activeTab, setActiveTab] = useState<Tab>("reserva");
  const bookingRef = useRef<HTMLElement>(null);

  const scrollToBooking = () =>
    bookingRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  const switchTab = (tab: Tab) => {
    setActiveTab(tab);
    const el = bookingRef.current;
    if (el && el.getBoundingClientRect().top < 0) scrollToBooking();
  };

  return (
    <main className={`rv-root ${theme}`}>
      <div className="rv-grain" aria-hidden="true" />

      <Hero onBook={scrollToBooking} />
      <Marquee />
      {/* <Intro /> */}

      {/* ── BOOKING ── */}
      <section className="rv-booking" id="reservar" ref={bookingRef}>
        {/* <header className="rv-booking__head">
          <motion.span className="rv-index" {...fadeUp(0)}>(03) — Reservá</motion.span>
          <h2 className="rv-booking__title">
            <RevealLines lines={[{ text: "¿Cómo te" }, { text: "recibimos?", accent: true }]} />
          </h2>
          <motion.p className="rv-booking__lead" {...fadeUp(0.2)}>
            Un almuerzo tranquilo, una noche de Cena Show o una celebración con
            todos los tuyos: elegí lo que buscás y nosotros nos ocupamos del resto.
          </motion.p>
        </header> */}

        <div className="rv-tabs" role="tablist">
          {TABS.map(t => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                role="tab"
                aria-selected={active}
                className={`rv-tab ${active ? "is-active" : ""}`}
                onClick={() => switchTab(t.id)}
              >
                <span className="rv-tab__num">{t.num}</span>
                <span className="rv-tab__label">{t.label}</span>
                <span className="rv-tab__meta">{t.meta}</span>
                {active && (
                  <motion.span
                    className="rv-tab__indicator"
                    layoutId="rv-tab-indicator"
                    transition={{ duration: 0.7, ease: EASE }}
                  />
                )}
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.6, ease: EASE }}
          >
            {activeTab === "reserva" ? <ReservationForm /> : <EventForm />}
          </motion.div>
        </AnimatePresence>
      </section>

      <Faq />
      <ContactBand />
    </main>
  );
}

// ═════════════════════════════════════════════════════════════════
// TEXT ANIMATION — revelado por palabra con máscara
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
        <span className="rv-line" key={li}>
          {line.text.split(" ").map((word, wi, arr) => {
            const i = counter++;
            return (
              <Fragment key={wi}>
                <span className="rv-mask">
                  <motion.span
                    className={line.accent ? "rv-word rv-word--em" : "rv-word"}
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
// HERO
// ═════════════════════════════════════════════════════════════════
function Hero({ onBook }: { onBook: () => void }) {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const wordX  = useTransform(scrollYProgress, [0, 1], ["0%", "-22%"]);
  const titleY = useTransform(scrollYProgress, [0, 1], ["0%", "30%"]);
  const fade   = useTransform(scrollYProgress, [0, 0.75], [1, 0]);

  return (
    <section className="rv-hero" ref={ref}>
      <motion.span className="rv-hero__bgword" style={{ x: wordX }} aria-hidden="true">
        Wallace
      </motion.span>

      <motion.div
        className="rv-hero__top"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1.4, delay: 0.2 }}
      >
        <span>Wallace Restaurante</span>
        <span className="rv-hero__coords">38.08° S — 61.93° O</span>
        <span>Villa Ventana</span>
      </motion.div>

      <motion.div className="rv-hero__center" style={{ y: titleY, opacity: fade }}>
        <motion.span
          className="rv-index"
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 1, ease: EASE, delay: 0.2 }}
        >
          (01) — Reservas
        </motion.span>
        <h1 className="rv-hero__title">
          <RevealLines
            immediate
            delay={0.35}
            stagger={0.1}
            lines={[{ text: "Reservas &" }, { text: "Eventos privados", accent: true }]}
          />
        </h1>
      </motion.div>

      <div className="rv-hero__bottom">
        <motion.p className="rv-hero__desc" {...fadeUp(1)}>
          Reservá tu mesa o planificá tu celebración en Wallace. Cocina casera,
          cerveza artesanal y buena música en el corazón de Villa Ventana. Te esperamos.
        </motion.p>

        <motion.dl className="rv-hero__hours" {...fadeUp(1.1)}>
          <div><dt>Todos los días</dt><dd>12:00 – 23:30</dd></div>
          <div><dt>Sábados</dt><dd className="is-closed">Cena Show 12:00 – 23:30</dd></div>
        </motion.dl>

        <motion.button className="rv-hero__cta" onClick={onBook} {...fadeUp(1.2)}>
          <span className="rv-hero__cta-ring">
            <ArrowDownIcon />
          </span>
          <span className="rv-hero__cta-label">Reservar ahora</span>
        </motion.button>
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
    <div className="rv-marquee" aria-hidden="true">
      <div className="rv-marquee__track">
        {items.map((t, i) => (
          <span className="rv-marquee__item" key={i}>{t}</span>
        ))}
      </div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════
// INTRO
// ═════════════════════════════════════════════════════════════════
/* function Intro() {
  return (
    <section className="rv-intro">
      <div className="rv-intro__head">
        <motion.span className="rv-index" {...fadeUp(0)}>(02) — La experiencia Wallace</motion.span>
        <h2 className="rv-intro__title">
          <RevealLines
            lines={[
              { text: "Cada visita" },
              { text: "empieza mucho antes" },
              { text: "del primer plato.", accent: true },
            ]}
          />
        </h2>
        <motion.p className="rv-intro__lead" {...fadeUp(0.25)}>
          Cuando recibimos tu reserva empezamos a prepararnos: la mesa indicada, las
          indicaciones para la cocina y cada detalle de la atención. Así, cuando llegás,
          solo tenés que ocuparte de lo importante: comer rico, brindar y pasarla bien.
        </motion.p>
      </div>

      <div className="rv-pillars">
        {PILLARS.map((p, i) => (
          <motion.article className="rv-pillar" key={p.num} {...fadeUp(i * 0.12)}>
            <span className="rv-pillar__num">{p.num}</span>
            <h3 className="rv-pillar__title">{p.title}</h3>
            <p className="rv-pillar__text">{p.text}</p>
          </motion.article>
        ))}
      </div>
    </section>
  );
} */

// ═════════════════════════════════════════════════════════════════
// RESERVATION FORM
// ═════════════════════════════════════════════════════════════════
const INITIAL_RES: ReservationData = {
  name: "", email: "", phone: "", date: "", time: "", guests: "2", seating: "", notes: "",
};

function ReservationForm() {
  const [form,     setForm]     = useState<ReservationData>(INITIAL_RES);
  const [occasion, setOccasion] = useState("");
  const [errors,   setErrors]   = useState<Errors<ReservationData>>({});
  const [status,   setStatus]   = useState<FormStatus>("idle");

  const saturday   = isSaturday(form.date);
  const largeGroup = form.guests === "21+" || Number(form.guests) > 10;

  const patch = (values: Partial<ReservationData>) => {
    setForm(p => ({ ...p, ...values }));
    setErrors(p => {
      const next = { ...p };
      (Object.keys(values) as (keyof ReservationData)[]).forEach(k => delete next[k]);
      return next;
    });
  };

  const onText = (key: "name" | "email" | "phone" | "notes") =>
    (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      patch({ [key]: e.target.value } as Partial<ReservationData>);

  const onDate = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const date = e.target.value;
    const keepTime = form.time && !isSlotPast(date, form.time);
    patch({ date, time: keepTime ? form.time : "" });
  };

  const validate = (): boolean => {
    const e: Errors<ReservationData> = {};
    if (!form.date)              e.date    = "Elegí una fecha.";
    if (!form.time)              e.time    = "Elegí un horario.";
    if (!form.guests)            e.guests  = "Indicá cuántas personas son.";
    if (!form.seating)           e.seating = "Elegí dónde preferís sentarte.";
    if (!form.name.trim())       e.name    = "Ingresá tu nombre.";
    if (form.email.trim() && !EMAIL_RE.test(form.email)) e.email = "Revisá que el email esté bien escrito.";
    setErrors(e);
    const ok = Object.keys(e).length === 0;
    if (!ok) scrollToFirstError();
    return ok;
  };

  const payload = (): ReservationData => ({ ...form, notes: withOccasion(occasion, form.notes) });

  const [waUrl, setWaUrl] = useState("");

  const handleWhatsApp = () => {
    if (!validate()) return;
    const url = buildWhatsAppMessage(payload());
    setWaUrl(url);
    openWhatsApp(url);
    setStatus("sent");
  };

  const reset = () => {
    setForm(INITIAL_RES);
    setOccasion("");
    setErrors({});
    setStatus("idle");
  };

  if (status === "sent") {
    return <SuccessMessage type="reserva" name={form.name} waUrl={waUrl} onEdit={() => setStatus("idle")} onReset={reset} />;
  }

  const completed = [
    form.date,
    form.time,
    form.guests,
    form.seating,
    form.name.trim(),
  ].filter(Boolean).length;

  const rows: SummaryRow[] = [
    { label: "Fecha",    value: form.date ? formatDate(form.date) : "—" },
    { label: "Hora",     value: form.time ? `${form.time} h` : "—" },
    { label: "Personas", value: form.guests === "21+" ? "Más de 20" : `${form.guests} ${form.guests === "1" ? "persona" : "personas"}` },
    { label: "Lugar",    value: form.seating === "salon" ? "Salón" : form.seating === "exterior" ? "Exterior" : "—" },
    { label: "Ocasión",  value: occasion || "—" },
    { label: "Nombre",   value: form.name.trim() || "—" },
  ];

  return (
    <div className="rv-panel">
      <div className="rv-panel__form">

        <Step
          num="01"
          title="¿Cuándo venís?"
          desc="Elegí la fecha y el horario. Abrimos todos los días de 12:00 a 23:30, y los sábados a la noche te espera la Cena Show."
        >
          <div className="rv-grid-2 rv-grid-2--date">
            <FloatField
              id="rv-date"
              label="Fecha"
              type="date"
              staticLabel
              min={localDateString()}
              value={form.date}
              onChange={onDate}
              error={errors.date}
            />
            <div className="rv-datehint" aria-live="polite">
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={form.date || "empty"}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.4, ease: EASE }}
                >
                  {form.date
                    ? `${formatDate(form.date)}${saturday ? " · Noche de Cena Show" : ""}`
                    : "Abrimos todos los días"}
                </motion.span>
              </AnimatePresence>
            </div>
          </div>

          <div className={`rv-slots ${errors.time ? "is-error" : ""}`}>
            {SLOT_GROUPS.map(g => (
              <div className="rv-slots__group" key={g.label}>
                <div className="rv-slots__head">
                  <span>{g.label}</span>
                  <span>{g.hint}</span>
                </div>
                <div className="rv-slots__grid">
                  {g.slots.map(t => (
                    <Chip
                      key={t}
                      active={form.time === t}
                      disabled={isSlotPast(form.date, t)}
                      onClick={() => patch({ time: t })}
                    >
                      {t}
                    </Chip>
                  ))}
                </div>
              </div>
            ))}
            <FieldError msg={errors.time} />
          </div>
        </Step>

        <Step
          num="02"
          title="¿Con quién venís?"
          desc="Contanos cuántos son y dónde preferís sentarte. Nosotros te preparamos la mesa ideal."
        >
          <GuestCounter value={form.guests} onChange={v => patch({ guests: v })} />

          <AnimatePresence>
            {largeGroup && (
              <motion.p
                className="rv-notice"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.5, ease: EASE }}
              >
                <span>
                  Para grupos de más de 10 personas te recomendamos reservar por WhatsApp o llamarnos:{" "}
                  <a href={PHONE_HREF}>{PHONE_DISPLAY}</a>
                </span>
              </motion.p>
            )}
          </AnimatePresence>

          <div className={`rv-seats ${errors.seating ? "is-error" : ""}`}>
            {SEATING_OPTIONS.map(s => (
              <button
                type="button"
                key={s.id}
                aria-pressed={form.seating === s.id}
                className={`rv-seat ${form.seating === s.id ? "is-active" : ""}`}
                onClick={() => patch({ seating: s.id })}
              >
                <span className="rv-seat__key">{s.key}</span>
                <span className="rv-seat__title">{s.title}</span>
                <span className="rv-seat__desc">{s.desc}</span>
                <span className="rv-seat__dot" aria-hidden="true" />
              </button>
            ))}
          </div>
          <FieldError msg={errors.seating} />
        </Step>

        <Step
          num="03"
          title="¿A nombre de quién?"
          desc="Te confirmamos la reserva por WhatsApp. El email y el teléfono son opcionales, por si preferís que te contactemos por otro medio."
        >
          <div className="rv-grid-2">
            <FloatField id="rv-name"  label="Nombre y apellido" value={form.name}  onChange={onText("name")}  error={errors.name}  autoComplete="name" />
            <FloatField id="rv-email" label="Email (opcional)" type="email" value={form.email} onChange={onText("email")} error={errors.email} autoComplete="email" />
          </div>
          <div className="rv-grid-2">
            <FloatField id="rv-phone" label="Teléfono (opcional)" type="tel" value={form.phone} onChange={onText("phone")} error={errors.phone} autoComplete="tel" />
          </div>
        </Step>

        <Step
          num="04"
          optional
          title="¿Hay algo para festejar?"
          desc="¿Un cumpleaños, un aniversario o simplemente una noche especial? Contanos: los pequeños detalles hacen la diferencia."
        >
          <div className="rv-tags">
            {OCCASIONS.map(o => (
              <Chip
                key={o}
                variant="pill"
                active={occasion === o}
                onClick={() => setOccasion(prev => (prev === o ? "" : o))}
              >
                {o}
              </Chip>
            ))}
          </div>
          <FloatField
            id="rv-notes"
            label="Preguntas o pedidos especiales…"
            multiline
            rows={4}
            value={form.notes}
            onChange={onText("notes")}
          />
        </Step>
      </div>

      <Summary
        eyebrow="Resumen"
        title="Tu reserva"
        rows={rows}
        progress={completed / 5}
      >
        <Actions label="Reservar por WhatsApp" onWhatsApp={handleWhatsApp} />
      </Summary>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════
// EVENT FORM
// ═════════════════════════════════════════════════════════════════
const INITIAL_EVENT: EventData = {
  name: "", email: "", phone: "", eventType: "", date: "", guests: "", budget: "", requirements: "",
};

function EventForm() {
  const [form,   setForm]   = useState<EventData>(INITIAL_EVENT);
  const [errors, setErrors] = useState<Errors<EventData>>({});
  const [status, setStatus] = useState<FormStatus>("idle");

  const patch = (values: Partial<EventData>) => {
    setForm(p => ({ ...p, ...values }));
    setErrors(p => {
      const next = { ...p };
      (Object.keys(values) as (keyof EventData)[]).forEach(k => delete next[k]);
      return next;
    });
  };

  const onText = (key: "name" | "email" | "phone" | "requirements" | "date") =>
    (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      patch({ [key]: e.target.value } as Partial<EventData>);

  const validate = (): boolean => {
    const e: Errors<EventData> = {};
    if (!form.eventType)        e.eventType = "Elegí el tipo de evento.";
    if (!form.date)             e.date      = "Elegí una fecha.";
    if (!form.guests)           e.guests    = "Indicá la cantidad de invitados.";
    if (!form.name.trim())      e.name      = "Ingresá tu nombre.";
    if (form.email.trim() && !EMAIL_RE.test(form.email)) e.email = "Revisá que el email esté bien escrito.";
    setErrors(e);
    const ok = Object.keys(e).length === 0;
    if (!ok) scrollToFirstError();
    return ok;
  };

  const [waUrl, setWaUrl] = useState("");

  const handleWhatsApp = () => {
    if (!validate()) return;
    const url = buildWhatsAppEventMessage(form);
    setWaUrl(url);
    openWhatsApp(url);
    setStatus("sent");
  };

  const reset = () => {
    setForm(INITIAL_EVENT);
    setErrors({});
    setStatus("idle");
  };

  if (status === "sent") {
    return <SuccessMessage type="evento" name={form.name} waUrl={waUrl} onEdit={() => setStatus("idle")} onReset={reset} />;
  }

  const completed = [
    form.eventType,
    form.date,
    form.guests,
    form.name.trim(),
  ].filter(Boolean).length;

  const rows: SummaryRow[] = [
    { label: "Evento",    value: form.eventType || "—" },
    { label: "Fecha",     value: form.date ? formatDate(form.date) : "—" },
    { label: "Invitados", value: form.guests ? `${form.guests} personas` : "—" },
    { label: "Propuesta", value: PROPOSALS.find(b => b.value === form.budget)?.label ?? "—" },
    { label: "Nombre",    value: form.name.trim() || "—" },
  ];

  return (
    <>
      <div className="rv-process">
        {PROCESS.map((p, i) => (
          <motion.div className="rv-process__item" key={p.num} {...fadeUp(i * 0.1)}>
            <span className="rv-process__num">{p.num}</span>
            <h4 className="rv-process__title">{p.title}</h4>
            <p className="rv-process__text">{p.text}</p>
          </motion.div>
        ))}
      </div>

      <div className="rv-panel">
        <div className="rv-panel__form">

          <Step
            num="01"
            title="¿Qué querés celebrar?"
            desc="Wallace es el lugar ideal para tus celebraciones: cumpleaños, aniversarios, reuniones especiales o una noche distinta con tu grupo."
          >
            <div className={`rv-tags rv-tags--lg ${errors.eventType ? "is-error" : ""}`}>
              {EVENT_TYPES.map(t => (
                <Chip key={t} variant="pill" active={form.eventType === t} onClick={() => patch({ eventType: t })}>
                  {t}
                </Chip>
              ))}
            </div>
            <FieldError msg={errors.eventType} />
          </Step>

          <Step
            num="02"
            title="¿Cuándo y cuántos son?"
            desc="Elegí la fecha y una cantidad aproximada de invitados. Si son muchos, lo charlamos y buscamos juntos la mejor forma de recibirlos."
          >
            <div className="rv-grid-2 rv-grid-2--date">
              <FloatField
                id="ev-date"
                label="Fecha del evento"
                type="date"
                staticLabel
                min={localDateString()}
                value={form.date}
                onChange={onText("date")}
                error={errors.date}
              />
              <div className="rv-datehint" aria-live="polite">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={form.date || "empty"}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.4, ease: EASE }}
                  >
                    {form.date
                      ? `${formatDate(form.date)}${isSaturday(form.date) ? " · Noche de Cena Show" : ""}`
                      : "Elegí una fecha"}
                  </motion.span>
                </AnimatePresence>
              </div>
            </div>

            <div className={`rv-ranges ${errors.guests ? "is-error" : ""}`}>
              <div className="rv-slots__head">
                <span>Invitados</span>
                <span>Personas</span>
              </div>
              <div className="rv-ranges__grid">
                {GUEST_RANGES.map(g => (
                  <Chip key={g.value} active={form.guests === g.value} onClick={() => patch({ guests: g.value })}>
                    {g.label}
                  </Chip>
                ))}
              </div>
              <FieldError msg={errors.guests} />
            </div>
          </Step>

          <Step
            num="03"
            optional
            title="¿Qué tenés en mente?"
            desc="Una idea general nos ayuda a armarte una propuesta a medida desde el principio. No te compromete a nada."
          >
            <div className="rv-budget">
              {PROPOSALS.map(b => (
                <button
                  type="button"
                  key={b.value}
                  aria-pressed={form.budget === b.value}
                  className={`rv-budget__row ${form.budget === b.value ? "is-active" : ""}`}
                  onClick={() => patch({ budget: form.budget === b.value ? "" : b.value })}
                >
                  <span className="rv-budget__label">{b.label}</span>
                  <span className="rv-budget__mark" aria-hidden="true" />
                </button>
              ))}
            </div>
          </Step>

          <Step
            num="04"
            title="Tus datos de contacto"
            desc="Seguimos la charla por WhatsApp para definir todos los detalles. El email y el teléfono son opcionales."
          >
            <div className="rv-grid-2">
              <FloatField id="ev-name"  label="Nombre y apellido" value={form.name}  onChange={onText("name")}  error={errors.name}  autoComplete="name" />
              <FloatField id="ev-email" label="Email (opcional)" type="email" value={form.email} onChange={onText("email")} error={errors.email} autoComplete="email" />
            </div>
            <div className="rv-grid-2">
              <FloatField id="ev-phone" label="Teléfono (opcional)" type="tel" value={form.phone} onChange={onText("phone")} error={errors.phone} autoComplete="tel" />
            </div>
          </Step>

          <Step
            num="05"
            optional
            title="Contanos más"
            desc="Decoración, música, torta, menú sin TACC o vegetariano: cuanto más sepamos, más personal va a ser tu evento."
          >
            <FloatField
              id="ev-req"
              label="Pedidos y detalles especiales…"
              multiline
              rows={5}
              value={form.requirements}
              onChange={onText("requirements")}
            />
          </Step>
        </div>

        <Summary
          eyebrow="Resumen"
          title="Tu evento"
          rows={rows}
          progress={completed / 4}
        >
          <Actions label="Consultar por WhatsApp" onWhatsApp={handleWhatsApp} />
        </Summary>
      </div>
    </>
  );
}

// ═════════════════════════════════════════════════════════════════
// FORM PRIMITIVES
// ═════════════════════════════════════════════════════════════════
function Step({
  num, title, desc, optional, children,
}: {
  num      : string;
  title    : string;
  desc?    : string;
  optional?: boolean;
  children : ReactNode;
}) {
  return (
    <motion.div className="rv-step" role="group" aria-label={title} {...fadeUp(0)}>
      <div className="rv-step__aside">
        <span className="rv-step__num">{num}</span>
      </div>
      <div className="rv-step__body">
        <header className="rv-step__head">
          <h3 className="rv-step__title">
            {title}
            {optional && <span className="rv-step__opt">Opcional</span>}
          </h3>
          {desc && <p className="rv-step__desc">{desc}</p>}
        </header>
        {children}
      </div>
    </motion.div>
  );
}

function FloatField({
  id, label, value, onChange, type = "text", error, multiline, rows = 3, autoComplete, staticLabel, min,
}: {
  id          : string;
  label       : string;
  value       : string;
  onChange    : (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  type?       : string;
  error?      : string;
  multiline?  : boolean;
  rows?       : number;
  autoComplete?: string;
  staticLabel?: boolean;
  min?        : string;
}) {
  return (
    <div className={`rv-float ${staticLabel ? "rv-float--static" : ""} ${error ? "is-error" : ""}`}>
      {multiline ? (
        <textarea id={id} rows={rows} value={value} onChange={onChange} placeholder=" " />
      ) : (
        <input
          id={id}
          type={type}
          value={value}
          onChange={onChange}
          placeholder=" "
          autoComplete={autoComplete}
          min={min}
          aria-invalid={!!error}
        />
      )}
      <label htmlFor={id}>{label}</label>
      <span className="rv-float__line" aria-hidden="true" />
      <FieldError msg={error} />
    </div>
  );
}

function FieldError({ msg }: { msg?: string }) {
  return (
    <AnimatePresence>
      {msg && (
        <motion.span
          className="rv-error"
          role="alert"
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.3 }}
        >
          {msg}
        </motion.span>
      )}
    </AnimatePresence>
  );
}

function Chip({
  active, disabled, onClick, children, variant,
}: {
  active?  : boolean;
  disabled?: boolean;
  onClick  : () => void;
  children : ReactNode;
  variant? : "pill";
}) {
  return (
    <button
      type="button"
      className={`rv-chip ${variant ? `rv-chip--${variant}` : ""} ${active ? "is-active" : ""}`}
      aria-pressed={!!active}
      disabled={disabled}
      onClick={onClick}
    >
      <span>{children}</span>
    </button>
  );
}

function GuestCounter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const idx     = Math.max(0, GUEST_OPTIONS.indexOf(value));
  const display = value === "21+" ? "20+" : value;
  const last    = GUEST_OPTIONS.length - 1;

  return (
    <div className="rv-counter">
      <button
        type="button"
        className="rv-counter__btn"
        onClick={() => onChange(GUEST_OPTIONS[Math.max(0, idx - 1)])}
        disabled={idx === 0}
        aria-label="Menos personas"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.2"><path d="M5 12h14" /></svg>
      </button>

      <div className="rv-counter__center">
        <div className="rv-counter__value" aria-live="polite">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={display}
              initial={{ y: "100%", opacity: 0 }}
              animate={{ y: "0%", opacity: 1 }}
              exit={{ y: "-100%", opacity: 0 }}
              transition={{ duration: 0.55, ease: EASE }}
            >
              {display}
            </motion.span>
          </AnimatePresence>
        </div>
        <span className="rv-counter__label">{value === "1" ? "Persona" : "Personas"}</span>
      </div>

      <button
        type="button"
        className="rv-counter__btn"
        onClick={() => onChange(GUEST_OPTIONS[Math.min(last, idx + 1)])}
        disabled={idx === last}
        aria-label="Más personas"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.2"><path d="M12 5v14M5 12h14" /></svg>
      </button>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════
// SUMMARY + ACTIONS
// ═════════════════════════════════════════════════════════════════
function Summary({
  eyebrow, title, rows, progress, extra, children,
}: {
  eyebrow : string;
  title   : string;
  rows    : SummaryRow[];
  progress: number;
  extra?  : ReactNode;
  children: ReactNode;
}) {
  return (
    <aside className="rv-summary">
      <div className="rv-summary__inner">
        <span className="rv-index">{eyebrow}</span>
        <h3 className="rv-summary__title">{title}</h3>
        {extra}

        <dl className="rv-summary__list">
          {rows.map(r => (
            <div className="rv-summary__row" key={r.label}>
              <dt>{r.label}</dt>
              <dd>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={r.value}
                    className={r.value === "—" ? "is-empty" : ""}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.35, ease: EASE }}
                  >
                    {r.value}
                  </motion.span>
                </AnimatePresence>
              </dd>
            </div>
          ))}
        </dl>

        <div className="rv-progress">
          <div className="rv-progress__meta">
            <span>Completado</span>
            <span>{Math.round(progress * 100)}%</span>
          </div>
          <div className="rv-progress__track">
            <motion.div
              className="rv-progress__fill"
              initial={false}
              animate={{ scaleX: progress }}
              transition={{ duration: 0.9, ease: EASE }}
            />
          </div>
        </div>

        {children}
      </div>
    </aside>
  );
}

function Actions({ label, onWhatsApp }: { label: string; onWhatsApp: () => void }) {
  return (
    <div className="rv-actions">
      <button type="button" className="rv-btn rv-btn--wp rv-btn--wp-solid" onClick={onWhatsApp}>
        <span className="rv-btn__wp">
          <WhatsAppIcon />
          {label}
        </span>
        <ArrowIcon />
      </button>

      <p className="rv-actions__legal">
        Al tocar el botón se abre WhatsApp con tu mensaje ya escrito: solo tenés que
        enviarlo. La reserva queda confirmada cuando te respondemos por ese chat.
      </p>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════
// SUCCESS
// ═════════════════════════════════════════════════════════════════
function SuccessMessage({
  type, name, waUrl, onEdit, onReset,
}: {
  type   : Tab;
  name   : string;
  waUrl  : string;
  onEdit : () => void;
  onReset: () => void;
}) {
  const firstName = name.trim().split(" ")[0];
  return (
    <motion.div
      className="rv-success"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.6 }}
    >
      <svg className="rv-success__mark" viewBox="0 0 80 80" aria-hidden="true">
        <motion.circle
          cx="40" cy="40" r="38"
          fill="none" stroke="currentColor" strokeWidth="1"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.4, ease: EASE }}
        />
        <motion.path
          d="M26 41 L36 51 L55 31"
          fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.7, ease: EASE, delay: 1 }}
        />
      </svg>

      <span className="rv-index">Último paso</span>

      <h2 className="rv-success__title">
        <RevealLines
          immediate
          delay={0.4}
          lines={[
            { text: "¡Gracias" },
            { text: firstName ? `${firstName}!` : "por elegirnos!", accent: true },
          ]}
        />
      </h2>

      <motion.p
        className="rv-success__desc"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1, ease: EASE, delay: 0.9 }}
      >
        {type === "reserva"
          ? "Te abrimos WhatsApp con tu reserva ya escrita. Tocá «Enviar» en el chat y te confirmamos a la brevedad. ¡Te esperamos en Wallace!"
          : "Te abrimos WhatsApp con tu consulta ya escrita. Tocá «Enviar» en el chat y seguimos la charla por ahí para armar tu evento a medida."}
      </motion.p>

      <motion.div
        className="rv-success__actions"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.2 }}
      >
        <a className="rv-btn rv-btn--wp rv-btn--wp-solid" href={waUrl} target="_blank" rel="noopener noreferrer">
          <span className="rv-btn__wp">
            <WhatsAppIcon />
            ¿No se abrió? Abrir WhatsApp
          </span>
          <ArrowIcon />
        </a>
        <button className="rv-btn rv-btn--ghost" onClick={onEdit}>
          <span>Modificar datos</span>
          <ArrowIcon />
        </button>
        <button className="rv-success__reset" onClick={onReset}>
          Empezar de nuevo
        </button>
      </motion.div>
    </motion.div>
  );
}

// ═════════════════════════════════════════════════════════════════
// FAQ
// ═════════════════════════════════════════════════════════════════
function Faq() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <section className="rv-faq">
      <div className="rv-faq__head">
        <motion.span className="rv-index" {...fadeUp(0)}>(04) — Bueno saber</motion.span>
        <h2 className="rv-faq__title">
          <RevealLines lines={[{ text: "Preguntas" }, { text: "frecuentes", accent: true }]} />
        </h2>
        <motion.p className="rv-faq__lead" {...fadeUp(0.2)}>
          Todo lo importante sobre tu reserva, en un solo lugar. ¿Tenés una duda que
          no está acá? Escribinos y te respondemos personalmente.
        </motion.p>
      </div>

      <div className="rv-faq__list">
        {FAQ_ITEMS.map((item, i) => {
          const isOpen = open === i;
          return (
            <motion.div className={`rv-faq__item ${isOpen ? "is-open" : ""}`} key={item.q} {...fadeUp(i * 0.06)}>
              <button
                className="rv-faq__q"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : i)}
              >
                <span className="rv-faq__num">{String(i + 1).padStart(2, "0")}</span>
                <span className="rv-faq__text">{item.q}</span>
                <span className="rv-faq__icon" aria-hidden="true" />
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    className="rv-faq__body"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.6, ease: EASE }}
                  >
                    <p>{item.a}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════
// CONTACT BAND
// ═════════════════════════════════════════════════════════════════
function ContactBand() {
  return (
    <section className="rv-contact">
      <motion.span className="rv-index" {...fadeUp(0)}>(05) — Contacto</motion.span>
      <h2 className="rv-contact__title">
        <RevealLines lines={[{ text: "¿Preferís" }, { text: "hablar?", accent: true }]} />
      </h2>

      <div className="rv-contact__grid">
        <motion.div className="rv-contact__col rv-contact__col--wide" {...fadeUp(0.1)}>
          <span className="rv-contact__label">Teléfono</span>
          <a className="rv-contact__phone rv-link" href={PHONE_HREF}>{PHONE_DISPLAY}</a>
        </motion.div>
        <motion.div className="rv-contact__col" {...fadeUp(0.2)}>
          <span className="rv-contact__label">Email</span>
          <a className="rv-link" href={`mailto:${EMAIL}`}>{EMAIL}</a>
        </motion.div>
        <motion.div className="rv-contact__col" {...fadeUp(0.3)}>
          <span className="rv-contact__label">Dirección</span>
          <span>{ADDRESS_LINE1}<br />{ADDRESS_LINE2}</span>
        </motion.div>
        <motion.div className="rv-contact__col" {...fadeUp(0.4)}>
          <span className="rv-contact__label">Horarios</span>
          <span>
            Todos los días · 12:00 – 23:30<br />
            <span className="rv-contact__accent">Sábados · Cena Show</span>
          </span>
        </motion.div>
      </div>
    </section>
  );
}

// ═════════════════════════════════════════════════════════════════
// ICONS
// ═════════════════════════════════════════════════════════════════
function ArrowIcon() {
  return (
    <svg className="rv-btn__arrow" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
      <path d="M4 12h16M14 6l6 6-6 6" />
    </svg>
  );
}

function ArrowDownIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
      <path d="M12 4v16M6 14l6 6 6-6" />
    </svg>
  );
}

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
}