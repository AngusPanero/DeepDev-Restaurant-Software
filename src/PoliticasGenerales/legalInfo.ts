/* ═══════════════════════════════════════════════════════════════════════════
   DATOS LEGALES DEL RESTAURANTE (una instalación = un restaurante)
   ─────────────────────────────────────────────────────────────────────────
   1. País: descomentá UNA de las dos líneas de PAIS. Cambia qué leyes,
      autoridades y obligaciones muestran Términos, Privacidad y Cookies.
   2. Datos fiscales y de contacto: SIEMPRE desde el .env del front (VITE_LEGAL_*).
      Son datos públicos (van en las páginas legales), por eso pueden ser VITE_.
      Mientras falte alguno, se ve "PENDIENTE: …" resaltado para no publicarlo así.
   3. Las versiones de cada documento viven arriba de cada página
      (TERMS_VERSION, PRIVACY_VERSION, COOKIES_VERSION). Si cambiás un texto,
      subí la versión ahí Y en LEGAL_DOCUMENTS del back (LegalConsentSchema.js).
   ═══════════════════════════════════════════════════════════════════════════ */

// ── País del restaurante: descomentá UNO ─────────────────────────────────────
export const PAIS = "ES" as "ES" | "CH"; // España (RGPD + LOPDGDD, LSSI, consumidores TRLGDCU, AEPD)
// export const PAIS = "CH" as "ES" | "CH"; // Suiza (nDSG, UWG, OR, EDÖB)

// Lee una variable del .env; si falta, queda marcada como pendiente
const env = (key: string, pendiente: string): string => {
    const value = String((import.meta.env as Record<string, string | undefined>)[key] ?? "").trim();
    return value || `PENDIENTE: ${pendiente}`;
};
// Opcional: si falta, queda vacío (no se muestra la fila)
const opt = (key: string): string => String((import.meta.env as Record<string, string | undefined>)[key] ?? "").trim();

export const TITULAR = {
    // Razón social (sociedad) o nombre y apellidos (autónomo / Einzelunternehmen)
    razonSocial: env("VITE_LEGAL_RAZON_SOCIAL", "razón social del restaurante"),
    // España: NIF/CIF (B12345678) · Suiza: UID (CHE-123.456.789)
    idFiscal: env("VITE_LEGAL_ID_FISCAL", PAIS === "CH" ? "número UID (CHE-…)" : "NIF"),
    // Suiza: número de MWST si está inscripto ("CHE-123.456.789 MWST"); España: dejalo vacío
    iva: opt("VITE_LEGAL_IVA"),
    domicilio: env("VITE_LEGAL_DOMICILIO", "domicilio social"),
    // España: "Registro Mercantil de Madrid, tomo X, folio Y, hoja M-Z" · Suiza: "Handelsregister des Kantons Zürich"
    registro: opt("VITE_LEGAL_REGISTRO"),
    // Ciudad de los tribunales (la del domicilio)
    jurisdiccion: env("VITE_LEGAL_JURISDICCION", "ciudad del domicilio"),
};

export const CONTACTO = {
    restaurante: env("VITE_LEGAL_NOMBRE_COMERCIAL", "nombre del restaurante"),
    email: env("VITE_LEGAL_EMAIL", "email de contacto"),
    // Email para ejercer los derechos de datos (si no se carga, usa el de contacto)
    emailPrivacidad: opt("VITE_LEGAL_EMAIL_PRIVACIDAD") || env("VITE_LEGAL_EMAIL", "email de contacto"),
    telefono: env("VITE_LEGAL_TELEFONO", "teléfono"),
    web: env("VITE_LEGAL_WEB", "dominio de la web"),
};

// Proveedor técnico: desarrolla y mantiene la plataforma (no presta el servicio
// del restaurante ni decide sobre sus datos o sus cobros). Datos fiscales del .env.
export const TECNICO = {
    nombre: opt("VITE_LEGAL_TECNICO_NOMBRE") || "DeepDev Studio",
    razonSocial: env("VITE_LEGAL_TECNICO_RAZON_SOCIAL", "titular de DeepDev Studio"),
    nif: env("VITE_LEGAL_TECNICO_NIF", "NIF de DeepDev Studio"),
    domicilio: env("VITE_LEGAL_TECNICO_DOMICILIO", "domicilio fiscal de DeepDev Studio en España"),
    email: opt("VITE_LEGAL_TECNICO_EMAIL") || "contact@deepdevstudio.com",
    web: opt("VITE_LEGAL_TECNICO_WEB") || "www.deepdev.com.ar",
    // Días de garantía técnica desde el lanzamiento (después: mantenimiento mensual acordado)
    garantiaDias: opt("VITE_LEGAL_TECNICO_GARANTIA_DIAS") || "25",
};

// Proveedores que se nombran en la política de privacidad
export const PROVEEDORES = {
    tecnico: TECNICO.nombre,                                                 // desarrolla y mantiene el software
    correo: opt("VITE_LEGAL_PROVEEDOR_CORREO") || "Google Workspace (Gmail)", // SMTP de los mails
    region: opt("VITE_LEGAL_REGION_DATOS") || "Unión Europea (Fráncfort)",    // región de MongoDB Atlas y Render
};

// Rutas de las páginas legales (las mismas del router)
export const RUTA_TERMINOS = "/policy-terms";
export const RUTA_PRIVACIDAD = "/policy-privacy";
export const RUTA_COOKIES = "/policy-cookies";

// Valores que se pueden usar dentro de los textos como {clave}
export const PLACEHOLDERS: Record<string, string> = {
    titular: TITULAR.razonSocial,
    idFiscal: TITULAR.idFiscal,
    iva: TITULAR.iva || "—",
    domicilio: TITULAR.domicilio,
    registro: TITULAR.registro || "—",
    jurisdiccion: TITULAR.jurisdiccion,
    restaurante: CONTACTO.restaurante,
    email: CONTACTO.email,
    emailPrivacidad: CONTACTO.emailPrivacidad,
    telefono: CONTACTO.telefono,
    web: CONTACTO.web,
    tecnico: TECNICO.nombre,
    tecnicoTitular: TECNICO.razonSocial,
    tecnicoNif: TECNICO.nif,
    tecnicoDomicilio: TECNICO.domicilio,
    tecnicoEmail: TECNICO.email,
    tecnicoWeb: TECNICO.web,
    garantiaDias: TECNICO.garantiaDias,
    correo: PROVEEDORES.correo,
    region: PROVEEDORES.region,
    terminos: RUTA_TERMINOS,
    privacidad: RUTA_PRIVACIDAD,
    cookies: RUTA_COOKIES,
};

export const esPendiente = (valor: string) => valor.startsWith("PENDIENTE");