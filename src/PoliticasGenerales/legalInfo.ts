/* ═══════════════════════════════════════════════════════════════════════════
   DATOS LEGALES DE DEEPDEV STUDIO
   - La sede fiscal y tributaria es España: los datos del titular son los del
     alta en España. Mientras digan "PENDIENTE", se ven resaltados en la página
     para que no se publiquen así.
   - Las versiones de cada documento NO están acá: viven arriba de cada página
     (TERMS_VERSION, PRIVACY_VERSION, COOKIES_VERSION) para cambiarlas junto
     con el texto. Recordá subir la misma versión en LEGAL_DOCUMENTS del back.
   ═══════════════════════════════════════════════════════════════════════════ */

export const TITULAR = {
    // Persona física (autónomo): nombre y apellidos. Sociedad: razón social.
    nombre: "PENDIENTE: nombre y apellidos o razón social",
    nif: "PENDIENTE: NIF",
    domicilio: "PENDIENTE: domicilio fiscal en España",
    // Solo si es sociedad: "Registro Mercantil de …, tomo X, folio Y, hoja Z". Si no, vacío.
    registroMercantil: "",
    // Ciudad de los juzgados para clientes empresa (la del domicilio fiscal)
    jurisdiccion: "PENDIENTE: ciudad del domicilio fiscal",
};

export const CONTACTO = {
    marca: "DeepDev Studio",
    email: "contact@deepdevstudio.com",
    web: "www.deepdev.com.ar",
    telAR: "+54 9 11 7118 7463",
    telES: "+34 622 777 426",
    telCH: "+41 77 928 10 82",
};

// Rutas de las páginas legales (las mismas del router)
export const RUTA_TERMINOS = "/policy-terms";
export const RUTA_PRIVACIDAD = "/policy-privacy";
export const RUTA_COOKIES = "/policy-cookies";

// Valores que se pueden usar dentro de los textos como {clave}
export const PLACEHOLDERS: Record<string, string> = {
    titular: TITULAR.nombre,
    nif: TITULAR.nif,
    domicilio: TITULAR.domicilio,
    registro: TITULAR.registroMercantil,
    jurisdiccion: TITULAR.jurisdiccion,
    marca: CONTACTO.marca,
    email: CONTACTO.email,
    web: CONTACTO.web,
    telAR: CONTACTO.telAR,
    telES: CONTACTO.telES,
    telCH: CONTACTO.telCH,
    terminos: RUTA_TERMINOS,
    privacidad: RUTA_PRIVACIDAD,
    cookies: RUTA_COOKIES,
};

export const esPendiente = (valor: string) => valor.startsWith("PENDIENTE");