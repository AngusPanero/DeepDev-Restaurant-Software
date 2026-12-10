import "./footer.css";
import { UseTheme } from "../contexts/ThemeContext";

// ═════════════════════════════════════════════════════════════════
// CONFIG
// ═════════════════════════════════════════════════════════════════
const PHONE_DISPLAY = "0291 474-5321";
const PHONE_HREF    = "tel:+542914745321";
const EMAIL         = "wallacevillaventana@gmail.com"; // ← reemplazá por el mail real de Wallace
const MAP_EMBED     = "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3140.678124621841!2d-61.93136562332922!3d-38.077876549179926!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x95ecf2d6362beded%3A0x5f08d87f620f8900!2sWallace%20Restaurante!5e0!3m2!1ses-419!2sar!4v1792772627414!5m2!1ses-419!2sar";

const Footer = () => {
  const { theme } = UseTheme();

  return (
    <footer className={`footer ${theme === "dark" ? "theme-dark" : "theme-light"}`}>

      {/* ── TOP ── */}
      <div className="footer-top">

        {/* BRAND */}
        <div className="footer-brand">
          <p className="footer-brand__eyebrow">Restaurante · Villa Ventana · Desde 2017</p>
          <h2 className="footer-brand__name">Wallace<br /><em style={{ fontStyle: "normal" }}>Villa Ventana</em></h2>
          <p className="footer-brand__desc">
            Un emprendimiento familiar en el corazón de Villa Ventana. Cocina casera,
            cerveza artesanal y buena música — para vivir la experiencia Wallace.
          </p>
          <div className="footer-brand__divider" />
          <address className="footer-brand__address">
            Av. Cruz del Sur s/n, Paseo Sierras al Sur, local 9<br />
            Villa Ventana (8163), Buenos Aires<br />
            Argentina
          </address>
          <div className="footer-brand__contacts">
            <a href={PHONE_HREF}>{PHONE_DISPLAY}</a>
            <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
          </div>
        </div>

        {/* NAVEGACIÓN */}
        <div className="footer-section">
          <h4 className="footer-title">Navegación</h4>
          <ul className="footer-list">
            <li><a href="/">Inicio</a></li>
            <li><a href="/company">Nosotros</a></li>
            <li><a href="/reservations">Reservas</a></li>
            <li><a href="/shows">Shows</a></li>
            <li><a href="/menu">Menú</a></li>
            <li><a href="/wines">Tragos & Bebidas</a></li>
          </ul>
        </div>

        {/* HORARIOS */}
        <div className="footer-section">
          <h4 className="footer-title">Horarios</h4>
          <ul className="footer-hours">
            <li>
              <span className="footer-hours__day">Lunes a domingo</span>
              <span className="footer-hours__time">12:00 – 23:30</span>
            </li>
            <li>
              <span className="footer-hours__day">Sábados</span>
              <span className="footer-hours__time">Cena Show</span>
            </li>
          </ul>
          <p className="footer-section__note">
            Eventos privados y grupos con reserva previa.
          </p>
        </div>

      </div>

      {/* ── MAP ── */}
      <div className="footer-map">
        <iframe
          src={MAP_EMBED}
          allowFullScreen
          loading="lazy"
          title="Ubicación de Wallace Restaurante"
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>

      {/* ── BOTTOM ── */}
      <div className="footer-bottom">
        <span className="footer-bottom__copy">
          © {new Date().getFullYear()} Wallace Restaurante · Todos los derechos reservados
          {" · "}Desarrollado por{" "}
          <a
            href="https://www.deepdev.com.ar"
            target="_blank"
            rel="noopener noreferrer"
            className="footer-dev-link"
          >
            DeepDev Studios
          </a>
        </span>
        <div className="footer-legal">
          <a href="/policy-terms">Términos y condiciones</a>
          <a href="/policy-privacy">Política de privacidad</a>
          <a href="/policy-cookies">Política de Cookie</a>
        </div>
      </div>

    </footer>
  );
};

export default Footer;