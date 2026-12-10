import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

interface ProviderProps {
  children: ReactNode;
}

export interface Translation {
    landing?: LandingTexts;
    home: {
        reinventing: string;
        boost: string;
        real: string;
        ai: string;
        automate: string;
    };
    products: {
        webTitle: string;
        webText: string;
        appTitle: string;
        appText: string;
        customTitle: string;
        customText: string;
        AiTitle: string;
        AiText: string;
        automationTitle: string;
        automationText: string;
    };
    company: {
        dna: string;
        dnaTitle: string;
        dnaText: string;
        projects: string;
        uptime: string;
        support: string;
        title2022: string;
        text2022: string;
        title2024: string;
        text2024: string;
        title2026: string;
        text2026: string;
        global: string;
        globalTitle: string;
        globalText: string;
        flagSpain: string;
        flagArgentina: string;
        talk: string;
        talkButton: string;
    };
    raffles: {
        premiere: string;
        premiereTitle: string;
        premiereText: string;
        performance: string;
        performanceText: string;
        design: string;
        designText: string;
        raffleTitle: string;
        raffleText: string;
        days: string;
        hours: string;
        minutes: string;
        seconds: string;
        name: string;
        email: string;
        project: string;
        conditions: object;
        error: string
        processing: string
        verify: string
        analyzing: string
        status: string
        registered: string,
        thanks: object,
        premio: string,
        buttonBack: string,
        button: string;
    };
    contact: {
        name: string;
        lastName: string;
        companyName: string;
        role: string;
        email: string;
        phone: string;
        project: string,
        projectOption: string,
        projectNew: string;
        projectRedisign: string;
        current: string;
        type: string[];
        projectGoal: string[];
        range: string[];
        available: string[];
        descriptionPlace: string[];
        button: string;
    };
    nav: {
        promo: string;
        products: string;
        sales: string;
        company: string;
        raffles: string;
        contact: string;
        login: string;
    };
    login: {
        title: string;
        text: string;
        email: string;
        password: string;
        button: string;
        register: {
            before: string;
            after: string;
        },
        forgot: string;
    };
    register:{
        title: string
        email: string
        password: string
        verifyPassword: string
        passMismatch: string
        passError: string
        btnRegister: string
        footerText: string
        footerLink: string
        reqMinChars: string
        reqUpper: string
        reqNumber: string
        reqSpecial: string
        errorRegister: string
    };
    footer: {
        deepdev: string[];
        navigation: string[];
        expertise: string[];
        connect: string[];
        rights: string;
        privacy: string;
        terms: string;
        navigationTitle: string,
        expertiseTitle: string,
        connectTitle: string,
    };
    language: string;
    raffleTerm:{
        terms_title: string;
        terms_subtitle: string
        term1_title: string;
        term1_text: string;   
        term2_title: string;
        term2_text: string;   
        term3_title: string;
        term3_text: string;   
        term4_title: string;
        term4_text: string;   
        term5_title: string;
        term5_text: string;   
        terms_footer: string;
    };
    error404:{
        title: string
        errorMessage: string
    };
    cookies: {
    title: string;
    intro: string;
    questionWhat: string;
    answerWhat: string;
    questionTypes: string;
    typeEssential: string;
    typePerformance: string;
    typeFunctionality: string;
    typeThirdParty: string;
    questionManage: string;
    answerManage: string;
    };
    sessionErrors: {
        loginBanned: string,
        loginTooManyAttempts: string
        loginInvalidCredentials: string
        loginAttemptsLeft: string
        loginGeneralError: string
        resetEmailRequired: string
        resetEmailSent: string
        resetUserNotFound: string
        resetInvalidEmail: string
        resetTooManyRequests: string
        logoutError: string
        }
}

export interface TextsConfig {
    [key: string]: Translation; 
}

export interface LanguageContextType {
    language: string;
    texts: TextsConfig; 
    handleLanguage: (lang: string) => void;
}
/* ============================================================
   HOME (nueva web) — textos por región + detección de país
   Idiomas activos del Home: es-AR, es-ES, de-CH, en, fr, it.
   Los idiomas anteriores (en, es, it, fr, de, ru) siguen intactos.
   ============================================================ */
export type LandingLocale = "es-AR" | "es-ES" | "de-CH" | "en" | "fr" | "it";

export interface LandingStep {
    title: string;
    text: string;
}

export interface LandingTexts {
    lang: { title: string; detected: string; detectedUnknown: string; suggested: string; confirm: string; note: string };
    hero: { eyebrow: string; title: string[]; text: string; cta: string; ctaSecondary: string; scroll: string };
    manifesto: { kicker: string; text: string };
    identity: { kicker: string; title: string; steps: LandingStep[] };
    power: { kicker: string; title: string; steps: LandingStep[] };
    global: { kicker: string; title: string; text: string; cities: string[]; live: string };
    stats: { kicker: string; items: { value: string; label: string }[] };
    cta: { kicker: string; title: string; text: string; button: string };
    aria: { hero: string; identity: string; power: string; global: string };
    lab: {
        kicker: string;
        title: string;
        text: string;
        hint: string;
        madeWith: string;
        open: string;
        close: string;
        reset: string;
        experiments: { name: string; text: string; hint: string; tech: string[] }[];
        controls: {
            gravity: string;
            bounce: string;
            drop: string;
            depth: string;
            split: string;
            join: string;
            placeholder: string;
            samples: string[];
            height: string;
            best: string;
            level: string;
            time: string;
            place: string;
            speed: string;
            damping: string;
            rainOn: string;
            rainOff: string;
            calm: string;
            newMaze: string;
            start: string;
            soundOn: string;
            soundOff: string;
            status: { towerReady: string; towerPlay: string; towerPerfect: string; towerOver: string; mazePlay: string; mazeWin: string; simonIdle: string; simonWatch: string; simonTurn: string; simonFail: string };
        };
        stack: { kicker: string; title: string; layers: { name: string; tools: string[]; text: string }[] };
        cta: { title: string; button: string };
        aria: { hero: string; stack: string; experiment: string };
    };
    about: {
        kicker: string;
        title: string;
        text: string;
        facts: { label: string; value: string }[];
        origin: { kicker: string; title: string; paragraphs: string[] };
        mission: { kicker: string; text: string; values: { title: string; text: string }[] };
        why: { kicker: string; title: string; items: { title: string; text: string }[] };
        process: { kicker: string; title: string; steps: { title: string; text: string }[] };
        presence: { kicker: string; title: string; text: string; offices: { city: string; country: string; role: string }[] };
        cta: { title: string; primary: string; secondary: string };
        aria: { process: string; presence: string };
    };
    products: {
        kicker: string;
        title: string;
        text: string;
        indexLabel: string;
        productsKicker: string;
        products: { name: string; tagline: string; text: string; points: string[] }[];
        rocket: { kicker: string; title: string; text: string; liftoff: string; altitude: string; phases: { title: string; text: string }[] };
        cta: { title: string; button: string };
        aria: { products: string; rocket: string };
    };
    contact: {
        kicker: string;
        title: string;
        text: string;
        mailLabel: string;
        fields: { name: string; lastName: string; email: string; country: string; phone: string; budget: string; message: string };
        placeholders: { name: string; lastName: string; email: string; country: string; phone: string; message: string };
        budgetNote: string;
        upTo: string;
        from: string;
        errors: { required: string; email: string; phone: string; country: string; budget: string; message: string; consent: string };
        consent: string;
        privacyLink: string;
        termsLink: string;
        progress: string;
        progressOf: string;
        submit: string;
        sending: string;
        successTitle: string;
        successText: string;
        again: string;
        errorSend: string;
        privacy: string;
        aria: string;
    };
    session: {
        registerCreatedSent: string;
        registerCreatedRateLimited: string;
        registerCreated: string;
        registerExists: string;
        registerInvalid: string;
        registerTooMany: string;
        registerError: string;
        registerLegalRequired: string;
        loginTooMany: string;
        loginTooManyNoTime: string;
        loginBanned: string;
        loginNotFound: string;
        loginNotVerifiedSent: string;
        loginNotVerifiedRateLimited: string;
        loginNotVerified: string;
        loginInvalid: string;
        loginInvalidLeft: string;
        loginError: string;
        pinLabel: string;
        pinHint: string;
        pinChecking: string;
        pinWrong: string;
        pinWrongLeft: string;
        pinLocked: string;
        pinLockedNoTime: string;
        pinError: string;
        logoutError: string;
        resetEmailRequired: string;
        resetSent: string;
        resetInvalidEmail: string;
        resetTooMany: string;
        resetError: string;
        banConfirm: string;
        unbanConfirm: string;
    };
    system: {
        errorKicker: string;
        okKicker: string;
        notFoundKicker: string;
        notFoundTitle: string;
        redirect: string;
        home: string;
        loading: string;
    };
    footer: {
        statement: string;
        tagline: string;
        description: string;
        follow: string;
        presenceTitle: string;
        countries: string[];
        call: string;
        localTime: string;
        email: string;
        backTop: string;
        madeIn: string;
        available: string;
        away: string;
        yourZone: string;
        coverage: string;
        now: string;
        copy: string;
        copied: string;
        hours: string;
    };
    navbar: {
        home: string;
        cta: string;
        logout: string;
        admin: string;
        themeLight: string;
        themeDark: string;
        menu: string;
        language: string;
        open: string;
        close: string;
        regions: string;
        startTitle: string;
        lab: string;
        dashboard: string;
        company: string;
        reservations: string;
        shows: string;
        menuPage: string;
        onlineOrders: string;
    };
    onboarding: OnboardingTexts;
}

/* ============================================================
   INICIO DE PROYECTO (onboarding) — textos del panel del cliente,
   del panel de admin y del alta de clientes. Mismos 4 idiomas del Home.
   ============================================================ */
export type OnbFieldKey =
    | "tradeName" | "legalName" | "taxId" | "description" | "address" | "hours" | "phones" | "email" | "socials" | "refLikes" | "refDislike"
    | "logoLink" | "brandAssets" | "tone" | "paletteId" | "customPalette"
    | "siteSections" | "mainAction" | "mainActionOther" | "languages" | "translations" | "forms"
    | "textsMode" | "textsLink" | "mediaLink" | "mediaLater" | "extraInfo" | "ecommerce" | "productsLink" | "productLoad"
    | "integrations" | "integrationNotes"
    | "existingSite" | "domainProvider" | "hosting" | "corporateEmail" | "accessNotes"
    | "country" | "legalNotes"
    | "approverName" | "approverContact";

export type OnbSectionKey = "business" | "identity" | "structure" | "content" | "integrations" | "infra" | "legal" | "approvals";
export type OnbStage = "deposit" | "development" | "final" | "done";
export type OnbReview = "none" | "pending" | "accepted" | "rejected";
export type OnbReason = "budget" | "design" | "scope" | "incomplete" | "other";

export interface OnboardingTexts {
    stages: Record<OnbStage, string>;
    review: Record<OnbReview, string>;
    reasons: Record<OnbReason, string>;
    sections: Record<OnbSectionKey, { title: string; text: string }>;
    fields: Record<OnbFieldKey, { label: string; hint?: string }>;
    options: {
        tone: Record<"formal" | "close" | "modern" | "classic", string>;
        mainAction: Record<"book" | "buy" | "whatsapp" | "quote" | "other", string>;
        translations: Record<"client" | "deepdev" | "single", string>;
        textsMode: Record<"deepdev" | "client", string>;
        yesNo: Record<"yes" | "no", string>;
        integrations: Record<"maps" | "analytics" | "pixel" | "mercadopago" | "stripe" | "newsletter" | "whatsapp" | "none", string>;
        country: Record<"AR" | "ES" | "CH" | "other", string>;
    };
    checklist: string[];
    palettes: {
        custom: string;
        light: string;
        dark: string;
        preview: string;
        selected: string;
        clear: string;
        names: string[];
        mock: { links: string[]; title: string; text: string; cta: string; cards: string[] };
    };
    client: {
        tabHome: string;
        tabProject: string;
        kicker: string;
        empty: string;
        emptyText: string;
        projects: string;
        stage: string;
        progress: string;
        saving: string;
        saved: string;
        saveError: string;
        unsent: string;
        upToDate: string;
        statusTitle: string;
        pending: string;
        accepted: string;
        rejected: string;
        never: string;
        reason: string;
        messages: string;
        checklistTitle: string;
        termsTitle: string;
        termsItems: string[];
        termsAccept: string;
        termsLink: string;
        privacyLink: string;
        submit: string;
        submitting: string;
        submitOk: string;
        submitError: string;
        noChanges: string;
        invalid: string;
        termsRequired: string;
        legalOutdated: string;
        tooMany: string;
        inbox: string;
        inboxEmpty: string;
        markRead: string;
        inboxTypes: { accepted: string; rejected: string; message: string; stage: string };
        invalidUrl: string;
        secretWarning: string;
        loadError: string;
        retry: string;
    };
    admin: {
        tabHome: string;
        tabProjects: string;
        kicker: string;
        title: string;
        newClient: string;
        inbox: string;
        inboxEmpty: string;
        markSeen: string;
        inboxTypes: { submitted: string; created: string };
        tabs: Record<OnbStage | "deleted", string>;
        cols: { project: string; progress: string; review: string; updated: string };
        empty: string;
        changed: string;
        back: string;
        loadError: string;
        moveTo: string;
        export: string;
        exporting: string;
        remove: string;
        removeConfirm: string;
        removeReason: string;
        confirm: string;
        cancel: string;
        restore: string;
        deletedOn: string;
        reviewTitle: string;
        submission: string;
        noSubmission: string;
        changedFields: string;
        before: string;
        after: string;
        accept: string;
        reject: string;
        reasonLabel: string;
        messageLabel: string;
        send: string;
        sent: string;
        dataTitle: string;
        changedMark: string;
        noValue: string;
        messageTitle: string;
        messagePlaceholder: string;
        historyTitle: string;
        termsAccepted: string;
        messageSent: string;
        tasksTitle: string;
        taskTitle: string;
        taskDescription: string;
        addTask: string;
        todo: string;
        done: string;
        deleteTask: string;
        noTasks: string;
        signTitle: string;
        signHint: string;
        signConfirm: string;
        signCancel: string;
        pinWrong: string;
        pinWrongLeft: string;
        pinLocked: string;
        pinError: string;
        actionError: string;
        exportDoc: { title: string; generated: string; submissions: string; terms: string; messages: string; client: string; stage: string };
    };
    register: {
        kicker: string;
        title: string;
        text: string;
        clientName: string;
        projectName: string;
        email: string;
        password: string;
        passwordNote: string;
        generate: string;
        show: string;
        hide: string;
        language: string;
        pin: string;
        reqs: string[];
        submit: string;
        submitting: string;
        ok: string;
        okExisting: string;
        mailFailed: string;
        another: string;
        toProjects: string;
        back: string;
        errors: { email: string; password: string; name: string; project: string; pin: string; admin: string; banned: string; generic: string; tooMany: string };
    };
}

export const LANDING_LOCALES: { code: LandingLocale; name: string; region: string; tag: string }[] = [
    { code: "es-AR", name: "Español AR", region: "Argentina", tag: "AR" },
    { code: "es-ES", name: "Español ES", region: "España", tag: "ES" },
    { code: "de-CH", name: "Deutsch CH", region: "Schweiz", tag: "CH" },
    { code: "en", name: "English EN", region: "International", tag: "EN" },
    { code: "fr", name: "Français FR", region: "France", tag: "FR" },
    { code: "it", name: "Italiano IT", region: "Italia", tag: "IT" },
];

export const isLandingLocale = (v: string | null | undefined): v is LandingLocale =>
    v === "es-AR" || v === "es-ES" || v === "de-CH" || v === "en" || v === "fr" || v === "it";

/* Detecta el país por la zona horaria del navegador (sin llamadas externas)
   y, si no alcanza, por la región del idioma del navegador. */
export const detectLocale = (): { locale: LandingLocale; country: string | null } => {
    let tz = "";
    try {
        tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    } catch {
        tz = "";
    }
    const langs: string[] =
        typeof navigator === "undefined"
            ? []
            : navigator.languages && navigator.languages.length
              ? [...navigator.languages]
              : [navigator.language];
    const regionOf = (l: string) => (l.split("-")[1] || "").toUpperCase();

    let country: string | null = null;
    if (/^America\/(Argentina\/|Buenos_Aires$|Cordoba$|Mendoza$|Catamarca$|Jujuy$|Rosario$)/.test(tz)) country = "AR";
    else if (/^(Europe\/Madrid|Atlantic\/Canary|Africa\/Ceuta)$/.test(tz)) country = "ES";
    else if (tz === "Europe/Zurich") country = "CH";
    else if (/^(Europe\/Paris|Europe\/Monaco)$/.test(tz)) country = "FR";
    else if (/^(Europe\/Rome|Europe\/San_Marino|Europe\/Vatican)$/.test(tz)) country = "IT";
    else {
        for (const l of langs) {
            const r = regionOf(l);
            if (r.length === 2) {
                country = r;
                break;
            }
        }
    }

    const primary = (langs[0] || "").toLowerCase();
    const speaksGerman = langs.some((l) => l.toLowerCase().startsWith("de"));
    const locale: LandingLocale =
        country === "AR" ? "es-AR"
        : country === "ES" ? "es-ES"
        : country === "CH" && primary.startsWith("fr") ? "fr"
        : country === "CH" && primary.startsWith("it") ? "it"
        : country === "FR" || country === "BE" || country === "LU" || country === "MC" ? "fr"
        : country === "IT" || country === "SM" || country === "VA" ? "it"
        : country === "CH" || country === "DE" || country === "AT" || speaksGerman ? "de-CH"
        : primary.startsWith("es") ? (tz.startsWith("America/") ? "es-AR" : "es-ES")
        : primary.startsWith("fr") ? "fr"
        : primary.startsWith("it") ? "it"
        : "en";

    return { locale, country };
};

export const ONBOARDING: Record<LandingLocale, OnboardingTexts> = {
    "es-AR": {
        stages: { deposit: "Espera de seña", development: "En desarrollo", final: "Espera de pago final", done: "Finalizado" },
        review: { none: "Sin enviar", pending: "Pendiente de revisión", accepted: "Aceptado", rejected: "Rechazado" },
        reasons: {
            budget: "No está dentro de lo presupuestado",
            design: "Modifica el diseño ya aprobado",
            scope: "Excede el alcance acordado",
            incomplete: "Falta información para avanzar",
            other: "Otro motivo",
        },
        sections: {
            business: { title: "Datos del negocio", text: "Quiénes son, qué hacen y cómo los contactan." },
            identity: { title: "Identidad visual", text: "Logo, tipografías, tono y colores de la marca." },
            structure: { title: "Estructura y funcionalidades", text: "Secciones, acción principal, idiomas y formularios." },
            content: { title: "Contenido", text: "Textos, fotos, videos y productos." },
            integrations: { title: "Integraciones", text: "Servicios externos que se conectan al sitio." },
            infra: { title: "Infraestructura y accesos", text: "Dominio, hosting y correos que ya existen." },
            legal: { title: "Marco legal", text: "País de operación, para preparar los textos legales." },
            approvals: { title: "Revisiones y aprobaciones", text: "La persona que aprueba los cambios." },
        },
        fields: {
            tradeName: { label: "Nombre comercial" },
            legalName: { label: "Razón social" },
            taxId: { label: "CUIT / NIF", hint: "Solo si tiene que figurar en el sitio." },
            description: { label: "Rubro y descripción", hint: "Qué hacen, a quién se dirigen y qué los diferencia." },
            address: { label: "Dirección" },
            hours: { label: "Horarios de atención" },
            phones: { label: "Teléfonos y WhatsApp" },
            email: { label: "Correo de contacto oficial" },
            socials: { label: "Redes sociales", hint: "Un enlace por línea." },
            refLikes: { label: "Sitios de referencia que te gustan", hint: "Dos o tres enlaces, uno por línea." },
            refDislike: { label: "Un sitio que no te guste", hint: "Y por qué, si querés contarlo." },
            logoLink: { label: "Logotipo", hint: "Enlace a Drive, Dropbox o WeTransfer con el logo en SVG, AI, PDF o PNG sin fondo, en alta resolución." },
            brandAssets: { label: "Tipografías y manual de marca", hint: "Nombres o enlace, si existen." },
            tone: { label: "Tono de comunicación" },
            paletteId: { label: "Paleta de colores", hint: "Si tu marca todavía no tiene colores, elegí una combinación orientativa: después se ajusta al diseño final." },
            customPalette: { label: "Paleta propia", hint: "Códigos HEX o una referencia. Por ejemplo: #0A1421, #4B92F4, #E7F3F7." },
            siteSections: { label: "Secciones del sitio", hint: "Máximo 5: Inicio, Nosotros, Servicios, Carta, Galería, Contacto…" },
            mainAction: { label: "Acción principal del visitante" },
            mainActionOther: { label: "¿Cuál?" },
            languages: { label: "Idiomas del sitio" },
            translations: { label: "¿Quién provee las traducciones?" },
            forms: { label: "Formularios", hint: "Campos de cada uno y el correo que recibe las consultas." },
            textsMode: { label: "Textos" },
            textsLink: { label: "Textos definitivos", hint: "Enlace al documento, si ya los tenés." },
            mediaLink: { label: "Fotos y videos", hint: "Enlace a una carpeta organizada por sección, en la mayor calidad posible." },
            mediaLater: { label: "¿Los vas a enviar más adelante?", hint: "Avanzamos con imágenes de simulación hasta tener las originales." },
            extraInfo: { label: "Información adicional", hint: "Testimonios, preguntas frecuentes, certificaciones o premios." },
            ecommerce: { label: "¿El sitio vende productos online?" },
            productsLink: { label: "Listado de productos", hint: "Nombre, descripción, precio, variantes, stock y foto de cada producto." },
            productLoad: { label: "¿Querés cotizar la carga del catálogo?", hint: "Servicio adicional, desde 65 €." },
            integrations: { label: "Servicios a integrar" },
            integrationNotes: { label: "Datos de las integraciones", hint: "Cuentas que ya tenés, pasarela de pago elegida, etc. Nunca pegues contraseñas ni claves." },
            existingSite: { label: "¿Ya tenés un sitio o un dominio?" },
            domainProvider: { label: "Proveedor del dominio (DNS)" },
            hosting: { label: "Hosting actual" },
            corporateEmail: { label: "Correos corporativos" },
            accessNotes: { label: "Cómo vas a compartir los accesos", hint: "Invitanos como usuario o pasanos los datos por un canal privado. No escribas contraseñas acá." },
            country: { label: "País de operación" },
            legalNotes: { label: "Observaciones legales", hint: "Si ya tenés textos legales o un asesor que los revise." },
            approverName: { label: "Persona responsable de aprobaciones" },
            approverContact: { label: "Contacto de esa persona", hint: "Email o teléfono." },
        },
        options: {
            tone: { formal: "Formal", close: "Cercano", modern: "Moderno", classic: "Clásico" },
            mainAction: { book: "Reservar", buy: "Comprar", whatsapp: "Escribir por WhatsApp", quote: "Pedir presupuesto", other: "Otra" },
            translations: { client: "Las proveo yo", deepdev: "Que las cotice DeepDev", single: "El sitio va en un solo idioma" },
            textsMode: { deepdev: "DeepDev redacta textos de ejemplo y yo los apruebo", client: "Yo envío los textos definitivos" },
            yesNo: { yes: "Sí", no: "No" },
            integrations: { maps: "Google Maps", analytics: "Google Analytics", pixel: "Meta Pixel", mercadopago: "Mercado Pago", stripe: "Stripe", newsletter: "Email o newsletter", whatsapp: "WhatsApp", none: "Ninguna por ahora" },
            country: { AR: "Argentina", ES: "España", CH: "Suiza", other: "Otro" },
        },
        checklist: [
            "Datos del negocio y contacto oficial",
            "Logotipo y material de identidad",
            "Paleta de colores elegida o propia",
            "Secciones y funcionalidades definidas",
            "Textos",
            "Fotos y videos (o aviso de envío posterior)",
            "Esquema de productos (e-commerce)",
            "Accesos a dominio y hosting existentes",
            "Datos de integraciones y pasarelas de pago",
            "Persona responsable de aprobaciones",
        ],
        palettes: {
            custom: "Tengo mi propia paleta",
            light: "Claro",
            dark: "Oscuro",
            preview: "Así podría verse",
            selected: "Elegida",
            clear: "Quitar selección",
            names: ["Monocromo elegante", "Gastronomía cálida", "Natural / Rural", "Corporativo", "Tecnología", "Mediterráneo", "Premium / Vino", "Fresco / Moderno", "Nórdico", "Terracota", "Bosque", "Salud / Clínica", "Negro y oro", "Océano", "Pastel suave", "Industrial", "Café / Brunch", "Editorial / Moda", "Fintech", "Energía / Deporte", "Lúdico / Infantil", "Spa / Bienestar", "Inmobiliaria", "Alpino"],
            mock: { links: ["Inicio", "Nosotros", "Contacto"], title: "Tu marca, en su mejor versión.", text: "Un ejemplo orientativo de cómo combinan estos colores.", cta: "Reservar", cards: ["Servicios", "Galería", "Opiniones"] },
        },
        client: {
            tabHome: "Inicio",
            tabProject: "Proyecto",
            kicker: "Inicio de proyecto",
            empty: "Todavía no tenés un proyecto activo.",
            emptyText: "Cuando DeepDev Studio dé de alta tu proyecto, vas a ver acá todo lo que necesitamos para empezar.",
            projects: "Tus proyectos",
            stage: "Estado del proyecto",
            progress: "{n} de {total} puntos completos",
            saving: "Guardando borrador…",
            saved: "Borrador guardado · {time}",
            saveError: "No pudimos guardar el borrador. Lo intentamos de nuevo cuando sigas escribiendo.",
            unsent: "Tenés cambios sin enviar.",
            upToDate: "Todo lo que cargaste ya fue enviado.",
            statusTitle: "Revisión de DeepDev Studio",
            pending: "Recibimos tu información. Está pendiente de revisión y aprobación de DeepDev Studio.",
            accepted: "DeepDev Studio aprobó tu última entrega.",
            rejected: "DeepDev Studio no pudo aprobar tu última entrega.",
            never: "Completá lo que tengas y envialo: podés mandar el resto más adelante.",
            reason: "Motivo",
            messages: "Mensajes de DeepDev Studio",
            checklistTitle: "Checklist de entrega",
            termsTitle: "Condiciones del proyecto",
            termsItems: [
                "El precio acordado se abona en dos partes: 50% de seña, que reserva tu lugar en el calendario de producción, y 50% contra entrega, una vez aprobado el despliegue final.",
                "El plazo de entrega empieza a contar cuando recibimos toda la información y el material de este formulario. Los plazos son estimativos.",
                "Si a los 15 días no recibimos el material completo, el proyecto queda pendiente y se reprograma. A los 30 días se da por desestimado y la seña no se reintegra.",
                "No se realizan reembolsos por demoras, cancelaciones u otros motivos ajenos a DeepDev Studio.",
                "Incluye 2 rondas de revisión sobre el diseño aprobado y 15 días de garantía técnica después del lanzamiento. Una reestructuración completa se presupuesta aparte.",
                "Solo se toman en cuenta las decisiones de la persona designada para aprobar cambios.",
                "Dominio, servicios pagos, API keys y suscripciones de terceros corren por tu cuenta. Lo que no esté en el acuerdo se presupuesta por separado.",
                "Los textos legales que preparamos son modelos orientativos: su validación es responsabilidad del titular del sitio.",
            ],
            termsAccept: "Leí y acepto las condiciones del proyecto, los {terms} y la {privacy} de DeepDev Studio.",
            termsLink: "términos y condiciones",
            privacyLink: "política de privacidad",
            submit: "Enviar documentación",
            submitting: "Enviando…",
            submitOk: "Enviado. Te avisamos cuando DeepDev Studio lo revise.",
            submitError: "No pudimos enviar la información. Probá de nuevo.",
            noChanges: "No hay cambios nuevos para enviar.",
            invalid: "Revisá los campos marcados.",
            termsRequired: "Para enviar tenés que aceptar las condiciones.",
            legalOutdated: "Actualizamos los términos y las políticas. Recargá la página, revisalos y volvé a enviar.",
            tooMany: "Demasiados envíos seguidos. Probá en unos minutos.",
            inbox: "Avisos",
            inboxEmpty: "No tenés avisos.",
            markRead: "Marcar como leídos",
            inboxTypes: {
                accepted: "Tu entrega fue aceptada.",
                rejected: "Tu entrega fue rechazada.",
                message: "Tenés un mensaje nuevo de DeepDev Studio.",
                stage: "Tu proyecto pasó a: {stage}.",
            },
            invalidUrl: "Tiene que ser un enlace que empiece con https://",
            secretWarning: "Por seguridad, nunca escribas contraseñas en este formulario.",
            loadError: "No pudimos cargar tu proyecto.",
            retry: "Reintentar",
        },
        admin: {
            tabHome: "Inicio",
            tabProjects: "Proyectos",
            kicker: "Proyectos",
            title: "Inicio de proyectos",
            newClient: "Alta de cliente",
            inbox: "Avisos",
            inboxEmpty: "Sin avisos.",
            markSeen: "Marcar como vistos",
            inboxTypes: { submitted: "{client} envió documentación", created: "Alta de {client}" },
            tabs: { deposit: "Espera de seña", development: "En desarrollo", final: "Pago final", done: "Finalizados", deleted: "Borrados" },
            cols: { project: "Proyecto", progress: "Checklist", review: "Revisión", updated: "Actualizado" },
            empty: "No hay proyectos en esta pestaña.",
            changed: "Cambios sin revisar",
            back: "Volver a la lista",
            loadError: "No se pudo cargar.",
            moveTo: "Mover a",
            export: "Exportar documentación",
            exporting: "Exportando…",
            remove: "Borrar proyecto",
            removeConfirm: "El proyecto desaparece del panel del cliente y queda en Borrados.",
            removeReason: "Motivo (opcional)",
            confirm: "Confirmar",
            cancel: "Cancelar",
            restore: "Restaurar",
            deletedOn: "Borrado el {date}",
            reviewTitle: "Revisión",
            submission: "Entrega {n}",
            noSubmission: "El cliente todavía no envió información.",
            changedFields: "{n} campos cambiados",
            before: "Antes",
            after: "Ahora",
            accept: "Aceptar",
            reject: "Rechazar",
            reasonLabel: "Motivo del rechazo",
            messageLabel: "Mensaje para el cliente",
            send: "Enviar respuesta",
            sent: "Respuesta enviada: le llegó al panel y al mail del cliente.",
            dataTitle: "Documentación enviada",
            changedMark: "Cambió",
            noValue: "—",
            messageTitle: "Mensaje al cliente",
            messagePlaceholder: "Le llega a su panel y a su mail.",
            historyTitle: "Historial",
            termsAccepted: "Aceptó las condiciones v{v}",
            messageSent: "Mensaje enviado.",
            tasksTitle: "Recordatorios",
            taskTitle: "Título",
            taskDescription: "Descripción",
            addTask: "Agregar",
            todo: "Pendientes",
            done: "Hechos",
            deleteTask: "Eliminar",
            noTasks: "Sin recordatorios.",
            signTitle: "Firmá la acción",
            signHint: "Clave de firma de 4 dígitos. Se recuerda 5 minutos en esta pestaña.",
            signConfirm: "Firmar",
            signCancel: "Cancelar",
            pinWrong: "Clave incorrecta.",
            pinWrongLeft: "Clave incorrecta. Quedan {n} intento(s).",
            pinLocked: "Firma bloqueada por demasiados intentos. Probá de nuevo después de las {time}.",
            pinError: "No se pudo verificar la firma.",
            actionError: "No se pudo completar la acción.",
            exportDoc: { title: "Documentación de inicio de proyecto", generated: "Exportado el {date}", submissions: "Entregas", terms: "Aceptación de condiciones", messages: "Mensajes", client: "Cliente", stage: "Estado" },
        },
        register: {
            kicker: "Alta de cliente",
            title: "Nuevo proyecto",
            text: "Creá la cuenta con el mail que te pasó el cliente. Le llega el mail de verificación y, al entrar, ya ve el inicio de su proyecto.",
            clientName: "Cliente",
            projectName: "Proyecto",
            email: "Email del cliente",
            password: "Contraseña inicial",
            passwordNote: "Si el email ya tiene cuenta, se le suma el proyecto y la contraseña no se toca.",
            generate: "Generar",
            show: "Ver",
            hide: "Ocultar",
            language: "Idioma de los avisos",
            pin: "Clave de firma",
            reqs: ["Mínimo 10 caracteres", "Una mayúscula", "Un número", "Un símbolo"],
            submit: "Crear cuenta y proyecto",
            submitting: "Creando…",
            ok: "Listo: la cuenta y el proyecto quedaron creados y le enviamos el mail de verificación.",
            okExisting: "El email ya tenía cuenta: le sumamos el proyecto nuevo sin tocar su contraseña.",
            mailFailed: "Todo quedó creado, pero el mail no salió. Revisá la configuración de Brevo.",
            another: "Dar de alta otro",
            toProjects: "Ver proyectos",
            back: "Volver al panel",
            errors: {
                email: "Revisá el email.",
                password: "La contraseña no cumple los requisitos.",
                name: "Completá el nombre del cliente.",
                project: "Completá el nombre del proyecto.",
                pin: "La clave tiene 4 dígitos.",
                admin: "Ese email pertenece a un administrador.",
                banned: "Esa cuenta está suspendida.",
                generic: "No se pudo crear. Probá de nuevo.",
                tooMany: "Demasiadas altas seguidas. Esperá un rato.",
            },
        },
    },
    "es-ES": {
        stages: { deposit: "Pendiente de anticipo", development: "En desarrollo", final: "Pendiente de pago final", done: "Finalizado" },
        review: { none: "Sin enviar", pending: "Pendiente de revisión", accepted: "Aceptado", rejected: "Rechazado" },
        reasons: {
            budget: "No está dentro de lo presupuestado",
            design: "Modifica el diseño ya aprobado",
            scope: "Excede el alcance acordado",
            incomplete: "Falta información para avanzar",
            other: "Otro motivo",
        },
        sections: {
            business: { title: "Datos del negocio", text: "Quiénes sois, qué hacéis y cómo contactaros." },
            identity: { title: "Identidad visual", text: "Logo, tipografías, tono y colores de la marca." },
            structure: { title: "Estructura y funcionalidades", text: "Secciones, acción principal, idiomas y formularios." },
            content: { title: "Contenido", text: "Textos, fotos, vídeos y productos." },
            integrations: { title: "Integraciones", text: "Servicios externos que se conectan a la web." },
            infra: { title: "Infraestructura y accesos", text: "Dominio, hosting y correos que ya existen." },
            legal: { title: "Marco legal", text: "País de operación, para preparar los textos legales." },
            approvals: { title: "Revisiones y aprobaciones", text: "La persona que aprueba los cambios." },
        },
        fields: {
            tradeName: { label: "Nombre comercial" },
            legalName: { label: "Razón social" },
            taxId: { label: "NIF / CIF", hint: "Solo si tiene que aparecer en la web." },
            description: { label: "Sector y descripción", hint: "Qué hacéis, a quién os dirigís y qué os diferencia." },
            address: { label: "Dirección" },
            hours: { label: "Horario de atención" },
            phones: { label: "Teléfonos y WhatsApp" },
            email: { label: "Correo de contacto oficial" },
            socials: { label: "Redes sociales", hint: "Un enlace por línea." },
            refLikes: { label: "Webs de referencia que te gustan", hint: "Dos o tres enlaces, uno por línea." },
            refDislike: { label: "Una web que no te guste", hint: "Y por qué, si quieres contarlo." },
            logoLink: { label: "Logotipo", hint: "Enlace a Drive, Dropbox o WeTransfer con el logo en SVG, AI, PDF o PNG sin fondo, en alta resolución." },
            brandAssets: { label: "Tipografías y manual de marca", hint: "Nombres o enlace, si existen." },
            tone: { label: "Tono de comunicación" },
            paletteId: { label: "Paleta de colores", hint: "Si tu marca aún no tiene colores, elige una combinación orientativa: después se ajusta al diseño final." },
            customPalette: { label: "Paleta propia", hint: "Códigos HEX o una referencia. Por ejemplo: #0A1421, #4B92F4, #E7F3F7." },
            siteSections: { label: "Secciones de la web", hint: "Máximo 5: Inicio, Nosotros, Servicios, Carta, Galería, Contacto…" },
            mainAction: { label: "Acción principal del visitante" },
            mainActionOther: { label: "¿Cuál?" },
            languages: { label: "Idiomas de la web" },
            translations: { label: "¿Quién aporta las traducciones?" },
            forms: { label: "Formularios", hint: "Campos de cada uno y el correo que recibe las consultas." },
            textsMode: { label: "Textos" },
            textsLink: { label: "Textos definitivos", hint: "Enlace al documento, si ya los tienes." },
            mediaLink: { label: "Fotos y vídeos", hint: "Enlace a una carpeta organizada por sección, con la mayor calidad posible." },
            mediaLater: { label: "¿Los enviarás más adelante?", hint: "Avanzamos con imágenes de simulación hasta tener las originales." },
            extraInfo: { label: "Información adicional", hint: "Testimonios, preguntas frecuentes, certificaciones o premios." },
            ecommerce: { label: "¿La web vende productos online?" },
            productsLink: { label: "Listado de productos", hint: "Nombre, descripción, precio, variantes, stock y foto de cada producto." },
            productLoad: { label: "¿Quieres presupuesto para la carga del catálogo?", hint: "Servicio adicional, desde 65 €." },
            integrations: { label: "Servicios a integrar" },
            integrationNotes: { label: "Datos de las integraciones", hint: "Cuentas que ya tienes, pasarela de pago elegida, etc. Nunca pegues contraseñas ni claves." },
            existingSite: { label: "¿Ya tienes una web o un dominio?" },
            domainProvider: { label: "Proveedor del dominio (DNS)" },
            hosting: { label: "Hosting actual" },
            corporateEmail: { label: "Correos corporativos" },
            accessNotes: { label: "Cómo compartirás los accesos", hint: "Invítanos como usuario o pásanos los datos por un canal privado. No escribas contraseñas aquí." },
            country: { label: "País de operación" },
            legalNotes: { label: "Observaciones legales", hint: "Si ya tienes textos legales o un asesor que los revise." },
            approverName: { label: "Persona responsable de aprobaciones" },
            approverContact: { label: "Contacto de esa persona", hint: "Email o teléfono." },
        },
        options: {
            tone: { formal: "Formal", close: "Cercano", modern: "Moderno", classic: "Clásico" },
            mainAction: { book: "Reservar", buy: "Comprar", whatsapp: "Escribir por WhatsApp", quote: "Pedir presupuesto", other: "Otra" },
            translations: { client: "Las aporto yo", deepdev: "Que las presupueste DeepDev", single: "La web va en un solo idioma" },
            textsMode: { deepdev: "DeepDev redacta textos de ejemplo y yo los apruebo", client: "Yo envío los textos definitivos" },
            yesNo: { yes: "Sí", no: "No" },
            integrations: { maps: "Google Maps", analytics: "Google Analytics", pixel: "Meta Pixel", mercadopago: "Mercado Pago", stripe: "Stripe", newsletter: "Email o newsletter", whatsapp: "WhatsApp", none: "Ninguna por ahora" },
            country: { AR: "Argentina", ES: "España", CH: "Suiza", other: "Otro" },
        },
        checklist: [
            "Datos del negocio y contacto oficial",
            "Logotipo y material de identidad",
            "Paleta de colores elegida o propia",
            "Secciones y funcionalidades definidas",
            "Textos",
            "Fotos y vídeos (o aviso de envío posterior)",
            "Esquema de productos (e-commerce)",
            "Accesos a dominio y hosting existentes",
            "Datos de integraciones y pasarelas de pago",
            "Persona responsable de aprobaciones",
        ],
        palettes: {
            custom: "Tengo mi propia paleta",
            light: "Claro",
            dark: "Oscuro",
            preview: "Así podría verse",
            selected: "Elegida",
            clear: "Quitar selección",
            names: ["Monocromo elegante", "Gastronomía cálida", "Natural / Rural", "Corporativo", "Tecnología", "Mediterráneo", "Premium / Vino", "Fresco / Moderno", "Nórdico", "Terracota", "Bosque", "Salud / Clínica", "Negro y oro", "Océano", "Pastel suave", "Industrial", "Café / Brunch", "Editorial / Moda", "Fintech", "Energía / Deporte", "Lúdico / Infantil", "Spa / Bienestar", "Inmobiliaria", "Alpino"],
            mock: { links: ["Inicio", "Nosotros", "Contacto"], title: "Tu marca, en su mejor versión.", text: "Un ejemplo orientativo de cómo combinan estos colores.", cta: "Reservar", cards: ["Servicios", "Galería", "Opiniones"] },
        },
        client: {
            tabHome: "Inicio",
            tabProject: "Proyecto",
            kicker: "Inicio de proyecto",
            empty: "Aún no tienes un proyecto activo.",
            emptyText: "Cuando DeepDev Studio dé de alta tu proyecto, verás aquí todo lo que necesitamos para empezar.",
            projects: "Tus proyectos",
            stage: "Estado del proyecto",
            progress: "{n} de {total} puntos completos",
            saving: "Guardando borrador…",
            saved: "Borrador guardado · {time}",
            saveError: "No hemos podido guardar el borrador. Lo intentaremos de nuevo cuando sigas escribiendo.",
            unsent: "Tienes cambios sin enviar.",
            upToDate: "Todo lo que has cargado ya está enviado.",
            statusTitle: "Revisión de DeepDev Studio",
            pending: "Hemos recibido tu información. Está pendiente de revisión y aprobación de DeepDev Studio.",
            accepted: "DeepDev Studio ha aprobado tu última entrega.",
            rejected: "DeepDev Studio no ha podido aprobar tu última entrega.",
            never: "Completa lo que tengas y envíalo: puedes mandar el resto más adelante.",
            reason: "Motivo",
            messages: "Mensajes de DeepDev Studio",
            checklistTitle: "Checklist de entrega",
            termsTitle: "Condiciones del proyecto",
            termsItems: [
                "El precio acordado se abona en dos partes: un 50% de anticipo, que reserva tu lugar en el calendario de producción, y el 50% restante a la entrega, una vez aprobado el despliegue final.",
                "El plazo de entrega empieza a contar cuando recibimos toda la información y el material de este formulario. Los plazos son estimativos.",
                "Si a los 15 días no recibimos el material completo, el proyecto queda pendiente y se reprograma. A los 30 días se da por desestimado y el anticipo no se reembolsa.",
                "No se realizan reembolsos por retrasos, cancelaciones u otros motivos ajenos a DeepDev Studio.",
                "Incluye 2 rondas de revisión sobre el diseño aprobado y 15 días de garantía técnica tras el lanzamiento. Una reestructuración completa se presupuesta aparte.",
                "Solo se tienen en cuenta las decisiones de la persona designada para aprobar cambios.",
                "Dominio, servicios de pago, API keys y suscripciones de terceros corren de tu cuenta. Lo que no esté en el acuerdo se presupuesta por separado.",
                "Los textos legales que preparamos son modelos orientativos: su validación es responsabilidad del titular de la web.",
            ],
            termsAccept: "He leído y acepto las condiciones del proyecto, los {terms} y la {privacy} de DeepDev Studio.",
            termsLink: "términos y condiciones",
            privacyLink: "política de privacidad",
            submit: "Enviar documentación",
            submitting: "Enviando…",
            submitOk: "Enviado. Te avisaremos cuando DeepDev Studio lo revise.",
            submitError: "No hemos podido enviar la información. Inténtalo de nuevo.",
            noChanges: "No hay cambios nuevos para enviar.",
            invalid: "Revisa los campos marcados.",
            termsRequired: "Para enviar tienes que aceptar las condiciones.",
            legalOutdated: "Hemos actualizado los términos y las políticas. Recarga la página, revísalos y vuelve a enviar.",
            tooMany: "Demasiados envíos seguidos. Prueba en unos minutos.",
            inbox: "Avisos",
            inboxEmpty: "No tienes avisos.",
            markRead: "Marcar como leídos",
            inboxTypes: {
                accepted: "Tu entrega ha sido aceptada.",
                rejected: "Tu entrega ha sido rechazada.",
                message: "Tienes un mensaje nuevo de DeepDev Studio.",
                stage: "Tu proyecto ha pasado a: {stage}.",
            },
            invalidUrl: "Tiene que ser un enlace que empiece por https://",
            secretWarning: "Por seguridad, nunca escribas contraseñas en este formulario.",
            loadError: "No hemos podido cargar tu proyecto.",
            retry: "Reintentar",
        },
        admin: {
            tabHome: "Inicio",
            tabProjects: "Proyectos",
            kicker: "Proyectos",
            title: "Inicio de proyectos",
            newClient: "Alta de cliente",
            inbox: "Avisos",
            inboxEmpty: "Sin avisos.",
            markSeen: "Marcar como vistos",
            inboxTypes: { submitted: "{client} ha enviado documentación", created: "Alta de {client}" },
            tabs: { deposit: "Anticipo", development: "En desarrollo", final: "Pago final", done: "Finalizados", deleted: "Borrados" },
            cols: { project: "Proyecto", progress: "Checklist", review: "Revisión", updated: "Actualizado" },
            empty: "No hay proyectos en esta pestaña.",
            changed: "Cambios sin revisar",
            back: "Volver a la lista",
            loadError: "No se ha podido cargar.",
            moveTo: "Mover a",
            export: "Exportar documentación",
            exporting: "Exportando…",
            remove: "Borrar proyecto",
            removeConfirm: "El proyecto desaparece del panel del cliente y queda en Borrados.",
            removeReason: "Motivo (opcional)",
            confirm: "Confirmar",
            cancel: "Cancelar",
            restore: "Restaurar",
            deletedOn: "Borrado el {date}",
            reviewTitle: "Revisión",
            submission: "Entrega {n}",
            noSubmission: "El cliente aún no ha enviado información.",
            changedFields: "{n} campos cambiados",
            before: "Antes",
            after: "Ahora",
            accept: "Aceptar",
            reject: "Rechazar",
            reasonLabel: "Motivo del rechazo",
            messageLabel: "Mensaje para el cliente",
            send: "Enviar respuesta",
            sent: "Respuesta enviada: ha llegado al panel y al email del cliente.",
            dataTitle: "Documentación enviada",
            changedMark: "Cambió",
            noValue: "—",
            messageTitle: "Mensaje al cliente",
            messagePlaceholder: "Le llega a su panel y a su email.",
            historyTitle: "Historial",
            termsAccepted: "Aceptó las condiciones v{v}",
            messageSent: "Mensaje enviado.",
            tasksTitle: "Recordatorios",
            taskTitle: "Título",
            taskDescription: "Descripción",
            addTask: "Añadir",
            todo: "Pendientes",
            done: "Hechos",
            deleteTask: "Eliminar",
            noTasks: "Sin recordatorios.",
            signTitle: "Firma la acción",
            signHint: "Clave de firma de 4 dígitos. Se recuerda 5 minutos en esta pestaña.",
            signConfirm: "Firmar",
            signCancel: "Cancelar",
            pinWrong: "Clave incorrecta.",
            pinWrongLeft: "Clave incorrecta. Quedan {n} intento(s).",
            pinLocked: "Firma bloqueada por demasiados intentos. Prueba de nuevo después de las {time}.",
            pinError: "No se ha podido verificar la firma.",
            actionError: "No se ha podido completar la acción.",
            exportDoc: { title: "Documentación de inicio de proyecto", generated: "Exportado el {date}", submissions: "Entregas", terms: "Aceptación de condiciones", messages: "Mensajes", client: "Cliente", stage: "Estado" },
        },
        register: {
            kicker: "Alta de cliente",
            title: "Nuevo proyecto",
            text: "Crea la cuenta con el email que te ha facilitado el cliente. Recibe el email de verificación y, al acceder, ya ve el inicio de su proyecto.",
            clientName: "Cliente",
            projectName: "Proyecto",
            email: "Email del cliente",
            password: "Contraseña inicial",
            passwordNote: "Si el email ya tiene cuenta, se le añade el proyecto y la contraseña no se toca.",
            generate: "Generar",
            show: "Ver",
            hide: "Ocultar",
            language: "Idioma de los avisos",
            pin: "Clave de firma",
            reqs: ["Mínimo 10 caracteres", "Una mayúscula", "Un número", "Un símbolo"],
            submit: "Crear cuenta y proyecto",
            submitting: "Creando…",
            ok: "Listo: la cuenta y el proyecto están creados y le hemos enviado el email de verificación.",
            okExisting: "El email ya tenía cuenta: le hemos añadido el proyecto nuevo sin tocar su contraseña.",
            mailFailed: "Todo está creado, pero el email no ha salido. Revisa la configuración de Brevo.",
            another: "Dar de alta otro",
            toProjects: "Ver proyectos",
            back: "Volver al panel",
            errors: {
                email: "Revisa el email.",
                password: "La contraseña no cumple los requisitos.",
                name: "Completa el nombre del cliente.",
                project: "Completa el nombre del proyecto.",
                pin: "La clave tiene 4 dígitos.",
                admin: "Ese email pertenece a un administrador.",
                banned: "Esa cuenta está suspendida.",
                generic: "No se ha podido crear. Inténtalo de nuevo.",
                tooMany: "Demasiadas altas seguidas. Espera un rato.",
            },
        },
    },
    "de-CH": {
        stages: { deposit: "Anzahlung ausstehend", development: "In Entwicklung", final: "Schlusszahlung ausstehend", done: "Abgeschlossen" },
        review: { none: "Nicht gesendet", pending: "Prüfung ausstehend", accepted: "Freigegeben", rejected: "Abgelehnt" },
        reasons: {
            budget: "Nicht im vereinbarten Budget enthalten",
            design: "Ändert das bereits freigegebene Design",
            scope: "Geht über den vereinbarten Umfang hinaus",
            incomplete: "Es fehlen Informationen",
            other: "Anderer Grund",
        },
        sections: {
            business: { title: "Angaben zum Unternehmen", text: "Wer Sie sind, was Sie tun und wie man Sie erreicht." },
            identity: { title: "Visuelle Identität", text: "Logo, Schriften, Tonalität und Farben der Marke." },
            structure: { title: "Struktur und Funktionen", text: "Seiten, Hauptaktion, Sprachen und Formulare." },
            content: { title: "Inhalte", text: "Texte, Fotos, Videos und Produkte." },
            integrations: { title: "Integrationen", text: "Externe Dienste, die mit der Website verbunden werden." },
            infra: { title: "Infrastruktur und Zugänge", text: "Bestehende Domain, Hosting und E-Mail-Adressen." },
            legal: { title: "Rechtliches", text: "Land der Geschäftstätigkeit, für die rechtlichen Texte." },
            approvals: { title: "Prüfungen und Freigaben", text: "Die Person, die Änderungen freigibt." },
        },
        fields: {
            tradeName: { label: "Firmen- oder Markenname" },
            legalName: { label: "Rechtliche Firmenbezeichnung" },
            taxId: { label: "UID / MWST-Nr.", hint: "Nur falls sie auf der Website erscheinen soll." },
            description: { label: "Branche und Beschreibung", hint: "Was Sie tun, für wen und was Sie unterscheidet." },
            address: { label: "Adresse" },
            hours: { label: "Öffnungszeiten" },
            phones: { label: "Telefon und WhatsApp" },
            email: { label: "Offizielle Kontakt-E-Mail" },
            socials: { label: "Soziale Netzwerke", hint: "Ein Link pro Zeile." },
            refLikes: { label: "Websites, die Ihnen gefallen", hint: "Zwei oder drei Links, einer pro Zeile." },
            refDislike: { label: "Eine Website, die Ihnen nicht gefällt", hint: "Und warum, wenn Sie möchten." },
            logoLink: { label: "Logo", hint: "Link zu Drive, Dropbox oder WeTransfer mit dem Logo als SVG, AI, PDF oder PNG ohne Hintergrund, in hoher Auflösung." },
            brandAssets: { label: "Schriften und Markenhandbuch", hint: "Namen oder Link, falls vorhanden." },
            tone: { label: "Tonalität" },
            paletteId: { label: "Farbpalette", hint: "Falls Ihre Marke noch keine Farben hat, wählen Sie eine Richtung: Sie wird im finalen Design verfeinert." },
            customPalette: { label: "Eigene Palette", hint: "HEX-Codes oder eine Referenz, z. B. #0A1421, #4B92F4, #E7F3F7." },
            siteSections: { label: "Seiten der Website", hint: "Höchstens 5: Start, Über uns, Angebot, Speisekarte, Galerie, Kontakt …" },
            mainAction: { label: "Hauptaktion der Besucher" },
            mainActionOther: { label: "Welche?" },
            languages: { label: "Sprachen der Website" },
            translations: { label: "Wer liefert die Übersetzungen?" },
            forms: { label: "Formulare", hint: "Felder pro Formular und die E-Mail-Adresse, die Anfragen erhält." },
            textsMode: { label: "Texte" },
            textsLink: { label: "Finale Texte", hint: "Link zum Dokument, falls schon vorhanden." },
            mediaLink: { label: "Fotos und Videos", hint: "Link zu einem nach Seiten geordneten Ordner, in bestmöglicher Qualität." },
            mediaLater: { label: "Senden Sie diese später?", hint: "Bis die Originale da sind, arbeiten wir mit Platzhalterbildern." },
            extraInfo: { label: "Weitere Informationen", hint: "Referenzen, häufige Fragen, Zertifikate oder Auszeichnungen." },
            ecommerce: { label: "Verkauft die Website Produkte online?" },
            productsLink: { label: "Produktliste", hint: "Name, Beschreibung, Preis, Varianten, Lagerbestand und Foto pro Produkt." },
            productLoad: { label: "Offerte für die Erfassung des Katalogs?", hint: "Zusatzleistung, ab 65 €." },
            integrations: { label: "Zu integrierende Dienste" },
            integrationNotes: { label: "Angaben zu den Integrationen", hint: "Bestehende Konten, gewählter Zahlungsanbieter usw. Bitte nie Passwörter oder Schlüssel einfügen." },
            existingSite: { label: "Haben Sie bereits eine Website oder Domain?" },
            domainProvider: { label: "Domain-Anbieter (DNS)" },
            hosting: { label: "Aktuelles Hosting" },
            corporateEmail: { label: "Geschäftliche E-Mail-Adressen" },
            accessNotes: { label: "Wie Sie die Zugänge teilen", hint: "Laden Sie uns als Benutzer ein oder senden Sie die Daten über einen privaten Kanal. Bitte hier keine Passwörter eintragen." },
            country: { label: "Land der Geschäftstätigkeit" },
            legalNotes: { label: "Rechtliche Hinweise", hint: "Falls Sie schon rechtliche Texte oder eine Beratung haben." },
            approverName: { label: "Verantwortliche Person für Freigaben" },
            approverContact: { label: "Kontakt dieser Person", hint: "E-Mail oder Telefon." },
        },
        options: {
            tone: { formal: "Formell", close: "Nahbar", modern: "Modern", classic: "Klassisch" },
            mainAction: { book: "Reservieren", buy: "Kaufen", whatsapp: "Per WhatsApp schreiben", quote: "Offerte anfragen", other: "Andere" },
            translations: { client: "Ich liefere sie", deepdev: "DeepDev soll sie offerieren", single: "Die Website ist einsprachig" },
            textsMode: { deepdev: "DeepDev schreibt Beispieltexte, ich gebe sie frei", client: "Ich sende die finalen Texte" },
            yesNo: { yes: "Ja", no: "Nein" },
            integrations: { maps: "Google Maps", analytics: "Google Analytics", pixel: "Meta Pixel", mercadopago: "Mercado Pago", stripe: "Stripe", newsletter: "E-Mail oder Newsletter", whatsapp: "WhatsApp", none: "Vorerst keine" },
            country: { AR: "Argentinien", ES: "Spanien", CH: "Schweiz", other: "Anderes" },
        },
        checklist: [
            "Unternehmensangaben und offizieller Kontakt",
            "Logo und Markenmaterial",
            "Gewählte oder eigene Farbpalette",
            "Seiten und Funktionen definiert",
            "Texte",
            "Fotos und Videos (oder Hinweis auf spätere Lieferung)",
            "Produktliste (E-Commerce)",
            "Zugänge zu bestehender Domain und Hosting",
            "Angaben zu Integrationen und Zahlungsanbietern",
            "Verantwortliche Person für Freigaben",
        ],
        palettes: {
            custom: "Ich habe eine eigene Palette",
            light: "Hell",
            dark: "Dunkel",
            preview: "So könnte es aussehen",
            selected: "Gewählt",
            clear: "Auswahl entfernen",
            names: ["Elegantes Monochrom", "Warme Gastronomie", "Natur / Land", "Corporate", "Technologie", "Mediterran", "Premium / Wein", "Frisch / Modern", "Nordisch", "Terrakotta", "Wald", "Gesundheit / Klinik", "Schwarz und Gold", "Ozean", "Sanftes Pastell", "Industrie", "Café / Brunch", "Editorial / Mode", "Fintech", "Energie / Sport", "Verspielt / Kinder", "Spa / Wellness", "Immobilien", "Alpin"],
            mock: { links: ["Start", "Über uns", "Kontakt"], title: "Ihre Marke in Bestform.", text: "Ein Beispiel, wie diese Farben zusammenwirken.", cta: "Reservieren", cards: ["Angebot", "Galerie", "Bewertungen"] },
        },
        client: {
            tabHome: "Start",
            tabProject: "Projekt",
            kicker: "Projektstart",
            empty: "Sie haben noch kein aktives Projekt.",
            emptyText: "Sobald DeepDev Studio Ihr Projekt eröffnet, finden Sie hier alles, was wir für den Start brauchen.",
            projects: "Ihre Projekte",
            stage: "Projektstatus",
            progress: "{n} von {total} Punkten erledigt",
            saving: "Entwurf wird gespeichert …",
            saved: "Entwurf gespeichert · {time}",
            saveError: "Der Entwurf konnte nicht gespeichert werden. Wir versuchen es erneut, sobald Sie weiterschreiben.",
            unsent: "Sie haben ungesendete Änderungen.",
            upToDate: "Alles, was Sie erfasst haben, ist gesendet.",
            statusTitle: "Prüfung durch DeepDev Studio",
            pending: "Wir haben Ihre Angaben erhalten. Die Prüfung und Freigabe durch DeepDev Studio ist ausstehend.",
            accepted: "DeepDev Studio hat Ihre letzte Lieferung freigegeben.",
            rejected: "DeepDev Studio konnte Ihre letzte Lieferung nicht freigeben.",
            never: "Füllen Sie aus, was Sie haben, und senden Sie es: Den Rest können Sie später nachreichen.",
            reason: "Grund",
            messages: "Nachrichten von DeepDev Studio",
            checklistTitle: "Checkliste",
            termsTitle: "Projektbedingungen",
            termsItems: [
                "Der vereinbarte Preis wird in zwei Teilen bezahlt: 50 % Anzahlung, die Ihren Platz im Produktionskalender reserviert, und 50 % bei Übergabe, nach Freigabe des finalen Deployments.",
                "Die Lieferfrist beginnt, sobald wir alle Angaben und Materialien aus diesem Formular erhalten haben. Fristen sind Richtwerte.",
                "Liegt das Material nach 15 Tagen nicht vollständig vor, wird das Projekt zurückgestellt und neu eingeplant. Nach 30 Tagen gilt es als verworfen; die Anzahlung wird nicht zurückerstattet.",
                "Für Verzögerungen, Absagen oder andere Gründe, die nicht bei DeepDev Studio liegen, gibt es keine Rückerstattung.",
                "Enthalten sind 2 Korrekturrunden auf das freigegebene Design und 15 Tage technische Garantie nach dem Launch. Eine komplette Neustrukturierung wird separat offeriert.",
                "Es zählen nur die Entscheidungen der Person, die für Freigaben bestimmt wurde.",
                "Domain, kostenpflichtige Dienste, API-Schlüssel und Abonnements von Drittanbietern gehen zu Ihren Lasten. Was nicht vereinbart ist, wird separat offeriert.",
                "Die rechtlichen Texte, die wir vorbereiten, sind Vorlagen: Die Prüfung liegt in der Verantwortung der Websitebetreiberin bzw. des Websitebetreibers.",
            ],
            termsAccept: "Ich habe die Projektbedingungen, die {terms} und die {privacy} von DeepDev Studio gelesen und akzeptiere sie.",
            termsLink: "Nutzungsbedingungen",
            privacyLink: "Datenschutzerklärung",
            submit: "Unterlagen senden",
            submitting: "Wird gesendet …",
            submitOk: "Gesendet. Wir benachrichtigen Sie, sobald DeepDev Studio die Angaben geprüft hat.",
            submitError: "Die Angaben konnten nicht gesendet werden. Bitte versuchen Sie es erneut.",
            noChanges: "Es gibt keine neuen Änderungen zum Senden.",
            invalid: "Bitte prüfen Sie die markierten Felder.",
            termsRequired: "Zum Senden müssen Sie die Bedingungen akzeptieren.",
            legalOutdated: "Wir haben die Bedingungen und Richtlinien aktualisiert. Bitte laden Sie die Seite neu, prüfen Sie sie und senden Sie erneut.",
            tooMany: "Zu viele Sendungen in kurzer Zeit. Bitte versuchen Sie es in ein paar Minuten erneut.",
            inbox: "Mitteilungen",
            inboxEmpty: "Keine Mitteilungen.",
            markRead: "Als gelesen markieren",
            inboxTypes: {
                accepted: "Ihre Lieferung wurde freigegeben.",
                rejected: "Ihre Lieferung wurde abgelehnt.",
                message: "Sie haben eine neue Nachricht von DeepDev Studio.",
                stage: "Ihr Projekt ist jetzt: {stage}.",
            },
            invalidUrl: "Bitte einen Link angeben, der mit https:// beginnt.",
            secretWarning: "Aus Sicherheitsgründen bitte nie Passwörter in dieses Formular schreiben.",
            loadError: "Ihr Projekt konnte nicht geladen werden.",
            retry: "Erneut versuchen",
        },
        admin: {
            tabHome: "Start",
            tabProjects: "Projekte",
            kicker: "Projekte",
            title: "Projektstarts",
            newClient: "Kunde anlegen",
            inbox: "Mitteilungen",
            inboxEmpty: "Keine Mitteilungen.",
            markSeen: "Als gesehen markieren",
            inboxTypes: { submitted: "{client} hat Unterlagen gesendet", created: "{client} angelegt" },
            tabs: { deposit: "Anzahlung", development: "In Entwicklung", final: "Schlusszahlung", done: "Abgeschlossen", deleted: "Gelöscht" },
            cols: { project: "Projekt", progress: "Checkliste", review: "Prüfung", updated: "Aktualisiert" },
            empty: "Keine Projekte in diesem Reiter.",
            changed: "Ungeprüfte Änderungen",
            back: "Zurück zur Liste",
            loadError: "Konnte nicht geladen werden.",
            moveTo: "Verschieben nach",
            export: "Unterlagen exportieren",
            exporting: "Wird exportiert …",
            remove: "Projekt löschen",
            removeConfirm: "Das Projekt verschwindet aus dem Dashboard des Kunden und bleibt unter Gelöscht.",
            removeReason: "Grund (optional)",
            confirm: "Bestätigen",
            cancel: "Abbrechen",
            restore: "Wiederherstellen",
            deletedOn: "Gelöscht am {date}",
            reviewTitle: "Prüfung",
            submission: "Lieferung {n}",
            noSubmission: "Der Kunde hat noch keine Angaben gesendet.",
            changedFields: "{n} Felder geändert",
            before: "Vorher",
            after: "Jetzt",
            accept: "Freigeben",
            reject: "Ablehnen",
            reasonLabel: "Grund der Ablehnung",
            messageLabel: "Nachricht an den Kunden",
            send: "Antwort senden",
            sent: "Antwort gesendet: Sie ist im Dashboard und in der E-Mail des Kunden angekommen.",
            dataTitle: "Gesendete Unterlagen",
            changedMark: "Geändert",
            noValue: "—",
            messageTitle: "Nachricht an den Kunden",
            messagePlaceholder: "Geht an sein Dashboard und an seine E-Mail.",
            historyTitle: "Verlauf",
            termsAccepted: "Bedingungen v{v} akzeptiert",
            messageSent: "Nachricht gesendet.",
            tasksTitle: "Erinnerungen",
            taskTitle: "Titel",
            taskDescription: "Beschreibung",
            addTask: "Hinzufügen",
            todo: "Offen",
            done: "Erledigt",
            deleteTask: "Löschen",
            noTasks: "Keine Erinnerungen.",
            signTitle: "Aktion signieren",
            signHint: "4-stelliger Signatur-PIN. Wird in diesem Tab 5 Minuten gespeichert.",
            signConfirm: "Signieren",
            signCancel: "Abbrechen",
            pinWrong: "Falscher PIN.",
            pinWrongLeft: "Falscher PIN. Noch {n} Versuch(e).",
            pinLocked: "Signatur nach zu vielen Versuchen gesperrt. Bitte nach {time} erneut versuchen.",
            pinError: "Die Signatur konnte nicht geprüft werden.",
            actionError: "Die Aktion konnte nicht ausgeführt werden.",
            exportDoc: { title: "Unterlagen zum Projektstart", generated: "Exportiert am {date}", submissions: "Lieferungen", terms: "Akzeptierte Bedingungen", messages: "Nachrichten", client: "Kunde", stage: "Status" },
        },
        register: {
            kicker: "Kunde anlegen",
            title: "Neues Projekt",
            text: "Erstellen Sie das Konto mit der E-Mail-Adresse des Kunden. Er erhält die Bestätigungs-E-Mail und sieht nach der Anmeldung direkt seinen Projektstart.",
            clientName: "Kunde",
            projectName: "Projekt",
            email: "E-Mail des Kunden",
            password: "Startpasswort",
            passwordNote: "Hat die E-Mail bereits ein Konto, wird das Projekt hinzugefügt und das Passwort bleibt unverändert.",
            generate: "Erzeugen",
            show: "Anzeigen",
            hide: "Verbergen",
            language: "Sprache der Mitteilungen",
            pin: "Signatur-PIN",
            reqs: ["Mindestens 10 Zeichen", "Ein Grossbuchstabe", "Eine Zahl", "Ein Sonderzeichen"],
            submit: "Konto und Projekt erstellen",
            submitting: "Wird erstellt …",
            ok: "Erledigt: Konto und Projekt sind erstellt und die Bestätigungs-E-Mail ist unterwegs.",
            okExisting: "Die E-Mail hatte bereits ein Konto: Das neue Projekt wurde hinzugefügt, das Passwort bleibt unverändert.",
            mailFailed: "Alles ist erstellt, aber die E-Mail wurde nicht versendet. Bitte Brevo prüfen.",
            another: "Weiteren Kunden anlegen",
            toProjects: "Zu den Projekten",
            back: "Zurück zum Dashboard",
            errors: {
                email: "Bitte E-Mail prüfen.",
                password: "Das Passwort erfüllt die Anforderungen nicht.",
                name: "Bitte den Namen des Kunden eingeben.",
                project: "Bitte den Projektnamen eingeben.",
                pin: "Der PIN hat 4 Ziffern.",
                admin: "Diese E-Mail gehört zu einem Administrator.",
                banned: "Dieses Konto ist gesperrt.",
                generic: "Konnte nicht erstellt werden. Bitte erneut versuchen.",
                tooMany: "Zu viele Neuanlagen in kurzer Zeit. Bitte etwas warten.",
            },
        },
    },
    en: {
        stages: { deposit: "Awaiting deposit", development: "In development", final: "Awaiting final payment", done: "Completed" },
        review: { none: "Not sent", pending: "Pending review", accepted: "Approved", rejected: "Rejected" },
        reasons: {
            budget: "Not included in the agreed budget",
            design: "Changes the design you already approved",
            scope: "Goes beyond the agreed scope",
            incomplete: "Information is missing",
            other: "Other reason",
        },
        sections: {
            business: { title: "Business details", text: "Who you are, what you do and how people reach you." },
            identity: { title: "Visual identity", text: "Logo, typefaces, tone and brand colors." },
            structure: { title: "Structure and features", text: "Pages, main action, languages and forms." },
            content: { title: "Content", text: "Copy, photos, videos and products." },
            integrations: { title: "Integrations", text: "External services connected to the site." },
            infra: { title: "Infrastructure and access", text: "Existing domain, hosting and email accounts." },
            legal: { title: "Legal", text: "Country of operation, to prepare the legal texts." },
            approvals: { title: "Reviews and approvals", text: "The person who approves changes." },
        },
        fields: {
            tradeName: { label: "Trading name" },
            legalName: { label: "Legal company name" },
            taxId: { label: "Tax ID", hint: "Only if it has to appear on the site." },
            description: { label: "Industry and description", hint: "What you do, who it's for and what sets you apart." },
            address: { label: "Address" },
            hours: { label: "Opening hours" },
            phones: { label: "Phone and WhatsApp" },
            email: { label: "Official contact email" },
            socials: { label: "Social media", hint: "One link per line." },
            refLikes: { label: "Reference sites you like", hint: "Two or three links, one per line." },
            refDislike: { label: "A site you don't like", hint: "And why, if you'd like to tell us." },
            logoLink: { label: "Logo", hint: "Link to Drive, Dropbox or WeTransfer with the logo as SVG, AI, PDF or transparent PNG, in high resolution." },
            brandAssets: { label: "Typefaces and brand guidelines", hint: "Names or a link, if they exist." },
            tone: { label: "Tone of voice" },
            paletteId: { label: "Color palette", hint: "If your brand has no colors yet, pick a starting direction: we refine it in the final design." },
            customPalette: { label: "Your own palette", hint: "HEX codes or a reference, e.g. #0A1421, #4B92F4, #E7F3F7." },
            siteSections: { label: "Site pages", hint: "Up to 5: Home, About, Services, Menu, Gallery, Contact…" },
            mainAction: { label: "Visitor's main action" },
            mainActionOther: { label: "Which one?" },
            languages: { label: "Site languages" },
            translations: { label: "Who provides the translations?" },
            forms: { label: "Forms", hint: "Fields for each one and the email that receives enquiries." },
            textsMode: { label: "Copy" },
            textsLink: { label: "Final copy", hint: "Link to the document, if you already have it." },
            mediaLink: { label: "Photos and videos", hint: "Link to a folder organised by page, in the highest quality possible." },
            mediaLater: { label: "Will you send them later?", hint: "We'll use placeholder images until we have the originals." },
            extraInfo: { label: "Additional information", hint: "Testimonials, FAQs, certifications or awards." },
            ecommerce: { label: "Does the site sell products online?" },
            productsLink: { label: "Product list", hint: "Name, description, price, variants, stock and photo for each product." },
            productLoad: { label: "Would you like a quote for loading the catalog?", hint: "Additional service, from €65." },
            integrations: { label: "Services to integrate" },
            integrationNotes: { label: "Integration details", hint: "Existing accounts, chosen payment gateway, etc. Never paste passwords or keys." },
            existingSite: { label: "Do you already have a site or domain?" },
            domainProvider: { label: "Domain provider (DNS)" },
            hosting: { label: "Current hosting" },
            corporateEmail: { label: "Company email accounts" },
            accessNotes: { label: "How you'll share access", hint: "Invite us as a user or send the details through a private channel. Don't write passwords here." },
            country: { label: "Country of operation" },
            legalNotes: { label: "Legal notes", hint: "If you already have legal texts or an advisor who reviews them." },
            approverName: { label: "Person responsible for approvals" },
            approverContact: { label: "Their contact", hint: "Email or phone." },
        },
        options: {
            tone: { formal: "Formal", close: "Friendly", modern: "Modern", classic: "Classic" },
            mainAction: { book: "Book", buy: "Buy", whatsapp: "Message on WhatsApp", quote: "Request a quote", other: "Other" },
            translations: { client: "I'll provide them", deepdev: "DeepDev should quote them", single: "The site is in one language" },
            textsMode: { deepdev: "DeepDev drafts sample copy and I approve it", client: "I'll send the final copy" },
            yesNo: { yes: "Yes", no: "No" },
            integrations: { maps: "Google Maps", analytics: "Google Analytics", pixel: "Meta Pixel", mercadopago: "Mercado Pago", stripe: "Stripe", newsletter: "Email or newsletter", whatsapp: "WhatsApp", none: "None for now" },
            country: { AR: "Argentina", ES: "Spain", CH: "Switzerland", other: "Other" },
        },
        checklist: [
            "Business details and official contact",
            "Logo and brand assets",
            "Chosen or custom color palette",
            "Pages and features defined",
            "Copy",
            "Photos and videos (or notice of later delivery)",
            "Product list (e-commerce)",
            "Access to existing domain and hosting",
            "Integration and payment gateway details",
            "Person responsible for approvals",
        ],
        palettes: {
            custom: "I have my own palette",
            light: "Light",
            dark: "Dark",
            preview: "How it could look",
            selected: "Selected",
            clear: "Clear selection",
            names: ["Elegant monochrome", "Warm gastronomy", "Natural / Rural", "Corporate", "Technology", "Mediterranean", "Premium / Wine", "Fresh / Modern", "Nordic", "Terracotta", "Forest", "Health / Clinic", "Black and gold", "Ocean", "Soft pastel", "Industrial", "Coffee / Brunch", "Editorial / Fashion", "Fintech", "Energy / Sport", "Playful / Kids", "Spa / Wellness", "Real estate", "Alpine"],
            mock: { links: ["Home", "About", "Contact"], title: "Your brand, at its best.", text: "A rough example of how these colors work together.", cta: "Book now", cards: ["Services", "Gallery", "Reviews"] },
        },
        client: {
            tabHome: "Home",
            tabProject: "Project",
            kicker: "Project kickoff",
            empty: "You don't have an active project yet.",
            emptyText: "Once DeepDev Studio sets up your project, you'll find everything we need to get started here.",
            projects: "Your projects",
            stage: "Project status",
            progress: "{n} of {total} items complete",
            saving: "Saving draft…",
            saved: "Draft saved · {time}",
            saveError: "We couldn't save the draft. We'll try again when you keep typing.",
            unsent: "You have unsent changes.",
            upToDate: "Everything you entered has been sent.",
            statusTitle: "DeepDev Studio review",
            pending: "We've received your information. It's pending review and approval by DeepDev Studio.",
            accepted: "DeepDev Studio approved your latest submission.",
            rejected: "DeepDev Studio couldn't approve your latest submission.",
            never: "Fill in what you have and send it: you can send the rest later.",
            reason: "Reason",
            messages: "Messages from DeepDev Studio",
            checklistTitle: "Delivery checklist",
            termsTitle: "Project terms",
            termsItems: [
                "The agreed price is paid in two parts: a 50% deposit, which books your place in our production calendar, and 50% on delivery, once the final deployment is approved.",
                "The delivery timeline starts when we've received all the information and materials in this form. Timelines are estimates.",
                "If the materials aren't complete after 15 days, the project is put on hold and rescheduled. After 30 days it's considered dropped and the deposit isn't refunded.",
                "No refunds are given for delays, cancellations or any other reason outside DeepDev Studio's control.",
                "Includes 2 rounds of revisions on the approved design and a 15-day technical warranty after launch. A full restructure is quoted separately.",
                "Only decisions from the person appointed to approve changes are taken into account.",
                "Domain, paid services, API keys and third-party subscriptions are paid by you. Anything outside the agreement is quoted separately.",
                "The legal texts we prepare are templates: validating them is the site owner's responsibility.",
            ],
            termsAccept: "I have read and accept the project terms and DeepDev Studio's {terms} and {privacy}.",
            termsLink: "terms and conditions",
            privacyLink: "privacy policy",
            submit: "Send documentation",
            submitting: "Sending…",
            submitOk: "Sent. We'll let you know when DeepDev Studio reviews it.",
            submitError: "We couldn't send your information. Please try again.",
            noChanges: "There are no new changes to send.",
            invalid: "Please check the highlighted fields.",
            termsRequired: "You need to accept the terms to send.",
            legalOutdated: "We've updated our terms and policies. Please reload the page, review them and send again.",
            tooMany: "Too many submissions in a row. Please try again in a few minutes.",
            inbox: "Notifications",
            inboxEmpty: "No notifications.",
            markRead: "Mark as read",
            inboxTypes: {
                accepted: "Your submission was approved.",
                rejected: "Your submission was rejected.",
                message: "You have a new message from DeepDev Studio.",
                stage: "Your project is now: {stage}.",
            },
            invalidUrl: "It must be a link starting with https://",
            secretWarning: "For your security, never write passwords in this form.",
            loadError: "We couldn't load your project.",
            retry: "Try again",
        },
        admin: {
            tabHome: "Home",
            tabProjects: "Projects",
            kicker: "Projects",
            title: "Project kickoffs",
            newClient: "New client",
            inbox: "Notifications",
            inboxEmpty: "No notifications.",
            markSeen: "Mark as seen",
            inboxTypes: { submitted: "{client} sent documentation", created: "{client} created" },
            tabs: { deposit: "Deposit", development: "In development", final: "Final payment", done: "Completed", deleted: "Deleted" },
            cols: { project: "Project", progress: "Checklist", review: "Review", updated: "Updated" },
            empty: "No projects in this tab.",
            changed: "Unreviewed changes",
            back: "Back to list",
            loadError: "Couldn't load.",
            moveTo: "Move to",
            export: "Export documentation",
            exporting: "Exporting…",
            remove: "Delete project",
            removeConfirm: "The project disappears from the client's dashboard and stays under Deleted.",
            removeReason: "Reason (optional)",
            confirm: "Confirm",
            cancel: "Cancel",
            restore: "Restore",
            deletedOn: "Deleted on {date}",
            reviewTitle: "Review",
            submission: "Submission {n}",
            noSubmission: "The client hasn't sent any information yet.",
            changedFields: "{n} fields changed",
            before: "Before",
            after: "Now",
            accept: "Approve",
            reject: "Reject",
            reasonLabel: "Rejection reason",
            messageLabel: "Message for the client",
            send: "Send response",
            sent: "Response sent to the client's dashboard and email.",
            dataTitle: "Submitted documentation",
            changedMark: "Changed",
            noValue: "—",
            messageTitle: "Message to the client",
            messagePlaceholder: "It goes to their dashboard and email.",
            historyTitle: "History",
            termsAccepted: "Accepted terms v{v}",
            messageSent: "Message sent.",
            tasksTitle: "Reminders",
            taskTitle: "Title",
            taskDescription: "Description",
            addTask: "Add",
            todo: "To do",
            done: "Done",
            deleteTask: "Delete",
            noTasks: "No reminders.",
            signTitle: "Sign the action",
            signHint: "4-digit signing PIN. Remembered for 5 minutes in this tab.",
            signConfirm: "Sign",
            signCancel: "Cancel",
            pinWrong: "Incorrect PIN.",
            pinWrongLeft: "Incorrect PIN. {n} attempt(s) left.",
            pinLocked: "Signing locked after too many attempts. Try again after {time}.",
            pinError: "We couldn't verify the signature.",
            actionError: "The action couldn't be completed.",
            exportDoc: { title: "Project kickoff documentation", generated: "Exported on {date}", submissions: "Submissions", terms: "Accepted terms", messages: "Messages", client: "Client", stage: "Status" },
        },
        register: {
            kicker: "New client",
            title: "New project",
            text: "Create the account with the email the client gave you. They get the verification email and, once they sign in, they see their project kickoff.",
            clientName: "Client",
            projectName: "Project",
            email: "Client email",
            password: "Initial password",
            passwordNote: "If the email already has an account, the project is added and the password stays the same.",
            generate: "Generate",
            show: "Show",
            hide: "Hide",
            language: "Notification language",
            pin: "Signing PIN",
            reqs: ["At least 10 characters", "One uppercase letter", "One number", "One symbol"],
            submit: "Create account and project",
            submitting: "Creating…",
            ok: "Done: the account and project are created and the verification email is on its way.",
            okExisting: "The email already had an account: we added the new project without changing the password.",
            mailFailed: "Everything is created, but the email wasn't sent. Check your Brevo settings.",
            another: "Add another",
            toProjects: "View projects",
            back: "Back to dashboard",
            errors: {
                email: "Please check the email.",
                password: "The password doesn't meet the requirements.",
                name: "Enter the client's name.",
                project: "Enter the project name.",
                pin: "The PIN has 4 digits.",
                admin: "That email belongs to an administrator.",
                banned: "That account is suspended.",
                generic: "Couldn't create it. Please try again.",
                tooMany: "Too many new clients in a row. Please wait a bit.",
            },
        },
    },
    fr: {
        stages: { deposit: "En attente d'acompte", development: "En développement", final: "En attente du paiement final", done: "Terminé" },
        review: { none: "Non envoyé", pending: "En attente de validation", accepted: "Validé", rejected: "Refusé" },
        reasons: {
            budget: "Non inclus dans le budget convenu",
            design: "Modifie le design déjà validé",
            scope: "Dépasse le périmètre convenu",
            incomplete: "Il manque des informations pour avancer",
            other: "Autre motif",
        },
        sections: {
            business: { title: "Informations sur l'entreprise", text: "Qui vous êtes, ce que vous faites et comment vous joindre." },
            identity: { title: "Identité visuelle", text: "Logo, typographies, ton et couleurs de la marque." },
            structure: { title: "Structure et fonctionnalités", text: "Pages, action principale, langues et formulaires." },
            content: { title: "Contenu", text: "Textes, photos, vidéos et produits." },
            integrations: { title: "Intégrations", text: "Services externes connectés au site." },
            infra: { title: "Infrastructure et accès", text: "Domaine, hébergement et adresses e-mail existants." },
            legal: { title: "Cadre légal", text: "Pays d'activité, pour préparer les textes légaux." },
            approvals: { title: "Révisions et validations", text: "La personne qui valide les modifications." },
        },
        fields: {
            tradeName: { label: "Nom commercial" },
            legalName: { label: "Raison sociale" },
            taxId: { label: "N° SIRET / TVA", hint: "Uniquement s'il doit apparaître sur le site." },
            description: { label: "Secteur et description", hint: "Ce que vous faites, pour qui et ce qui vous distingue." },
            address: { label: "Adresse" },
            hours: { label: "Horaires d'ouverture" },
            phones: { label: "Téléphone et WhatsApp" },
            email: { label: "E-mail de contact officiel" },
            socials: { label: "Réseaux sociaux", hint: "Un lien par ligne." },
            refLikes: { label: "Sites de référence que vous aimez", hint: "Deux ou trois liens, un par ligne." },
            refDislike: { label: "Un site que vous n'aimez pas", hint: "Et pourquoi, si vous voulez nous le dire." },
            logoLink: { label: "Logo", hint: "Lien Drive, Dropbox ou WeTransfer avec le logo en SVG, AI, PDF ou PNG sans fond, en haute résolution." },
            brandAssets: { label: "Typographies et charte graphique", hint: "Noms ou lien, s'ils existent." },
            tone: { label: "Ton de communication" },
            paletteId: { label: "Palette de couleurs", hint: "Si votre marque n'a pas encore de couleurs, choisissez une direction : elle sera affinée dans le design final." },
            customPalette: { label: "Votre propre palette", hint: "Codes HEX ou une référence, par exemple : #0A1421, #4B92F4, #E7F3F7." },
            siteSections: { label: "Pages du site", hint: "5 au maximum : Accueil, À propos, Services, Carte, Galerie, Contact…" },
            mainAction: { label: "Action principale du visiteur" },
            mainActionOther: { label: "Laquelle ?" },
            languages: { label: "Langues du site" },
            translations: { label: "Qui fournit les traductions ?" },
            forms: { label: "Formulaires", hint: "Champs de chaque formulaire et e-mail qui reçoit les demandes." },
            textsMode: { label: "Textes" },
            textsLink: { label: "Textes définitifs", hint: "Lien vers le document, si vous l'avez déjà." },
            mediaLink: { label: "Photos et vidéos", hint: "Lien vers un dossier organisé par page, dans la meilleure qualité possible." },
            mediaLater: { label: "Les enverrez-vous plus tard ?", hint: "Nous avançons avec des images provisoires jusqu'à recevoir les originales." },
            extraInfo: { label: "Informations complémentaires", hint: "Témoignages, questions fréquentes, certifications ou distinctions." },
            ecommerce: { label: "Le site vend-il des produits en ligne ?" },
            productsLink: { label: "Liste des produits", hint: "Nom, description, prix, variantes, stock et photo de chaque produit." },
            productLoad: { label: "Souhaitez-vous un devis pour la saisie du catalogue ?", hint: "Service supplémentaire, à partir de 65 €." },
            integrations: { label: "Services à intégrer" },
            integrationNotes: { label: "Détails des intégrations", hint: "Comptes existants, passerelle de paiement choisie, etc. Ne collez jamais de mots de passe ni de clés." },
            existingSite: { label: "Avez-vous déjà un site ou un domaine ?" },
            domainProvider: { label: "Fournisseur du domaine (DNS)" },
            hosting: { label: "Hébergement actuel" },
            corporateEmail: { label: "Adresses e-mail professionnelles" },
            accessNotes: { label: "Comment vous partagerez les accès", hint: "Invitez-nous comme utilisateur ou envoyez les données par un canal privé. N'écrivez pas de mots de passe ici." },
            country: { label: "Pays d'activité" },
            legalNotes: { label: "Remarques légales", hint: "Si vous avez déjà des textes légaux ou un conseiller qui les relit." },
            approverName: { label: "Personne responsable des validations" },
            approverContact: { label: "Contact de cette personne", hint: "E-mail ou téléphone." },
        },
        options: {
            tone: { formal: "Formel", close: "Proche", modern: "Moderne", classic: "Classique" },
            mainAction: { book: "Réserver", buy: "Acheter", whatsapp: "Écrire sur WhatsApp", quote: "Demander un devis", other: "Autre" },
            translations: { client: "Je les fournis", deepdev: "DeepDev établit un devis", single: "Le site est en une seule langue" },
            textsMode: { deepdev: "DeepDev rédige des textes d'exemple et je les valide", client: "J'envoie les textes définitifs" },
            yesNo: { yes: "Oui", no: "Non" },
            integrations: { maps: "Google Maps", analytics: "Google Analytics", pixel: "Meta Pixel", mercadopago: "Mercado Pago", stripe: "Stripe", newsletter: "E-mail ou newsletter", whatsapp: "WhatsApp", none: "Aucune pour l'instant" },
            country: { AR: "Argentine", ES: "Espagne", CH: "Suisse", other: "Autre" },
        },
        checklist: [
            "Informations sur l'entreprise et contact officiel",
            "Logo et éléments d'identité",
            "Palette de couleurs choisie ou personnalisée",
            "Pages et fonctionnalités définies",
            "Textes",
            "Photos et vidéos (ou avis d'envoi ultérieur)",
            "Liste des produits (e-commerce)",
            "Accès au domaine et à l'hébergement existants",
            "Détails des intégrations et passerelles de paiement",
            "Personne responsable des validations",
        ],
        palettes: {
            custom: "J'ai ma propre palette",
            light: "Clair",
            dark: "Sombre",
            preview: "Voici à quoi cela pourrait ressembler",
            selected: "Choisie",
            clear: "Retirer la sélection",
            names: ["Monochrome élégant", "Gastronomie chaleureuse", "Nature / Rural", "Corporate", "Technologie", "Méditerranée", "Premium / Vin", "Frais / Moderne", "Nordique", "Terre cuite", "Forêt", "Santé / Clinique", "Noir et or", "Océan", "Pastel doux", "Industriel", "Café / Brunch", "Éditorial / Mode", "Fintech", "Énergie / Sport", "Ludique / Enfants", "Spa / Bien-être", "Immobilier", "Alpin"],
            mock: { links: ["Accueil", "À propos", "Contact"], title: "Votre marque, sous son meilleur jour.", text: "Un exemple indicatif de la façon dont ces couleurs se combinent.", cta: "Réserver", cards: ["Services", "Galerie", "Avis"] },
        },
        client: {
            tabHome: "Accueil",
            tabProject: "Projet",
            kicker: "Lancement du projet",
            empty: "Vous n'avez pas encore de projet actif.",
            emptyText: "Dès que DeepDev Studio aura créé votre projet, vous trouverez ici tout ce dont nous avons besoin pour démarrer.",
            projects: "Vos projets",
            stage: "État du projet",
            progress: "{n} sur {total} points complétés",
            saving: "Enregistrement du brouillon…",
            saved: "Brouillon enregistré · {time}",
            saveError: "Nous n'avons pas pu enregistrer le brouillon. Nous réessaierons quand vous continuerez à écrire.",
            unsent: "Vous avez des modifications non envoyées.",
            upToDate: "Tout ce que vous avez saisi a été envoyé.",
            statusTitle: "Validation de DeepDev Studio",
            pending: "Nous avons reçu vos informations. Elles sont en attente de validation par DeepDev Studio.",
            accepted: "DeepDev Studio a validé votre dernier envoi.",
            rejected: "DeepDev Studio n'a pas pu valider votre dernier envoi.",
            never: "Remplissez ce que vous avez et envoyez-le : vous pourrez envoyer le reste plus tard.",
            reason: "Motif",
            messages: "Messages de DeepDev Studio",
            checklistTitle: "Checklist de livraison",
            termsTitle: "Conditions du projet",
            termsItems: [
                "Le prix convenu se règle en deux fois : un acompte de 50 %, qui réserve votre place dans notre calendrier de production, et 50 % à la livraison, une fois le déploiement final validé.",
                "Le délai de livraison commence à courir lorsque nous avons reçu toutes les informations et tout le matériel de ce formulaire. Les délais sont indicatifs.",
                "Si le matériel n'est pas complet au bout de 15 jours, le projet est mis en attente et reprogrammé. Au bout de 30 jours, il est considéré comme abandonné et l'acompte n'est pas remboursé.",
                "Aucun remboursement n'est effectué en cas de retard, d'annulation ou pour tout autre motif indépendant de DeepDev Studio.",
                "Comprend 2 séries de révisions sur le design validé et 15 jours de garantie technique après le lancement. Une restructuration complète fait l'objet d'un devis séparé.",
                "Seules les décisions de la personne désignée pour valider les modifications sont prises en compte.",
                "Le domaine, les services payants, les clés API et les abonnements tiers sont à votre charge. Tout ce qui ne figure pas dans l'accord fait l'objet d'un devis séparé.",
                "Les textes légaux que nous préparons sont des modèles indicatifs : leur validation relève de la responsabilité du titulaire du site.",
            ],
            termsAccept: "J'ai lu et j'accepte les conditions du projet, les {terms} et la {privacy} de DeepDev Studio.",
            termsLink: "conditions générales",
            privacyLink: "politique de confidentialité",
            submit: "Envoyer la documentation",
            submitting: "Envoi…",
            submitOk: "Envoyé. Nous vous préviendrons dès que DeepDev Studio l'aura examiné.",
            submitError: "Nous n'avons pas pu envoyer les informations. Veuillez réessayer.",
            noChanges: "Il n'y a pas de nouvelles modifications à envoyer.",
            invalid: "Vérifiez les champs signalés.",
            termsRequired: "Pour envoyer, vous devez accepter les conditions.",
            legalOutdated: "Nous avons mis à jour nos conditions et politiques. Rechargez la page, relisez-les et renvoyez.",
            tooMany: "Trop d'envois d'affilée. Réessayez dans quelques minutes.",
            inbox: "Notifications",
            inboxEmpty: "Aucune notification.",
            markRead: "Marquer comme lues",
            inboxTypes: {
                accepted: "Votre envoi a été validé.",
                rejected: "Votre envoi a été refusé.",
                message: "Vous avez un nouveau message de DeepDev Studio.",
                stage: "Votre projet est passé à : {stage}.",
            },
            invalidUrl: "Il doit s'agir d'un lien commençant par https://",
            secretWarning: "Pour votre sécurité, n'écrivez jamais de mots de passe dans ce formulaire.",
            loadError: "Nous n'avons pas pu charger votre projet.",
            retry: "Réessayer",
        },
        admin: {
            tabHome: "Accueil",
            tabProjects: "Projets",
            kicker: "Projets",
            title: "Lancements de projets",
            newClient: "Nouveau client",
            inbox: "Notifications",
            inboxEmpty: "Aucune notification.",
            markSeen: "Marquer comme vues",
            inboxTypes: { submitted: "{client} a envoyé de la documentation", created: "{client} créé" },
            tabs: { deposit: "Acompte", development: "En développement", final: "Paiement final", done: "Terminés", deleted: "Supprimés" },
            cols: { project: "Projet", progress: "Checklist", review: "Validation", updated: "Mis à jour" },
            empty: "Aucun projet dans cet onglet.",
            changed: "Modifications non examinées",
            back: "Retour à la liste",
            loadError: "Chargement impossible.",
            moveTo: "Déplacer vers",
            export: "Exporter la documentation",
            exporting: "Export…",
            remove: "Supprimer le projet",
            removeConfirm: "Le projet disparaît de l'espace du client et reste dans Supprimés.",
            removeReason: "Motif (facultatif)",
            confirm: "Confirmer",
            cancel: "Annuler",
            restore: "Restaurer",
            deletedOn: "Supprimé le {date}",
            reviewTitle: "Validation",
            submission: "Envoi {n}",
            noSubmission: "Le client n'a encore envoyé aucune information.",
            changedFields: "{n} champs modifiés",
            before: "Avant",
            after: "Maintenant",
            accept: "Valider",
            reject: "Refuser",
            reasonLabel: "Motif du refus",
            messageLabel: "Message pour le client",
            send: "Envoyer la réponse",
            sent: "Réponse envoyée : elle est arrivée dans l'espace et la boîte mail du client.",
            dataTitle: "Documentation envoyée",
            changedMark: "Modifié",
            noValue: "—",
            messageTitle: "Message au client",
            messagePlaceholder: "Il arrive dans son espace et dans sa boîte mail.",
            historyTitle: "Historique",
            termsAccepted: "Conditions v{v} acceptées",
            messageSent: "Message envoyé.",
            tasksTitle: "Rappels",
            taskTitle: "Titre",
            taskDescription: "Description",
            addTask: "Ajouter",
            todo: "À faire",
            done: "Faits",
            deleteTask: "Supprimer",
            noTasks: "Aucun rappel.",
            signTitle: "Signez l'action",
            signHint: "Code de signature à 4 chiffres. Mémorisé 5 minutes dans cet onglet.",
            signConfirm: "Signer",
            signCancel: "Annuler",
            pinWrong: "Code incorrect.",
            pinWrongLeft: "Code incorrect. Il reste {n} tentative(s).",
            pinLocked: "Signature bloquée après trop de tentatives. Réessayez après {time}.",
            pinError: "Impossible de vérifier la signature.",
            actionError: "L'action n'a pas pu être effectuée.",
            exportDoc: { title: "Documentation de lancement du projet", generated: "Exporté le {date}", submissions: "Envois", terms: "Acceptation des conditions", messages: "Messages", client: "Client", stage: "État" },
        },
        register: {
            kicker: "Nouveau client",
            title: "Nouveau projet",
            text: "Créez le compte avec l'e-mail que le client vous a donné. Il reçoit l'e-mail de vérification et, en se connectant, il voit directement le lancement de son projet.",
            clientName: "Client",
            projectName: "Projet",
            email: "E-mail du client",
            password: "Mot de passe initial",
            passwordNote: "Si l'e-mail a déjà un compte, le projet y est ajouté et le mot de passe reste inchangé.",
            generate: "Générer",
            show: "Afficher",
            hide: "Masquer",
            language: "Langue des notifications",
            pin: "Code de signature",
            reqs: ["10 caractères minimum", "Une majuscule", "Un chiffre", "Un symbole"],
            submit: "Créer le compte et le projet",
            submitting: "Création…",
            ok: "C'est fait : le compte et le projet sont créés et l'e-mail de vérification est parti.",
            okExisting: "L'e-mail avait déjà un compte : nous avons ajouté le nouveau projet sans changer le mot de passe.",
            mailFailed: "Tout est créé, mais l'e-mail n'est pas parti. Vérifiez la configuration de Brevo.",
            another: "Ajouter un autre client",
            toProjects: "Voir les projets",
            back: "Retour à l'espace",
            errors: {
                email: "Vérifiez l'e-mail.",
                password: "Le mot de passe ne respecte pas les exigences.",
                name: "Indiquez le nom du client.",
                project: "Indiquez le nom du projet.",
                pin: "Le code comporte 4 chiffres.",
                admin: "Cet e-mail appartient à un administrateur.",
                banned: "Ce compte est suspendu.",
                generic: "Création impossible. Veuillez réessayer.",
                tooMany: "Trop de créations d'affilée. Patientez un peu.",
            },
        },
    },
    it: {
        stages: { deposit: "In attesa di acconto", development: "In sviluppo", final: "In attesa del saldo", done: "Completato" },
        review: { none: "Non inviato", pending: "In attesa di revisione", accepted: "Approvato", rejected: "Rifiutato" },
        reasons: {
            budget: "Non incluso nel preventivo concordato",
            design: "Modifica il design già approvato",
            scope: "Va oltre il perimetro concordato",
            incomplete: "Mancano informazioni per procedere",
            other: "Altro motivo",
        },
        sections: {
            business: { title: "Dati dell'attività", text: "Chi siete, cosa fate e come contattarvi." },
            identity: { title: "Identità visiva", text: "Logo, font, tono e colori del brand." },
            structure: { title: "Struttura e funzionalità", text: "Pagine, azione principale, lingue e moduli." },
            content: { title: "Contenuti", text: "Testi, foto, video e prodotti." },
            integrations: { title: "Integrazioni", text: "Servizi esterni collegati al sito." },
            infra: { title: "Infrastruttura e accessi", text: "Dominio, hosting e indirizzi email esistenti." },
            legal: { title: "Quadro legale", text: "Paese in cui operate, per preparare i testi legali." },
            approvals: { title: "Revisioni e approvazioni", text: "La persona che approva le modifiche." },
        },
        fields: {
            tradeName: { label: "Nome commerciale" },
            legalName: { label: "Ragione sociale" },
            taxId: { label: "Partita IVA / Codice fiscale", hint: "Solo se deve comparire sul sito." },
            description: { label: "Settore e descrizione", hint: "Cosa fate, a chi vi rivolgete e cosa vi distingue." },
            address: { label: "Indirizzo" },
            hours: { label: "Orari di apertura" },
            phones: { label: "Telefono e WhatsApp" },
            email: { label: "Email di contatto ufficiale" },
            socials: { label: "Social network", hint: "Un link per riga." },
            refLikes: { label: "Siti di riferimento che ti piacciono", hint: "Due o tre link, uno per riga." },
            refDislike: { label: "Un sito che non ti piace", hint: "E perché, se vuoi raccontarcelo." },
            logoLink: { label: "Logo", hint: "Link a Drive, Dropbox o WeTransfer con il logo in SVG, AI, PDF o PNG senza sfondo, in alta risoluzione." },
            brandAssets: { label: "Font e manuale del brand", hint: "Nomi o link, se esistono." },
            tone: { label: "Tono di comunicazione" },
            paletteId: { label: "Palette di colori", hint: "Se il tuo brand non ha ancora dei colori, scegli una combinazione indicativa: poi la adattiamo al design finale." },
            customPalette: { label: "Palette personalizzata", hint: "Codici HEX o un riferimento. Ad esempio: #0A1421, #4B92F4, #E7F3F7." },
            siteSections: { label: "Pagine del sito", hint: "Massimo 5: Home, Chi siamo, Servizi, Menù, Galleria, Contatti…" },
            mainAction: { label: "Azione principale del visitatore" },
            mainActionOther: { label: "Quale?" },
            languages: { label: "Lingue del sito" },
            translations: { label: "Chi fornisce le traduzioni?" },
            forms: { label: "Moduli", hint: "Campi di ogni modulo e l'email che riceve le richieste." },
            textsMode: { label: "Testi" },
            textsLink: { label: "Testi definitivi", hint: "Link al documento, se li hai già." },
            mediaLink: { label: "Foto e video", hint: "Link a una cartella organizzata per pagina, nella migliore qualità possibile." },
            mediaLater: { label: "Li invierai più avanti?", hint: "Procediamo con immagini provvisorie finché non avremo quelle originali." },
            extraInfo: { label: "Informazioni aggiuntive", hint: "Testimonianze, domande frequenti, certificazioni o premi." },
            ecommerce: { label: "Il sito vende prodotti online?" },
            productsLink: { label: "Elenco dei prodotti", hint: "Nome, descrizione, prezzo, varianti, stock e foto di ogni prodotto." },
            productLoad: { label: "Vuoi un preventivo per il caricamento del catalogo?", hint: "Servizio aggiuntivo, da 65 €." },
            integrations: { label: "Servizi da integrare" },
            integrationNotes: { label: "Dati delle integrazioni", hint: "Account che hai già, gateway di pagamento scelto, ecc. Non incollare mai password o chiavi." },
            existingSite: { label: "Hai già un sito o un dominio?" },
            domainProvider: { label: "Provider del dominio (DNS)" },
            hosting: { label: "Hosting attuale" },
            corporateEmail: { label: "Email aziendali" },
            accessNotes: { label: "Come condividerai gli accessi", hint: "Invitaci come utente o inviaci i dati tramite un canale privato. Non scrivere password qui." },
            country: { label: "Paese in cui operi" },
            legalNotes: { label: "Note legali", hint: "Se hai già testi legali o un consulente che li rivede." },
            approverName: { label: "Responsabile delle approvazioni" },
            approverContact: { label: "Contatto di questa persona", hint: "Email o telefono." },
        },
        options: {
            tone: { formal: "Formale", close: "Vicino", modern: "Moderno", classic: "Classico" },
            mainAction: { book: "Prenotare", buy: "Acquistare", whatsapp: "Scrivere su WhatsApp", quote: "Chiedere un preventivo", other: "Altro" },
            translations: { client: "Le fornisco io", deepdev: "Preventivo di DeepDev", single: "Il sito è in una sola lingua" },
            textsMode: { deepdev: "DeepDev scrive testi di esempio e io li approvo", client: "Invio io i testi definitivi" },
            yesNo: { yes: "Sì", no: "No" },
            integrations: { maps: "Google Maps", analytics: "Google Analytics", pixel: "Meta Pixel", mercadopago: "Mercado Pago", stripe: "Stripe", newsletter: "Email o newsletter", whatsapp: "WhatsApp", none: "Nessuna per ora" },
            country: { AR: "Argentina", ES: "Spagna", CH: "Svizzera", other: "Altro" },
        },
        checklist: [
            "Dati dell'attività e contatto ufficiale",
            "Logo e materiale di identità",
            "Palette di colori scelta o personalizzata",
            "Pagine e funzionalità definite",
            "Testi",
            "Foto e video (o avviso di invio successivo)",
            "Elenco dei prodotti (e-commerce)",
            "Accessi a dominio e hosting esistenti",
            "Dati delle integrazioni e dei gateway di pagamento",
            "Responsabile delle approvazioni",
        ],
        palettes: {
            custom: "Ho la mia palette",
            light: "Chiaro",
            dark: "Scuro",
            preview: "Ecco come potrebbe apparire",
            selected: "Scelta",
            clear: "Rimuovi selezione",
            names: ["Monocromo elegante", "Gastronomia calda", "Naturale / Rurale", "Corporate", "Tecnologia", "Mediterraneo", "Premium / Vino", "Fresco / Moderno", "Nordico", "Terracotta", "Bosco", "Salute / Clinica", "Nero e oro", "Oceano", "Pastello tenue", "Industriale", "Caffè / Brunch", "Editoriale / Moda", "Fintech", "Energia / Sport", "Giocoso / Bambini", "Spa / Benessere", "Immobiliare", "Alpino"],
            mock: { links: ["Home", "Chi siamo", "Contatti"], title: "Il tuo brand, nella sua versione migliore.", text: "Un esempio indicativo di come si combinano questi colori.", cta: "Prenota", cards: ["Servizi", "Galleria", "Recensioni"] },
        },
        client: {
            tabHome: "Home",
            tabProject: "Progetto",
            kicker: "Avvio del progetto",
            empty: "Non hai ancora un progetto attivo.",
            emptyText: "Quando DeepDev Studio avrà creato il tuo progetto, qui troverai tutto ciò che ci serve per iniziare.",
            projects: "I tuoi progetti",
            stage: "Stato del progetto",
            progress: "{n} di {total} punti completati",
            saving: "Salvataggio della bozza…",
            saved: "Bozza salvata · {time}",
            saveError: "Non siamo riusciti a salvare la bozza. Riproveremo quando continuerai a scrivere.",
            unsent: "Hai modifiche non inviate.",
            upToDate: "Tutto ciò che hai inserito è già stato inviato.",
            statusTitle: "Revisione di DeepDev Studio",
            pending: "Abbiamo ricevuto le tue informazioni. Sono in attesa di revisione e approvazione da parte di DeepDev Studio.",
            accepted: "DeepDev Studio ha approvato il tuo ultimo invio.",
            rejected: "DeepDev Studio non ha potuto approvare il tuo ultimo invio.",
            never: "Compila quello che hai e invialo: puoi mandare il resto più avanti.",
            reason: "Motivo",
            messages: "Messaggi di DeepDev Studio",
            checklistTitle: "Checklist di consegna",
            termsTitle: "Condizioni del progetto",
            termsItems: [
                "Il prezzo concordato si paga in due parti: 50% di acconto, che riserva il tuo posto nel calendario di produzione, e 50% alla consegna, una volta approvato il deploy finale.",
                "I tempi di consegna decorrono da quando riceviamo tutte le informazioni e il materiale di questo modulo. Le tempistiche sono indicative.",
                "Se dopo 15 giorni il materiale non è completo, il progetto viene sospeso e riprogrammato. Dopo 30 giorni si considera abbandonato e l'acconto non viene rimborsato.",
                "Non sono previsti rimborsi per ritardi, cancellazioni o altri motivi non imputabili a DeepDev Studio.",
                "Include 2 round di revisione sul design approvato e 15 giorni di garanzia tecnica dopo il lancio. Una ristrutturazione completa viene preventivata a parte.",
                "Si tiene conto solo delle decisioni della persona designata ad approvare le modifiche.",
                "Dominio, servizi a pagamento, API key e abbonamenti di terze parti sono a tuo carico. Ciò che non è nell'accordo viene preventivato a parte.",
                "I testi legali che prepariamo sono modelli indicativi: la loro validazione è responsabilità del titolare del sito.",
            ],
            termsAccept: "Ho letto e accetto le condizioni del progetto, i {terms} e l'{privacy} di DeepDev Studio.",
            termsLink: "termini e condizioni",
            privacyLink: "informativa sulla privacy",
            submit: "Invia documentazione",
            submitting: "Invio in corso…",
            submitOk: "Inviato. Ti avviseremo quando DeepDev Studio lo avrà esaminato.",
            submitError: "Non siamo riusciti a inviare le informazioni. Riprova.",
            noChanges: "Non ci sono nuove modifiche da inviare.",
            invalid: "Controlla i campi evidenziati.",
            termsRequired: "Per inviare devi accettare le condizioni.",
            legalOutdated: "Abbiamo aggiornato termini e informative. Ricarica la pagina, rileggili e invia di nuovo.",
            tooMany: "Troppi invii di seguito. Riprova tra qualche minuto.",
            inbox: "Avvisi",
            inboxEmpty: "Nessun avviso.",
            markRead: "Segna come letti",
            inboxTypes: {
                accepted: "Il tuo invio è stato approvato.",
                rejected: "Il tuo invio è stato rifiutato.",
                message: "Hai un nuovo messaggio da DeepDev Studio.",
                stage: "Il tuo progetto è passato a: {stage}.",
            },
            invalidUrl: "Deve essere un link che inizia con https://",
            secretWarning: "Per sicurezza, non scrivere mai password in questo modulo.",
            loadError: "Non siamo riusciti a caricare il tuo progetto.",
            retry: "Riprova",
        },
        admin: {
            tabHome: "Home",
            tabProjects: "Progetti",
            kicker: "Progetti",
            title: "Avvio dei progetti",
            newClient: "Nuovo cliente",
            inbox: "Avvisi",
            inboxEmpty: "Nessun avviso.",
            markSeen: "Segna come visti",
            inboxTypes: { submitted: "{client} ha inviato documentazione", created: "{client} creato" },
            tabs: { deposit: "Acconto", development: "In sviluppo", final: "Saldo", done: "Completati", deleted: "Eliminati" },
            cols: { project: "Progetto", progress: "Checklist", review: "Revisione", updated: "Aggiornato" },
            empty: "Nessun progetto in questa scheda.",
            changed: "Modifiche da rivedere",
            back: "Torna all'elenco",
            loadError: "Impossibile caricare.",
            moveTo: "Sposta in",
            export: "Esporta documentazione",
            exporting: "Esportazione…",
            remove: "Elimina progetto",
            removeConfirm: "Il progetto scompare dal pannello del cliente e resta in Eliminati.",
            removeReason: "Motivo (facoltativo)",
            confirm: "Conferma",
            cancel: "Annulla",
            restore: "Ripristina",
            deletedOn: "Eliminato il {date}",
            reviewTitle: "Revisione",
            submission: "Invio {n}",
            noSubmission: "Il cliente non ha ancora inviato informazioni.",
            changedFields: "{n} campi modificati",
            before: "Prima",
            after: "Ora",
            accept: "Approva",
            reject: "Rifiuta",
            reasonLabel: "Motivo del rifiuto",
            messageLabel: "Messaggio per il cliente",
            send: "Invia risposta",
            sent: "Risposta inviata: è arrivata nel pannello e nell'email del cliente.",
            dataTitle: "Documentazione inviata",
            changedMark: "Modificato",
            noValue: "—",
            messageTitle: "Messaggio al cliente",
            messagePlaceholder: "Arriva nel suo pannello e nella sua email.",
            historyTitle: "Cronologia",
            termsAccepted: "Ha accettato le condizioni v{v}",
            messageSent: "Messaggio inviato.",
            tasksTitle: "Promemoria",
            taskTitle: "Titolo",
            taskDescription: "Descrizione",
            addTask: "Aggiungi",
            todo: "Da fare",
            done: "Fatti",
            deleteTask: "Elimina",
            noTasks: "Nessun promemoria.",
            signTitle: "Firma l'azione",
            signHint: "Codice di firma di 4 cifre. Viene ricordato per 5 minuti in questa scheda.",
            signConfirm: "Firma",
            signCancel: "Annulla",
            pinWrong: "Codice errato.",
            pinWrongLeft: "Codice errato. Restano {n} tentativo/i.",
            pinLocked: "Firma bloccata per troppi tentativi. Riprova dopo le {time}.",
            pinError: "Impossibile verificare la firma.",
            actionError: "Impossibile completare l'azione.",
            exportDoc: { title: "Documentazione di avvio del progetto", generated: "Esportato il {date}", submissions: "Invii", terms: "Accettazione delle condizioni", messages: "Messaggi", client: "Cliente", stage: "Stato" },
        },
        register: {
            kicker: "Nuovo cliente",
            title: "Nuovo progetto",
            text: "Crea l'account con l'email che ti ha dato il cliente. Riceverà l'email di verifica e, quando accede, vedrà subito l'avvio del suo progetto.",
            clientName: "Cliente",
            projectName: "Progetto",
            email: "Email del cliente",
            password: "Password iniziale",
            passwordNote: "Se l'email ha già un account, il progetto viene aggiunto e la password resta invariata.",
            generate: "Genera",
            show: "Mostra",
            hide: "Nascondi",
            language: "Lingua degli avvisi",
            pin: "Codice di firma",
            reqs: ["Minimo 10 caratteri", "Una maiuscola", "Un numero", "Un simbolo"],
            submit: "Crea account e progetto",
            submitting: "Creazione…",
            ok: "Fatto: account e progetto sono stati creati e l'email di verifica è stata inviata.",
            okExisting: "L'email aveva già un account: abbiamo aggiunto il nuovo progetto senza modificare la password.",
            mailFailed: "Tutto è stato creato, ma l'email non è partita. Controlla la configurazione di Brevo.",
            another: "Aggiungi un altro",
            toProjects: "Vedi progetti",
            back: "Torna al pannello",
            errors: {
                email: "Controlla l'email.",
                password: "La password non soddisfa i requisiti.",
                name: "Inserisci il nome del cliente.",
                project: "Inserisci il nome del progetto.",
                pin: "Il codice ha 4 cifre.",
                admin: "Questa email appartiene a un amministratore.",
                banned: "Questo account è sospeso.",
                generic: "Impossibile creare. Riprova.",
                tooMany: "Troppe creazioni di seguito. Attendi un po'.",
            },
        },
    },
};

/* Textos del inicio de proyecto para el idioma activo. Si el idioma no es uno
   de los idiomas del Home: de* → de-CH, es* → es-AR, fr* → fr, it* → it, el resto → en. */
export const pickOnboarding = (texts: TextsConfig, language: string): OnboardingTexts => {
    const direct = texts[language]?.landing?.onboarding;
    if (direct) return direct;
    const l = (language || "").toLowerCase();
    return ONBOARDING[l.startsWith("de") ? "de-CH" : l.startsWith("es") ? "es-AR" : l.startsWith("fr") ? "fr" : l.startsWith("it") ? "it" : "en"];
};

export const LANDING: Record<LandingLocale, LandingTexts> = {
    "es-AR": {
        onboarding: ONBOARDING["es-AR"],
        lang: {
            title: "Elegí tu idioma",
            detected: "Detectamos que estás en {country}.",
            detectedUnknown: "Elegí el idioma con el que querés navegar.",
            suggested: "Sugerido",
            confirm: "Continuar",
            note: "Podés cambiarlo cuando quieras desde el menú.",
        },
        hero: {
            eyebrow: "Estudio digital · Argentina · España · Suiza",
            title: ["Marcas que se ven", "tan bien como", "funcionan."],
            text: "Unimos estrategia, diseño e ingeniería en un solo equipo para construir la identidad de tu marca y el producto digital que la lleva a tus clientes.",
            cta: "Hablemos de tu proyecto",
            ctaSecondary: "Cómo trabajamos",
            scroll: "Bajá",
        },
        manifesto: {
            kicker: "Manifiesto",
            text: "La mayoría de las marcas se parecen porque se construyen igual. Nosotros empezamos por entender qué te hace *distinto* y lo convertimos en algo que se puede usar: una identidad *clara,* una experiencia que se siente *tuya* y una tecnología que te *sostiene* mientras crecés.",
        },
        identity: {
            kicker: "Identidad de marca",
            title: "Una marca es un sistema, no un logo.",
            steps: [
                { title: "Escuchamos", text: "Antes de diseñar entendemos tu negocio, a tu público y lo que querés que sientan cuando te ven." },
                { title: "Definimos", text: "Color, tipografía, tono y forma. Cada decisión tiene un motivo y una regla." },
                { title: "Sistematizamos", text: "Convertimos la identidad en piezas reutilizables para que se vea igual en una web, una app o una historia de Instagram." },
                { title: "La llevamos a producto", text: "Tu marca cobra vida donde tus clientes la usan: en cada pantalla, cada botón y cada mensaje." },
            ],
        },
        power: {
            kicker: "Por qué DeepDev",
            title: "Todo el poder de un equipo completo. Sin intermediarios.",
            steps: [
                { title: "Un solo equipo", text: "Estrategia, diseño, desarrollo y automatización trabajan juntos desde el primer día. Nadie se pasa la pelota." },
                { title: "Ingeniería de verdad", text: "Código propio, seguro y medible. Nada de plantillas que se rompen cuando tu negocio crece." },
                { title: "Pensado para escalar", text: "Construimos hoy la base que vas a necesitar mañana, para crecer sin tener que rehacer todo." },
                { title: "Socios, no proveedores", text: "Seguimos con vos después del lanzamiento: medimos, ajustamos y mejoramos." },
            ],
        },
        global: {
            kicker: "Presencia",
            title: "Cerca tuyo, en tu idioma y en tu horario.",
            text: "Trabajamos con marcas de Argentina, España y Suiza. Entendemos cada mercado y nos organizamos para que tu proyecto avance todos los días.",
            cities: ["Buenos Aires", "Madrid", "Zúrich"],
            live: "Hora local",
        },
        stats: {
            kicker: "En números",
            items: [
                { value: "3", label: "Países" },
                { value: "1", label: "Equipo de punta a punta" },
                { value: "100%", label: "Código a medida" },
                { value: "24/7", label: "Soporte" },
            ],
        },
        cta: {
            kicker: "Empecemos",
            title: "¿Tenés una idea? Hagámosla marca.",
            text: "Contanos qué querés construir y te proponemos el primer paso.",
            button: "Empezar un proyecto",
        },
        navbar: {
            home: "Inicio",
            cta: "Empezar proyecto",
            logout: "Cerrar sesión",
            admin: "Administrador",
            themeLight: "Modo claro",
            themeDark: "Modo oscuro",
            menu: "Menú",
            language: "Idioma",
            open: "Abrir menú",
            close: "Cerrar menú",
            regions: "Argentina · España · Suiza",
            startTitle: "¿Tenés una idea?",
            lab: "Laboratorio",
            dashboard: "Mi cuenta",
            company: "Nosotros",
            reservations: "Reservas",
            shows: "Shows",
            menuPage: "Menú",
            onlineOrders: "Pedidos online",
        },
        lab: {
            kicker: "Lab",
            title: "Donde probamos lo que todavía no existe.",
            text: "Experimentos, demos y prototipos hechos sin cliente de por medio. Es nuestro taller: acá ponemos a prueba el motor gráfico, la física y las ideas que después llegan a los productos.",
            hint: "Abrí cualquier experimento y jugá con él.",
            madeWith: "Hecho con",
            open: "Abrir",
            close: "Cerrar",
            reset: "Reiniciar",
            experiments: [
                {
                    name: "Gravedad",
                    text: "Una placa de encastre y piezas que caen con física real. Cambiá la gravedad y el rebote, y mirá cómo se apilan.",
                    hint: "Tocá la escena para soltar piezas.",
                    tech: [
                        "Canvas 2D",
                        "TypeScript",
                        "Física propia",
                    ],
                },
                {
                    name: "Eslabones",
                    text: "Nuestro logo extruido en tiempo real. Giralo, cambiale la profundidad y separá los dos eslabones.",
                    hint: "Arrastrá para girarlo.",
                    tech: [
                        "Canvas 2D",
                        "Extrusión en tiempo real",
                        "Resortes",
                    ],
                },
                {
                    name: "Escribí y construí",
                    text: "Cada letra que escribís es un ladrillo nuevo en el muro. Borrá y se va.",
                    hint: "Escribí hasta 16 letras.",
                    tech: [
                        "Canvas 2D",
                        "React",
                        "Física propia",
                    ],
                },
                {
                    name: "Microinteracciones",
                    text: "Las animaciones de los botones del sitio: letras en ola, líneas que se dibujan y flechas que se redibujan.",
                    hint: "Pasá el cursor o tocá cada botón.",
                    tech: [
                        "CSS",
                        "Framer Motion",
                        "SVG",
                    ],
                },
                {
                    name: "Torre",
                    text: "Un bloque va y viene sobre la torre. Soltalo en el momento justo: lo que sobresale se corta y se cae. Si lo clavás exacto, sumás racha.",
                    hint: "Tocá la escena o apretá espacio para soltar.",
                    tech: ["Canvas 2D", "Física propia", "TypeScript"],
                },
                {
                    name: "Ondas",
                    text: "Un campo de columnas que se comporta como agua. Cada toque es una gota: las ondas se cruzan, rebotan en los bordes y se calman.",
                    hint: "Tocá cualquier columna.",
                    tech: ["Canvas 2D", "Ecuación de onda", "Física propia"],
                },
                {
                    name: "Laberinto",
                    text: "Inclinás la placa y la bola rueda con inercia hasta la salida azul. Cada laberinto es nuevo y se genera al instante.",
                    hint: "Mantené apretado hacia donde querés inclinar, o usá las flechas.",
                    tech: ["Canvas 2D", "Generación procedural", "Colisiones"],
                },
                {
                    name: "Secuencia",
                    text: "Cuatro bloques se encienden en orden. Repetí la secuencia: cada ronda suma un paso más.",
                    hint: "Tocá los bloques o usá las teclas 1 a 4.",
                    tech: ["Canvas 2D", "Web Audio", "React"],
                },
            ],
            controls: {
                gravity: "Gravedad",
                bounce: "Rebote",
                drop: "Soltar pieza",
                depth: "Profundidad",
                split: "Separar",
                join: "Unir",
                placeholder: "Escribí algo",
                samples: [
                    "Empezar proyecto",
                    "Ver casos",
                    "Escribinos",
                    "Conocé el equipo",
                ],
                height: "Altura",
                best: "Récord",
                level: "Nivel",
                time: "Tiempo",
                place: "Soltar bloque",
                speed: "Velocidad",
                damping: "Calma",
                rainOn: "Parar la lluvia",
                rainOff: "Que llueva",
                calm: "Calmar el agua",
                newMaze: "Otro laberinto",
                start: "Empezar",
                soundOn: "Sonido: sí",
                soundOff: "Sonido: no",
                status: {
                    towerReady: "Soltá el primer bloque.",
                    towerPlay: "",
                    towerPerfect: "¡Exacto! Seguí la racha.",
                    towerOver: "Se terminó la torre. Tocá para empezar otra.",
                    mazePlay: "",
                    mazeWin: "¡Salida! Ya viene otro laberinto.",
                    simonIdle: "Tocá Empezar o cualquier bloque.",
                    simonWatch: "Mirá la secuencia…",
                    simonTurn: "Tu turno.",
                    simonFail: "Te equivocaste. Tocá Empezar para otra.",
                },
            },
            stack: {
                kicker: "Stack",
                title: "Las herramientas detrás de cada proyecto.",
                layers: [
                    {
                        name: "Frontend",
                        tools: [
                            "React",
                            "TypeScript",
                            "Vite",
                            "Framer Motion",
                        ],
                        text: "Interfaces rápidas y tipadas, con animaciones fluidas sin perder rendimiento.",
                    },
                    {
                        name: "Backend",
                        tools: [
                            "Node.js",
                            "Express",
                            "MongoDB",
                        ],
                        text: "APIs propias, flexibles y fáciles de escalar a medida que crece el producto.",
                    },
                    {
                        name: "Servicios",
                        tools: [
                            "Firebase Auth",
                            "Stripe",
                            "MercadoPago",
                            "Brevo",
                            "Cloudinary",
                        ],
                        text: "Autenticación, pagos, correo e imágenes con plataformas probadas: no reinventamos lo que ya funciona.",
                    },
                    {
                        name: "Infraestructura",
                        tools: [
                            "Render",
                            "Cloudflare",
                        ],
                        text: "Despliegues automáticos, DNS y protección en el borde para que todo esté siempre en línea.",
                    },
                ],
            },
            cta: {
                title: "¿Querés esto en tu producto?",
                button: "Hablemos de tu proyecto",
            },
            aria: {
                hero: "Campo de bloques que ondula",
                stack: "Torre de capas con las herramientas que usamos",
                experiment: "Experimento interactivo",
            },
        },
        about: {
            kicker: "Sobre DeepDev",
            title: "Un estudio de desarrollo de alta gama.",
            text: "Diseñamos y desarrollamos productos digitales para marcas que no se conforman con lo de siempre. Un equipo que diseña y programa con obsesión por el detalle, trabajando desde tres países.",
            facts: [
                {
                    label: "Estudio",
                    value: "Desarrollo de alta gama",
                },
                {
                    label: "Presencia",
                    value: "Argentina · España · Suiza",
                },
                {
                    label: "Modelo",
                    value: "Diseño e ingeniería en un solo equipo",
                },
            ],
            origin: {
                kicker: "Origen",
                title: "Nacimos para hacer las cosas bien, no rápido.",
                paragraphs: [
                    "DeepDev nació en Buenos Aires con una idea simple: las marcas merecen software hecho con el mismo cuidado con el que construyen su identidad. Veíamos proyectos armados con plantillas, apurados y difíciles de mantener, y quisimos hacer lo contrario.",
                    "Con el tiempo, el trabajo nos llevó a Europa. Hoy acompañamos marcas en Argentina, España y Suiza con la misma forma de trabajar: entender a fondo, diseñar con intención y construir para que dure.",
                ],
            },
            mission: {
                kicker: "Misión",
                text: "Construir productos digitales que hagan *crecer* a las marcas, con el cuidado de un *estudio* y la ingeniería de una empresa de *tecnología.*",
                values: [
                    {
                        title: "Profundidad",
                        text: "Antes de diseñar una pantalla, entendemos el negocio. El nombre DeepDev viene de ahí.",
                    },
                    {
                        title: "Precisión",
                        text: "Cada detalle tiene un motivo: tipografía, movimiento, rendimiento y código.",
                    },
                    {
                        title: "Compromiso",
                        text: "No desaparecemos al entregar: medimos, ajustamos y crecemos con vos.",
                    },
                ],
            },
            why: {
                kicker: "Por qué nosotros",
                title: "Lo que nos hace distintos.",
                items: [
                    {
                        title: "Alta gama de verdad",
                        text: "Diseño de nivel internacional y código escrito a mano, sin plantillas ni atajos.",
                    },
                    {
                        title: "Un solo equipo",
                        text: "Diseño, desarrollo e infraestructura bajo el mismo techo, con un único interlocutor de principio a fin.",
                    },
                    {
                        title: "Tecnología moderna",
                        text: "Trabajamos con stacks actuales y probados, pensados para crecer, y el código es tuyo.",
                    },
                    {
                        title: "Tres husos horarios",
                        text: "Entre Buenos Aires, Madrid y Zúrich cubrimos más de doce horas de trabajo por día.",
                    },
                    {
                        title: "Socios, no proveedores",
                        text: "Nos involucramos en tu producto como si fuera nuestro, antes y después del lanzamiento.",
                    },
                ],
            },
            process: {
                kicker: "Cómo operamos",
                title: "Vamos a fondo, capa por capa.",
                steps: [
                    {
                        title: "Descubrir",
                        text: "Entendemos tu negocio, tus usuarios y tus objetivos. Definimos alcance, plazos y un presupuesto cerrado.",
                    },
                    {
                        title: "Diseñar",
                        text: "Creamos la identidad y la experiencia: prototipos navegables que validás antes de escribir una línea de código.",
                    },
                    {
                        title: "Construir",
                        text: "Desarrollamos con avances visibles en cada etapa, pruebas continuas y comunicación directa con el equipo.",
                    },
                    {
                        title: "Lanzar y cuidar",
                        text: "Publicamos, medimos y acompañamos: mantenimiento, mejoras y la infraestructura para escalar.",
                    },
                ],
            },
            presence: {
                kicker: "Dónde estamos",
                title: "Tres países, un mismo estándar.",
                text: "Operamos desde Argentina, España y Suiza. Estar en tres husos horarios nos permite responder rápido y avanzar mientras otros duermen.",
                offices: [
                    {
                        city: "Buenos Aires",
                        country: "Argentina",
                        role: "Donde nació DeepDev y el corazón de nuestro equipo de ingeniería.",
                    },
                    {
                        city: "Madrid",
                        country: "España",
                        role: "Nuestra base en Europa y el puente con el mercado hispanohablante.",
                    },
                    {
                        city: "Zúrich",
                        country: "Suiza",
                        role: "Cerca de las marcas de la región DACH y de su exigencia de calidad.",
                    },
                ],
            },
            cta: {
                title: "Construyamos algo que dure.",
                primary: "Hablemos de tu proyecto",
                secondary: "Ver qué hacemos",
            },
            aria: {
                process: "Capas que se separan y muestran cada etapa de trabajo",
                presence: "Tres torres conectadas que representan las sedes de DeepDev",
            },
        },
        products: {
            kicker: "Compañía",
            title: "Todo lo que podemos construir con vos.",
            text: "Somos un estudio de producto digital. Diseñamos, desarrollamos y acompañamos cada proyecto de punta a punta, desde la primera idea hasta que crece.",
            indexLabel: "Productos",
            productsKicker: "Qué hacemos",
            products: [
                {
                    name: "Webs y aplicaciones web",
                    tagline: "Tu marca, en su mejor versión online.",
                    text: "Sitios corporativos, e-commerce y plataformas web hechas a medida: rápidas, accesibles y pensadas para convertir visitas en clientes.",
                    points: [
                        "Sitios corporativos y landing pages",
                        "E-commerce con pagos integrados",
                        "Plataformas y paneles a medida",
                    ],
                },
                {
                    name: "Apps iOS y Android",
                    tagline: "En el bolsillo de tus clientes.",
                    text: "Aplicaciones nativas y multiplataforma con la misma calidad en los dos sistemas, publicadas en App Store y Google Play y listas para crecer.",
                    points: [
                        "iOS y Android desde una sola base",
                        "Notificaciones, pagos y mapas",
                        "Publicación en las tiendas",
                    ],
                },
                {
                    name: "Software a medida",
                    tagline: "Hecho para cómo trabaja tu equipo.",
                    text: "Cuando ninguna herramienta encaja, la construimos. Sistemas internos que ordenan procesos, conectan áreas y automatizan lo repetitivo.",
                    points: [
                        "Sistemas de gestión internos",
                        "Integraciones entre plataformas",
                        "Automatización de procesos",
                    ],
                },
                {
                    name: "CRM",
                    tagline: "Cada cliente, en un solo lugar.",
                    text: "Un CRM diseñado alrededor de tu proceso de venta: contactos, oportunidades y seguimiento, con la información que tu equipo necesita para cerrar más.",
                    points: [
                        "Embudo de ventas a tu medida",
                        "Historial y seguimiento de clientes",
                        "Reportes y métricas en tiempo real",
                    ],
                },
                {
                    name: "Mantenimiento y escalamiento",
                    tagline: "Lanzar es el comienzo.",
                    text: "Cuidamos tu producto después del lanzamiento: actualizaciones, seguridad, monitoreo y la infraestructura para que crezca sin frenarse.",
                    points: [
                        "Monitoreo y soporte continuo",
                        "Seguridad y actualizaciones",
                        "Infraestructura que escala con vos",
                    ],
                },
            ],
            rocket: {
                kicker: "La fuerza de un proyecto",
                title: "Cada proyecto es un despegue.",
                text: "Armamos cada pieza con precisión para que, cuando llegue el momento, tu producto despegue con fuerza y siga subiendo.",
                liftoff: "Despegue",
                altitude: "Altitud",
                phases: [
                    {
                        title: "Lanzamiento",
                        text: "Tu producto sale al mundo, probado y listo.",
                    },
                    {
                        title: "Tracción",
                        text: "Llegan los primeros usuarios y medimos todo.",
                    },
                    {
                        title: "Escala",
                        text: "Crecemos la infraestructura junto con tu negocio.",
                    },
                ],
            },
            cta: {
                title: "¿Listo para el despegue?",
                button: "Hablemos de tu proyecto",
            },
            aria: {
                products: "Bloque animado que representa el producto activo",
                rocket: "Cohete de bloques que se arma y despega con el scroll",
            },
        },
        contact: {
            kicker: "Contacto",
            title: "Contanos qué querés construir.",
            text: "Completá el brief y te respondemos desde la sede más cercana con los próximos pasos. Sin formularios eternos: siete datos y listo.",
            mailLabel: "¿Preferís escribirnos directo?",
            fields: {
                name: "Nombre",
                lastName: "Apellido",
                email: "Email",
                country: "País",
                phone: "Teléfono",
                budget: "Presupuesto del proyecto",
                message: "Mensaje",
            },
            placeholders: {
                name: "Tu nombre",
                lastName: "Tu apellido",
                email: "nombre@empresa.com",
                country: "Elegí un país",
                phone: "11 2345 6789",
                message: "Contanos qué querés lograr, para cuándo y qué tenés hoy.",
            },
            budgetNote: "Montos en {currency}: para Argentina cotizamos en dólares y para Europa en euros.",
            upTo: "Hasta {v}",
            from: "Más de {v}",
            errors: {
                required: "Completá este campo.",
                email: "Revisá el email.",
                phone: "Revisá el teléfono.",
                country: "Elegí un país.",
                budget: "Elegí un rango.",
                message: "Contanos un poco más (mínimo 20 caracteres).",
                consent: "Tenés que aceptar para enviar el brief.",
            },
            consent: "Leí y acepto la {privacy} y los {terms}.",
            privacyLink: "política de privacidad",
            termsLink: "términos y condiciones",
            progress: "Tu brief",
            progressOf: "{n} de {total} piezas",
            submit: "Enviar brief",
            sending: "Enviando…",
            successTitle: "Gracias, {name}.",
            successText: "Recibimos tu brief y ya está en manos del equipo. Te escribimos pronto desde la sede más cercana.",
            again: "Enviar otra consulta",
            errorSend: "No pudimos enviar el mensaje. Probá de nuevo o escribinos por mail.",
            privacy: "Usamos tus datos solo para responder esta consulta.",
            aria: "Muro de ladrillos que se arma a medida que completás el formulario",
        },
        session: {
            registerCreatedSent: "Cuenta creada. Te enviamos un mail para verificarla: revisá tu casilla (y spam) antes de ingresar.",
            registerCreatedRateLimited: "Cuenta creada. Ya te enviamos un mail de verificación hace poco: revisá tu casilla (y spam).",
            registerCreated: "Cuenta creada. Al iniciar sesión te vamos a enviar el mail de verificación.",
            registerExists: "Este email ya está registrado. Iniciá sesión o restablecé tu contraseña.",
            registerInvalid: "Revisá el email y la contraseña: mínimo 10 caracteres, una mayúscula, un número y un símbolo.",
            registerTooMany: "Demasiados intentos seguidos. Probá de nuevo en unos minutos.",
            registerError: "No pudimos crear la cuenta. Intentá más tarde.",
            registerLegalRequired: "Para crear la cuenta tenés que aceptar los términos, la privacidad y las cookies.",
            loginTooMany: "Demasiados intentos fallidos. Probá de nuevo en {minutes} min.",
            loginTooManyNoTime: "Demasiados intentos fallidos. Probá de nuevo más tarde.",
            loginBanned: "Esta cuenta está suspendida. Escribinos a contact@deepdevstudio.com.",
            loginNotFound: "No existe ninguna cuenta registrada con ese email.",
            loginNotVerifiedSent: "Tu email todavía no está verificado. Te reenviamos el mail: revisá tu casilla (y spam).",
            loginNotVerifiedRateLimited: "Tu email todavía no está verificado. Ya te enviamos el mail hace poco: revisá tu casilla (y spam) o probá en unos minutos.",
            loginNotVerified: "Tu email todavía no está verificado. Revisá el mail que te enviamos al registrarte.",
            loginInvalid: "Email o contraseña incorrectos.",
            loginInvalidLeft: "Email o contraseña incorrectos. Te quedan {n} intento(s).",
            loginError: "No pudimos iniciar sesión. Intentá más tarde.",
            pinLabel: "Clave de firma",
            pinHint: "Contraseña correcta. Firmá con tu clave de 4 dígitos para entrar.",
            pinChecking: "Verificando la clave…",
            pinWrong: "Clave incorrecta.",
            pinWrongLeft: "Clave incorrecta. Te quedan {n} intento(s).",
            pinLocked: "Demasiados intentos con la clave. Probá de nuevo en {minutes} min.",
            pinLockedNoTime: "Demasiados intentos con la clave. Probá de nuevo más tarde.",
            pinError: "No pudimos verificar la clave. Intentá más tarde.",
            logoutError: "No pudimos cerrar la sesión.",
            resetEmailRequired: "Escribí tu email para restablecer la contraseña.",
            resetSent: "Si el email está registrado, vas a recibir un link para restablecer la contraseña.",
            resetInvalidEmail: "El formato del email no es válido.",
            resetTooMany: "Demasiados intentos. Probá más tarde.",
            resetError: "No pudimos enviar el mail. Intentá más tarde.",
            banConfirm: "¿Seguro que querés suspender a este usuario?",
            unbanConfirm: "¿Seguro que querés reactivar a este usuario?",
        },
        system: {
            errorKicker: "Algo salió mal",
            okKicker: "Listo",
            notFoundKicker: "Error 404",
            notFoundTitle: "Esta página no existe.",
            redirect: "Te llevamos al inicio en {s} s",
            home: "Volver al inicio",
            loading: "Cargando",
        },
        footer: {
            statement: "Hagamos algo que se recuerde.",
            tagline: "Estrategia · Diseño · Ingeniería",
            description: "Construimos marcas y los productos digitales que las llevan a sus clientes: webs, apps, software a medida y automatizaciones.",
            follow: "Seguinos",
            presenceTitle: "Presencia",
            countries: ["Argentina", "España", "Suiza"],
            call: "Llamar",
            localTime: "Hora local",
            email: "Escribinos",
            backTop: "Volver arriba",
            madeIn: "Hecho entre Buenos Aires, Madrid y Zúrich",
            available: "Disponible ahora",
            away: "Fuera de horario",
            yourZone: "Tu zona",
            coverage: "Cuándo encontrarnos, en tu hora",
            now: "Ahora",
            copy: "Copiar",
            copied: "Copiado",
            hours: "Lunes a viernes · 9 a 18 h de cada país",
        },
        aria: {
            hero: "Logo de DeepDev en 3D: dos eslabones que se arman y flotan",
            identity: "Ilustración: sobre una placa se arma un sistema de marca con colores, tipografía, logo, tarjeta y pantalla de celular",
            power: "Ilustración: cuatro módulos se unen, se abren en capas y crecen en una torre",
            global: "Ilustración: tres torres conectadas, una por Argentina, España y Suiza",
        },
    },
    "es-ES": {
        onboarding: ONBOARDING["es-ES"],
        lang: {
            title: "Elige tu idioma",
            detected: "Detectamos que estás en {country}.",
            detectedUnknown: "Elige el idioma con el que quieres navegar.",
            suggested: "Sugerido",
            confirm: "Continuar",
            note: "Puedes cambiarlo cuando quieras desde el menú.",
        },
        hero: {
            eyebrow: "Estudio digital · Argentina · España · Suiza",
            title: ["Marcas que se ven", "tan bien como", "funcionan."],
            text: "Unimos estrategia, diseño e ingeniería en un solo equipo para construir la identidad de tu marca y el producto digital que la lleva a tus clientes.",
            cta: "Hablemos de tu proyecto",
            ctaSecondary: "Cómo trabajamos",
            scroll: "Desliza",
        },
        manifesto: {
            kicker: "Manifiesto",
            text: "La mayoría de las marcas se parecen porque se construyen igual. Nosotros empezamos por entender qué te hace *distinto* y lo convertimos en algo que se puede usar: una identidad *clara,* una experiencia que se siente *tuya* y una tecnología que te *sostiene* mientras creces.",
        },
        identity: {
            kicker: "Identidad de marca",
            title: "Una marca es un sistema, no un logo.",
            steps: [
                { title: "Escuchamos", text: "Antes de diseñar entendemos tu negocio, a tu público y lo que quieres que sientan cuando te ven." },
                { title: "Definimos", text: "Color, tipografía, tono y forma. Cada decisión tiene un motivo y una regla." },
                { title: "Sistematizamos", text: "Convertimos la identidad en piezas reutilizables para que se vea igual en una web, una app o una historia de Instagram." },
                { title: "La llevamos a producto", text: "Tu marca cobra vida donde tus clientes la usan: en cada pantalla, cada botón y cada mensaje." },
            ],
        },
        power: {
            kicker: "Por qué DeepDev",
            title: "Todo el poder de un equipo completo. Sin intermediarios.",
            steps: [
                { title: "Un solo equipo", text: "Estrategia, diseño, desarrollo y automatización trabajan juntos desde el primer día. Nadie se pasa la pelota." },
                { title: "Ingeniería de verdad", text: "Código propio, seguro y medible. Nada de plantillas que se rompen cuando tu negocio crece." },
                { title: "Pensado para escalar", text: "Construimos hoy la base que vas a necesitar mañana, para crecer sin tener que rehacerlo todo." },
                { title: "Socios, no proveedores", text: "Seguimos contigo después del lanzamiento: medimos, ajustamos y mejoramos." },
            ],
        },
        global: {
            kicker: "Presencia",
            title: "Cerca de ti, en tu idioma y en tu horario.",
            text: "Trabajamos con marcas de Argentina, España y Suiza. Entendemos cada mercado y nos organizamos para que tu proyecto avance cada día.",
            cities: ["Buenos Aires", "Madrid", "Zúrich"],
            live: "Hora local",
        },
        stats: {
            kicker: "En cifras",
            items: [
                { value: "3", label: "Países" },
                { value: "1", label: "Equipo de principio a fin" },
                { value: "100%", label: "Código a medida" },
                { value: "24/7", label: "Soporte" },
            ],
        },
        cta: {
            kicker: "Empecemos",
            title: "¿Tienes una idea? Hagámosla marca.",
            text: "Cuéntanos qué quieres construir y te proponemos el primer paso.",
            button: "Empezar un proyecto",
        },
        navbar: {
            home: "Inicio",
            cta: "Empezar proyecto",
            logout: "Cerrar sesión",
            admin: "Administrador",
            themeLight: "Modo claro",
            themeDark: "Modo oscuro",
            menu: "Menú",
            language: "Idioma",
            open: "Abrir menú",
            close: "Cerrar menú",
            regions: "Argentina · España · Suiza",
            startTitle: "¿Tienes una idea?",
            lab: "Laboratorio",
            dashboard: "Mi cuenta",
            company: "Nosotros",
            reservations: "Reservas",
            shows: "Shows",
            menuPage: "Menú",
            onlineOrders: "Pedidos online",
        },
        lab: {
            kicker: "Lab",
            title: "Donde probamos lo que todavía no existe.",
            text: "Experimentos, demos y prototipos hechos sin cliente de por medio. Es nuestro taller: aquí ponemos a prueba el motor gráfico, la física y las ideas que después llegan a los productos.",
            hint: "Abre cualquier experimento y juega con él.",
            madeWith: "Hecho con",
            open: "Abrir",
            close: "Cerrar",
            reset: "Reiniciar",
            experiments: [
                {
                    name: "Gravedad",
                    text: "Una placa de encaje y piezas que caen con física real. Cambia la gravedad y el rebote, y mira cómo se apilan.",
                    hint: "Toca la escena para soltar piezas.",
                    tech: [
                        "Canvas 2D",
                        "TypeScript",
                        "Física propia",
                    ],
                },
                {
                    name: "Eslabones",
                    text: "Nuestro logo extruido en tiempo real. Gíralo, cámbiale la profundidad y separa los dos eslabones.",
                    hint: "Arrastra para girarlo.",
                    tech: [
                        "Canvas 2D",
                        "Extrusión en tiempo real",
                        "Resortes",
                    ],
                },
                {
                    name: "Escribe y construye",
                    text: "Cada letra que escribes es un ladrillo nuevo en el muro. Bórrala y se va.",
                    hint: "Escribe hasta 16 letras.",
                    tech: [
                        "Canvas 2D",
                        "React",
                        "Física propia",
                    ],
                },
                {
                    name: "Microinteracciones",
                    text: "Las animaciones de los botones de la web: letras en ola, líneas que se dibujan y flechas que se redibujan.",
                    hint: "Pasa el cursor o toca cada botón.",
                    tech: [
                        "CSS",
                        "Framer Motion",
                        "SVG",
                    ],
                },
                {
                    name: "Torre",
                    text: "Un bloque va y viene sobre la torre. Suéltalo en el momento justo: lo que sobresale se corta y se cae. Si lo clavas, sumas racha.",
                    hint: "Toca la escena o pulsa espacio para soltar.",
                    tech: ["Canvas 2D", "Física propia", "TypeScript"],
                },
                {
                    name: "Ondas",
                    text: "Un campo de columnas que se comporta como agua. Cada toque es una gota: las ondas se cruzan, rebotan en los bordes y se calman.",
                    hint: "Toca cualquier columna.",
                    tech: ["Canvas 2D", "Ecuación de onda", "Física propia"],
                },
                {
                    name: "Laberinto",
                    text: "Inclinas la placa y la bola rueda con inercia hasta la salida azul. Cada laberinto es nuevo y se genera al instante.",
                    hint: "Mantén pulsado hacia donde quieres inclinar, o usa las flechas.",
                    tech: ["Canvas 2D", "Generación procedural", "Colisiones"],
                },
                {
                    name: "Secuencia",
                    text: "Cuatro bloques se encienden en orden. Repite la secuencia: cada ronda suma un paso más.",
                    hint: "Toca los bloques o usa las teclas 1 a 4.",
                    tech: ["Canvas 2D", "Web Audio", "React"],
                },
            ],
            controls: {
                gravity: "Gravedad",
                bounce: "Rebote",
                drop: "Soltar pieza",
                depth: "Profundidad",
                split: "Separar",
                join: "Unir",
                placeholder: "Escribe algo",
                samples: [
                    "Empezar proyecto",
                    "Ver casos",
                    "Escríbenos",
                    "Conoce al equipo",
                ],
                height: "Altura",
                best: "Récord",
                level: "Nivel",
                time: "Tiempo",
                place: "Soltar bloque",
                speed: "Velocidad",
                damping: "Calma",
                rainOn: "Parar la lluvia",
                rainOff: "Que llueva",
                calm: "Calmar el agua",
                newMaze: "Otro laberinto",
                start: "Empezar",
                soundOn: "Sonido: sí",
                soundOff: "Sonido: no",
                status: {
                    towerReady: "Suelta el primer bloque.",
                    towerPlay: "",
                    towerPerfect: "¡Exacto! Sigue la racha.",
                    towerOver: "Se acabó la torre. Toca para empezar otra.",
                    mazePlay: "",
                    mazeWin: "¡Salida! Ya viene otro laberinto.",
                    simonIdle: "Pulsa Empezar o cualquier bloque.",
                    simonWatch: "Mira la secuencia…",
                    simonTurn: "Tu turno.",
                    simonFail: "Te has equivocado. Pulsa Empezar para otra.",
                },
            },
            stack: {
                kicker: "Stack",
                title: "Las herramientas detrás de cada proyecto.",
                layers: [
                    {
                        name: "Frontend",
                        tools: [
                            "React",
                            "TypeScript",
                            "Vite",
                            "Framer Motion",
                        ],
                        text: "Interfaces rápidas y tipadas, con animaciones fluidas sin perder rendimiento.",
                    },
                    {
                        name: "Backend",
                        tools: [
                            "Node.js",
                            "Express",
                            "MongoDB",
                        ],
                        text: "APIs propias, flexibles y fáciles de escalar a medida que crece el producto.",
                    },
                    {
                        name: "Servicios",
                        tools: [
                            "Firebase Auth",
                            "Stripe",
                            "MercadoPago",
                            "Brevo",
                            "Cloudinary",
                        ],
                        text: "Autenticación, pagos, correo e imágenes con plataformas probadas: no reinventamos lo que ya funciona.",
                    },
                    {
                        name: "Infraestructura",
                        tools: [
                            "Render",
                            "Cloudflare",
                        ],
                        text: "Despliegues automáticos, DNS y protección en el borde para que todo esté siempre en línea.",
                    },
                ],
            },
            cta: {
                title: "¿Quieres esto en tu producto?",
                button: "Hablemos de tu proyecto",
            },
            aria: {
                hero: "Campo de bloques que ondula",
                stack: "Torre de capas con las herramientas que usamos",
                experiment: "Experimento interactivo",
            },
        },
        about: {
            kicker: "Sobre DeepDev",
            title: "Un estudio de desarrollo de alta gama.",
            text: "Diseñamos y desarrollamos productos digitales para marcas que no se conforman con lo de siempre. Un equipo que diseña y programa con obsesión por el detalle, trabajando desde tres países.",
            facts: [
                {
                    label: "Estudio",
                    value: "Desarrollo de alta gama",
                },
                {
                    label: "Presencia",
                    value: "Argentina · España · Suiza",
                },
                {
                    label: "Modelo",
                    value: "Diseño e ingeniería en un solo equipo",
                },
            ],
            origin: {
                kicker: "Origen",
                title: "Nacimos para hacer las cosas bien, no rápido.",
                paragraphs: [
                    "DeepDev nació en Buenos Aires con una idea sencilla: las marcas merecen software hecho con el mismo cuidado con el que construyen su identidad. Veíamos proyectos montados con plantillas, con prisas y difíciles de mantener, y quisimos hacer lo contrario.",
                    "Con el tiempo, el trabajo nos llevó a Europa. Hoy acompañamos a marcas en Argentina, España y Suiza con la misma forma de trabajar: entender a fondo, diseñar con intención y construir para que dure.",
                ],
            },
            mission: {
                kicker: "Misión",
                text: "Construir productos digitales que hagan *crecer* a las marcas, con el cuidado de un *estudio* y la ingeniería de una empresa de *tecnología.*",
                values: [
                    {
                        title: "Profundidad",
                        text: "Antes de diseñar una pantalla, entendemos el negocio. El nombre DeepDev viene de ahí.",
                    },
                    {
                        title: "Precisión",
                        text: "Cada detalle tiene un motivo: tipografía, movimiento, rendimiento y código.",
                    },
                    {
                        title: "Compromiso",
                        text: "No desaparecemos al entregar: medimos, ajustamos y crecemos contigo.",
                    },
                ],
            },
            why: {
                kicker: "Por qué nosotros",
                title: "Lo que nos hace diferentes.",
                items: [
                    {
                        title: "Alta gama de verdad",
                        text: "Diseño de nivel internacional y código escrito a mano, sin plantillas ni atajos.",
                    },
                    {
                        title: "Un solo equipo",
                        text: "Diseño, desarrollo e infraestructura bajo el mismo techo, con un único interlocutor de principio a fin.",
                    },
                    {
                        title: "Tecnología moderna",
                        text: "Trabajamos con stacks actuales y probados, pensados para crecer, y el código es tuyo.",
                    },
                    {
                        title: "Tres husos horarios",
                        text: "Entre Buenos Aires, Madrid y Zúrich cubrimos más de doce horas de trabajo al día.",
                    },
                    {
                        title: "Socios, no proveedores",
                        text: "Nos implicamos en tu producto como si fuera nuestro, antes y después del lanzamiento.",
                    },
                ],
            },
            process: {
                kicker: "Cómo trabajamos",
                title: "Vamos a fondo, capa por capa.",
                steps: [
                    {
                        title: "Descubrir",
                        text: "Entendemos tu negocio, tus usuarios y tus objetivos. Definimos alcance, plazos y un presupuesto cerrado.",
                    },
                    {
                        title: "Diseñar",
                        text: "Creamos la identidad y la experiencia: prototipos navegables que validas antes de escribir una línea de código.",
                    },
                    {
                        title: "Construir",
                        text: "Desarrollamos con avances visibles en cada etapa, pruebas continuas y comunicación directa con el equipo.",
                    },
                    {
                        title: "Lanzar y cuidar",
                        text: "Publicamos, medimos y acompañamos: mantenimiento, mejoras y la infraestructura para escalar.",
                    },
                ],
            },
            presence: {
                kicker: "Dónde estamos",
                title: "Tres países, un mismo estándar.",
                text: "Operamos desde Argentina, España y Suiza. Estar en tres husos horarios nos permite responder rápido y avanzar mientras otros duermen.",
                offices: [
                    {
                        city: "Buenos Aires",
                        country: "Argentina",
                        role: "Donde nació DeepDev y el corazón de nuestro equipo de ingeniería.",
                    },
                    {
                        city: "Madrid",
                        country: "España",
                        role: "Nuestra base en Europa y el puente con el mercado hispanohablante.",
                    },
                    {
                        city: "Zúrich",
                        country: "Suiza",
                        role: "Cerca de las marcas de la región DACH y de su exigencia de calidad.",
                    },
                ],
            },
            cta: {
                title: "Construyamos algo que dure.",
                primary: "Hablemos de tu proyecto",
                secondary: "Ver qué hacemos",
            },
            aria: {
                process: "Capas que se separan y muestran cada etapa de trabajo",
                presence: "Tres torres conectadas que representan las sedes de DeepDev",
            },
        },
        products: {
            kicker: "Compañía",
            title: "Todo lo que podemos construir contigo.",
            text: "Somos un estudio de producto digital. Diseñamos, desarrollamos y acompañamos cada proyecto de principio a fin, desde la primera idea hasta que crece.",
            indexLabel: "Productos",
            productsKicker: "Qué hacemos",
            products: [
                {
                    name: "Webs y aplicaciones web",
                    tagline: "Tu marca, en su mejor versión online.",
                    text: "Webs corporativas, e-commerce y plataformas web a medida: rápidas, accesibles y pensadas para convertir visitas en clientes.",
                    points: [
                        "Webs corporativas y landing pages",
                        "E-commerce con pagos integrados",
                        "Plataformas y paneles a medida",
                    ],
                },
                {
                    name: "Apps iOS y Android",
                    tagline: "En el bolsillo de tus clientes.",
                    text: "Aplicaciones nativas y multiplataforma con la misma calidad en los dos sistemas, publicadas en App Store y Google Play y listas para crecer.",
                    points: [
                        "iOS y Android desde una sola base",
                        "Notificaciones, pagos y mapas",
                        "Publicación en las tiendas",
                    ],
                },
                {
                    name: "Software a medida",
                    tagline: "Hecho para cómo trabaja tu equipo.",
                    text: "Cuando ninguna herramienta encaja, la construimos. Sistemas internos que ordenan procesos, conectan áreas y automatizan lo repetitivo.",
                    points: [
                        "Sistemas de gestión internos",
                        "Integraciones entre plataformas",
                        "Automatización de procesos",
                    ],
                },
                {
                    name: "CRM",
                    tagline: "Cada cliente, en un solo lugar.",
                    text: "Un CRM diseñado alrededor de tu proceso de venta: contactos, oportunidades y seguimiento, con la información que tu equipo necesita para cerrar más.",
                    points: [
                        "Embudo de ventas a tu medida",
                        "Historial y seguimiento de clientes",
                        "Informes y métricas en tiempo real",
                    ],
                },
                {
                    name: "Mantenimiento y escalado",
                    tagline: "Lanzar es solo el comienzo.",
                    text: "Cuidamos tu producto después del lanzamiento: actualizaciones, seguridad, monitorización y la infraestructura para que crezca sin frenarse.",
                    points: [
                        "Monitorización y soporte continuo",
                        "Seguridad y actualizaciones",
                        "Infraestructura que escala contigo",
                    ],
                },
            ],
            rocket: {
                kicker: "La fuerza de un proyecto",
                title: "Cada proyecto es un despegue.",
                text: "Montamos cada pieza con precisión para que, cuando llegue el momento, tu producto despegue con fuerza y siga subiendo.",
                liftoff: "Despegue",
                altitude: "Altitud",
                phases: [
                    {
                        title: "Lanzamiento",
                        text: "Tu producto sale al mundo, probado y listo.",
                    },
                    {
                        title: "Tracción",
                        text: "Llegan los primeros usuarios y lo medimos todo.",
                    },
                    {
                        title: "Escala",
                        text: "Hacemos crecer la infraestructura junto con tu negocio.",
                    },
                ],
            },
            cta: {
                title: "¿Listo para el despegue?",
                button: "Hablemos de tu proyecto",
            },
            aria: {
                products: "Bloque animado que representa el producto activo",
                rocket: "Cohete de bloques que se monta y despega con el scroll",
            },
        },
        contact: {
            kicker: "Contacto",
            title: "Cuéntanos qué quieres construir.",
            text: "Completa el brief y te respondemos desde la sede más cercana con los próximos pasos. Sin formularios eternos: siete datos y listo.",
            mailLabel: "¿Prefieres escribirnos directamente?",
            fields: {
                name: "Nombre",
                lastName: "Apellidos",
                email: "Email",
                country: "País",
                phone: "Teléfono",
                budget: "Presupuesto del proyecto",
                message: "Mensaje",
            },
            placeholders: {
                name: "Tu nombre",
                lastName: "Tus apellidos",
                email: "nombre@empresa.com",
                country: "Elige un país",
                phone: "612 34 56 78",
                message: "Cuéntanos qué quieres conseguir, para cuándo y qué tienes hoy.",
            },
            budgetNote: "Importes en {currency}: para Argentina presupuestamos en dólares y para Europa en euros.",
            upTo: "Hasta {v}",
            from: "Más de {v}",
            errors: {
                required: "Rellena este campo.",
                email: "Revisa el email.",
                phone: "Revisa el teléfono.",
                country: "Elige un país.",
                budget: "Elige un rango.",
                message: "Cuéntanos un poco más (mínimo 20 caracteres).",
                consent: "Debes aceptarlos para enviar el brief.",
            },
            consent: "He leído y acepto la {privacy} y los {terms}.",
            privacyLink: "política de privacidad",
            termsLink: "términos y condiciones",
            progress: "Tu brief",
            progressOf: "{n} de {total} piezas",
            submit: "Enviar brief",
            sending: "Enviando…",
            successTitle: "Gracias, {name}.",
            successText: "Hemos recibido tu brief y ya está en manos del equipo. Te escribiremos pronto desde la sede más cercana.",
            again: "Enviar otra consulta",
            errorSend: "No hemos podido enviar el mensaje. Inténtalo de nuevo o escríbenos por email.",
            privacy: "Usamos tus datos solo para responder a esta consulta.",
            aria: "Muro de ladrillos que se construye a medida que completas el formulario",
        },
        session: {
            registerCreatedSent: "Cuenta creada. Te hemos enviado un email para verificarla: revisa tu bandeja (y spam) antes de acceder.",
            registerCreatedRateLimited: "Cuenta creada. Ya te enviamos un email de verificación hace poco: revisa tu bandeja (y spam).",
            registerCreated: "Cuenta creada. Al iniciar sesión te enviaremos el email de verificación.",
            registerExists: "Este email ya está registrado. Inicia sesión o restablece tu contraseña.",
            registerInvalid: "Revisa el email y la contraseña: mínimo 10 caracteres, una mayúscula, un número y un símbolo.",
            registerTooMany: "Demasiados intentos seguidos. Prueba de nuevo en unos minutos.",
            registerError: "No hemos podido crear la cuenta. Inténtalo más tarde.",
            registerLegalRequired: "Para crear la cuenta tienes que aceptar los términos, la privacidad y las cookies.",
            loginTooMany: "Demasiados intentos fallidos. Prueba de nuevo en {minutes} min.",
            loginTooManyNoTime: "Demasiados intentos fallidos. Prueba de nuevo más tarde.",
            loginBanned: "Esta cuenta está suspendida. Escríbenos a contact@deepdevstudio.com.",
            loginNotFound: "No existe ninguna cuenta registrada con ese email.",
            loginNotVerifiedSent: "Tu email aún no está verificado. Te hemos reenviado el email: revisa tu bandeja (y spam).",
            loginNotVerifiedRateLimited: "Tu email aún no está verificado. Ya te enviamos el email hace poco: revisa tu bandeja (y spam) o prueba en unos minutos.",
            loginNotVerified: "Tu email aún no está verificado. Revisa el email que te enviamos al registrarte.",
            loginInvalid: "Email o contraseña incorrectos.",
            loginInvalidLeft: "Email o contraseña incorrectos. Te quedan {n} intento(s).",
            loginError: "No hemos podido iniciar sesión. Inténtalo más tarde.",
            pinLabel: "Clave de firma",
            pinHint: "Contraseña correcta. Firma con tu clave de 4 dígitos para acceder.",
            pinChecking: "Verificando la clave…",
            pinWrong: "Clave incorrecta.",
            pinWrongLeft: "Clave incorrecta. Te quedan {n} intento(s).",
            pinLocked: "Demasiados intentos con la clave. Prueba de nuevo en {minutes} min.",
            pinLockedNoTime: "Demasiados intentos con la clave. Prueba de nuevo más tarde.",
            pinError: "No hemos podido verificar la clave. Inténtalo más tarde.",
            logoutError: "No hemos podido cerrar la sesión.",
            resetEmailRequired: "Escribe tu email para restablecer la contraseña.",
            resetSent: "Si el email está registrado, recibirás un enlace para restablecer la contraseña.",
            resetInvalidEmail: "El formato del email no es válido.",
            resetTooMany: "Demasiados intentos. Prueba más tarde.",
            resetError: "No hemos podido enviar el email. Inténtalo más tarde.",
            banConfirm: "¿Seguro que quieres suspender a este usuario?",
            unbanConfirm: "¿Seguro que quieres reactivar a este usuario?",
        },
        system: {
            errorKicker: "Algo ha fallado",
            okKicker: "Listo",
            notFoundKicker: "Error 404",
            notFoundTitle: "Esta página no existe.",
            redirect: "Te llevamos al inicio en {s} s",
            home: "Volver al inicio",
            loading: "Cargando",
        },
        footer: {
            statement: "Hagamos algo que se recuerde.",
            tagline: "Estrategia · Diseño · Ingeniería",
            description: "Construimos marcas y los productos digitales que las llevan a sus clientes: webs, apps, software a medida y automatizaciones.",
            follow: "Síguenos",
            presenceTitle: "Presencia",
            countries: ["Argentina", "España", "Suiza"],
            call: "Llamar",
            localTime: "Hora local",
            email: "Escríbenos",
            backTop: "Volver arriba",
            madeIn: "Hecho entre Buenos Aires, Madrid y Zúrich",
            available: "Disponible ahora",
            away: "Fuera de horario",
            yourZone: "Tu zona",
            coverage: "Cuándo encontrarnos, en tu hora",
            now: "Ahora",
            copy: "Copiar",
            copied: "Copiado",
            hours: "Lunes a viernes · 9 a 18 h de cada país",
        },
        aria: {
            hero: "Logo de DeepDev en 3D: dos eslabones que se montan y flotan",
            identity: "Ilustración: sobre una placa se monta un sistema de marca con colores, tipografía, logo, tarjeta y pantalla de móvil",
            power: "Ilustración: cuatro módulos se unen, se abren en capas y crecen en una torre",
            global: "Ilustración: tres torres conectadas, una por Argentina, España y Suiza",
        },
    },
    "de-CH": {
        onboarding: ONBOARDING["de-CH"],
        lang: {
            title: "Sprache wählen",
            detected: "Erkannter Standort: {country}",
            detectedUnknown: "Wählen Sie die Sprache, in der Sie die Seite sehen möchten.",
            suggested: "Empfohlen",
            confirm: "Weiter",
            note: "Sie können die Sprache jederzeit im Menü ändern.",
        },
        hero: {
            eyebrow: "Digitalstudio · Argentinien · Spanien · Schweiz",
            title: ["Marken, die so gut", "aussehen, wie sie", "funktionieren."],
            text: "Wir vereinen Strategie, Design und Engineering in einem Team – für Ihre Markenidentität und das digitale Produkt, das sie zu Ihren Kundinnen und Kunden bringt.",
            cta: "Projekt besprechen",
            ctaSecondary: "So arbeiten wir",
            scroll: "Scrollen",
        },
        manifesto: {
            kicker: "Manifest",
            text: "Die meisten Marken ähneln sich, weil sie gleich gebaut werden. Wir beginnen damit, zu verstehen, was Sie *unverwechselbar* macht, und machen daraus etwas Greifbares: eine *klare* Identität, ein Erlebnis, das sich nach *Ihnen* anfühlt, und eine Technologie, die Ihr Wachstum *trägt.*",
        },
        identity: {
            kicker: "Markenidentität",
            title: "Eine Marke ist ein System, kein Logo.",
            steps: [
                { title: "Zuhören", text: "Bevor wir gestalten, verstehen wir Ihr Geschäft, Ihr Publikum und das Gefühl, das Ihre Marke auslösen soll." },
                { title: "Definieren", text: "Farbe, Typografie, Tonalität und Form. Jede Entscheidung hat einen Grund und eine Regel." },
                { title: "Systematisieren", text: "Wir übersetzen die Identität in wiederverwendbare Bausteine, damit sie auf der Website, in der App und auf Instagram gleich wirkt." },
                { title: "Ins Produkt bringen", text: "Ihre Marke wird dort lebendig, wo Ihre Kundschaft sie nutzt: auf jedem Screen, in jedem Button, in jeder Nachricht." },
            ],
        },
        power: {
            kicker: "Warum DeepDev",
            title: "Die ganze Kraft eines kompletten Teams. Ohne Umwege.",
            steps: [
                { title: "Ein Team", text: "Strategie, Design, Entwicklung und Automatisierung arbeiten vom ersten Tag an zusammen. Niemand schiebt Verantwortung weiter." },
                { title: "Echtes Engineering", text: "Eigener Code, sicher und messbar. Keine Vorlagen, die brechen, sobald Ihr Unternehmen wächst." },
                { title: "Gebaut zum Skalieren", text: "Wir bauen heute das Fundament, das Sie morgen brauchen – damit Sie wachsen, ohne alles neu zu machen." },
                { title: "Partner statt Lieferant", text: "Wir bleiben nach dem Launch an Ihrer Seite: messen, anpassen, verbessern." },
            ],
        },
        global: {
            kicker: "Präsenz",
            title: "Nah bei Ihnen. In Ihrer Sprache und Ihrer Zeitzone.",
            text: "Wir arbeiten mit Marken in Argentinien, Spanien und der Schweiz. Wir kennen jeden Markt und organisieren uns so, dass Ihr Projekt jeden Tag vorankommt.",
            cities: ["Buenos Aires", "Madrid", "Zürich"],
            live: "Ortszeit",
        },
        stats: {
            kicker: "In Zahlen",
            items: [
                { value: "3", label: "Länder" },
                { value: "1", label: "Team von A bis Z" },
                { value: "100%", label: "Massgeschneiderter Code" },
                { value: "24/7", label: "Support" },
            ],
        },
        cta: {
            kicker: "Los geht’s",
            title: "Sie haben eine Idee? Machen wir eine Marke daraus.",
            text: "Erzählen Sie uns, was Sie bauen möchten – wir schlagen Ihnen den ersten Schritt vor.",
            button: "Projekt starten",
        },
        navbar: {
            home: "Start",
            cta: "Projekt starten",
            logout: "Abmelden",
            admin: "Administration",
            themeLight: "Heller Modus",
            themeDark: "Dunkler Modus",
            menu: "Menü",
            language: "Sprache",
            open: "Menü öffnen",
            close: "Menü schliessen",
            regions: "Argentinien · Spanien · Schweiz",
            startTitle: "Sie haben eine Idee?",
            lab: "Labor",
            dashboard: "Mein Konto",
            company: "Über uns",
            reservations: "Reservationen",
            shows: "Shows",
            menuPage: "Speisekarte",
            onlineOrders: "Online bestellen",
        },
        lab: {
            kicker: "Lab",
            title: "Wo wir testen, was es noch nicht gibt.",
            text: "Experimente, Demos und Prototypen ohne Kundenauftrag. Das ist unsere Werkstatt: Hier testen wir die Grafik-Engine, die Physik und die Ideen, die später in Produkte einfliessen.",
            hint: "Öffnen Sie ein Experiment und probieren Sie es aus.",
            madeWith: "Gebaut mit",
            open: "Öffnen",
            close: "Schliessen",
            reset: "Zurücksetzen",
            experiments: [
                {
                    name: "Schwerkraft",
                    text: "Eine Bauplatte und Steine, die mit echter Physik fallen. Ändern Sie Schwerkraft und Abprall und sehen Sie zu, wie sie sich stapeln.",
                    hint: "Tippen Sie auf die Szene, um Steine fallen zu lassen.",
                    tech: [
                        "Canvas 2D",
                        "TypeScript",
                        "Eigene Physik",
                    ],
                },
                {
                    name: "Kettenglieder",
                    text: "Unser Logo, in Echtzeit extrudiert. Drehen Sie es, ändern Sie die Tiefe und trennen Sie die beiden Glieder.",
                    hint: "Ziehen, um es zu drehen.",
                    tech: [
                        "Canvas 2D",
                        "Echtzeit-Extrusion",
                        "Federn",
                    ],
                },
                {
                    name: "Schreiben und bauen",
                    text: "Jeder Buchstabe, den Sie tippen, wird ein neuer Stein in der Mauer. Löschen Sie ihn, und er verschwindet.",
                    hint: "Bis zu 16 Buchstaben.",
                    tech: [
                        "Canvas 2D",
                        "React",
                        "Eigene Physik",
                    ],
                },
                {
                    name: "Mikrointeraktionen",
                    text: "Die Animationen der Buttons dieser Website: Buchstaben in Wellen, Linien, die sich zeichnen, und Pfeile, die sich neu zeichnen.",
                    hint: "Mit der Maus darüberfahren oder antippen.",
                    tech: [
                        "CSS",
                        "Framer Motion",
                        "SVG",
                    ],
                },
                {
                    name: "Turm",
                    text: "Ein Block gleitet über dem Turm hin und her. Lassen Sie ihn im richtigen Moment fallen: Was übersteht, wird abgeschnitten und fällt. Treffen Sie genau, wächst die Serie.",
                    hint: "Tippen Sie auf die Szene oder drücken Sie die Leertaste.",
                    tech: ["Canvas 2D", "Eigene Physik", "TypeScript"],
                },
                {
                    name: "Wellen",
                    text: "Ein Feld aus Säulen, das sich wie Wasser verhält. Jede Berührung ist ein Tropfen: Die Wellen kreuzen sich, prallen an den Rändern ab und beruhigen sich.",
                    hint: "Tippen Sie auf eine beliebige Säule.",
                    tech: ["Canvas 2D", "Wellengleichung", "Eigene Physik"],
                },
                {
                    name: "Labyrinth",
                    text: "Sie neigen die Platte, und die Kugel rollt mit Schwung zum blauen Ausgang. Jedes Labyrinth ist neu und entsteht sofort.",
                    hint: "Gedrückt halten in die gewünschte Richtung oder die Pfeiltasten nutzen.",
                    tech: ["Canvas 2D", "Prozedurale Generierung", "Kollisionen"],
                },
                {
                    name: "Sequenz",
                    text: "Vier Blöcke leuchten der Reihe nach auf. Wiederholen Sie die Folge: Jede Runde kommt ein Schritt dazu.",
                    hint: "Tippen Sie auf die Blöcke oder nutzen Sie die Tasten 1 bis 4.",
                    tech: ["Canvas 2D", "Web Audio", "React"],
                },
            ],
            controls: {
                gravity: "Schwerkraft",
                bounce: "Abprall",
                drop: "Stein fallen lassen",
                depth: "Tiefe",
                split: "Trennen",
                join: "Verbinden",
                placeholder: "Etwas schreiben",
                samples: [
                    "Projekt starten",
                    "Fälle ansehen",
                    "Schreiben Sie uns",
                    "Das Team",
                ],
                height: "Höhe",
                best: "Rekord",
                level: "Level",
                time: "Zeit",
                place: "Block fallen lassen",
                speed: "Tempo",
                damping: "Ruhe",
                rainOn: "Regen stoppen",
                rainOff: "Regen starten",
                calm: "Wasser beruhigen",
                newMaze: "Neues Labyrinth",
                start: "Starten",
                soundOn: "Ton: an",
                soundOff: "Ton: aus",
                status: {
                    towerReady: "Lassen Sie den ersten Block fallen.",
                    towerPlay: "",
                    towerPerfect: "Genau! Weiter so.",
                    towerOver: "Der Turm ist zu Ende. Tippen Sie für einen neuen.",
                    mazePlay: "",
                    mazeWin: "Ausgang erreicht! Das nächste Labyrinth kommt.",
                    simonIdle: "Tippen Sie auf Starten oder einen Block.",
                    simonWatch: "Schauen Sie sich die Folge an …",
                    simonTurn: "Sie sind dran.",
                    simonFail: "Daneben. Tippen Sie auf Starten für eine neue Runde.",
                },
            },
            stack: {
                kicker: "Stack",
                title: "Die Werkzeuge hinter jedem Projekt.",
                layers: [
                    {
                        name: "Frontend",
                        tools: [
                            "React",
                            "TypeScript",
                            "Vite",
                            "Framer Motion",
                        ],
                        text: "Schnelle, typisierte Oberflächen mit flüssigen Animationen – ohne Leistungseinbussen.",
                    },
                    {
                        name: "Backend",
                        tools: [
                            "Node.js",
                            "Express",
                            "MongoDB",
                        ],
                        text: "Eigene APIs, flexibel und leicht skalierbar, während das Produkt wächst.",
                    },
                    {
                        name: "Dienste",
                        tools: [
                            "Firebase Auth",
                            "Stripe",
                            "MercadoPago",
                            "Brevo",
                            "Cloudinary",
                        ],
                        text: "Authentifizierung, Zahlungen, E-Mail und Bilder mit bewährten Plattformen: Wir erfinden nicht neu, was funktioniert.",
                    },
                    {
                        name: "Infrastruktur",
                        tools: [
                            "Render",
                            "Cloudflare",
                        ],
                        text: "Automatische Deployments, DNS und Schutz am Netzwerkrand, damit alles immer online ist.",
                    },
                ],
            },
            cta: {
                title: "Möchten Sie das in Ihrem Produkt?",
                button: "Sprechen wir über Ihr Projekt",
            },
            aria: {
                hero: "Feld aus Bausteinen, das sich wellt",
                stack: "Turm aus Schichten mit unseren Werkzeugen",
                experiment: "Interaktives Experiment",
            },
        },
        about: {
            kicker: "Über DeepDev",
            title: "Ein Entwicklungsstudio der Spitzenklasse.",
            text: "Wir gestalten und entwickeln digitale Produkte für Marken, die sich nicht mit dem Üblichen zufriedengeben. Ein Team, das mit Liebe zum Detail gestaltet und programmiert – aus drei Ländern.",
            facts: [
                {
                    label: "Studio",
                    value: "Entwicklung der Spitzenklasse",
                },
                {
                    label: "Präsenz",
                    value: "Argentinien · Spanien · Schweiz",
                },
                {
                    label: "Modell",
                    value: "Design und Engineering in einem Team",
                },
            ],
            origin: {
                kicker: "Ursprung",
                title: "Gegründet, um Dinge richtig zu machen – nicht schnell.",
                paragraphs: [
                    "DeepDev entstand in Buenos Aires aus einer einfachen Idee: Marken verdienen Software, die mit derselben Sorgfalt gebaut wird wie ihre Identität. Wir sahen Projekte aus Vorlagen, unter Zeitdruck und schwer wartbar – und wollten das Gegenteil.",
                    "Mit der Zeit führte uns die Arbeit nach Europa. Heute begleiten wir Marken in Argentinien, Spanien und der Schweiz – mit derselben Arbeitsweise: gründlich verstehen, bewusst gestalten und für die Dauer bauen.",
                ],
            },
            mission: {
                kicker: "Mission",
                text: "Digitale Produkte bauen, die Marken *wachsen* lassen – mit der Sorgfalt eines *Studios* und dem Engineering eines *Technologieunternehmens.*",
                values: [
                    {
                        title: "Tiefe",
                        text: "Bevor wir einen Screen gestalten, verstehen wir das Geschäft. Daher kommt der Name DeepDev.",
                    },
                    {
                        title: "Präzision",
                        text: "Jedes Detail hat einen Grund: Typografie, Bewegung, Performance und Code.",
                    },
                    {
                        title: "Verbindlichkeit",
                        text: "Nach der Übergabe sind wir nicht weg: Wir messen, verbessern und wachsen mit Ihnen.",
                    },
                ],
            },
            why: {
                kicker: "Warum wir",
                title: "Was uns unterscheidet.",
                items: [
                    {
                        title: "Echte Spitzenklasse",
                        text: "Design auf internationalem Niveau und handgeschriebener Code, ohne Vorlagen und Abkürzungen.",
                    },
                    {
                        title: "Ein Team",
                        text: "Design, Entwicklung und Infrastruktur unter einem Dach – mit einer Ansprechperson von Anfang bis Ende.",
                    },
                    {
                        title: "Moderne Technologie",
                        text: "Wir arbeiten mit aktuellen, bewährten Stacks, die mitwachsen – und der Code gehört Ihnen.",
                    },
                    {
                        title: "Drei Zeitzonen",
                        text: "Zwischen Buenos Aires, Madrid und Zürich decken wir mehr als zwölf Arbeitsstunden pro Tag ab.",
                    },
                    {
                        title: "Partner, nicht Lieferanten",
                        text: "Wir kümmern uns um Ihr Produkt, als wäre es unseres – vor und nach dem Launch.",
                    },
                ],
            },
            process: {
                kicker: "So arbeiten wir",
                title: "Wir gehen in die Tiefe, Schicht für Schicht.",
                steps: [
                    {
                        title: "Verstehen",
                        text: "Wir verstehen Ihr Geschäft, Ihre Nutzer und Ihre Ziele. Wir definieren Umfang, Termine und ein festes Budget.",
                    },
                    {
                        title: "Gestalten",
                        text: "Wir entwickeln Identität und Erlebnis: klickbare Prototypen, die Sie freigeben, bevor eine Zeile Code entsteht.",
                    },
                    {
                        title: "Bauen",
                        text: "Wir entwickeln mit sichtbaren Fortschritten in jeder Phase, laufenden Tests und direktem Draht zum Team.",
                    },
                    {
                        title: "Launchen und betreuen",
                        text: "Wir veröffentlichen, messen und begleiten: Wartung, Verbesserungen und die Infrastruktur zum Skalieren.",
                    },
                ],
            },
            presence: {
                kicker: "Wo wir sind",
                title: "Drei Länder, ein Standard.",
                text: "Wir arbeiten aus Argentinien, Spanien und der Schweiz. Drei Zeitzonen erlauben uns, schnell zu antworten und weiterzukommen, während andere schlafen.",
                offices: [
                    {
                        city: "Buenos Aires",
                        country: "Argentinien",
                        role: "Hier entstand DeepDev – das Herz unseres Engineering-Teams.",
                    },
                    {
                        city: "Madrid",
                        country: "Spanien",
                        role: "Unsere Basis in Europa und die Brücke zum spanischsprachigen Markt.",
                    },
                    {
                        city: "Zürich",
                        country: "Schweiz",
                        role: "Nah an den Marken der DACH-Region und ihrem Anspruch an Qualität.",
                    },
                ],
            },
            cta: {
                title: "Bauen wir etwas, das bleibt.",
                primary: "Sprechen wir über Ihr Projekt",
                secondary: "Was wir machen",
            },
            aria: {
                process: "Schichten, die sich trennen und jede Arbeitsphase zeigen",
                presence: "Drei verbundene Türme, die die Standorte von DeepDev darstellen",
            },
        },
        products: {
            kicker: "Unternehmen",
            title: "Alles, was wir mit Ihnen bauen können.",
            text: "Wir sind ein Studio für digitale Produkte. Wir gestalten, entwickeln und begleiten jedes Projekt von Anfang bis Ende – von der ersten Idee bis zum Wachstum.",
            indexLabel: "Produkte",
            productsKicker: "Was wir machen",
            products: [
                {
                    name: "Websites und Web-Apps",
                    tagline: "Ihre Marke, online in Bestform.",
                    text: "Unternehmenswebsites, E-Commerce und massgeschneiderte Webplattformen: schnell, barrierearm und darauf ausgelegt, aus Besuchern Kunden zu machen.",
                    points: [
                        "Unternehmenswebsites und Landingpages",
                        "E-Commerce mit integrierten Zahlungen",
                        "Plattformen und Dashboards nach Mass",
                    ],
                },
                {
                    name: "Apps für iOS und Android",
                    tagline: "In der Tasche Ihrer Kunden.",
                    text: "Native und plattformübergreifende Apps in gleicher Qualität auf beiden Systemen – veröffentlicht im App Store und bei Google Play, bereit zu wachsen.",
                    points: [
                        "iOS und Android aus einer Codebasis",
                        "Push-Mitteilungen, Zahlungen und Karten",
                        "Veröffentlichung in den Stores",
                    ],
                },
                {
                    name: "Software nach Mass",
                    tagline: "Gebaut für die Arbeitsweise Ihres Teams.",
                    text: "Wenn kein Tool passt, bauen wir es. Interne Systeme, die Prozesse ordnen, Abteilungen verbinden und Wiederkehrendes automatisieren.",
                    points: [
                        "Interne Verwaltungssysteme",
                        "Integrationen zwischen Plattformen",
                        "Prozessautomatisierung",
                    ],
                },
                {
                    name: "CRM",
                    tagline: "Jeder Kunde an einem Ort.",
                    text: "Ein CRM, das um Ihren Verkaufsprozess herum gestaltet ist: Kontakte, Opportunities und Nachverfolgung – mit den Informationen, die Ihr Team zum Abschluss braucht.",
                    points: [
                        "Verkaufstrichter nach Mass",
                        "Kundenhistorie und Nachverfolgung",
                        "Berichte und Kennzahlen in Echtzeit",
                    ],
                },
                {
                    name: "Wartung und Skalierung",
                    tagline: "Der Launch ist erst der Anfang.",
                    text: "Wir betreuen Ihr Produkt nach dem Launch: Updates, Sicherheit, Monitoring und eine Infrastruktur, die ohne Bremse mitwächst.",
                    points: [
                        "Monitoring und laufender Support",
                        "Sicherheit und Updates",
                        "Infrastruktur, die mit Ihnen skaliert",
                    ],
                },
            ],
            rocket: {
                kicker: "Die Kraft eines Projekts",
                title: "Jedes Projekt ist ein Start.",
                text: "Wir setzen jedes Teil präzise zusammen, damit Ihr Produkt im richtigen Moment kraftvoll abhebt – und weiter steigt.",
                liftoff: "Start",
                altitude: "Höhe",
                phases: [
                    {
                        title: "Launch",
                        text: "Ihr Produkt geht live – getestet und bereit.",
                    },
                    {
                        title: "Traktion",
                        text: "Die ersten Nutzer kommen, und wir messen alles.",
                    },
                    {
                        title: "Skalierung",
                        text: "Die Infrastruktur wächst mit Ihrem Geschäft.",
                    },
                ],
            },
            cta: {
                title: "Bereit für den Start?",
                button: "Sprechen wir über Ihr Projekt",
            },
            aria: {
                products: "Animierter Baustein, der das aktive Produkt darstellt",
                rocket: "Rakete aus Bausteinen, die sich beim Scrollen zusammensetzt und abhebt",
            },
        },
        contact: {
            kicker: "Kontakt",
            title: "Erzählen Sie uns, was Sie bauen möchten.",
            text: "Füllen Sie das Briefing aus – wir melden uns vom nächstgelegenen Standort mit den nächsten Schritten. Kein endloses Formular: sieben Angaben, fertig.",
            mailLabel: "Lieber direkt schreiben?",
            fields: {
                name: "Vorname",
                lastName: "Nachname",
                email: "E-Mail",
                country: "Land",
                phone: "Telefon",
                budget: "Projektbudget",
                message: "Nachricht",
            },
            placeholders: {
                name: "Ihr Vorname",
                lastName: "Ihr Nachname",
                email: "name@firma.ch",
                country: "Land wählen",
                phone: "79 123 45 67",
                message: "Was möchten Sie erreichen, bis wann, und was besteht heute schon?",
            },
            budgetNote: "Beträge in {currency}: Für Argentinien offerieren wir in Dollar, für Europa in Euro.",
            upTo: "Bis {v}",
            from: "Über {v}",
            errors: {
                required: "Bitte ausfüllen.",
                email: "Bitte E-Mail prüfen.",
                phone: "Bitte Telefonnummer prüfen.",
                country: "Bitte ein Land wählen.",
                budget: "Bitte einen Bereich wählen.",
                message: "Bitte etwas ausführlicher (mindestens 20 Zeichen).",
                consent: "Bitte akzeptieren Sie diese, um das Briefing zu senden.",
            },
            consent: "Ich habe die {privacy} und die {terms} gelesen und akzeptiere sie.",
            privacyLink: "Datenschutzerklärung",
            termsLink: "Nutzungsbedingungen",
            progress: "Ihr Briefing",
            progressOf: "{n} von {total} Bausteinen",
            submit: "Briefing senden",
            sending: "Wird gesendet …",
            successTitle: "Danke, {name}.",
            successText: "Ihr Briefing ist bei uns angekommen. Wir melden uns bald vom nächstgelegenen Standort.",
            again: "Weitere Anfrage senden",
            errorSend: "Die Nachricht konnte nicht gesendet werden. Bitte versuchen Sie es erneut oder schreiben Sie uns per E-Mail.",
            privacy: "Wir verwenden Ihre Angaben nur, um diese Anfrage zu beantworten.",
            aria: "Mauer aus Bausteinen, die mit jedem ausgefüllten Feld wächst",
        },
        session: {
            registerCreatedSent: "Konto erstellt. Wir haben Ihnen eine E-Mail zur Bestätigung gesendet: Bitte prüfen Sie Ihren Posteingang (und den Spam-Ordner), bevor Sie sich anmelden.",
            registerCreatedRateLimited: "Konto erstellt. Wir haben Ihnen vor Kurzem bereits eine Bestätigungs-E-Mail gesendet: Bitte prüfen Sie Ihren Posteingang (und den Spam-Ordner).",
            registerCreated: "Konto erstellt. Bei der Anmeldung senden wir Ihnen die Bestätigungs-E-Mail.",
            registerExists: "Diese E-Mail-Adresse ist bereits registriert. Melden Sie sich an oder setzen Sie Ihr Passwort zurück.",
            registerInvalid: "Bitte prüfen Sie E-Mail und Passwort: mindestens 10 Zeichen, ein Grossbuchstabe, eine Zahl und ein Sonderzeichen.",
            registerTooMany: "Zu viele Versuche in kurzer Zeit. Bitte versuchen Sie es in ein paar Minuten erneut.",
            registerError: "Das Konto konnte nicht erstellt werden. Bitte versuchen Sie es später erneut.",
            registerLegalRequired: "Um ein Konto zu erstellen, müssen Sie die AGB, die Datenschutzerklärung und die Cookie-Richtlinie akzeptieren.",
            loginTooMany: "Zu viele Fehlversuche. Bitte versuchen Sie es in {minutes} Min. erneut.",
            loginTooManyNoTime: "Zu viele Fehlversuche. Bitte versuchen Sie es später erneut.",
            loginBanned: "Dieses Konto ist gesperrt. Schreiben Sie uns an contact@deepdevstudio.com.",
            loginNotFound: "Mit dieser E-Mail-Adresse ist kein Konto registriert.",
            loginNotVerifiedSent: "Ihre E-Mail-Adresse ist noch nicht bestätigt. Wir haben Ihnen die E-Mail erneut gesendet: Bitte prüfen Sie Ihren Posteingang (und den Spam-Ordner).",
            loginNotVerifiedRateLimited: "Ihre E-Mail-Adresse ist noch nicht bestätigt. Wir haben Ihnen die E-Mail vor Kurzem gesendet: Bitte prüfen Sie Ihren Posteingang (und den Spam-Ordner) oder versuchen Sie es in ein paar Minuten erneut.",
            loginNotVerified: "Ihre E-Mail-Adresse ist noch nicht bestätigt. Bitte prüfen Sie die E-Mail, die wir Ihnen bei der Registrierung gesendet haben.",
            loginInvalid: "E-Mail oder Passwort ist falsch.",
            loginInvalidLeft: "E-Mail oder Passwort ist falsch. Sie haben noch {n} Versuch(e).",
            loginError: "Die Anmeldung ist fehlgeschlagen. Bitte versuchen Sie es später erneut.",
            pinLabel: "Signatur-PIN",
            pinHint: "Passwort korrekt. Bestätigen Sie die Anmeldung mit Ihrem 4-stelligen PIN.",
            pinChecking: "PIN wird geprüft…",
            pinWrong: "Falscher PIN.",
            pinWrongLeft: "Falscher PIN. Sie haben noch {n} Versuch(e).",
            pinLocked: "Zu viele PIN-Versuche. Bitte versuchen Sie es in {minutes} Min. erneut.",
            pinLockedNoTime: "Zu viele PIN-Versuche. Bitte versuchen Sie es später erneut.",
            pinError: "Der PIN konnte nicht geprüft werden. Bitte versuchen Sie es später erneut.",
            logoutError: "Die Abmeldung ist fehlgeschlagen.",
            resetEmailRequired: "Bitte geben Sie Ihre E-Mail-Adresse ein, um das Passwort zurückzusetzen.",
            resetSent: "Falls die E-Mail-Adresse registriert ist, erhalten Sie einen Link zum Zurücksetzen des Passworts.",
            resetInvalidEmail: "Das E-Mail-Format ist ungültig.",
            resetTooMany: "Zu viele Versuche. Bitte versuchen Sie es später erneut.",
            resetError: "Die E-Mail konnte nicht gesendet werden. Bitte versuchen Sie es später erneut.",
            banConfirm: "Möchten Sie diesen Benutzer wirklich sperren?",
            unbanConfirm: "Möchten Sie diesen Benutzer wirklich wieder freischalten?",
        },
        system: {
            errorKicker: "Etwas ist schiefgelaufen",
            okKicker: "Erledigt",
            notFoundKicker: "Fehler 404",
            notFoundTitle: "Diese Seite gibt es nicht.",
            redirect: "Weiter zur Startseite in {s} s",
            home: "Zur Startseite",
            loading: "Wird geladen",
        },
        footer: {
            statement: "Schaffen wir etwas, das bleibt.",
            tagline: "Strategie · Design · Engineering",
            description: "Wir bauen Marken und die digitalen Produkte, die sie zu ihren Kundinnen und Kunden bringen: Websites, Apps, massgeschneiderte Software und Automatisierungen.",
            follow: "Folgen Sie uns",
            presenceTitle: "Präsenz",
            countries: ["Argentinien", "Spanien", "Schweiz"],
            call: "Anrufen",
            localTime: "Ortszeit",
            email: "Schreiben Sie uns",
            backTop: "Nach oben",
            madeIn: "Gemacht zwischen Buenos Aires, Madrid und Zürich",
            available: "Jetzt erreichbar",
            away: "Ausserhalb der Bürozeiten",
            yourZone: "Ihre Zone",
            coverage: "Wann Sie uns erreichen – in Ihrer Zeit",
            now: "Jetzt",
            copy: "Kopieren",
            copied: "Kopiert",
            hours: "Montag bis Freitag · 9–18 Uhr Ortszeit",
        },
        aria: {
            hero: "DeepDev-Logo in 3D: zwei Kettenglieder, die sich zusammensetzen und schweben",
            identity: "Illustration: Auf einer Platte entsteht ein Markensystem mit Farben, Typografie, Logo, Visitenkarte und Smartphone",
            power: "Illustration: Vier Module verbinden sich, öffnen sich in Schichten und wachsen zu einem Turm",
            global: "Illustration: Drei verbundene Türme für Argentinien, Spanien und die Schweiz",
        },
    },
    en: {
        onboarding: ONBOARDING.en,
        lang: {
            title: "Choose your language",
            detected: "We detected you're in {country}.",
            detectedUnknown: "Choose the language you'd like to browse in.",
            suggested: "Suggested",
            confirm: "Continue",
            note: "You can change it anytime from the menu.",
        },
        hero: {
            eyebrow: "Digital studio · Argentina · Spain · Switzerland",
            title: ["Brands that look", "as good as they", "work."],
            text: "We bring strategy, design and engineering together in one team to build your brand identity and the digital product that takes it to your customers.",
            cta: "Let's talk about your project",
            ctaSecondary: "How we work",
            scroll: "Scroll",
        },
        manifesto: {
            kicker: "Manifesto",
            text: "Most brands look alike because they're built the same way. We start by understanding what makes you *different* and turn it into something people can use: a *clear* identity, an experience that feels like *yours* and technology that *supports* you as you grow.",
        },
        identity: {
            kicker: "Brand identity",
            title: "A brand is a system, not a logo.",
            steps: [
                { title: "We listen", text: "Before we design, we get to know your business, your audience and what you want them to feel when they see you." },
                { title: "We define", text: "Color, typography, tone and form. Every decision has a reason and a rule." },
                { title: "We systematize", text: "We turn the identity into reusable pieces so it looks the same on a website, an app or an Instagram story." },
                { title: "We bring it to product", text: "Your brand comes alive where your customers use it: on every screen, every button and every message." },
            ],
        },
        power: {
            kicker: "Why DeepDev",
            title: "The full power of a complete team. No middlemen.",
            steps: [
                { title: "One team", text: "Strategy, design, development and automation work together from day one. Nobody passes the buck." },
                { title: "Real engineering", text: "Our own code, secure and measurable. No templates that break as your business grows." },
                { title: "Built to scale", text: "We build today the foundation you'll need tomorrow, so you can grow without starting over." },
                { title: "Partners, not vendors", text: "We stay with you after launch: we measure, adjust and improve." },
            ],
        },
        global: {
            kicker: "Presence",
            title: "Close to you, in your language and your time zone.",
            text: "We work with brands in Argentina, Spain and Switzerland. We understand each market and organize ourselves so your project moves forward every day.",
            cities: ["Buenos Aires", "Madrid", "Zurich"],
            live: "Local time",
        },
        stats: {
            kicker: "In numbers",
            items: [
                { value: "3", label: "Countries" },
                { value: "1", label: "End-to-end team" },
                { value: "100%", label: "Custom code" },
                { value: "24/7", label: "Support" },
            ],
        },
        cta: {
            kicker: "Let's start",
            title: "Got an idea? Let's make it a brand.",
            text: "Tell us what you want to build and we'll propose the first step.",
            button: "Start a project",
        },
        navbar: {
            home: "Home",
            cta: "Start a project",
            logout: "Log out",
            admin: "Admin",
            themeLight: "Light mode",
            themeDark: "Dark mode",
            menu: "Menu",
            language: "Language",
            open: "Open menu",
            close: "Close menu",
            regions: "Argentina · Spain · Switzerland",
            startTitle: "Got an idea?",
            lab: "Laboratory",
            dashboard: "My account",
            company: "About us",
            reservations: "Reservations",
            shows: "Shows",
            menuPage: "Menu",
            onlineOrders: "Online orders",
        },
        lab: {
            kicker: "Lab",
            title: "Where we test what doesn't exist yet.",
            text: "Experiments, demos and prototypes made with no client involved. This is our workshop: where we put the graphics engine, the physics and the ideas that later reach our products to the test.",
            hint: "Open any experiment and play with it.",
            madeWith: "Made with",
            open: "Open",
            close: "Close",
            reset: "Reset",
            experiments: [
                {
                    name: "Gravity",
                    text: "A building plate and bricks that fall with real physics. Change the gravity and the bounce, and watch them stack.",
                    hint: "Tap the scene to drop bricks.",
                    tech: [
                        "Canvas 2D",
                        "TypeScript",
                        "Custom physics",
                    ],
                },
                {
                    name: "Chain links",
                    text: "Our logo, extruded in real time. Spin it, change its depth and pull the two links apart.",
                    hint: "Drag to spin it.",
                    tech: [
                        "Canvas 2D",
                        "Real-time extrusion",
                        "Springs",
                    ],
                },
                {
                    name: "Type and build",
                    text: "Every letter you type becomes a new brick in the wall. Delete it and it's gone.",
                    hint: "Type up to 16 letters.",
                    tech: [
                        "Canvas 2D",
                        "React",
                        "Custom physics",
                    ],
                },
                {
                    name: "Microinteractions",
                    text: "The button animations on this site: letters in a wave, lines that draw themselves and arrows that redraw.",
                    hint: "Hover or tap each button.",
                    tech: [
                        "CSS",
                        "Framer Motion",
                        "SVG",
                    ],
                },
                {
                    name: "Tower",
                    text: "A block slides back and forth over the tower. Drop it at the right moment: whatever hangs over is cut off and falls. Nail it exactly to build a streak.",
                    hint: "Tap the scene or press space to drop.",
                    tech: ["Canvas 2D", "Custom physics", "TypeScript"],
                },
                {
                    name: "Ripples",
                    text: "A field of columns that behaves like water. Every tap is a drop: the waves cross, bounce off the edges and settle.",
                    hint: "Tap any column.",
                    tech: ["Canvas 2D", "Wave equation", "Custom physics"],
                },
                {
                    name: "Maze",
                    text: "Tilt the board and the ball rolls with momentum to the blue exit. Every maze is new and generated on the spot.",
                    hint: "Press and hold where you want to tilt, or use the arrow keys.",
                    tech: ["Canvas 2D", "Procedural generation", "Collisions"],
                },
                {
                    name: "Sequence",
                    text: "Four blocks light up in order. Repeat the sequence: every round adds one more step.",
                    hint: "Tap the blocks or use keys 1 to 4.",
                    tech: ["Canvas 2D", "Web Audio", "React"],
                },
            ],
            controls: {
                gravity: "Gravity",
                bounce: "Bounce",
                drop: "Drop a brick",
                depth: "Depth",
                split: "Split",
                join: "Join",
                placeholder: "Type something",
                samples: [
                    "Start a project",
                    "See our work",
                    "Write to us",
                    "Meet the team",
                ],
                height: "Height",
                best: "Best",
                level: "Level",
                time: "Time",
                place: "Drop block",
                speed: "Speed",
                damping: "Calm",
                rainOn: "Stop the rain",
                rainOff: "Make it rain",
                calm: "Calm the water",
                newMaze: "New maze",
                start: "Start",
                soundOn: "Sound: on",
                soundOff: "Sound: off",
                status: {
                    towerReady: "Drop the first block.",
                    towerPlay: "",
                    towerPerfect: "Exact! Keep the streak going.",
                    towerOver: "The tower is done. Tap to start another.",
                    mazePlay: "",
                    mazeWin: "Exit reached! Another maze is on its way.",
                    simonIdle: "Tap Start or any block.",
                    simonWatch: "Watch the sequence…",
                    simonTurn: "Your turn.",
                    simonFail: "Wrong one. Tap Start to try again.",
                },
            },
            stack: {
                kicker: "Stack",
                title: "The tools behind every project.",
                layers: [
                    {
                        name: "Frontend",
                        tools: [
                            "React",
                            "TypeScript",
                            "Vite",
                            "Framer Motion",
                        ],
                        text: "Fast, typed interfaces with smooth animation and no performance cost.",
                    },
                    {
                        name: "Backend",
                        tools: [
                            "Node.js",
                            "Express",
                            "MongoDB",
                        ],
                        text: "Our own APIs, flexible and easy to scale as the product grows.",
                    },
                    {
                        name: "Services",
                        tools: [
                            "Firebase Auth",
                            "Stripe",
                            "MercadoPago",
                            "Brevo",
                            "Cloudinary",
                        ],
                        text: "Authentication, payments, email and images on proven platforms: we don't reinvent what already works.",
                    },
                    {
                        name: "Infrastructure",
                        tools: [
                            "Render",
                            "Cloudflare",
                        ],
                        text: "Automated deploys, DNS and edge protection so everything stays online.",
                    },
                ],
            },
            cta: {
                title: "Want this in your product?",
                button: "Let's talk about your project",
            },
            aria: {
                hero: "Field of blocks rippling",
                stack: "Tower of layers with the tools we use",
                experiment: "Interactive experiment",
            },
        },
        about: {
            kicker: "About DeepDev",
            title: "A high-end development studio.",
            text: "We design and build digital products for brands that won't settle for the usual. A team that designs and codes with an obsession for detail, working from three countries.",
            facts: [
                {
                    label: "Studio",
                    value: "High-end development",
                },
                {
                    label: "Presence",
                    value: "Argentina · Spain · Switzerland",
                },
                {
                    label: "Model",
                    value: "Design and engineering in one team",
                },
            ],
            origin: {
                kicker: "Origin",
                title: "Born to do things right, not fast.",
                paragraphs: [
                    "DeepDev was born in Buenos Aires from a simple idea: brands deserve software built with the same care they put into their identity. We kept seeing projects built from templates, rushed and hard to maintain, and we set out to do the opposite.",
                    "Over time, the work took us to Europe. Today we partner with brands in Argentina, Spain and Switzerland with the same approach: understand deeply, design with intent and build to last.",
                ],
            },
            mission: {
                kicker: "Mission",
                text: "To build digital products that help brands *grow*, with the care of a *studio* and the engineering of a *technology* company.",
                values: [
                    {
                        title: "Depth",
                        text: "Before designing a single screen, we understand the business. That's where the name DeepDev comes from.",
                    },
                    {
                        title: "Precision",
                        text: "Every detail has a reason: typography, motion, performance and code.",
                    },
                    {
                        title: "Commitment",
                        text: "We don't disappear after delivery: we measure, refine and grow with you.",
                    },
                ],
            },
            why: {
                kicker: "Why us",
                title: "What sets us apart.",
                items: [
                    {
                        title: "Truly high-end",
                        text: "World-class design and hand-written code, with no templates and no shortcuts.",
                    },
                    {
                        title: "One team",
                        text: "Design, development and infrastructure under one roof, with a single point of contact from start to finish.",
                    },
                    {
                        title: "Modern technology",
                        text: "We build on current, proven stacks designed to grow, and the code is yours.",
                    },
                    {
                        title: "Three time zones",
                        text: "Between Buenos Aires, Madrid and Zurich we cover more than twelve working hours a day.",
                    },
                    {
                        title: "Partners, not vendors",
                        text: "We treat your product as if it were our own, before and after launch.",
                    },
                ],
            },
            process: {
                kicker: "How we work",
                title: "We go deep, layer by layer.",
                steps: [
                    {
                        title: "Discover",
                        text: "We understand your business, your users and your goals. We define scope, timelines and a fixed budget.",
                    },
                    {
                        title: "Design",
                        text: "We create the identity and the experience: clickable prototypes you approve before a single line of code.",
                    },
                    {
                        title: "Build",
                        text: "We develop with visible progress at every stage, continuous testing and direct contact with the team.",
                    },
                    {
                        title: "Launch and care",
                        text: "We ship, measure and stay with you: maintenance, improvements and the infrastructure to scale.",
                    },
                ],
            },
            presence: {
                kicker: "Where we are",
                title: "Three countries, one standard.",
                text: "We operate from Argentina, Spain and Switzerland. Working across three time zones lets us reply fast and keep moving while others sleep.",
                offices: [
                    {
                        city: "Buenos Aires",
                        country: "Argentina",
                        role: "Where DeepDev was born, and the heart of our engineering team.",
                    },
                    {
                        city: "Madrid",
                        country: "Spain",
                        role: "Our base in Europe and the bridge to the Spanish-speaking market.",
                    },
                    {
                        city: "Zurich",
                        country: "Switzerland",
                        role: "Close to brands in the DACH region and their high standards.",
                    },
                ],
            },
            cta: {
                title: "Let's build something that lasts.",
                primary: "Let's talk about your project",
                secondary: "See what we do",
            },
            aria: {
                process: "Layers that separate to show each stage of work",
                presence: "Three connected towers representing DeepDev's offices",
            },
        },
        products: {
            kicker: "Company",
            title: "Everything we can build with you.",
            text: "We're a digital product studio. We design, build and support every project end to end, from the first idea until it grows.",
            indexLabel: "Products",
            productsKicker: "What we do",
            products: [
                {
                    name: "Websites and web apps",
                    tagline: "Your brand, at its best online.",
                    text: "Corporate sites, e-commerce and custom web platforms: fast, accessible and built to turn visitors into customers.",
                    points: [
                        "Corporate sites and landing pages",
                        "E-commerce with integrated payments",
                        "Custom platforms and dashboards",
                    ],
                },
                {
                    name: "iOS and Android apps",
                    tagline: "In your customers' pockets.",
                    text: "Native and cross-platform apps with the same quality on both systems, published on the App Store and Google Play and ready to grow.",
                    points: [
                        "iOS and Android from one codebase",
                        "Notifications, payments and maps",
                        "App Store and Google Play publishing",
                    ],
                },
                {
                    name: "Custom software",
                    tagline: "Built around how your team works.",
                    text: "When no tool fits, we build it. Internal systems that organise processes, connect teams and automate the repetitive.",
                    points: [
                        "Internal management systems",
                        "Integrations between platforms",
                        "Process automation",
                    ],
                },
                {
                    name: "CRM",
                    tagline: "Every customer, in one place.",
                    text: "A CRM designed around your sales process: contacts, opportunities and follow-up, with the information your team needs to close more.",
                    points: [
                        "A sales pipeline that fits you",
                        "Customer history and follow-up",
                        "Real-time reports and metrics",
                    ],
                },
                {
                    name: "Maintenance and scaling",
                    tagline: "Launch is just the beginning.",
                    text: "We look after your product after launch: updates, security, monitoring and infrastructure that lets it grow without slowing down.",
                    points: [
                        "Monitoring and ongoing support",
                        "Security and updates",
                        "Infrastructure that scales with you",
                    ],
                },
            ],
            rocket: {
                kicker: "The force of a project",
                title: "Every project is a launch.",
                text: "We put every piece together with precision so that, when the moment comes, your product lifts off with force and keeps climbing.",
                liftoff: "Liftoff",
                altitude: "Altitude",
                phases: [
                    {
                        title: "Launch",
                        text: "Your product goes live, tested and ready.",
                    },
                    {
                        title: "Traction",
                        text: "The first users arrive and we measure everything.",
                    },
                    {
                        title: "Scale",
                        text: "The infrastructure grows with your business.",
                    },
                ],
            },
            cta: {
                title: "Ready for liftoff?",
                button: "Let's talk about your project",
            },
            aria: {
                products: "Animated block representing the active product",
                rocket: "Block rocket that assembles and lifts off as you scroll",
            },
        },
        contact: {
            kicker: "Contact",
            title: "Tell us what you want to build.",
            text: "Fill in the brief and we'll reply from the nearest office with next steps. No endless forms: seven details and you're done.",
            mailLabel: "Prefer to write directly?",
            fields: {
                name: "First name",
                lastName: "Last name",
                email: "Email",
                country: "Country",
                phone: "Phone",
                budget: "Project budget",
                message: "Message",
            },
            placeholders: {
                name: "Your first name",
                lastName: "Your last name",
                email: "name@company.com",
                country: "Choose a country",
                phone: "20 7946 0958",
                message: "Tell us what you want to achieve, by when, and what you have today.",
            },
            budgetNote: "Amounts in {currency}: we quote in US dollars for Argentina and in euros for Europe.",
            upTo: "Up to {v}",
            from: "Over {v}",
            errors: {
                required: "Please fill in this field.",
                email: "Please check the email.",
                phone: "Please check the phone number.",
                country: "Please choose a country.",
                budget: "Please choose a range.",
                message: "Tell us a bit more (at least 20 characters).",
                consent: "Please accept them to send your brief.",
            },
            consent: "I have read and accept the {privacy} and the {terms}.",
            privacyLink: "privacy policy",
            termsLink: "terms and conditions",
            progress: "Your brief",
            progressOf: "{n} of {total} pieces",
            submit: "Send brief",
            sending: "Sending…",
            successTitle: "Thank you, {name}.",
            successText: "We've received your brief and it's with the team. We'll get back to you soon from the nearest office.",
            again: "Send another enquiry",
            errorSend: "We couldn't send your message. Please try again or email us.",
            privacy: "We only use your details to reply to this enquiry.",
            aria: "Brick wall that builds as you complete the form",
        },
        session: {
            registerCreatedSent: "Account created. We've sent you an email to verify it: check your inbox (and spam) before signing in.",
            registerCreatedRateLimited: "Account created. We sent you a verification email a moment ago: check your inbox (and spam).",
            registerCreated: "Account created. We'll send you the verification email when you sign in.",
            registerExists: "This email is already registered. Sign in or reset your password.",
            registerInvalid: "Check your email and password: at least 10 characters, one uppercase letter, one number and one symbol.",
            registerTooMany: "Too many attempts in a row. Please try again in a few minutes.",
            registerError: "We couldn't create your account. Please try again later.",
            registerLegalRequired: "To create your account you need to accept the terms, the privacy policy and the cookie policy.",
            loginTooMany: "Too many failed attempts. Try again in {minutes} min.",
            loginTooManyNoTime: "Too many failed attempts. Please try again later.",
            loginBanned: "This account is suspended. Write to us at contact@deepdevstudio.com.",
            loginNotFound: "There's no account registered with that email.",
            loginNotVerifiedSent: "Your email isn't verified yet. We've sent the email again: check your inbox (and spam).",
            loginNotVerifiedRateLimited: "Your email isn't verified yet. We sent the email a moment ago: check your inbox (and spam) or try again in a few minutes.",
            loginNotVerified: "Your email isn't verified yet. Check the email we sent you when you signed up.",
            loginInvalid: "Incorrect email or password.",
            loginInvalidLeft: "Incorrect email or password. You have {n} attempt(s) left.",
            loginError: "We couldn't sign you in. Please try again later.",
            pinLabel: "Signing PIN",
            pinHint: "Password correct. Sign with your 4-digit PIN to continue.",
            pinChecking: "Checking PIN…",
            pinWrong: "Incorrect PIN.",
            pinWrongLeft: "Incorrect PIN. You have {n} attempt(s) left.",
            pinLocked: "Too many PIN attempts. Try again in {minutes} min.",
            pinLockedNoTime: "Too many PIN attempts. Please try again later.",
            pinError: "We couldn't check the PIN. Please try again later.",
            logoutError: "We couldn't sign you out.",
            resetEmailRequired: "Enter your email to reset your password.",
            resetSent: "If the email is registered, you'll receive a link to reset your password.",
            resetInvalidEmail: "The email format isn't valid.",
            resetTooMany: "Too many attempts. Please try again later.",
            resetError: "We couldn't send the email. Please try again later.",
            banConfirm: "Are you sure you want to suspend this user?",
            unbanConfirm: "Are you sure you want to reactivate this user?",
        },
        system: {
            errorKicker: "Something went wrong",
            okKicker: "Done",
            notFoundKicker: "Error 404",
            notFoundTitle: "This page doesn't exist.",
            redirect: "Taking you home in {s}s",
            home: "Back to home",
            loading: "Loading",
        },
        footer: {
            statement: "Let's make something memorable.",
            tagline: "Strategy · Design · Engineering",
            description: "We build brands and the digital products that take them to their customers: websites, apps, custom software and automations.",
            follow: "Follow us",
            presenceTitle: "Presence",
            countries: ["Argentina", "Spain", "Switzerland"],
            call: "Call",
            localTime: "Local time",
            email: "Write to us",
            backTop: "Back to top",
            madeIn: "Made between Buenos Aires, Madrid and Zurich",
            available: "Available now",
            away: "Outside office hours",
            yourZone: "Your zone",
            coverage: "When to reach us, in your time",
            now: "Now",
            copy: "Copy",
            copied: "Copied",
            hours: "Monday to Friday · 9am–6pm local time",
        },
        aria: {
            hero: "DeepDev logo in 3D: two chain links that assemble and float",
            identity: "Illustration: a brand system builds up on a plate with colors, typography, logo, business card and phone screen",
            power: "Illustration: four modules join, open into layers and grow into a tower",
            global: "Illustration: three connected towers, one each for Argentina, Spain and Switzerland",
        },
    },
    fr: {
        onboarding: ONBOARDING.fr,
        lang: {
            title: "Choisissez votre langue",
            detected: "Pays détecté : {country}.",
            detectedUnknown: "Choisissez la langue dans laquelle vous souhaitez naviguer.",
            suggested: "Suggérée",
            confirm: "Continuer",
            note: "Vous pouvez la changer à tout moment depuis le menu.",
        },
        hero: {
            eyebrow: "Studio digital · Argentine · Espagne · Suisse",
            title: ["Des marques aussi", "belles qu'elles", "sont efficaces."],
            text: "Nous réunissons stratégie, design et ingénierie dans une seule équipe pour construire l'identité de votre marque et le produit digital qui la porte jusqu'à vos clients.",
            cta: "Parlons de votre projet",
            ctaSecondary: "Notre méthode",
            scroll: "Défiler",
        },
        manifesto: {
            kicker: "Manifeste",
            text: "La plupart des marques se ressemblent parce qu'elles sont construites de la même façon. Nous commençons par comprendre ce qui vous rend *unique* et nous en faisons quelque chose d'utilisable : une identité *claire,* une expérience qui vous *ressemble* et une technologie qui vous *soutient* pendant votre croissance.",
        },
        identity: {
            kicker: "Identité de marque",
            title: "Une marque est un système, pas un logo.",
            steps: [
                { title: "Nous écoutons", text: "Avant de dessiner, nous comprenons votre activité, votre public et ce que vous voulez qu'il ressente en vous voyant." },
                { title: "Nous définissons", text: "Couleur, typographie, ton et forme. Chaque décision a une raison et une règle." },
                { title: "Nous systématisons", text: "Nous transformons l'identité en éléments réutilisables pour qu'elle soit identique sur un site, une app ou une story Instagram." },
                { title: "Nous la portons au produit", text: "Votre marque prend vie là où vos clients l'utilisent : sur chaque écran, chaque bouton et chaque message." },
            ],
        },
        power: {
            kicker: "Pourquoi DeepDev",
            title: "Toute la puissance d'une équipe complète. Sans intermédiaires.",
            steps: [
                { title: "Une seule équipe", text: "Stratégie, design, développement et automatisation travaillent ensemble dès le premier jour. Personne ne se renvoie la balle." },
                { title: "Une vraie ingénierie", text: "Du code propre, sûr et mesurable. Pas de templates qui cassent quand votre activité grandit." },
                { title: "Pensé pour évoluer", text: "Nous construisons aujourd'hui la base dont vous aurez besoin demain, pour grandir sans tout refaire." },
                { title: "Partenaires, pas prestataires", text: "Nous restons à vos côtés après le lancement : nous mesurons, ajustons et améliorons." },
            ],
        },
        global: {
            kicker: "Présence",
            title: "Proches de vous, dans votre langue et votre fuseau horaire.",
            text: "Nous travaillons avec des marques en Argentine, en Espagne et en Suisse. Nous comprenons chaque marché et nous nous organisons pour que votre projet avance chaque jour.",
            cities: ["Buenos Aires", "Madrid", "Zurich"],
            live: "Heure locale",
        },
        stats: {
            kicker: "En chiffres",
            items: [
                { value: "3", label: "Pays" },
                { value: "1", label: "Équipe de bout en bout" },
                { value: "100%", label: "Code sur mesure" },
                { value: "24/7", label: "Support" },
            ],
        },
        cta: {
            kicker: "Commençons",
            title: "Vous avez une idée ? Faisons-en une marque.",
            text: "Dites-nous ce que vous voulez construire et nous vous proposerons la première étape.",
            button: "Démarrer un projet",
        },
        navbar: {
            home: "Accueil",
            cta: "Démarrer un projet",
            logout: "Se déconnecter",
            admin: "Administration",
            themeLight: "Mode clair",
            themeDark: "Mode sombre",
            menu: "Menu",
            language: "Langue",
            open: "Ouvrir le menu",
            close: "Fermer le menu",
            regions: "Argentine · Espagne · Suisse",
            startTitle: "Vous avez une idée ?",
            lab: "Laboratoire",
            dashboard: "Mon compte",
            company: "À propos",
            reservations: "Réservations",
            shows: "Spectacles",
            menuPage: "Menu",
            onlineOrders: "Commandes en ligne",
        },
        lab: {
            kicker: "Lab",
            title: "Là où nous testons ce qui n'existe pas encore.",
            text: "Expériences, démos et prototypes réalisés sans client. C'est notre atelier : nous y mettons à l'épreuve le moteur graphique, la physique et les idées qui arrivent ensuite dans nos produits.",
            hint: "Ouvrez une expérience et jouez avec.",
            madeWith: "Réalisé avec",
            open: "Ouvrir",
            close: "Fermer",
            reset: "Réinitialiser",
            experiments: [
                {
                    name: "Gravité",
                    text: "Une plaque d'assemblage et des pièces qui tombent avec une vraie physique. Changez la gravité et le rebond, et regardez-les s'empiler.",
                    hint: "Touchez la scène pour lâcher des pièces.",
                    tech: ["Canvas 2D", "TypeScript", "Physique maison"],
                },
                {
                    name: "Maillons",
                    text: "Notre logo extrudé en temps réel. Faites-le tourner, changez sa profondeur et séparez les deux maillons.",
                    hint: "Faites glisser pour le faire tourner.",
                    tech: ["Canvas 2D", "Extrusion en temps réel", "Ressorts"],
                },
                {
                    name: "Écrire et construire",
                    text: "Chaque lettre que vous tapez devient une nouvelle brique du mur. Effacez-la et elle disparaît.",
                    hint: "Tapez jusqu'à 16 lettres.",
                    tech: ["Canvas 2D", "React", "Physique maison"],
                },
                {
                    name: "Micro-interactions",
                    text: "Les animations des boutons du site : lettres en vague, lignes qui se dessinent et flèches qui se redessinent.",
                    hint: "Survolez ou touchez chaque bouton.",
                    tech: ["CSS", "Framer Motion", "SVG"],
                },
                {
                    name: "Tour",
                    text: "Un bloc va et vient au-dessus de la tour. Lâchez-le au bon moment : ce qui dépasse est coupé et tombe. Visez juste pour enchaîner une série.",
                    hint: "Touchez la scène ou appuyez sur espace pour lâcher.",
                    tech: ["Canvas 2D", "Physique maison", "TypeScript"],
                },
                {
                    name: "Ondes",
                    text: "Un champ de colonnes qui se comporte comme de l'eau. Chaque touche est une goutte : les ondes se croisent, rebondissent sur les bords et se calment.",
                    hint: "Touchez n'importe quelle colonne.",
                    tech: ["Canvas 2D", "Équation d'onde", "Physique maison"],
                },
                {
                    name: "Labyrinthe",
                    text: "Inclinez la plaque et la bille roule avec son élan jusqu'à la sortie bleue. Chaque labyrinthe est nouveau et généré instantanément.",
                    hint: "Maintenez appuyé vers où vous voulez incliner, ou utilisez les flèches.",
                    tech: ["Canvas 2D", "Génération procédurale", "Collisions"],
                },
                {
                    name: "Séquence",
                    text: "Quatre blocs s'allument dans l'ordre. Répétez la séquence : chaque manche ajoute une étape.",
                    hint: "Touchez les blocs ou utilisez les touches 1 à 4.",
                    tech: ["Canvas 2D", "Web Audio", "React"],
                },
            ],
            controls: {
                gravity: "Gravité",
                bounce: "Rebond",
                drop: "Lâcher une pièce",
                depth: "Profondeur",
                split: "Séparer",
                join: "Assembler",
                placeholder: "Écrivez quelque chose",
                samples: ["Démarrer un projet", "Voir nos réalisations", "Écrivez-nous", "Rencontrer l'équipe"],
                height: "Hauteur",
                best: "Record",
                level: "Niveau",
                time: "Temps",
                place: "Lâcher le bloc",
                speed: "Vitesse",
                damping: "Calme",
                rainOn: "Arrêter la pluie",
                rainOff: "Faire pleuvoir",
                calm: "Calmer l'eau",
                newMaze: "Nouveau labyrinthe",
                start: "Commencer",
                soundOn: "Son : oui",
                soundOff: "Son : non",
                status: {
                    towerReady: "Lâchez le premier bloc.",
                    towerPlay: "",
                    towerPerfect: "Parfait ! Continuez la série.",
                    towerOver: "La tour est terminée. Touchez pour en commencer une autre.",
                    mazePlay: "",
                    mazeWin: "Sortie ! Un autre labyrinthe arrive.",
                    simonIdle: "Touchez Commencer ou un bloc.",
                    simonWatch: "Regardez la séquence…",
                    simonTurn: "À vous.",
                    simonFail: "Raté. Touchez Commencer pour rejouer.",
                },
            },
            stack: {
                kicker: "Stack",
                title: "Les outils derrière chaque projet.",
                layers: [
                    {
                        name: "Frontend",
                        tools: ["React", "TypeScript", "Vite", "Framer Motion"],
                        text: "Des interfaces rapides et typées, avec des animations fluides sans perte de performance.",
                    },
                    {
                        name: "Backend",
                        tools: ["Node.js", "Express", "MongoDB"],
                        text: "Des API maison, flexibles et faciles à faire évoluer à mesure que le produit grandit.",
                    },
                    {
                        name: "Services",
                        tools: ["Firebase Auth", "Stripe", "MercadoPago", "Brevo", "Cloudinary"],
                        text: "Authentification, paiements, e-mail et images sur des plateformes éprouvées : nous ne réinventons pas ce qui fonctionne déjà.",
                    },
                    {
                        name: "Infrastructure",
                        tools: ["Render", "Cloudflare"],
                        text: "Déploiements automatiques, DNS et protection en périphérie pour que tout reste toujours en ligne.",
                    },
                ],
            },
            cta: {
                title: "Vous voulez ça dans votre produit ?",
                button: "Parlons de votre projet",
            },
            aria: {
                hero: "Champ de blocs qui ondule",
                stack: "Tour de couches avec les outils que nous utilisons",
                experiment: "Expérience interactive",
            },
        },
        about: {
            kicker: "À propos de DeepDev",
            title: "Un studio de développement haut de gamme.",
            text: "Nous concevons et développons des produits digitaux pour des marques qui ne se contentent pas de l'ordinaire. Une équipe qui conçoit et code avec l'obsession du détail, depuis trois pays.",
            facts: [
                { label: "Studio", value: "Développement haut de gamme" },
                { label: "Présence", value: "Argentine · Espagne · Suisse" },
                { label: "Modèle", value: "Design et ingénierie dans une seule équipe" },
            ],
            origin: {
                kicker: "Origine",
                title: "Nés pour bien faire les choses, pas pour les faire vite.",
                paragraphs: [
                    "DeepDev est né à Buenos Aires d'une idée simple : les marques méritent des logiciels construits avec le même soin que leur identité. Nous voyions des projets montés à partir de templates, faits dans l'urgence et difficiles à maintenir, et nous avons voulu faire l'inverse.",
                    "Avec le temps, le travail nous a menés en Europe. Aujourd'hui, nous accompagnons des marques en Argentine, en Espagne et en Suisse avec la même méthode : comprendre en profondeur, concevoir avec intention et construire pour durer.",
                ],
            },
            mission: {
                kicker: "Mission",
                text: "Construire des produits digitaux qui font *grandir* les marques, avec le soin d'un *studio* et l'ingénierie d'une entreprise *technologique.*",
                values: [
                    { title: "Profondeur", text: "Avant de concevoir un écran, nous comprenons l'activité. C'est de là que vient le nom DeepDev." },
                    { title: "Précision", text: "Chaque détail a une raison : typographie, mouvement, performance et code." },
                    { title: "Engagement", text: "Nous ne disparaissons pas après la livraison : nous mesurons, ajustons et grandissons avec vous." },
                ],
            },
            why: {
                kicker: "Pourquoi nous",
                title: "Ce qui nous distingue.",
                items: [
                    { title: "Vraiment haut de gamme", text: "Un design de niveau international et du code écrit à la main, sans templates ni raccourcis." },
                    { title: "Une seule équipe", text: "Design, développement et infrastructure sous le même toit, avec un interlocuteur unique du début à la fin." },
                    { title: "Technologie moderne", text: "Nous travaillons avec des stacks actuelles et éprouvées, pensées pour grandir, et le code vous appartient." },
                    { title: "Trois fuseaux horaires", text: "Entre Buenos Aires, Madrid et Zurich, nous couvrons plus de douze heures de travail par jour." },
                    { title: "Partenaires, pas prestataires", text: "Nous nous impliquons dans votre produit comme s'il était le nôtre, avant et après le lancement." },
                ],
            },
            process: {
                kicker: "Notre méthode",
                title: "Nous allons au fond des choses, couche par couche.",
                steps: [
                    { title: "Découvrir", text: "Nous comprenons votre activité, vos utilisateurs et vos objectifs. Nous définissons le périmètre, les délais et un budget fixe." },
                    { title: "Concevoir", text: "Nous créons l'identité et l'expérience : des prototypes cliquables que vous validez avant la première ligne de code." },
                    { title: "Construire", text: "Nous développons avec des avancées visibles à chaque étape, des tests continus et un contact direct avec l'équipe." },
                    { title: "Lancer et entretenir", text: "Nous publions, mesurons et vous accompagnons : maintenance, améliorations et l'infrastructure pour évoluer." },
                ],
            },
            presence: {
                kicker: "Où nous sommes",
                title: "Trois pays, un même standard.",
                text: "Nous opérons depuis l'Argentine, l'Espagne et la Suisse. Être sur trois fuseaux horaires nous permet de répondre vite et d'avancer pendant que d'autres dorment.",
                offices: [
                    { city: "Buenos Aires", country: "Argentine", role: "Là où DeepDev est né, et le cœur de notre équipe d'ingénierie." },
                    { city: "Madrid", country: "Espagne", role: "Notre base en Europe et le pont vers le marché hispanophone." },
                    { city: "Zurich", country: "Suisse", role: "Proches des marques de la région DACH et de leur exigence de qualité." },
                ],
            },
            cta: {
                title: "Construisons quelque chose qui dure.",
                primary: "Parlons de votre projet",
                secondary: "Voir ce que nous faisons",
            },
            aria: {
                process: "Couches qui se séparent et montrent chaque étape du travail",
                presence: "Trois tours connectées qui représentent les sites de DeepDev",
            },
        },
        products: {
            kicker: "Entreprise",
            title: "Tout ce que nous pouvons construire avec vous.",
            text: "Nous sommes un studio de produits digitaux. Nous concevons, développons et accompagnons chaque projet de bout en bout, de la première idée jusqu'à sa croissance.",
            indexLabel: "Produits",
            productsKicker: "Ce que nous faisons",
            products: [
                {
                    name: "Sites et applications web",
                    tagline: "Votre marque, sous son meilleur jour en ligne.",
                    text: "Sites institutionnels, e-commerce et plateformes web sur mesure : rapides, accessibles et pensés pour transformer les visiteurs en clients.",
                    points: ["Sites institutionnels et landing pages", "E-commerce avec paiements intégrés", "Plateformes et tableaux de bord sur mesure"],
                },
                {
                    name: "Apps iOS et Android",
                    tagline: "Dans la poche de vos clients.",
                    text: "Des applications natives et multiplateformes de même qualité sur les deux systèmes, publiées sur l'App Store et Google Play et prêtes à grandir.",
                    points: ["iOS et Android à partir d'une seule base", "Notifications, paiements et cartes", "Publication sur les stores"],
                },
                {
                    name: "Logiciel sur mesure",
                    tagline: "Conçu pour la façon dont travaille votre équipe.",
                    text: "Quand aucun outil ne convient, nous le construisons. Des systèmes internes qui organisent les processus, relient les services et automatisent les tâches répétitives.",
                    points: ["Systèmes de gestion internes", "Intégrations entre plateformes", "Automatisation des processus"],
                },
                {
                    name: "CRM",
                    tagline: "Chaque client, au même endroit.",
                    text: "Un CRM conçu autour de votre processus de vente : contacts, opportunités et suivi, avec les informations dont votre équipe a besoin pour conclure davantage.",
                    points: ["Un tunnel de vente sur mesure", "Historique et suivi des clients", "Rapports et indicateurs en temps réel"],
                },
                {
                    name: "Maintenance et évolution",
                    tagline: "Le lancement n'est que le début.",
                    text: "Nous prenons soin de votre produit après le lancement : mises à jour, sécurité, monitoring et l'infrastructure pour qu'il grandisse sans freiner.",
                    points: ["Monitoring et support continu", "Sécurité et mises à jour", "Une infrastructure qui évolue avec vous"],
                },
            ],
            rocket: {
                kicker: "La force d'un projet",
                title: "Chaque projet est un décollage.",
                text: "Nous assemblons chaque pièce avec précision pour que, le moment venu, votre produit décolle avec force et continue de monter.",
                liftoff: "Décollage",
                altitude: "Altitude",
                phases: [
                    { title: "Lancement", text: "Votre produit sort dans le monde, testé et prêt." },
                    { title: "Traction", text: "Les premiers utilisateurs arrivent et nous mesurons tout." },
                    { title: "Croissance", text: "L'infrastructure grandit avec votre activité." },
                ],
            },
            cta: {
                title: "Prêt pour le décollage ?",
                button: "Parlons de votre projet",
            },
            aria: {
                products: "Bloc animé qui représente le produit actif",
                rocket: "Fusée de blocs qui s'assemble et décolle au défilement",
            },
        },
        contact: {
            kicker: "Contact",
            title: "Dites-nous ce que vous voulez construire.",
            text: "Remplissez le brief et nous vous répondrons depuis le site le plus proche avec les prochaines étapes. Pas de formulaire interminable : sept informations et c'est tout.",
            mailLabel: "Vous préférez nous écrire directement ?",
            fields: {
                name: "Prénom",
                lastName: "Nom",
                email: "E-mail",
                country: "Pays",
                phone: "Téléphone",
                budget: "Budget du projet",
                message: "Message",
            },
            placeholders: {
                name: "Votre prénom",
                lastName: "Votre nom",
                email: "nom@entreprise.fr",
                country: "Choisissez un pays",
                phone: "6 12 34 56 78",
                message: "Dites-nous ce que vous voulez accomplir, pour quand et ce que vous avez aujourd'hui.",
            },
            budgetNote: "Montants en {currency} : pour l'Argentine nous établissons nos devis en dollars et pour l'Europe en euros.",
            upTo: "Jusqu'à {v}",
            from: "Plus de {v}",
            errors: {
                required: "Remplissez ce champ.",
                email: "Vérifiez l'e-mail.",
                phone: "Vérifiez le téléphone.",
                country: "Choisissez un pays.",
                budget: "Choisissez une fourchette.",
                message: "Dites-nous-en un peu plus (20 caractères minimum).",
                consent: "Vous devez les accepter pour envoyer le brief.",
            },
            consent: "J'ai lu et j'accepte la {privacy} et les {terms}.",
            privacyLink: "politique de confidentialité",
            termsLink: "conditions générales",
            progress: "Votre brief",
            progressOf: "{n} sur {total} pièces",
            submit: "Envoyer le brief",
            sending: "Envoi…",
            successTitle: "Merci, {name}.",
            successText: "Nous avons reçu votre brief et il est déjà entre les mains de l'équipe. Nous vous écrirons bientôt depuis le site le plus proche.",
            again: "Envoyer une autre demande",
            errorSend: "Nous n'avons pas pu envoyer le message. Réessayez ou écrivez-nous par e-mail.",
            privacy: "Nous utilisons vos données uniquement pour répondre à cette demande.",
            aria: "Mur de briques qui se construit à mesure que vous remplissez le formulaire",
        },
        session: {
            registerCreatedSent: "Compte créé. Nous vous avons envoyé un e-mail pour le vérifier : consultez votre boîte de réception (et les spams) avant de vous connecter.",
            registerCreatedRateLimited: "Compte créé. Nous vous avons déjà envoyé un e-mail de vérification il y a peu : consultez votre boîte de réception (et les spams).",
            registerCreated: "Compte créé. Nous vous enverrons l'e-mail de vérification lors de votre connexion.",
            registerExists: "Cet e-mail est déjà enregistré. Connectez-vous ou réinitialisez votre mot de passe.",
            registerInvalid: "Vérifiez l'e-mail et le mot de passe : 10 caractères minimum, une majuscule, un chiffre et un symbole.",
            registerTooMany: "Trop de tentatives d'affilée. Réessayez dans quelques minutes.",
            registerError: "Nous n'avons pas pu créer le compte. Réessayez plus tard.",
            registerLegalRequired: "Pour créer le compte, vous devez accepter les conditions, la politique de confidentialité et les cookies.",
            loginTooMany: "Trop de tentatives échouées. Réessayez dans {minutes} min.",
            loginTooManyNoTime: "Trop de tentatives échouées. Réessayez plus tard.",
            loginBanned: "Ce compte est suspendu. Écrivez-nous à contact@deepdevstudio.com.",
            loginNotFound: "Aucun compte n'est enregistré avec cet e-mail.",
            loginNotVerifiedSent: "Votre e-mail n'est pas encore vérifié. Nous vous avons renvoyé l'e-mail : consultez votre boîte de réception (et les spams).",
            loginNotVerifiedRateLimited: "Votre e-mail n'est pas encore vérifié. Nous vous avons envoyé l'e-mail il y a peu : consultez votre boîte de réception (et les spams) ou réessayez dans quelques minutes.",
            loginNotVerified: "Votre e-mail n'est pas encore vérifié. Consultez l'e-mail que nous vous avons envoyé lors de l'inscription.",
            loginInvalid: "E-mail ou mot de passe incorrect.",
            loginInvalidLeft: "E-mail ou mot de passe incorrect. Il vous reste {n} tentative(s).",
            loginError: "Nous n'avons pas pu vous connecter. Réessayez plus tard.",
            pinLabel: "Code de signature",
            pinHint: "Mot de passe correct. Signez avec votre code à 4 chiffres pour entrer.",
            pinChecking: "Vérification du code…",
            pinWrong: "Code incorrect.",
            pinWrongLeft: "Code incorrect. Il vous reste {n} tentative(s).",
            pinLocked: "Trop de tentatives avec le code. Réessayez dans {minutes} min.",
            pinLockedNoTime: "Trop de tentatives avec le code. Réessayez plus tard.",
            pinError: "Nous n'avons pas pu vérifier le code. Réessayez plus tard.",
            logoutError: "Nous n'avons pas pu fermer la session.",
            resetEmailRequired: "Saisissez votre e-mail pour réinitialiser le mot de passe.",
            resetSent: "Si l'e-mail est enregistré, vous recevrez un lien pour réinitialiser le mot de passe.",
            resetInvalidEmail: "Le format de l'e-mail n'est pas valide.",
            resetTooMany: "Trop de tentatives. Réessayez plus tard.",
            resetError: "Nous n'avons pas pu envoyer l'e-mail. Réessayez plus tard.",
            banConfirm: "Voulez-vous vraiment suspendre cet utilisateur ?",
            unbanConfirm: "Voulez-vous vraiment réactiver cet utilisateur ?",
        },
        system: {
            errorKicker: "Un problème est survenu",
            okKicker: "C'est fait",
            notFoundKicker: "Erreur 404",
            notFoundTitle: "Cette page n'existe pas.",
            redirect: "Retour à l'accueil dans {s} s",
            home: "Retour à l'accueil",
            loading: "Chargement",
        },
        footer: {
            statement: "Créons quelque chose de mémorable.",
            tagline: "Stratégie · Design · Ingénierie",
            description: "Nous construisons des marques et les produits digitaux qui les portent jusqu'à leurs clients : sites, apps, logiciels sur mesure et automatisations.",
            follow: "Suivez-nous",
            presenceTitle: "Présence",
            countries: ["Argentine", "Espagne", "Suisse"],
            call: "Appeler",
            localTime: "Heure locale",
            email: "Écrivez-nous",
            backTop: "Retour en haut",
            madeIn: "Conçu entre Buenos Aires, Madrid et Zurich",
            available: "Disponible maintenant",
            away: "En dehors des horaires",
            yourZone: "Votre fuseau",
            coverage: "Quand nous joindre, à votre heure",
            now: "Maintenant",
            copy: "Copier",
            copied: "Copié",
            hours: "Du lundi au vendredi · 9 h – 18 h heure locale",
        },
        aria: {
            hero: "Logo DeepDev en 3D : deux maillons qui s'assemblent et flottent",
            identity: "Illustration : sur une plaque se construit un système de marque avec couleurs, typographie, logo, carte de visite et écran de smartphone",
            power: "Illustration : quatre modules s'assemblent, s'ouvrent en couches et grandissent en une tour",
            global: "Illustration : trois tours connectées, une pour l'Argentine, l'Espagne et la Suisse",
        },
    },
    it: {
        onboarding: ONBOARDING.it,
        lang: {
            title: "Scegli la tua lingua",
            detected: "Paese rilevato: {country}.",
            detectedUnknown: "Scegli la lingua in cui vuoi navigare.",
            suggested: "Consigliata",
            confirm: "Continua",
            note: "Puoi cambiarla quando vuoi dal menu.",
        },
        hero: {
            eyebrow: "Studio digitale · Argentina · Spagna · Svizzera",
            title: ["Brand che si vedono", "bene quanto", "funzionano."],
            text: "Uniamo strategia, design e ingegneria in un unico team per costruire l'identità del tuo brand e il prodotto digitale che lo porta ai tuoi clienti.",
            cta: "Parliamo del tuo progetto",
            ctaSecondary: "Come lavoriamo",
            scroll: "Scorri",
        },
        manifesto: {
            kicker: "Manifesto",
            text: "La maggior parte dei brand si somiglia perché viene costruita allo stesso modo. Noi partiamo dal capire cosa ti rende *unico* e lo trasformiamo in qualcosa di concreto: un'identità *chiara,* un'esperienza che senti *tua* e una tecnologia che ti *sostiene* mentre cresci.",
        },
        identity: {
            kicker: "Identità di brand",
            title: "Un brand è un sistema, non un logo.",
            steps: [
                { title: "Ascoltiamo", text: "Prima di progettare capiamo la tua attività, il tuo pubblico e cosa vuoi che provi quando ti vede." },
                { title: "Definiamo", text: "Colore, tipografia, tono e forma. Ogni decisione ha un motivo e una regola." },
                { title: "Sistematizziamo", text: "Trasformiamo l'identità in elementi riutilizzabili perché appaia uguale su un sito, un'app o una storia di Instagram." },
                { title: "La portiamo nel prodotto", text: "Il tuo brand prende vita dove i tuoi clienti lo usano: in ogni schermata, ogni pulsante e ogni messaggio." },
            ],
        },
        power: {
            kicker: "Perché DeepDev",
            title: "Tutta la forza di un team completo. Senza intermediari.",
            steps: [
                { title: "Un solo team", text: "Strategia, design, sviluppo e automazione lavorano insieme dal primo giorno. Nessuno scarica la responsabilità." },
                { title: "Vera ingegneria", text: "Codice nostro, sicuro e misurabile. Niente template che si rompono quando la tua attività cresce." },
                { title: "Pensato per crescere", text: "Costruiamo oggi la base di cui avrai bisogno domani, per crescere senza dover rifare tutto." },
                { title: "Partner, non fornitori", text: "Restiamo con te dopo il lancio: misuriamo, regoliamo e miglioriamo." },
            ],
        },
        global: {
            kicker: "Presenza",
            title: "Vicini a te, nella tua lingua e nel tuo fuso orario.",
            text: "Lavoriamo con brand in Argentina, Spagna e Svizzera. Conosciamo ogni mercato e ci organizziamo perché il tuo progetto avanzi ogni giorno.",
            cities: ["Buenos Aires", "Madrid", "Zurigo"],
            live: "Ora locale",
        },
        stats: {
            kicker: "In numeri",
            items: [
                { value: "3", label: "Paesi" },
                { value: "1", label: "Team dall'inizio alla fine" },
                { value: "100%", label: "Codice su misura" },
                { value: "24/7", label: "Supporto" },
            ],
        },
        cta: {
            kicker: "Iniziamo",
            title: "Hai un'idea? Facciamone un brand.",
            text: "Raccontaci cosa vuoi costruire e ti proporremo il primo passo.",
            button: "Avvia un progetto",
        },
        navbar: {
            home: "Home",
            cta: "Avvia un progetto",
            logout: "Esci",
            admin: "Amministrazione",
            themeLight: "Modalità chiara",
            themeDark: "Modalità scura",
            menu: "Menu",
            language: "Lingua",
            open: "Apri menu",
            close: "Chiudi menu",
            regions: "Argentina · Spagna · Svizzera",
            startTitle: "Hai un'idea?",
            lab: "Laboratorio",
            dashboard: "Il mio account",
            company: "Chi siamo",
            reservations: "Prenotazioni",
            shows: "Spettacoli",
            menuPage: "Menù",
            onlineOrders: "Ordini online",
        },
        lab: {
            kicker: "Lab",
            title: "Dove proviamo ciò che ancora non esiste.",
            text: "Esperimenti, demo e prototipi realizzati senza un cliente di mezzo. È la nostra officina: qui mettiamo alla prova il motore grafico, la fisica e le idee che poi arrivano nei prodotti.",
            hint: "Apri un esperimento e gioca.",
            madeWith: "Realizzato con",
            open: "Apri",
            close: "Chiudi",
            reset: "Ricomincia",
            experiments: [
                {
                    name: "Gravità",
                    text: "Una base a incastro e pezzi che cadono con fisica reale. Cambia la gravità e il rimbalzo, e guarda come si impilano.",
                    hint: "Tocca la scena per far cadere i pezzi.",
                    tech: ["Canvas 2D", "TypeScript", "Fisica proprietaria"],
                },
                {
                    name: "Anelli",
                    text: "Il nostro logo estruso in tempo reale. Ruotalo, cambiane la profondità e separa i due anelli.",
                    hint: "Trascina per ruotarlo.",
                    tech: ["Canvas 2D", "Estrusione in tempo reale", "Molle"],
                },
                {
                    name: "Scrivi e costruisci",
                    text: "Ogni lettera che scrivi è un nuovo mattone nel muro. Cancellala e sparisce.",
                    hint: "Scrivi fino a 16 lettere.",
                    tech: ["Canvas 2D", "React", "Fisica proprietaria"],
                },
                {
                    name: "Microinterazioni",
                    text: "Le animazioni dei pulsanti del sito: lettere a onda, linee che si disegnano e frecce che si ridisegnano.",
                    hint: "Passa il cursore o tocca ogni pulsante.",
                    tech: ["CSS", "Framer Motion", "SVG"],
                },
                {
                    name: "Torre",
                    text: "Un blocco va avanti e indietro sopra la torre. Lascialo cadere al momento giusto: ciò che sporge viene tagliato e cade. Se lo centri, aumenti la serie.",
                    hint: "Tocca la scena o premi spazio per lasciarlo.",
                    tech: ["Canvas 2D", "Fisica proprietaria", "TypeScript"],
                },
                {
                    name: "Onde",
                    text: "Un campo di colonne che si comporta come l'acqua. Ogni tocco è una goccia: le onde si incrociano, rimbalzano sui bordi e si calmano.",
                    hint: "Tocca una colonna qualsiasi.",
                    tech: ["Canvas 2D", "Equazione delle onde", "Fisica proprietaria"],
                },
                {
                    name: "Labirinto",
                    text: "Inclina la base e la pallina rotola con inerzia fino all'uscita blu. Ogni labirinto è nuovo e si genera all'istante.",
                    hint: "Tieni premuto verso dove vuoi inclinare, oppure usa le frecce.",
                    tech: ["Canvas 2D", "Generazione procedurale", "Collisioni"],
                },
                {
                    name: "Sequenza",
                    text: "Quattro blocchi si accendono in ordine. Ripeti la sequenza: ogni round aggiunge un passo.",
                    hint: "Tocca i blocchi o usa i tasti da 1 a 4.",
                    tech: ["Canvas 2D", "Web Audio", "React"],
                },
            ],
            controls: {
                gravity: "Gravità",
                bounce: "Rimbalzo",
                drop: "Lascia un pezzo",
                depth: "Profondità",
                split: "Separa",
                join: "Unisci",
                placeholder: "Scrivi qualcosa",
                samples: ["Avvia un progetto", "Vedi i lavori", "Scrivici", "Conosci il team"],
                height: "Altezza",
                best: "Record",
                level: "Livello",
                time: "Tempo",
                place: "Lascia il blocco",
                speed: "Velocità",
                damping: "Calma",
                rainOn: "Ferma la pioggia",
                rainOff: "Fai piovere",
                calm: "Calma l'acqua",
                newMaze: "Altro labirinto",
                start: "Inizia",
                soundOn: "Audio: sì",
                soundOff: "Audio: no",
                status: {
                    towerReady: "Lascia cadere il primo blocco.",
                    towerPlay: "",
                    towerPerfect: "Perfetto! Continua la serie.",
                    towerOver: "La torre è finita. Tocca per iniziarne un'altra.",
                    mazePlay: "",
                    mazeWin: "Uscita! Arriva un altro labirinto.",
                    simonIdle: "Tocca Inizia o un blocco qualsiasi.",
                    simonWatch: "Guarda la sequenza…",
                    simonTurn: "Tocca a te.",
                    simonFail: "Sbagliato. Tocca Inizia per riprovare.",
                },
            },
            stack: {
                kicker: "Stack",
                title: "Gli strumenti dietro ogni progetto.",
                layers: [
                    {
                        name: "Frontend",
                        tools: ["React", "TypeScript", "Vite", "Framer Motion"],
                        text: "Interfacce veloci e tipizzate, con animazioni fluide senza perdere prestazioni.",
                    },
                    {
                        name: "Backend",
                        tools: ["Node.js", "Express", "MongoDB"],
                        text: "API proprie, flessibili e facili da scalare man mano che il prodotto cresce.",
                    },
                    {
                        name: "Servizi",
                        tools: ["Firebase Auth", "Stripe", "MercadoPago", "Brevo", "Cloudinary"],
                        text: "Autenticazione, pagamenti, email e immagini con piattaforme collaudate: non reinventiamo ciò che già funziona.",
                    },
                    {
                        name: "Infrastruttura",
                        tools: ["Render", "Cloudflare"],
                        text: "Deploy automatici, DNS e protezione sull'edge perché tutto resti sempre online.",
                    },
                ],
            },
            cta: {
                title: "Vuoi questo nel tuo prodotto?",
                button: "Parliamo del tuo progetto",
            },
            aria: {
                hero: "Campo di blocchi che ondeggia",
                stack: "Torre di livelli con gli strumenti che usiamo",
                experiment: "Esperimento interattivo",
            },
        },
        about: {
            kicker: "Chi è DeepDev",
            title: "Uno studio di sviluppo di alta gamma.",
            text: "Progettiamo e sviluppiamo prodotti digitali per brand che non si accontentano del solito. Un team che progetta e programma con l'ossessione per il dettaglio, lavorando da tre paesi.",
            facts: [
                { label: "Studio", value: "Sviluppo di alta gamma" },
                { label: "Presenza", value: "Argentina · Spagna · Svizzera" },
                { label: "Modello", value: "Design e ingegneria in un unico team" },
            ],
            origin: {
                kicker: "Origine",
                title: "Siamo nati per fare le cose bene, non in fretta.",
                paragraphs: [
                    "DeepDev è nato a Buenos Aires da un'idea semplice: i brand meritano software costruito con la stessa cura con cui costruiscono la propria identità. Vedevamo progetti fatti con template, di corsa e difficili da mantenere, e abbiamo voluto fare il contrario.",
                    "Con il tempo, il lavoro ci ha portati in Europa. Oggi affianchiamo brand in Argentina, Spagna e Svizzera con lo stesso metodo: capire a fondo, progettare con intenzione e costruire per durare.",
                ],
            },
            mission: {
                kicker: "Missione",
                text: "Costruire prodotti digitali che facciano *crescere* i brand, con la cura di uno *studio* e l'ingegneria di un'azienda *tecnologica.*",
                values: [
                    { title: "Profondità", text: "Prima di progettare una schermata, capiamo l'attività. Il nome DeepDev nasce da qui." },
                    { title: "Precisione", text: "Ogni dettaglio ha un motivo: tipografia, movimento, prestazioni e codice." },
                    { title: "Impegno", text: "Non spariamo dopo la consegna: misuriamo, regoliamo e cresciamo con te." },
                ],
            },
            why: {
                kicker: "Perché noi",
                title: "Cosa ci rende diversi.",
                items: [
                    { title: "Alta gamma davvero", text: "Design di livello internazionale e codice scritto a mano, senza template né scorciatoie." },
                    { title: "Un solo team", text: "Design, sviluppo e infrastruttura sotto lo stesso tetto, con un unico interlocutore dall'inizio alla fine." },
                    { title: "Tecnologia moderna", text: "Lavoriamo con stack attuali e collaudati, pensati per crescere, e il codice è tuo." },
                    { title: "Tre fusi orari", text: "Tra Buenos Aires, Madrid e Zurigo copriamo più di dodici ore di lavoro al giorno." },
                    { title: "Partner, non fornitori", text: "Ci impegniamo nel tuo prodotto come se fosse nostro, prima e dopo il lancio." },
                ],
            },
            process: {
                kicker: "Come lavoriamo",
                title: "Andiamo a fondo, livello dopo livello.",
                steps: [
                    { title: "Scoprire", text: "Capiamo la tua attività, i tuoi utenti e i tuoi obiettivi. Definiamo perimetro, tempi e un preventivo chiuso." },
                    { title: "Progettare", text: "Creiamo l'identità e l'esperienza: prototipi navigabili che approvi prima di scrivere una riga di codice." },
                    { title: "Costruire", text: "Sviluppiamo con avanzamenti visibili in ogni fase, test continui e comunicazione diretta con il team." },
                    { title: "Lanciare e curare", text: "Pubblichiamo, misuriamo e ti affianchiamo: manutenzione, miglioramenti e l'infrastruttura per crescere." },
                ],
            },
            presence: {
                kicker: "Dove siamo",
                title: "Tre paesi, uno stesso standard.",
                text: "Operiamo da Argentina, Spagna e Svizzera. Essere su tre fusi orari ci permette di rispondere in fretta e di andare avanti mentre gli altri dormono.",
                offices: [
                    { city: "Buenos Aires", country: "Argentina", role: "Dove è nato DeepDev e il cuore del nostro team di ingegneria." },
                    { city: "Madrid", country: "Spagna", role: "La nostra base in Europa e il ponte con il mercato di lingua spagnola." },
                    { city: "Zurigo", country: "Svizzera", role: "Vicini ai brand della regione DACH e alla loro esigenza di qualità." },
                ],
            },
            cta: {
                title: "Costruiamo qualcosa che duri.",
                primary: "Parliamo del tuo progetto",
                secondary: "Scopri cosa facciamo",
            },
            aria: {
                process: "Livelli che si separano e mostrano ogni fase del lavoro",
                presence: "Tre torri collegate che rappresentano le sedi di DeepDev",
            },
        },
        products: {
            kicker: "Azienda",
            title: "Tutto ciò che possiamo costruire con te.",
            text: "Siamo uno studio di prodotti digitali. Progettiamo, sviluppiamo e seguiamo ogni progetto dall'inizio alla fine, dalla prima idea fino alla sua crescita.",
            indexLabel: "Prodotti",
            productsKicker: "Cosa facciamo",
            products: [
                {
                    name: "Siti e applicazioni web",
                    tagline: "Il tuo brand, nella sua versione migliore online.",
                    text: "Siti aziendali, e-commerce e piattaforme web su misura: veloci, accessibili e pensati per trasformare le visite in clienti.",
                    points: ["Siti aziendali e landing page", "E-commerce con pagamenti integrati", "Piattaforme e pannelli su misura"],
                },
                {
                    name: "App iOS e Android",
                    tagline: "Nella tasca dei tuoi clienti.",
                    text: "App native e multipiattaforma con la stessa qualità su entrambi i sistemi, pubblicate su App Store e Google Play e pronte a crescere.",
                    points: ["iOS e Android da un'unica base", "Notifiche, pagamenti e mappe", "Pubblicazione negli store"],
                },
                {
                    name: "Software su misura",
                    tagline: "Fatto per come lavora il tuo team.",
                    text: "Quando nessuno strumento è adatto, lo costruiamo. Sistemi interni che ordinano i processi, collegano i reparti e automatizzano le attività ripetitive.",
                    points: ["Sistemi gestionali interni", "Integrazioni tra piattaforme", "Automazione dei processi"],
                },
                {
                    name: "CRM",
                    tagline: "Ogni cliente, in un unico posto.",
                    text: "Un CRM progettato attorno al tuo processo di vendita: contatti, opportunità e follow-up, con le informazioni di cui il tuo team ha bisogno per chiudere di più.",
                    points: ["Funnel di vendita su misura", "Storico e follow-up dei clienti", "Report e metriche in tempo reale"],
                },
                {
                    name: "Manutenzione e scalabilità",
                    tagline: "Il lancio è solo l'inizio.",
                    text: "Ci prendiamo cura del tuo prodotto dopo il lancio: aggiornamenti, sicurezza, monitoraggio e l'infrastruttura perché cresca senza fermarsi.",
                    points: ["Monitoraggio e supporto continuo", "Sicurezza e aggiornamenti", "Infrastruttura che cresce con te"],
                },
            ],
            rocket: {
                kicker: "La forza di un progetto",
                title: "Ogni progetto è un decollo.",
                text: "Assembliamo ogni pezzo con precisione perché, quando arriva il momento, il tuo prodotto decolli con forza e continui a salire.",
                liftoff: "Decollo",
                altitude: "Altitudine",
                phases: [
                    { title: "Lancio", text: "Il tuo prodotto esce nel mondo, testato e pronto." },
                    { title: "Trazione", text: "Arrivano i primi utenti e misuriamo tutto." },
                    { title: "Scala", text: "L'infrastruttura cresce insieme alla tua attività." },
                ],
            },
            cta: {
                title: "Pronto per il decollo?",
                button: "Parliamo del tuo progetto",
            },
            aria: {
                products: "Blocco animato che rappresenta il prodotto attivo",
                rocket: "Razzo di blocchi che si assembla e decolla con lo scroll",
            },
        },
        contact: {
            kicker: "Contatti",
            title: "Raccontaci cosa vuoi costruire.",
            text: "Compila il brief e ti risponderemo dalla sede più vicina con i prossimi passi. Niente moduli infiniti: sette dati e via.",
            mailLabel: "Preferisci scriverci direttamente?",
            fields: {
                name: "Nome",
                lastName: "Cognome",
                email: "Email",
                country: "Paese",
                phone: "Telefono",
                budget: "Budget del progetto",
                message: "Messaggio",
            },
            placeholders: {
                name: "Il tuo nome",
                lastName: "Il tuo cognome",
                email: "nome@azienda.it",
                country: "Scegli un paese",
                phone: "312 345 6789",
                message: "Raccontaci cosa vuoi ottenere, entro quando e cosa hai oggi.",
            },
            budgetNote: "Importi in {currency}: per l'Argentina facciamo preventivi in dollari e per l'Europa in euro.",
            upTo: "Fino a {v}",
            from: "Oltre {v}",
            errors: {
                required: "Compila questo campo.",
                email: "Controlla l'email.",
                phone: "Controlla il telefono.",
                country: "Scegli un paese.",
                budget: "Scegli una fascia.",
                message: "Raccontaci qualcosa in più (minimo 20 caratteri).",
                consent: "Devi accettarli per inviare il brief.",
            },
            consent: "Ho letto e accetto l'{privacy} e i {terms}.",
            privacyLink: "informativa sulla privacy",
            termsLink: "termini e condizioni",
            progress: "Il tuo brief",
            progressOf: "{n} di {total} pezzi",
            submit: "Invia brief",
            sending: "Invio in corso…",
            successTitle: "Grazie, {name}.",
            successText: "Abbiamo ricevuto il tuo brief ed è già nelle mani del team. Ti scriveremo presto dalla sede più vicina.",
            again: "Invia un'altra richiesta",
            errorSend: "Non siamo riusciti a inviare il messaggio. Riprova o scrivici via email.",
            privacy: "Usiamo i tuoi dati solo per rispondere a questa richiesta.",
            aria: "Muro di mattoni che si costruisce man mano che compili il modulo",
        },
        session: {
            registerCreatedSent: "Account creato. Ti abbiamo inviato un'email per verificarlo: controlla la tua casella (e lo spam) prima di accedere.",
            registerCreatedRateLimited: "Account creato. Ti abbiamo già inviato un'email di verifica poco fa: controlla la tua casella (e lo spam).",
            registerCreated: "Account creato. Al primo accesso ti invieremo l'email di verifica.",
            registerExists: "Questa email è già registrata. Accedi o reimposta la password.",
            registerInvalid: "Controlla email e password: minimo 10 caratteri, una maiuscola, un numero e un simbolo.",
            registerTooMany: "Troppi tentativi di seguito. Riprova tra qualche minuto.",
            registerError: "Non siamo riusciti a creare l'account. Riprova più tardi.",
            registerLegalRequired: "Per creare l'account devi accettare i termini, la privacy e i cookie.",
            loginTooMany: "Troppi tentativi falliti. Riprova tra {minutes} min.",
            loginTooManyNoTime: "Troppi tentativi falliti. Riprova più tardi.",
            loginBanned: "Questo account è sospeso. Scrivici a contact@deepdevstudio.com.",
            loginNotFound: "Non esiste alcun account registrato con questa email.",
            loginNotVerifiedSent: "La tua email non è ancora verificata. Ti abbiamo reinviato l'email: controlla la tua casella (e lo spam).",
            loginNotVerifiedRateLimited: "La tua email non è ancora verificata. Ti abbiamo inviato l'email poco fa: controlla la tua casella (e lo spam) o riprova tra qualche minuto.",
            loginNotVerified: "La tua email non è ancora verificata. Controlla l'email che ti abbiamo inviato al momento della registrazione.",
            loginInvalid: "Email o password errati.",
            loginInvalidLeft: "Email o password errati. Ti restano {n} tentativo/i.",
            loginError: "Non siamo riusciti a farti accedere. Riprova più tardi.",
            pinLabel: "Codice di firma",
            pinHint: "Password corretta. Firma con il tuo codice di 4 cifre per entrare.",
            pinChecking: "Verifica del codice…",
            pinWrong: "Codice errato.",
            pinWrongLeft: "Codice errato. Ti restano {n} tentativo/i.",
            pinLocked: "Troppi tentativi con il codice. Riprova tra {minutes} min.",
            pinLockedNoTime: "Troppi tentativi con il codice. Riprova più tardi.",
            pinError: "Non siamo riusciti a verificare il codice. Riprova più tardi.",
            logoutError: "Non siamo riusciti a chiudere la sessione.",
            resetEmailRequired: "Scrivi la tua email per reimpostare la password.",
            resetSent: "Se l'email è registrata, riceverai un link per reimpostare la password.",
            resetInvalidEmail: "Il formato dell'email non è valido.",
            resetTooMany: "Troppi tentativi. Riprova più tardi.",
            resetError: "Non siamo riusciti a inviare l'email. Riprova più tardi.",
            banConfirm: "Vuoi davvero sospendere questo utente?",
            unbanConfirm: "Vuoi davvero riattivare questo utente?",
        },
        system: {
            errorKicker: "Qualcosa è andato storto",
            okKicker: "Fatto",
            notFoundKicker: "Errore 404",
            notFoundTitle: "Questa pagina non esiste.",
            redirect: "Ti riportiamo alla home tra {s} s",
            home: "Torna alla home",
            loading: "Caricamento",
        },
        footer: {
            statement: "Facciamo qualcosa che resti.",
            tagline: "Strategia · Design · Ingegneria",
            description: "Costruiamo brand e i prodotti digitali che li portano ai loro clienti: siti, app, software su misura e automazioni.",
            follow: "Seguici",
            presenceTitle: "Presenza",
            countries: ["Argentina", "Spagna", "Svizzera"],
            call: "Chiama",
            localTime: "Ora locale",
            email: "Scrivici",
            backTop: "Torna su",
            madeIn: "Fatto tra Buenos Aires, Madrid e Zurigo",
            available: "Disponibili ora",
            away: "Fuori orario",
            yourZone: "Il tuo fuso",
            coverage: "Quando trovarci, nella tua ora",
            now: "Ora",
            copy: "Copia",
            copied: "Copiato",
            hours: "Dal lunedì al venerdì · 9–18 ora locale",
        },
        aria: {
            hero: "Logo di DeepDev in 3D: due anelli che si assemblano e fluttuano",
            identity: "Illustrazione: su una base si assembla un sistema di brand con colori, tipografia, logo, biglietto da visita e schermo di smartphone",
            power: "Illustrazione: quattro moduli si uniscono, si aprono a strati e crescono in una torre",
            global: "Illustrazione: tre torri collegate, una per Argentina, Spagna e Svizzera",
        },
    },
};

export const LanguageProvider = ({ children }: ProviderProps) => {
    const [ language, setLanguage ] = useState<string>(() => {
        try {
            const stored = localStorage.getItem("userLanguage");
            if (stored) return stored;
        } catch {
            /* sin acceso a localStorage: seguimos con la detección */
        }
        return detectLocale().locale;
    });

    useEffect(() => {
        localStorage.setItem('userLanguage', language);
    }, [language]);

    const handleLanguage = (e: string) => {
        setLanguage(e)
        localStorage.setItem("userLanguage", language)
    }
    const texts: TextsConfig = {
    en: {
        home: {
            reinventing: `DeepDev Reinventing Digital
             Experiences.`,
            boost: `We boost your design with the best tools`,
            real: `Real-Time 3D interaction`,
            ai: `AI-Enhanced 
            User experiences`,
            automate: `Automate your work, click and you're done.`,
        },
        products: {
            webTitle: `We Build Web Applications.`,
            webText: `Modern web solutions tailored to your goals from high-impact landing pages and corporate websites to eCommerce platforms and fully custom web systems.

             A web presence is often the first point of contact between your brand and your users. A well-built website not only communicates who you are, but also converts visitors into clients, centralizes your services, and allows your business to grow with flexibility and control. 

             Whether you need to showcase your brand, sell products online or manage information and users through a custom platform, web applications provide a scalable and accessible solution available from any device.`,
            appTitle: `iOS & Android Mobile Apps.`,
            appText: `We design and build mobile applications for iOS and Android from focused business apps and MVPs to fully featured products ready for real users. 
            
            Mobile apps allow your brand to be present where users spend most of their time. A well-crafted app delivers speed, performance and a seamless user experience, creating a direct and constant connection between your product and your audience. 
            
            Whether you need to launch a new idea, extend your digital product to mobile or provide users with a dedicated experience, mobile applications offer a powerful, scalable and native-feeling solution across devices.`,
            customTitle: `Custom Software Solutions.`,
            customText: `We design and develop fully customized software solutions tailored to your business needs. From management and control systems to internal platforms and process automation, we transform ideas into scalable digital tools that empower your company. 
            
            Every business has unique workflows, challenges, and goals. That’s why off-the-shelf solutions often fall short. Custom software allows you to centralize information, automate processes, improve decision-making, and gain full control over your operations. 
            
            Whether you need a management system, a control panel, a custom dashboard, or a platform built around your specific idea, we create flexible and scalable solutions designed to grow with your business.`,
            AiTitle: `Artificial Intelligence Integration.`,
            AiText: `We design and integrate AI-powered solutions tailored to real business needs. From custom chatbots and virtual assistants to intelligent decision flows, we help companies enhance their digital products with practical and reliable artificial intelligence. 
            
            Our approach focuses on building AI that is controlled, secure, and seamlessly integrated into existing systems, data sources, and workflows. 
            
            Instead of generic solutions, we create custom integrations that improve user experience, reduce operational workload, and enable smarter automation at scale.`,
            automationTitle: `Automation & Workflows.`,
            automationText: `We design and implement automated workflows that connect systems, streamline operations, and eliminate repetitive manual tasks. By integrating your website, applications, and internal tools, we help businesses improve efficiency and maintain full control over their processes. 
            
            Our automation solutions connect different platforms—such as CRMs, emails, APIs, and internal systems—allowing data to flow seamlessly and actions to be triggered automatically. This results in faster response times, fewer errors, and more consistent operations across the organization. 
            
            Whether you need to automate lead management, internal notifications, data synchronization, or complex multi-step processes, we build flexible and scalable workflows tailored to your business needs.`,
        },
        company: {
            dna: `Our DNA`,
            dnaTitle: `Commitment 
            to Excellence`,
            dnaText: `At DeepDev, we don't just write code; we build the foundation for your next success. Our journey is defined by technical precision and the confidence of delivering world-class products.`,
            projects: `Projects Delivered`,
            uptime: `Guaranteed Uptime`,
            support: `24/7 Support`,
            title2022: `The Origin`,
            text2022: `Founded in Argentina with the vision of transforming complex ideas into high-performance digital products.`,
            title2024: `European Expansion & AI Focus`,
            text2024: `Established our base in Spain and integrated AI models into our developments, raising the standard for automation.`,
            title2026: `Today: DeepDev Global`,
            text2026: `Consolidated as an international boutique studio, specializing in custom software and scalable digital ecosystems.`,
            global: `GLOBAL PRESENCE`,
            globalTitle: `Talent Without Borders`,
            globalText: `We operate strategically from Spain and Argentina, combining European innovation with the ingenuity and resilience of Latin American talent. This duality allows us to offer exceptional time-zone coverage and a global market perspective.`,
            flagSpain: `Spain 🇪🇸`,
            flagArgentina: `Argentina 🇦🇷`,
            talk: `Ready to start your transformation?`,
            talkButton: `Let's talk about your project`
        },
        raffles: {
            premiere: `2026 Raffle`,
            premiereTitle: `We take your idea to the Next Level`,
            premiereText: `To celebrate the launch of DeepDev, we're giving away a complete Full Stack development project. We want your project to have the digital presence it deserves, with cutting-edge technology and high-impact design.`,
            performance: `Pro Performance`,
            performanceText: `Optimized and ultra-fast websites.`,
            design: `Exclusive Design`,
            designText: `User interface and user experience designed for your brand.`,
            raffleTitle: `FullStack_Raffle`,
            raffleText: `Enter for a chance to win a complete professional website built by DeepDev.`,
            days: `DAYS`,
            hours: `HOURS`,
            minutes: `MIN`,
            seconds: `SEC`,
            name: `Your Full Name`,
            email: `Your Email`,
            project: `What website would you like to develop?`,
            conditions: {
                before: `I agree to the `,
                link: `terms and conditions`,
                after: ` of the raffle.`
            },
            error: `You must accept the terms and conditions to continue.`,
            processing: `Generating ticket...`,
            verify: `Verifying email...`,
            analyzing: `Analyzing request...`,
            status: `Status: Processing...`,
            registered: `Ticket Registered!`,
            thanks: {
                before: `Thank you. `,
                after: `Your entry has been saved. Good luck!`
            },
            premio: `Prize at Stake: Professional Web Development`,
            buttonBack: `Back`,
            button: `GENERATE RAFFLE TICKET`
        },
        contact: {
            name: `Name:`,
            lastName: `Last Name:`,
            companyName: `Company Name:`,
            role: `Role in the company:`,
            email: `Email:`,
            phone: `Phone / WhatsApp:`,
            project: `Project Type:`,
            projectOption: `Select an option`,
            projectNew: `New Project`,
            projectRedisign: `Redesign existing website`,
            current: `Current Web/App:`,
            type: [`Web/App Type:`, `Select an option`, `Landing Page`, `Corporate / Institutional Website`, `E-commerce`, `Portfolio`, `Services Website`, `Web Application / Platform`, `Custom System`, `Not sure yet`],
            projectGoal: [`Project Goal:`, `Select a goal`, `Receive inquiries / Leads`, `Sell products or services`, `Show and strengthen my brand`, `Automate processes`, `Other`],
            range: [`Budget Range:`, `Select a range`, `Less than U$S 500`, `U$S 500 - U$S 1000`, `U$S 1000 - U$S 3000`, `More than U$S 3000`, `Not sure yet`],
            available: [`Time Availability:`, `Select a deadline`, `As soon as possible`, `1-2 months`, `+3 months`, `Flexible`],
            descriptionPlace: [`Project Description:`, `Tell us more about your project or idea`],
            button: `Send`,
        },
        nav: {
            promo: `Check out our sweepstakes section to participate in prize draws and get great discounts on our products.`,
            products: `Products`,
            sales: `Sales`,
            company: `Company`,
            raffles: `Raffles`,
            contact: `Contact`,
            login: `Login`
        },
        login: {
            title: `Welcome Back`,
            text: `Access your DeepDev account`,
            email: `Email`,
            password: `Password`,
            button: `Sign In`,
            register: {
                before: `New to DeepDev? `,
                after: `Create an account`
            },
            forgot: `Forgot your password?`
        },
        register: {
            title: "New User",
            email: "Email",
            password: "Password",
            verifyPassword: "Verify Password:",
            passMismatch: "Passwords do not match!",
            passError: "Password encoding error.",
            btnRegister: "Register",
            footerText: "Already a DeepDev user?",
            footerLink: "Log In",
            reqMinChars: "Minimum 10 characters",
            reqUpper: "One uppercase letter",
            reqNumber: "One number",
            reqSpecial: "Special character (@$!%*?&)",
            errorRegister: "Error registering user."
        },
        footer: {
            deepdev: [`Reinventing Digital Experiences`, `Engineering immersive interfaces where design, motion and intelligence converge.`],
            navigationTitle: `NAVIGATION`,
            expertiseTitle: `EXPERTISE`,
            connectTitle: `CONNECT`,
            navigation: [`Home`, `Products`, `Sales`, `Company`, `Raffles`, `Contact`],
            expertise: [`Frontend Engineering`, `3D Web Experiences`, `AI Integrations`, `Backend Systems`],
            connect: [`Global Remote`, `Phone`],
            rights: `All rights reserved.`,
            privacy: `Privacy Policy`,
            terms: `Terms`
        },
        language: `Lan`,
        raffleTerm:{
            terms_title: "Terms and Conditions",
            terms_subtitle: "By participating in the DeepDev giveaway, you fully accept the terms and conditions detailed below.",
            term1_title: "Participation Requirements",
            term1_text: "To participate, it is mandatory to be over 18 years old. Since a Landing Page or eCommerce can have lucrative and/or economic purposes, the participant must have legal capacity to manage these types of digital assets.",
            term2_title: "The Prize and Scope",
            term2_text: "The prize consists exclusively of the development and delivery of a Landing Page or eCommerce based on our sales section models. DeepDev is responsible only for creating the site. Management costs, hosting, database maintenance, and domain acquisition are solely and exclusively the winner's financial responsibility.",
            term3_title: "Disclaimer",
            term3_text: "DeepDev provides the technical tool but disclaims all responsibility for the purpose, content, or future use of the website. We are not responsible for malicious use, illegal activities, or any economic management derived from the site once delivered.",
            term4_title: "Veracity and Claim",
            term4_text: "Any non-veracious data in the form voids the winner. After notification, the winner has 72 hours to claim the prize; otherwise, a new selection will be made.",
            term5_title: "Data Consent",
            term5_text: "Data will be used only for giveaway and DeepDev advertising purposes. By participating, you consent to the processing of such information and to receive communications from the company.",
            terms_footer: "DeepDev reserves the right of interpretation of these rules."
        },
        error404: {
            title: "404 - Page not found.",
            errorMessage: "You will be automatically redirected to the home page."
        },
        cookies: {
            title: "Cookie Policy",
            intro: "At DeepDev we use cookies to improve your browsing experience and offer you a personalized service. By continuing to browse our site, we understand that you accept their use.",
            questionWhat: "What are cookies?",
            answerWhat: "Cookies are small text files that are stored on your device when you visit a website. They serve to remember your preferences and help you have a smoother experience.",
            questionTypes: "What types of cookies do we use?",
            typeEssential: "Essential cookies: Necessary for the site to function.",
            typePerformance: "Performance cookies: They analyze the use of the site.",
            typeFunctionality: "Functionality cookies: They remember your preferences.",
            typeThirdParty: "Third-party cookies: External services such as social networks.",
            questionManage: "How can I manage cookies?",
            answerManage: "You can configure your browser to accept or reject cookies. Please note that disabling certain cookies may affect the functionality of the site."
        },
        sessionErrors: {
            loginBanned: "User banned. Contact DeepDev.",
            loginTooManyAttempts: "Your account was blocked due to too many failed attempts.",
            loginInvalidCredentials: "Invalid credentials.",
            loginAttemptsLeft: "Invalid credentials. You have {{attempts}} attempt(s) left.",
            loginGeneralError: "Error logging in. Try again later.",
            resetEmailRequired: "Please enter your email to reset your password.",
            resetEmailSent: "Email sent! Check your inbox.",
            resetUserNotFound: "No account linked to this email exists.",
            resetInvalidEmail: "The email format is invalid.",
            resetTooManyRequests: "Too many attempts. Try again later.",
            logoutError: "Error logging out."
        },
    },
    es: {
        home: {
            reinventing: `DeepDev Reinventando
             Experiencias Digitales`,
            boost: `Potenciamos tu diseño con las mejores herramientas.`,
            real: `Interacción 3D en tiempo real`,
            ai: `Experiencias
             mejoradas con IA`,
            automate: `Automatiza tu trabajo, un clic y listo.`,
        },
        products: {
            webTitle: `Hacemos Aplicaciones Web.`,
            webText: `Soluciones web modernas adaptadas a tus objetivos, desde landing pages de alto impacto y sitios corporativos hasta plataformas de eCommerce y sistemas web totalmente personalizados. La presencia web es a menudo el primer punto de contacto entre tu marca y tus usuarios.
            
            Un sitio bien construido no solo comunica quién eres, sino que también convierte visitantes en clientes, centraliza tus servicios y permite que tu negocio crezca con flexibilidad y control. Ya sea que necesites mostrar tu marca, vender productos en línea o gestionar información y usuarios a través de una plataforma a medida, las aplicaciones web proporcionan una solución escalable y accesible desde cualquier dispositivo.`,
            
            appTitle: `Apps para iOS y Android.`,
            appText: `Diseñamos y construimos aplicaciones móviles para iOS y Android, desde apps de negocios enfocadas y MVPs hasta productos completos listos para usuarios reales.
            
            Las aplicaciones móviles permiten que tu marca esté presente donde los usuarios pasan la mayor parte de su tiempo. Una app bien lograda ofrece velocidad, rendimiento y una experiencia de usuario fluida, creando una conexión directa y constante entre tu producto y tu audiencia.
            
            Ya sea que necesites lanzar una nueva idea, extender tu producto digital al móvil o brindar a los usuarios una experiencia dedicada, las aplicaciones móviles ofrecen una solución potente, escalable y con una sensación nativa en todos los dispositivos.`,
            customTitle: `Software Customizado.`,
            customText: `Diseñamos y desarrollamos soluciones de software completamente personalizadas y adaptadas a las necesidades de tu negocio. Desde sistemas de gestión y control hasta plataformas internas y automatización de procesos, transformamos ideas en herramientas digitales escalables que potencian a tu empresa. 
            
            Cada negocio tiene flujos de trabajo, desafíos y objetivos únicos. Es por eso que las soluciones genéricas a menudo se quedan cortas. El software a medida te permite centralizar la información, automatizar procesos, mejorar la toma de decisiones y obtener un control total sobre tus operaciones. 
            
            Ya sea que necesites un sistema de gestión, un panel de control o un dashboard personalizado, creamos soluciones flexibles diseñadas para crecer con tu negocio.`,
            
            AiTitle: `Inteligencia Artificial Integrada.`,
            AiText: `Diseñamos e integramos soluciones impulsadas por IA adaptadas a necesidades comerciales reales. Desde chatbots personalizados y asistentes virtuales hasta flujos de decisión inteligentes, ayudamos a las empresas a mejorar sus productos digitales con inteligencia artificial práctica y confiable. 
            
            Nuestro enfoque se centra en construir una IA controlada, segura e integrada sin problemas en los sistemas, fuentes de datos y flujos de trabajo existentes. 
            
            En lugar de soluciones genéricas, creamos integraciones personalizadas que mejoran la experiencia del usuario, reducen la carga de trabajo operativa y permiten una automatización más inteligente a escala.`,

            automationTitle: `Automatización de Flujos.`,
            automationText: `Diseñamos e implementamos flujos de trabajo automatizados que conectan sistemas, agilizan las operaciones y eliminan tareas manuales repetitivas.
            
            Al integrar tu sitio web, aplicaciones y herramientas internas, ayudamos a las empresas a mejorar la eficiencia y mantener el control total sobre sus procesos. 
            
            Nuestras soluciones de automatización conectan diferentes plataformas —como CRMs, correos electrónicos, APIs y sistemas internos— permitiendo que los datos fluyan sin problemas y las acciones se activen automáticamente. 
            
            Esto resulta en tiempos de respuesta más rápidos, menos errores y operaciones más consistentes en toda la organización.`,
        },
        company: {
            dna: `Nuestro ADN`,
            dnaTitle: `Compromiso 
            con la Excelencia`,
            dnaText: `En DeepDev, no solo escribimos código, construimos los cimientos de tu próximo éxito. Nuestro camino se define por la precisión técnica y la confianza de entregar productos de clase mundial.`,
            projects: `Proyectos Entregados`,
            uptime: `Disponibilidad Garantizada`,
            support: `Soporte 24/7`,
            title2022: `El Origen`,
            text2022: `Fundada en Argentina con la visión de transformar ideas complejas en productos digitales de alto rendimiento.`,
            title2024: `Expansión Europea y Enfoque en IA`,
            text2024: `Establecimos nuestra base en España e integramos modelos de IA en nuestros desarrollos, elevando el estándar de automatización.`,
            title2026: `Hoy: DeepDev Global`,
            text2026: `Consolidado como un estudio boutique internacional, especializado en software a medida y ecosistemas digitales escalables.`,
            global: `PRESENCIA GLOBAL`,
            globalTitle: `Talento sin Fronteras`,
            globalText: `Operamos estratégicamente desde España y Argentina, combinando la innovación europea con el ingenio y la resiliencia del talento latinoamericano. Esta dualidad nos permite ofrecer una cobertura excepcional de zona horaria y una perspectiva de mercado global.`,
            flagSpain: `España 🇪🇸`,
            flagArgentina: `Argentina 🇦🇷`,
            talk: `¿Listo para empezar tu transformación?`,
            talkButton: `Hablemos de tu proyecto`
        },
        raffles: {
            premiere: `Sorteo 2026`,
            premiereTitle: `Llevamos tu idea al Siguiente Nivel`,
            premiereText: `Para celebrar el lanzamiento de DeepDev, estamos sorteando un proyecto completo de desarrollo Full Stack. Queremos que tu proyecto tenga la presencia digital que merece, con tecnología de vanguardia y diseño de alto impacto.`,
            performance: `Rendimiento Pro`,
            performanceText: `Sitios web optimizados y ultrarrápidos.`,
            design: `Diseño Exclusivo`,
            designText: `Interfaz y experiencia de usuario diseñada para tu marca.`,
            raffleTitle: `Sorteo_FullStack`,
            raffleText: `Participa por la oportunidad de ganar un sitio web profesional completo construido por DeepDev.`,
            days: `DÍAS`,
            hours: `HORAS`,
            minutes: `MIN`,
            seconds: `SEG`,
            name: `Nombre Completo`,
            email: `Correo Electrónico`,
            project: `¿Qué sitio web te gustaría desarrollar?`,
            conditions: {
                before: `Acepto los `,
                link: `términos y condiciones`,
                after: ` del sorteo.`
            },
            error: `Debes aceptar los términos y condiciones para continuar.`,
            processing: `Generando ticket...`,
            verify: `Verificando email`,
            analyzing: `Analizando solicitud...`,
            status: `Estado: Procesando...`,
            registered: `¡Ticket Registrado!`,
            thanks: {
                before: `Gracias`,
                after: `Tu entrada ha sido guardada. 
                ¡Buena suerte!`
            },
            premio: `Premio en Juego: Desarrollo Web Profesional`,
            buttonBack: `Regresar`,
            button: `GENERAR TICKET DE SORTEO`
        },
        contact: {
            name: `Nombre:`,
            lastName: `Apellido:`,
            companyName: `Nombre de la Empresa:`,
            role: `Cargo en la empresa:`,
            email: `Email:`,
            phone: `Teléfono / WhatsApp:`,
            project: `Tipo de trabajo:`,
            projectOption: `Selecciona una opción`,
            projectNew: `Nuevo Proyecto`,
            projectRedisign: `Rediseño de sitio existente`,
            current: `Web/App actual:`,
            type: [`Tipo de Web/App:`, `Selecciona una opción`, `Landing Page`, `Sitio Web Corporativo / Institucional`, `E-commerce`, `Portfolio`, `Sitio de Servicios`, `Aplicación Web / Plataforma`, `Sistema Customizado`, `No estoy seguro todavía`],
            projectGoal: [ `Objetivo del Proyecto:`, `Selecciona un objetivo`, `Recibir consultas / Leads`, `Vender productos o servicios`, `Mostrar y fortalecer mi marca`, `Automatizar procesos`, `Otro`],
            range: [ `Rango de Presupuesto:`, `Selecciona un rango`,  `Menos de U$S 500`, `U$S 500 - U$S 1000`, `U$S 1000 - U$S 3000`, `Más de U$S 3000`, `No estoy seguro todavía`],
            available: [ `Tiempo Disponible:`, `Selecciona un plazo de entrega`, `Lo antes posible`, `1-2 meses`, `+3 meses`, `Flexible`],
            descriptionPlace: [ `Descripción del Proyecto:`, `Cuéntanos más sobre tu proyecto o idea` ],
            button: `Enviar`,
        },
        nav: {
            promo: `Visita nuestra sección de sorteos para participar por premios y obtener grandes descuentos en nuestros productos.`,
            products: `Productos`,
            sales: `Ventas`,
            company: `Compañía`,
            raffles: `Sorteos`,
            contact: `Contacto`,
            login: `Iniciar Sesión`
        },
        login: {
            title: `Bienvenido de nuevo`,
            text: `Accede a tu cuenta DeepDev`,
            email: `Email:`,
            password: `Contraseña:`,
            button: `Ingresar`,
            register: {
                before: `¿Eres nuevo en DeepDev?
                `,
                after: `Crea una cuenta`
            },
            forgot: "¿Olvidaste tu contraseña?"
        },
        register:{
            title: "Nuevo Usuario",
            email: "Email",
            password: "Contraseña",
            verifyPassword: "Verificar Contraseña:",
            passMismatch: "¡Las contraseñas no coinciden!",
            passError: "Error en la codificación de la contraseña.",
            btnRegister: "Registrarse",
            footerText: "Ya eres usuario DeepDev?",
            footerLink: "Iniciar Sesión",
            reqMinChars: "Mínimo 10 caracteres",
            reqUpper: "Una mayúscula",
            reqNumber: "Un número",
            reqSpecial: "Carácter especial (@$!%*?&)",
            errorRegister: "Error al registrar usuario."
        },
        footer: {
            deepdev: [`Reinventando Experiencias Digitales`, `Ingeniería de interfaces inmersivas donde convergen el diseño, el movimiento y la inteligencia.`],
            navigationTitle: `NAVEGACIÓN`,
            expertiseTitle: `EXPERTIZ`,
            connectTitle: `CONTACTO`,
            navigation: [`Inicio`, `Productos`, `Compañía`, `Sorteos`, `Contacto`],
            expertise: [`Ingeniería Frontend`, `Experiencias Web 3D`, `Integraciones de IA`, `Sistemas Backend`],
            connect: [`Remoto Global`, `Teléfono`],
            rights: `Todos los derechos reservados.`,
            privacy: `Política de Privacidad`,
            terms: `Términos y Condiciones`
        },
        language: `Len`,
        raffleTerm:{
            "terms_title": "Términos y Condiciones",
            "terms_subtitle": "Al participar en el sorteo de DeepDev, aceptás de manera íntegra las bases y condiciones detalladas a continuación.",
            "term1_title": "Requisitos de Participación",
            "term1_text": "Para participar, es obligatorio ser mayor de 18 años. Dado que una Landing Page o eCommerce puede tener fines lucrativos y/o económicos, el participante debe contar con capacidad legal para administrar este tipo de activos digitales.",
            "term2_title": "El Premio y Alcance",
            "term2_text": "El premio consiste exclusivamente en el desarrollo y entrega de una Landing Page o eCommerce basado en los modelos de nuestra sección de ventas. DeepDev se encarga únicamente de la creación del sitio. Los gastos de gestión, publicación en servidores (hosting), mantenimiento de bases de datos y adquisición de dominio web son pura y exclusivamente responsabilidad económica del ganador.",
            "term3_title": "Deslinde de Responsabilidad",
            "term3_text": "DeepDev entrega la herramienta técnica, pero se desliga completamente de la finalidad, contenido o uso que el ganador le dé al sitio web en el futuro. No somos responsables por usos malintencionados, actividades ilícitas o cualquier gestión económica derivada del sitio una vez entregado.",
            "term4_title": "Veracidad y Reclamo",
            "term4_text": "Cualquier dato no verídico en el formulario anula al ganador. Tras la notificación, el ganador dispone de 72 horas para reclamar su premio; de lo contrario, se procederá a una nueva selección.",
            "term5_title": "Consentimiento de Datos",
            "term5_text": "Los datos se usarán solo para fines del sorteo y publicidad de DeepDev. Al participar, das tu consentimiento para el tratamiento de dicha información y para recibir comunicaciones de la empresa.",
            "terms_footer": "DeepDev se reserva el derecho de interpretación de las presentes bases."
        },
        error404: {
            title: "404 - Página no encontrada.",
            errorMessage: "Serás redirigido automáticamente al inicio."
        },
        cookies: {
            title: "Política de Cookies",
            intro: "En DeepDev utilizamos cookies para mejorar tu experiencia de navegación y ofrecerte un servicio personalizado. Al continuar navegando en nuestro sitio, entendemos que aceptás su uso.",
            questionWhat: "¿Qué son las cookies?",
            answerWhat: "Las cookies son pequeños archivos de texto que se almacenan en tu dispositivo cuando visitás un sitio web. Sirven para recordar tus preferencias y ayudarte a tener una experiencia más fluida.",
            questionTypes: "¿Qué tipos de cookies usamos?",
            typeEssential: "Cookies esenciales: Necesarias para que el sitio funcione.",
            typePerformance: "Cookies de rendimiento: Analizan el uso del sitio.",
            typeFunctionality: "Cookies de funcionalidad: Recuerdan tus preferencias.",
            typeThirdParty: "Cookies de terceros: Servicios externos como redes sociales.",
            questionManage: "¿Cómo puedo gestionar las cookies?",
            answerManage: "Podés configurar tu navegador para aceptar o rechazar cookies. Tené en cuenta que desactivar ciertas cookies puede afectar la funcionalidad del sitio."
        },
        sessionErrors: {
            loginBanned: "Usuario baneado. Contactate con DeepDev.",
            loginTooManyAttempts: "Tu cuenta fue bloqueada por demasiados intentos fallidos.",
            loginInvalidCredentials: "Credenciales inválidas.",
            loginAttemptsLeft: "Credenciales inválidas. Te quedan {{attempts}} intento(s).",
            loginGeneralError: "Error al iniciar sesión. Intentá más tarde.",
            resetEmailRequired: "Por favor, ingresa tu email para restablecer la contraseña.",
            resetEmailSent: "¡Email enviado! Revisa tu bandeja de entrada.",
            resetUserNotFound: "No existe cuenta vinculada a este correo.",
            resetInvalidEmail: "El formato del correo no es válido.",
            resetTooManyRequests:  "Demasiados intentos. Intenta más tarde.",
            logoutError: "Error al cerrar sesión.",
        }
    },
    it: {
        home: {
            reinventing: `DeepDev: Reinventando le 
            Esperienze Digitali.`,
            boost: `Potenziamo il tuo design con i migliori strumenti.`,
            real: `Interazione 3D in tempo reale.`,
            ai: `Esperienze utente 
            potenziate dall'IA.`,
            automate: `Automatizza il tuo lavoro, un clic e il gioco è fatto.`,
        },
        products: {
            webTitle: `Sviluppiamo Applicazioni Web`,
            webText: `Offriamo soluzioni web moderne progettate per i tuoi obiettivi. Dalle landing page ai sistemi eCommerce e piattaforme personalizzate, trasformiamo ogni tua idea in uno strumento digitale potente, funzionale e pronto a scalare.

            La presenza online è il primo contatto tra brand e utenti. Un sito web ben costruito comunica la tua identità e lavora per convertire i visitatori in clienti, centralizzando i servizi e permettendo al tuo business di crescere con controllo.

            Sviluppiamo infrastrutture sicure e veloci utilizzando le tecnologie più avanzate. Garantiamo un'esperienza utente impeccabile su ogni dispositivo, ottimizzando i processi digitali per mantenere il tuo business sempre un passo avanti rispetto alla concorrenza.`,

            appTitle: `App Mobile iOS e Android.`,
            appText: `Progettiamo applicazioni mobili per iOS e Android adattate alle tue esigenze. Dai prodotti MVP per validare la tua idea fino ad app aziendali complesse, creiamo strumenti digitali pronti a offrire prestazioni eccellenti e scalabili per utenti reali in tutto il mondo.

            Le app permettono al tuo brand di essere presente dove gli utenti trascorrono la maggior parte del tempo. Un software ben progettato rafforza la fedeltà del cliente, offrendo accesso immediato ai tuoi servizi e migliorando l'autorità del tuo business nel mercato digitale.

            Creiamo interfacce intuitive che garantiscono un'interazione fluida e naturale. Utilizziamo tecnologie moderne per assicurare che la tua applicazione sia veloce e sicura, trasformando ogni tocco sullo schermo in un'opportunità strategica di crescita per la tua azienda.`,

            customTitle: `Soluzioni Software su Misura.`,
            customText: `Sviluppiamo soluzioni software personalizzate in base alle esigenze specifiche della tua azienda. Dai sistemi gestionali all'automazione dei processi, trasformiamo le tue idee in strumenti digitali scalabili che potenziano l'efficienza operativa e la crescita della tua impresa.

            Ogni business ha obiettivi unici per i quali i software standard non bastano. Una soluzione su misura offre la flessibilità necessaria per adattarsi ai tuoi processi interni, eliminando i limiti dei sistemi generici e fornendo un vantaggio competitivo reale nel tuo settore.

            Creiamo architetture solide e sicure progettate per integrarsi con le tue tecnologie attuali. Ci assicuriamo che ogni software sia intuitivo e pronto a evolversi, trasformando la complessità tecnica in strumenti semplici che ottimizzano le prestazioni e il ritorno sull'investimento.`,

            AiTitle: `Integrazione di Intelligenza 
            Artificiale.`,
            AiText: `Progettiamo soluzioni di intelligenza artificiale adattate alle reali esigenze della tua azienda. Dai chatbot agli assistenti virtuali e sistemi decisionali, aiutiamo le imprese a potenziare i prodotti digitali con un'IA pratica, affidabile e orientata ai risultati.

            L'integrazione dell'IA ottimizza tempo e risorse automatizzando compiti complessi e analizzando dati in tempo reale. Implementiamo algoritmi avanzati per offrire precisione operativa, permettendo al tuo team di concentrarsi su attività ad alto valore strategico.

            Creiamo strumenti sicuri e scalabili che si evolvono con il tuo business trasformando i dati in intuizioni chiare. Il nostro approccio garantisce un'IA facile da usare che migliora l'esperienza utente e porta l'efficienza della tua impresa a un livello superiore.`,
            
            automationTitle: `Automazione dei flussi`,
            automationText: `Progettiamo e implementiamo flussi di lavoro automatizzati che connettono i tuoi sistemi, ottimizzano le operazioni ed eliminano le attività manuali ripetitive. Trasformiamo i processi frammentati in ecosistemi fluidi, riducendo gli errori e i costi operativi della tua azienda.

Integrando il tuo sito web e i tuoi strumenti interni, aiutiamo le imprese a migliorare l'efficienza e a mantenere il pieno controllo sui processi. Creiamo soluzioni che liberano tempo prezioso, permettendo al tuo team di concentrarsi sulle attività che generano vero valore.

Il nostro approccio assicura che ogni informazione arrivi nel posto giusto al momento giusto. Automatizzare significa costruire una struttura digitale agile e reattiva, capace di adattarsi alle sfide del mercato e di massimizzare la produttività complessiva del tuo business.`,
        },
        company: {
            dna: `Il Nostro DNA`,
            dnaTitle: `Impegno per l'Eccellenza`,
            dnaText: `In DeepDev non scriviamo solo codice; costruiamo le fondamenta per il tuo prossimo successo. Il nostro percorso è definito dalla precisione tecnica e dalla fiducia nel consegnare prodotti di classe mondiale.`,
            projects: `Progetti Consegnati`,
            uptime: `Uptime Garantito`,
            support: `Supporto 24/7`,
            title2022: `L'Origine`,
            text2022: `Fondata in Argentina con la visione di trasformare idee complesse in prodotti digitali ad alte prestazioni.`,
            title2024: `Espansione Europea e Focus sull'IA`,
            text2024: `Sede stabilita in Spagna e integrazione di modelli di IA nei nostri sviluppi, elevando lo standard dell'automazione.`,
            title2026: `Oggi: DeepDev Global`,
            text2026: `Consolidato come studio boutique internazionale, specializzato in software personalizzato ed ecosistemi digitali scalabili.`,
            global: `PRESENZA GLOBALE`,
            globalTitle: `Talento Senza Confini`,
            globalText: `Operiamo strategicamente da Spagna e Argentina, unendo l'innovazione europea con l'ingegno e la resilienza del talento latinoamericano.`,
            flagSpain: `Spagna 🇪🇸`,
            flagArgentina: `Argentina 🇦🇷`,
            talk: `Pronto a iniziare la tua trasformazione?`,
            talkButton: `Parliamo del tuo progetto`
        },
        raffles: {
            premiere: `Sorteggio 2026`,
            premiereTitle: `Portiamo la tua idea al Livello Successivo`,
            premiereText: `Per celebrare il lancio di DeepDev, mettiamo in palio un progetto completo di sviluppo Full Stack. Vogliamo che il tuo progetto abbia la presenza digitale che merita, con tecnologia all'avanguardia e design ad alto impatto.`,
            performance: `Prestazioni Pro`,
            performanceText: `Siti web ottimizzati e ultra-veloci.`,
            design: `Design Esclusivo`,
            designText: `Interfaccia e esperienza utente progettate per il tuo brand.`,
            raffleTitle: `Sorteggio_FullStack`,
            raffleText: `Partecipa per avere la possibilità di vincere un sito web professionale completo realizzato da DeepDev.`,
            days: `GIORNI`,
            hours: `ORE`,
            minutes: `MIN`,
            seconds: `SEC`,
            name: `Nome Completo`,
            email: `Email`,
            project: `Quale sito web ti piacerebbe sviluppare?`,
            conditions: {
                before: `Accetto i `,
                link: `termini e le condizioni`,
                after: ` del sorteggio.`
            },
            error: `Devi accettare i termini e le condizioni per continuare.`,
            processing: `Generazione del ticket...`,
            verify: `Verifica e-mail...`,
            analyzing: `Analisi della richiesta...`,
            status: `Stato: In elaborazione...`,
            registered: `Ticket Registrato!`,
            thanks: {
                before: `Grazie. `,
                after: `La tua iscrizione è stata salvata. Buona fortuna!`
            },
            premio: `Premio in Palio: Sviluppo Web Professionale`,
            buttonBack: `Indietro`,
            button: `GENERA BIGLIETTO DEL SORTEGGIO`
        },
        contact: {
            name: `Nome:`,
            lastName: `Cognome:`,
            companyName: `Nome Azienda:`,
            role: `Ruolo in azienda:`,
            email: `Email:`,
            phone: `Telefono / WhatsApp:`,
            project: `Tipo di progetto:`,
            projectOption: `Seleziona un'opzione`,
            projectNew: `Nuovo Progetto`,
            projectRedisign: `Restyling sito esistente`,
            current: `Sito Web/App attuale:`,
            type: [`Tipo di Web/App:`, `Seleziona un'opzione`, `Landing Page`, `Sito Aziendale / Istituzionale`, `E-commerce`, `Portfolio`, `Sito di Servizi`, `Applicazione Web / Piattaforma`, `Sistema Personalizzato`, `Non sono ancora sicuro`],
            projectGoal: [`Obiettivo del Progetto:`, `Seleziona un obiettivo`, `Ricevere richieste / Lead`, `Vendere prodotti o servizi`, `Mostrare e rafforzare il brand`, `Automatizzare i processi`, `Altro`],
            range: [`Budget stimato:`, `Seleziona un range`, `Meno di U$S 500`, `U$S 500 - U$S 1000`, `U$S 1000 - U$S 3000`, `Più di U$S 3000`, `Non sono ancora sicuro`],
            available: [`Disponibilità di tempo:`, `Seleziona una scadenza`, `Il prima possibile`, `1-2 mesi`, `+3 mesi`, `Flessibile`],
            descriptionPlace: [`Descrizione del Progetto:`, `Raccontaci di più sul tuo progetto o idea`],
            button: `Invia Messaggio`,
        },
        nav: {
            promo: `Visita la nostra sezione sorteggi per partecipare all'estrazione di premi e ottenere grandi sconti sui nostri prodotti.`,
            products: `Prodotti`,
            sales: `Vendite`,
            company: `Azienda`,
            raffles: `Sorteggi`,
            contact: `Contatti`,
            login: `Accedi`
        },
        login: {
            title: `Bentornato`,
            text: `Accedi al tuo account DeepDev`,
            email: `Email`,
            password: `Password`,
            button: `Accedi`,
            register: {
                before: `Nuovo in DeepDev? `,
                after: `Crea un account`
            },
            forgot: "Password dimenticata?"
        },
        register:{
            title: "Nuovo Utente",
            email: "Email",
            password: "Password",
            verifyPassword: "Verifica Password:",
            passMismatch: "Le password non corrispondono!",
            passError: "Errore di codifica della password.",
            btnRegister: "Registrati",
            footerText: "Sei già un utente DeepDev?",
            footerLink: "Accedi",
            reqMinChars: "Minimo 10 caratteri",
            reqUpper: "Una lettera maiuscola",
            reqNumber: "Un numero",
            reqSpecial: "Carattere speciale (@$!%*?&)",
            errorRegister: "Errore durante la registrazione."
        },
        footer: {
            deepdev: [`Reinventando le Esperienze Digitali`, `Ingegneria di interfacce immersive dove convergono design, movimento e intelligenza.`],
            navigationTitle: `NAVIGAZIONE`,
            expertiseTitle: `COMPETENZE`,
            connectTitle: `CONTATTI`,
            navigation: [`Home`, `Prodotti`, "Vendite", `Azienda`, `Sorteggi`, `Contatti`],
            expertise: [`Ingegneria Frontend`, `Esperienze Web 3D`, `Integrazioni IA`, `Sistemas Backend`],
            connect: [`Remoto Globale`, `Telefono`],
            rights: `Tutti i diritti riservati.`,
            privacy: `Informativa sulla Privacy`,
            terms: `Termini e Condizioni`
        },
        language: `Lin`,
        raffleTerm:{
            "terms_title": "Termini e Condizioni",
            "terms_subtitle": "Partecipando al sorteggio di DeepDev, accetti integralmente i termini e le condizioni dettagliate di seguito.",
            "term1_title": "Requisiti di Partecipazione",
            "term1_text": "Per partecipare è obbligatorio essere maggiorenni (18+). Poiché una Landing Page o un eCommerce possono avere scopi lucrativi e/o economici, il partecipante deve avere la capacità legale di gestire questo tipo di asset digitali.",
            "term2_title": "Il Premio e l'Ambito",
            "term2_text": "Il premio consiste esclusivamente nello sviluppo e nella consegna di una Landing Page o eCommerce basata sui modelli della nostra sezione vendite. DeepDev si occupa solo della creazione del sito. I costi di gestione, hosting, manutenzione del database e acquisizione del dominio sono pura ed esclusiva responsabilità economica del vincitore.",
            "term3_title": "Esclusione di Responsabilità",
            "term3_text": "DeepDev fornisce lo strumento tecnico, ma declina ogni responsabilità per lo scopo, il contenuto o l'uso futuro del sito web. Non siamo responsabili per usi malevoli, attività illecite o qualsiasi gestione economica derivante dal sito dopo la consegna.",
            "term4_title": "Veridicità e Reclamo",
            "term4_text": "Qualsiasi dato non veritiero nel modulo annulla il vincitore. Dopo la notifica, il vincitore ha 72 ore per richiedere il premio, altrimenti si procederà a una nuova selezione.",
            "term5_title": "Consenso ai Dati",
            "term5_text": "I dati verranno utilizzati solo per il sorteggio e la pubblicità di DeepDev. Partecipando, acconsenti al trattamento di tali informazioni e a ricevere comunicazioni dall'azienda.",
            "terms_footer": "DeepDev si riserva il diritto di interpretazione delle presenti basi."
        },
        error404: {
            title: "404 - Pagina non trovata.",
            errorMessage: "Verrai reindirizzato automaticamente alla pagina iniziale."
        },
        cookies: {
            title: "Politica sui Cookie",
            intro: "In DeepDev utilizziamo i cookie per migliorare la tua esperienza di navigazione e offrirti un servizio personalizzato. Continuando a navigare sul nostro sito, intendiamo che ne accetti l'utilizzo.",
            questionWhat: "Cosa sono i cookie?",
            answerWhat: "I cookie sono piccoli file di testo che vengono memorizzati sul tuo dispositivo quando visiti un sito web. Servono a ricordare le tue preferenze e ad aiutarti ad avere un'esperienza più fluida.",
            questionTypes: "Che tipi di cookie utilizziamo?",
            typeEssential: "Cookie essenziali: Necessari per il funzionamento del sito.",
            typePerformance: "Cookie di prestazione: Analizzano l'utilizzo del sito.",
            typeFunctionality: "Cookie di funzionalità: Ricordano le tue preferenze.",
            typeThirdParty: "Cookie di terze parti: Servizi esterni come i social network.",
            questionManage: "Come posso gestire i cookie?",
            answerManage: "Puoi configurare il tuo browser per accettare o rifiutare i cookie. Tieni presente che la disattivazione di alcuni cookie potrebbe influire sulla funzionalità del sito."
        },
        sessionErrors: {
            loginBanned: "Utente bannato. Contatta DeepDev.",
            loginTooManyAttempts: "Il tuo account è stato bloccato per troppi tentativi falliti.",
            loginInvalidCredentials: "Credenziali non valide.",
            loginAttemptsLeft: "Credenziali non valide. Ti rimangono {{attempts}} tentativi.",
            loginGeneralError: "Errore durante l'accesso. Riprova più tardi.",
            resetEmailRequired: "Per favore, inserisci la tua email per reimpostare la password.",
            resetEmailSent: "Email inviata! Controlla la tua posta in arrivo.",
            resetUserNotFound: "Non esiste un account collegato a questa email.",
            resetInvalidEmail: "Il formato dell'email non è valido.",
            resetTooManyRequests: "Troppi tentativi. Riprova più tardi.",
            logoutError: "Errore durante la disconnessione."
        },
    },
    fr: {
        home: {
            reinventing: `DeepDev : Réinventer les 
            Expériences Numériques.`,
            boost: `Boostez votre design avec les meilleurs outils.`,
            real: `Interaction 3D en temps réel.`,
            ai: `Expériences utilisateur 
            optimisées par l'IA.`,
            automate: `Automatisez votre travail, un clic et c'est fait.`,
        },
        products: {
            webTitle: `Développement d'apps web`,
            webText: `Des solutions adaptées à vos objectifs : des landing pages à fort impact aux sites institutionnels, en passant par l’e-commerce et les systèmes web sur mesure. Votre présence en ligne est souvent le premier point de contact avec vos clients.

            Un site bien conçu ne se contente pas de présenter votre marque ; il convertit vos visiteurs, centralise vos services et soutient votre croissance avec flexibilité. Que vous souhaitiez vendre en ligne, promouvoir votre image ou gérer des données via une plateforme dédiée, nos applications web offrent une solution évolutive et accessible sur tous les supports.`,
            appTitle: `Apps Mobiles iOS & Android.`,
            appText: `Nous concevons et développons des applications mobiles pour iOS et Android, des MVP ciblés aux produits complets prêts pour le marché.

            Une application mobile permet à votre marque d'être présente là où vos utilisateurs passent le plus clair de leur temps. Une application performante offre rapidité, efficacité et une expérience utilisateur fluide, créant ainsi un lien direct et constant entre votre produit et votre audience.

            Que vous souhaitiez lancer une nouvelle idée, adapter votre produit au format mobile ou offrir une expérience dédiée, nos solutions mobiles sont puissantes, évolutives et offrent un ressenti natif sur tous les appareils.`,

            customTitle: `Software sur mesure.`,
            customText: `Nous concevons des solutions logicielles adaptées à vos besoins : des systèmes de gestion à l'automatización de processus. Nous transformons vos idées en outils numériques évolutifs pour renforcer votre entreprise.

            Les solutions génériques sont souvent limitées face à vos défis uniques. Le logiciel sur mesure permet de centraliser vos données, d'automatiser vos tâches et de garder le contrôle total sur vos opérations.

            Qu'il s'agisse d'un système de gestion ou d'un tableau de bord personnalisé, nous créons des solutions flexibles conçues para accompagner votre croissance.`,

            AiTitle: `Intégration d'IA`,
            AiText: `Nous concevons et intégrons des solutions d'IA adaptées aux besoins réels de votre entreprise. Des chatbots personnalisés aux flux de décision intelligents, nous renforçons vos produits avec une intelligence artificielle pratique et fiable.

            Notre approche repose sur une IA contrôlée, sécurisée et parfaitement intégrée à vos systèmes, données et flux de travail existants.

            Plutôt que des solutions génériques, nous créons des intégrations sur mesure qui améliorent l'expérience utilisateur, réduisent la charge opérationnelle et permettent une automatisation intelligente à grande échelle.`,

            automationTitle: `Automatisation Process`,
            automationText: `Nous concevons et implémentons des flux de travail automatisés qui connectent intelligemment vos systèmes, simplifient vos opérations quotidiennes et éliminent les tâches manuelles répétitives. En intégrant votre site web, vos applications et vos outils internes, nous aidons votre entreprise à gagner en efficacité tout en conservant un contrôle total sur chaque processus.

            Nos solutions d'automatisation permettent de relier des plateformes hétérogènes — telles que vos CRM, services de messagerie, API et systèmes propriétaires — pour assurer une circulation fluide des données et le déclenchement automatique d'actions stratégiques.

            Cette architecture se traduit par une réactivité accrue, une réduction drastique des erreurs humaines et une cohérence opérationnelle parfaite sur l'ensemble de votre organisation. Qu'il s'agisse de synchronisation de données ou de processus multi-étapes complexes, nous bâtissons des workflows évolutifs adaptés à vos besoins spécifiques.`,
        },
        company: {
            dna: `Notre ADN`,
            dnaTitle: `Engagement vers l'Excellence`,
            dnaText: `Chez DeepDev, nous n'écrivons pas seulement du code ; nous bâtissons les fondations de votre futur succès. Notre parcours se définit par la précision technique et la confiance de livrer des produits de classe mondiale.`,
            projects: `Projets Livrés`,
            uptime: `Disponibilité Garantie`,
            support: `Support 24/7`,
            title2022: `L'Origine`,
            text2022: `Fondée en Argentine avec la vision de transformer des idées complexes en produits numériques de haute performance.`,
            title2024: `Expansion Européenne & Focus IA`,
            text2024: `Établissement de notre base en Espagne et intégration de modèles d'IA dans nos développements, élevant les standards de l'automatisation.`,
            title2026: `Aujourd'hui : DeepDev Global`,
            text2026: `Consolidé comme un studio boutique international, spécialisé dans les logiciels sur mesure et les écosystèmes numériques évolutifs.`,
            global: `PRÉSENCE GLOBALE`,
            globalTitle: `Le Talent sans Frontières`,
            globalText: `Nous opérons stratégiquement depuis l'Espagne et l'Argentine, alliant l'innovation européenne à l'ingéniosité et la résilience du talent latino-américain.`,
            flagSpain: `Espagne 🇪🇸`,
            flagArgentina: `Argentine 🇦🇷`,
            talk: `Prêt à commencer votre transformation ?`,
            talkButton: `Parlons de votre projet`
        },
        raffles: {
            premiere: `Tirage au sort 2026`,
            premiereTitle: `Propulsez votre idée au Niveau Supérieur`,
            premiereText: `Pour célébrer le lancement de DeepDev, nous offrons un projet de développement Full Stack complet. Nous voulons que votre projet ait la présence numérique qu'il mérite.`,
            performance: `Performance Pro`,
            performanceText: `Sites web optimisés et ultra-rapides.`,
            design: `Design Exclusif`,
            designText: `Interface et expérience utilisateur conçues pour votre marque.`,
            raffleTitle: `Tirage_FullStack`,
            raffleText: `Participez pour tenter de gagner un site web professionnel complet conçu par DeepDev.`,
            days: `JOURS`,
            hours: `HEURES`,
            minutes: `MIN`,
            seconds: `SEC`,
            name: `Nom Complet`,
            email: `E-mail`,
            project: `Quel site web aimeriez-vous développer ?`,
            conditions: {
                before: `J'accepte les `,
                link: `termes et conditions`,
                after: ` du tirage au sort.`
            },
            error: `Vous devez accepter les termes et conditions pour continuer.`,
            processing: `Génération du ticket...`,
            verify: `Vérification de l'e-mail...`,
            analyzing: `Analyse de la demande...`,
            status: `État : En cours...`,
            registered: `Ticket Enregistré !`,
            thanks: {
                before: `Merci. `,
                after: `Votre participation a été enregistrée. Bonne chance !`
            },
            premio: `Prix en Jeu : Développement Web Professionnel`,
            buttonBack: `Retour`,
            button: `GÉNÉRER MON TICKET`
        },
        contact: {
            name: `Nom :`,
            lastName: `Prénom :`,
            companyName: `Nom de l'entreprise :`,
            role: `Poste dans l'entreprise :`,
            email: `E-mail :`,
            phone: `Téléphone / WhatsApp :`,
            project: `Type de projet :`,
            projectOption: `Sélectionnez une option`,
            projectNew: `Nouveau Projet`,
            projectRedisign: `Refonte d'un site existant`,
            current: `Site Web/App actuel :`,
            type: [`Type de Web/App :`, `Sélectionnez une option`, `Landing Page`, `Site Institutionnel`, `E-commerce`, `Portfolio`, `Site de Services`, `Application Web / Plateforme`, `Système personnalisé`, `Pas encore sûr`],
            projectGoal: [`Objectif du projet :`, `Sélectionnez un objectif`, `Recevoir des demandes / Leads`, `Vendre des produits ou services`, `Renforcer mon image de marque`, `Automatiser des processus`, `Autre`],
            range: [`Budget prévu :`, `Sélectionnez une fourchette`, `Moins de 500 U$S`, `500 - 1000 U$S`, `1000 - 3000 U$S`, `Plus de 3000 U$S`, `Pas encore sûr`],
            available: [`Délai souhaité :`, `Sélectionnez un délai`, `Dès que possible`, `1-2 mois`, `+3 mois`, `Flexible`],
            descriptionPlace: [`Description du projet :`, `Dites-nous en plus sur votre projet ou votre idée`],
            button: `Envoyer le Message`,
        },
        nav: {
            promo: `Consultez notre section concours pour participer aux tirages au sort et obtenir des réductions.`,
            products: `Produits`,
            sales: `Ventes`,
            company: `Entreprise`,
            raffles: `Concours`,
            contact: `Contact`,
            login: `Connexion`
        },
        login: {
            title: `Bon retour`,
            text: `Accédez à votre compte DeepDev`,
            email: `E-mail`,
            password: `Mot de passe`,
            button: `Se connecter`,
            register: {
                before: `Nouveau chez DeepDev ? 
                `,
                after: `Créer un compte`
            },
            forgot: "Mot de passe oublié ?"
        },
        register:{
            title: "Nouvel Utilisateur",
            email: "E-mail",
            password: "Mot de passe",
            verifyPassword: "Vérifier le mot de passe :",
            passMismatch: "Les mots de passe ne correspondent pas !",
            passError: "Erreur d'encodage du mot de passe.",
            btnRegister: "S'inscrire",
            footerText: "Déjà utilisateur DeepDev ?",
            footerLink: "Se connecter",
            reqMinChars: "Minimum 10 caractères",
            reqUpper: "Une majuscule",
            reqNumber: "Un chiffre",
            reqSpecial: "Caractère spécial (@$!%*?&)",
            errorRegister: "Erreur lors de l'inscription."
        },
        footer: {
            deepdev: [`Réinventer les Expériences Numériques`, `Ingénierie d'interfaces inmersives où convergent design, mouvement et intelligence.`],
            navigationTitle: `NAVIGATION`,
            expertiseTitle: `EXPERTISE`,
            connectTitle: `CONTACT`,
            navigation: [`Accueil`, `Produits`, "Ventes", `Entreprise`, `Concours`, `Contact`],
            expertise: [`Ingénierie Frontend`, `Expériences Web 3D`, `Intégrations IA`, `Systèmes Backend`],
            connect: [`Remote Global`, `Téléphone`],
            rights: `Tous droits réservés.`,
            privacy: `Politique de Confidentialité`,
            terms: `Conditions Générales`
        },
        language: `Lan`,
        raffleTerm:{
            "terms_title": "Conditions Générales",
            "terms_subtitle": "En participant au tirage au sort de DeepDev, vous acceptez pleinement les conditions générales détaillées ci-dessous.",
            "term1_title": "Conditions de Participation",
            "term1_text": "Pour participer, il est obligatoire d'avoir plus de 18 ans. Étant donné qu'une Landing Page ou un eCommerce peut avoir des fins lucratives et/ou économiques, le participant doit avoir la capacité juridique de gérer ce type d'actifs numériques.",
            "term2_title": "Le Prix et la Portée",
            "term2_text": "Le prix consiste exclusivement en le développement et la livraison d'une Landing Page ou d'un eCommerce basé sur les modèles de notre section de vente. DeepDev est responsable uniquement de la création du site. Les frais de gestion, d'hébergement, de maintenance et d'acquisition de domaine sont exclusivement la responsabilité financière du gagnant.",
            "term3_title": "Exclusion de Responsabilité",
            "term3_text": "DeepDev fournit l'outil technique mais décline toute responsabilité quant à la finalité, au contenu ou à l'utilisation future du site web. Nous ne sommes pas responsables des utilisations malveillantes, activités illicites ou gestion économique découlant du site après livraison.",
            "term4_title": "Véracité et Réclamation",
            "term4_text": "Toute donnée non véridique dans le formulaire annule le gagnant. Après notification, le gagnant dispose de 72 heures pour réclamer son prix, faute de quoi une nouvelle sélection sera effectuée.",
            "term5_title": "Consentement des Données",
            "term5_text": "Les données seront utilisées uniquement pour le tirage au sort et la publicité de DeepDev. En participant, vous consentez au traitement de ces informations et à la réception de communications de l'entreprise.",
            "terms_footer": "DeepDev se réserve le droit d'interprétation des présentes bases."
        },
        error404: {
            title: "404 - Page non trouvée.",
            errorMessage: "Vous serez automatiquement redirigé vers la page d'accueil."
        },
         cookies: {
            title: "Politique relative aux Cookies",
            intro: "Chez DeepDev, nous utilisons des cookies pour améliorer votre expérience de navigation et vous offrir un service personnalisé. En continuant à naviguer sur notre site, nous considérons que vous acceptez leur utilisation.",
            questionWhat: "Que sont les cookies ?",
            answerWhat: "Les cookies sont de petits fichiers texte stockés sur votre appareil lorsque vous visitez un site web. Ils servent à mémoriser vos préférences et à vous aider à avoir une expérience plus fluide.",
            questionTypes: "Quels types de cookies utilisons-nous ?",
            typeEssential: "Cookies essentiels : Nécessaires au fonctionnement du site.",
            typePerformance: "Cookies de performance : Ils analysent l'utilisation du site.",
            typeFunctionality: "Cookies de fonctionnalité : Ils mémorisent vos préférences.",
            typeThirdParty: "Cookies tiers : Services externes tels que les réseaux sociaux.",
            questionManage: "Comment puis-je gérer les cookies ?",
            answerManage: "Vous pouvez configurer votre navigateur pour accepter ou refuser les cookies. Notez que la désactivation de certains cookies peut affecter la fonctionnalité du site."
        },
        sessionErrors: {
            loginBanned: "Utilisateur banni. Contactez DeepDev.",
            loginTooManyAttempts: "Votre compte a été bloqué suite à trop de tentatives infructueuses.",
            loginInvalidCredentials: "Identifiants invalides.",
            loginAttemptsLeft: "Identifiants invalides. Il vous reste {{attempts}} tentative(s).",
            loginGeneralError: "Erreur lors de la connexion. Réessayez plus tard.",
            resetEmailRequired: "Veuillez saisir votre e-mail pour réinitialiser le mot de passe.",
            resetEmailSent: "E-mail envoyé ! Vérifiez votre boîte de réception.",
            resetUserNotFound: "Aucun compte n'est lié à cet e-mail.",
            resetInvalidEmail: "Le format de l'e-mail n'est pas valide.",
            resetTooManyRequests: "Trop de tentatives. Réessayez plus tard.",
            logoutError: "Erreur lors de la déconnexion."
        },
    },
    de: {
        home: {
            reinventing: `DeepDev: Digitale Erlebnisse 
            neu definiert.`,
            boost: `Wir optimieren Ihr Design mit den besten Tools.`,
            real: `3D-Interaktion in Echtzeit.`,
            ai: `KI-gestützte 
            Benutzererlebnisse.`,
            automate: `Automatisieren Sie Ihre Arbeit – ein Klick genügt.`,
        },
        products: {
            webTitle: `Wir bauen Webanwendungen.`,
            webText: `Wir entwickeln moderne Weblösungen, die strategisch auf Ihre Ziele zugeschnitten sind. Von Landingpages bis zu E-Commerce-Plattformen verwandeln wir Ihre Ideen in leistungsstarke digitale Werkzeuge, die flexibel mit Ihrem Unternehmen mitwachsen.

            Ihre Website ist der zentrale Kontaktpunkt zu Ihren Kunden. Ein gut strukturiertes System kommuniziert Ihre Identität, konvertiert Besucher effektiv und ermöglicht Ihnen die volle Kontrolle über Ihr digitales Wachstum.

            Wir setzen auf modernste Technologien für maximale Leistung und Sicherheit. Dies garantiert eine einwandfreie Benutzererfahrung auf allen Geräten und optimiert Ihre Prozesse, damit Sie dem Wettbewerb immer einen Schritt voraus bleiben.`,
            appTitle: `Mobile Apps für iOS & Android.`,
            appText: `Wir entwickeln fortschrittliche Apps für iOS und Android, passgenau für Ihre Bedürfnisse. Von MVPs bis zu komplexen Business-Lösungen schaffen wir digitale Werkzeuge, die durch exzellente Leistung und weltweite Skalierbarkeit überzeugen.

            Apps stärken Ihre Markenpräsenz dort, wo Ihre Kunden sind. Als direkter Kommunikationskanal verbessern sie die Kundenbindung, bieten sofortigen Zugang zu Ihren Diensten und erhöhen Ihre Autorität im digitalen Markt.

            Unser Fokus liegt auf intuitiven Interfaces für eine flüssige User Experience. Mit moderner Technologie stellen wir sicher, dass Ihre Anwendung schnell und sicher bleibt – so wird jede Interaktion zu einer strategischen Wachstumschance.`,

            customTitle: `Maßgeschneiderte Softwarelösungen.`,
            customText: `Wir entwickeln maßgeschneiderte Softwarelösungen, die exakt auf Ihre Anforderungen zugeschnitten sind. Von Managementsystemen bis zur Prozessautomatisierung schaffen wir skalierbare digitale Werkzeuge, die Ihre betriebliche Effizienz und das Wachstum Ihres Unternehmens nachhaltig steigern.

            Da Standardsoftware oft an ihre Grenzen stößt, bietet Individualsoftware die nötige Flexibilität für Ihre einzigartigen Abläufe. So eliminieren Sie die Einschränkungen generischer Systeme und gewinnen einen echten Wettbewerbsvorteil in Ihrer Branche.

            Wir setzen auf sichere Architekturen, die sich nahtlos in Ihre Infrastruktur integrieren. Unsere intuitiven Lösungen wachsen mit Ihrem Unternehmen und verwandeln technische Komplexität in einfache Werkzeuge, die Ihre Leistung und Ihren Erfolg maximieren.`,

            AiTitle: `KI-Systemintegration.`,
            AiText: `Wir konzipieren maßgeschneiderte KI-Lösungen von Chatbots bis zu Entscheidungssystemen. So optimieren wir Ihre digitalen Produkte mit einer praktischen und zuverlässigen KI, die echten geschäftlichen Mehrwert bietet.

            Die Integration automatisiert komplexe Aufgaben und analysiert Daten in Echtzeit. Das spart wertvolle Ressourcen und ermöglicht es Ihrem Team, sich auf strategische Aktivitäten mit hoher Priorität zu konzentrieren.

            Unsere skalierbaren KI-Tools verwandeln Informationen in klare Erkenntnisse. Wir schaffen intuitive Systeme, die das Nutzererlebnis verbessern und die Effizienz Ihres Unternehmens nachhaltig auf ein neues Niveau heben.`,
            automationTitle: `Prozess-Automation.`,
            automationText: `Wir implementieren automatisierte Workflows, die Ihre Systeme nahtlos verbinden, Abläufe rationalisieren und repetitive manuelle Aufgaben eliminieren. So schaffen wir effiziente digitale Prozesse, die menschliche Fehler reduzieren und die Betriebskosten senken.

Durch die Integration Ihrer Tools helfen wir Ihrem Unternehmen, die Effizienz zu steigern und die volle Kontrolle über alle Arbeitsabläufe zu behalten. Das Ergebnis ist eine agile Struktur, die wertvolle Zeit für strategische Aufgaben freisetzt und Ihr Wachstum beschleunigt.`,
        },
        company: {
            dna: `Unsere DNA`,
            dnaTitle: `Verpflichtung 
            zu Exzellenz`,
            dnaText: `Bei DeepDev schreiben wir nicht nur Code; wir bauen das Fundament für Ihren nächsten Erfolg. Unser Weg ist geprägt von technischer Präzision und dem Vertrauen, erstklassige Produkte zu liefern.`,
            projects: `Abgeschlossene Projekte`,
            uptime: `Garantierte Verfügbarkeit`,
            support: `24/7 Support`,
            title2022: `Der Ursprung`,
            text2022: `Gegründet in Argentinien mit der Vision, komplexe Ideen in leistungsstarke digitale Produkte zu verwandeln.`,
            title2024: `Europäische Expansion & KI-Fokus`,
            text2024: `Gründung unseres Standorts in Spanien und Integration von KI-Modellen, um neue Standards in der Automatisierung zu setzen.`,
            title2026: `Heute: DeepDev Global`,
            text2026: `Konsolidiert als internationales Boutique-Studio, spezialisiert auf Individualsoftware und skalierbare digitale Ökosysteme.`,
            global: `GLOBALE PRÄSENZ`,
            globalTitle: `Talent ohne Grenzen`,
            globalText: `Wir agieren strategisch von Spanien und Argentinien aus und kombinieren europäische Innovation mit dem Scharfsinn und der Resilienz lateinamerikanischer Talente.`,
            flagSpain: `Spanien 🇪🇸`,
            flagArgentina: `Argentinien 🇦🇷`,
            talk: `Bereit für Ihre Transformation?`,
            talkButton: `Lassen Sie uns über Ihr Projekt sprechen`
        },
        raffles: {
            premiere: `Gewinnspiel 2026`,
            premiereTitle: `Wir bringen Ihre Idee auf das nächste`,
            premiereText: `Zur Feier des Launchs von DeepDev verlosen wir ein komplettes Full-Stack-Entwicklungsprojekt. Wir möchten, dass Ihr Projekt die digitale Präsenz erhält, die es verdient.`,
            performance: `Pro Performance`,
            performanceText: `Optimierte und ultraschnelle Websites.`,
            design: `Exklusives Design`,
            designText: `Benutzeroberfläche und UX, maßgeschneidert für Ihre Marke.`,
            raffleTitle: `FullStack_Gewinnspiel`,
            raffleText: `Nehmen Sie teil und gewinnen Sie eine professionelle Website von DeepDev.`,
            days: `TAGE`,
            hours: `STD`,
            minutes: `MIN`,
            seconds: `SEK`,
            name: `Vollständiger Name`,
            email: `E-Mail`,
            project: `Welches Webprojekt möchten Sie entwickeln?`,
            conditions: {
                before: `Ich akzeptiere die `,
                link: `Teilnahmebedingungen`,
                after: ` des Gewinnspiels.`
            },
            error: `Sie müssen die Teilnahmebedingungen akzeptieren, um fortzufahren.`,
            processing: `Ticket wird generiert...`,
            verify: `E-Mail wird verifiziert...`,
            analyzing: `Anfrage wird analysiert...`,
            status: `Status: In Bearbeitung...`,
            registered: `Ticket Registriert!`,
            thanks: {
                before: `Danke. `,
                after: `Dein Eintrag wurde gespeichert. Viel Glück!`
            },
            premio: `Gewinnspiel-Preis: Professionelle Webentwicklung`,
            buttonBack: `Zurück`,
            button: `GEWINNSPIEL-TICKET GENERIEREN`
        },
        contact: {
            name: `Vorname:`,
            lastName: `Nachname:`,
            companyName: `Firmenname:`,
            role: `Position im Unternehmen:`,
            email: `E-Mail:`,
            phone: `Telefon / WhatsApp:`,
            project: `Projekttyp:`,
            projectOption: `Wählen Sie eine Option`,
            projectNew: `Neues Projekt`,
            projectRedisign: `Redesign einer bestehenden Website`,
            current: `Aktuelle Web/App:`,
            type: [`Web/App Typ:`, `Wählen Sie eine Option`, `Landingpage`, `Unternehmenswebsite`, `E-Commerce`, `Portfolio`, `Service-Website`, `Web-Anwendung / Plattform`, `Individuelles System`, `Noch nicht sicher`],
            projectGoal: [`Projektziel:`, `Wählen Sie ein Ziel`, `Anfragen generieren / Leads`, `Produkte oder Dienstleistungen verkaufen`, `Marke stärken`, `Prozesse automatisieren`, `Sonstiges`],
            range: [`Budgetrahmen:`, `Wählen Sie einen Bereich`, `Weniger als 500 U$S`, `500 - 1000 U$S`, `1000 - 3000 U$S`, `Mehr als 3000 U$S`, `Noch nicht sicher`],
            available: [`Zeitrahmen:`, `Wählen Sie eine Frist`, `So schnell wie möglich`, `1-2 Monate`, `+3 Monate`, `Flexibel`],
            descriptionPlace: [`Projektbeschreibung:`, `Erzählen Sie uns mehr über Ihr Projekt oder Ihre Idee`],
            button: `Nachricht Senden`,
        },
        nav: {
            promo: `Besuchen Sie unseren Gewinnspiel-Bereich und gewinnen Sie tolle Preise oder Rabatte auf unsere Produkte.`,
            products: `Produkte`,
            sales: `Verkäufe`,
            company: `Unternehmen`,
            raffles: `Gewinnspiele`,
            contact: `Kontakt`,
            login: `Login`
        },
        login: {
            title: `Willkommen zurück`,
            text: `Melden Sie sich bei Ihrem DeepDev-Konto an`,
            email: `E-mail`,
            password: `Passwort`,
            button: `Anmelden`,
            register: {
                before: `Neu bei DeepDev? `,
                after: `Konto erstellen`
            },
            forgot: "Passwort vergessen?"
        },
        register:{
            title: "Neuer Benutzer",
            email: "E-Mail",
            password: "Passwort",
            verifyPassword: "Passwort bestätigen:",
            passMismatch: "Passwörter stimmen nicht überein!",
            passError: "Fehler bei der Passwortkodierung.",
            btnRegister: "Registrieren",
            footerText: "Bereits DeepDev-Nutzer?",
            footerLink: "Anmelden",
            reqMinChars: "Mindestens 10 Zeichen",
            reqUpper: "Ein Großbuchstabe",
            reqNumber: "Eine Zahl",
            reqSpecial: "Sonderzeichen (@$!%*?&)",
            errorRegister: "Fehler bei der Registrierung."
        },
        footer: {
            deepdev: [`Digitale Erlebnisse neu definiert`, `Engineering von immersiven Interfaces, in denen Design, Motion und Intelligenz verschmelzen.`],
            navigationTitle: `NAVIGATION`,
            expertiseTitle: `EXPERTISE`,
            connectTitle: `KONTAKT`,
            navigation: [`Home`, `Produkte`,"Verkäufe", `Unternehmen`, `Gewinnspiele`, `Kontakt`],
            expertise: [`Frontend Engineering`, `3D Web Experiences`, `KI-Integration`, `Backend Systeme`],
            connect: [`Global Remote`, `Telefon`],
            rights: `Alle Rechte vorbehalten.`,
            privacy: `Datenschutzerklärung`,
            terms: `AGB`
        },
        language: `Spr`,
        raffleTerm:{
            "terms_title": "Allgemeine Geschäftsbedingungen",
            "terms_subtitle": "Durch die Teilnahme am Gewinnspiel von DeepDev akzeptieren Sie die unten aufgeführten Bedingungen in vollem Umfang.",
            "term1_title": "Teilnahmevoraussetzungen",
            "term1_text": "Um teilzunehmen, ist ein Mindestalter von 18 Jahren erforderlich. Da eine Landingpage oder ein eCommerce lukrativen Zwecken dienen kann, muss der Teilnehmer über die Rechtsfähigkeit verfügen, diese Art von digitalen Vermögenswerten zu verwalten.",
            "term2_title": "Der Preis und Umfang",
            "term2_text": "Der Preis besteht ausschließlich aus der Entwicklung und Lieferung einer Landingpage oder eines eCommerce basierend auf den Modellen unserer Verkaufsabteilung. DeepDev ist nur für die Erstellung der Website verantwortlich. Kosten für Verwaltung, Hosting, Datenbankpflege und Domainregistrierung liegen einzig und allein in der finanziellen Verantwortung des Gewinners.",
            "term3_title": "Haftungsausschluss",
            "term3_text": "DeepDev stellt das technische Werkzeug zur Verfügung, lehnt jedoch jede Verantwortung für den Zweck, den Inhalt oder die zukünftige Nutzung der Website ab. Wir haften nicht für missbräuchliche Verwendung, rechtswidrige Aktivitäten oder die wirtschaftliche Verwaltung nach der Übergabe.",
            "term4_title": "Wahrhaftigkeit und Anspruch",
            "term4_text": "Falsche Angaben im Formular führen zum Ausschluss des Gewinners. Nach der Benachrichtigung hat der Gewinner 72 Stunden Zeit, den Preis zu beanspruchen; andernfalls erfolgt eine Neuauswahl.",
            "term5_title": "Dateneinwilligung",
            "term5_text": "Die Daten werden nur für Gewinnspiel- und Werbezwecke von DeepDev verwendet. Durch die Teilnahme willigen Sie in die Verarbeitung dieser Informationen und den Erhalt von Mitteilungen des Unternehmens ein.",
            "terms_footer": "DeepDev behält sich das Recht zur Interpretation dieser Regeln vor."
        },
        error404:{
            title: "404 - Seite nicht gefunden.",
            errorMessage: "Sie werden automatisch zur Startseite weitergeleitet."
        },
        cookies: {
            title: "Cookie-Richtlinie",
            intro: "Bei DeepDev verwenden wir Cookies, um Ihr Surferlebnis zu verbessern und Ihnen einen personalisierten Service zu bieten. Durch die weitere Nutzung unserer Website gehen wir davon aus, dass Sie deren Verwendung akzeptieren.",
            questionWhat: "Was sind Cookies?",
            answerWhat: "Cookies sind kleine Textdateien, die auf Ihrem Gerät gespeichert werden, wenn Sie eine Website besuchen. Sie dienen dazu, Ihre Präferenzen zu speichern und Ihnen ein reibungsloses Erlebnis zu ermöglichen.",
            questionTypes: "Welche Arten von Cookies verwenden wir?",
            typeEssential: "Essenziell Cookies: Notwendig für das Funktionieren der Website.",
            typePerformance: "Leistungs-Cookies: Sie analysieren die Nutzung der Website.",
            typeFunctionality: "Funktionalitäts-Cookies: Sie speichern Ihre Präferenzen.",
            typeThirdParty: "Cookies von Drittanbietern: Externe Dienste wie soziale Netzwerke.",
            questionManage: "Wie kann ich Cookies verwalten?",
            answerManage: "Sie können Ihren Browser so konfigurieren, dass er Cookies akzeptiert oder ablehnt. Bitte beachten Sie, dass die Deaktivierung bestimmter Cookies die Funktionalität der Website beeinträchtigen kann."
        },
        sessionErrors: {
            loginBanned: "Benutzer gesperrt. Kontaktieren Sie DeepDev.",
            loginTooManyAttempts: "Ihr Konto wurde wegen zu vieler fehlgeschlagener Versuche gesperrt.",
            loginInvalidCredentials: "Ungültige Anmeldedaten.",
            loginAttemptsLeft: "Ungültige Anmeldedaten. Sie haben noch {{attempts}} Versuch(e).",
            loginGeneralError: "Fehler beim Anmelden. Versuchen Sie es später erneut.",
            resetEmailRequired: "Bitte geben Sie Ihre E-Mail ein, um das Passwort zurückzusetzen.",
            resetEmailSent: "E-Mail gesendet! Überprüfen Sie Ihren Posteingang.",
            resetUserNotFound: "Es gibt kein mit dieser E-Mail verknüpftes Konto.",
            resetInvalidEmail: "Das E-Mail-Format ist ungültig.",
            resetTooManyRequests: "Zu viele Versuche. Versuchen Sie es später erneut.",
            logoutError: "Fehler beim Abmelden."
        },
    },
    ru: {
        home: {
            reinventing: `DeepDev: Переосмысление 
            цифрового опыта.`,
            boost: `Мы улучшаем ваш дизайн с помощью лучших инструментов.`,
            real: `3D-взаимодействие в реальном времени.`,
            ai: `Пользовательский опыт 
            на базе ИИ.`,
            automate: `Автоматизируйте свою работу — один клик, и готово.`,
        },
        products: {
            webTitle: `Разработка веб-систем`,
            webText: `От высокоэффективных лендингов и корпоративных сайтов до eCommerce-платформ и сложных заказных систем.

            Веб-ресурс — это зачастую первый контакт бренда с пользователем. Качественный сайт не только рассказывает о вас, но и превращает посетителей в клиентов, централизует сервисы и позволяет вашему бизнесу гибко расти под полным контролем.

            Нужно ли вам представить бренд, продавать товары онлайн или управлять данными через уникальную платформу — веб-приложения станут масштабируемым и доступным решением на любом устройстве.`,
            appTitle: `Мобильные приложения для iOS и Android.`,
            appText: `От целевых бизнес-приложений и MVP до полнофункциональных продуктов, готовых к выходу на рынок.

            Мобильные приложения позволяют вашему бренду присутствовать там, где пользователи проводят больше всего времени. Качественное приложение обеспечивает скорость, производительность и безупречный пользовательский опыт, создавая прямую и постоянную связь между вашим продуктом и аудиторией.

            Хотите ли вы запустить новую идею, расширить цифровой продукт или предложить пользователям выделенный сервис — мобильные приложения станут мощным и масштабируемым решением с нативным интерфейсом для любого устройства.`,
            customTitle: `Индивидуальные программные решения.`,
            customText: `Мы создаем программные решения под ваши задачи: от систем управления до автоматизации процессов. Превращаем ваши идеи в масштабируемые инструменты для развития компании.

            Готовых решений часто недостаточно для уникальных процессов. Заказное ПО помогает централизовать данные, автоматизировать задачи и получить полный контроль над операциями.

            Нужна ли вам панель управления или сложная платформа — мы создаем гибкие решения, которые будут расти вместе с вашим бизнесом.`,
            AiTitle: `Интеграция ИИ.`,
            AiText: `Мы внедряем ИИ, адаптированный под ваши задачи: от умных чат-ботов до систем принятия решений. Помогаем компаниям усилить их продукты с помощью надежного и практичного искусственного интеллекта.

            Наш приоритет — создание безопасного ИИ, который легко интегрируется в ваши текущие системы, данные и рабочие процессы.

            Вместо шаблонов мы предлагаем решения, которые улучшают опыт пользователей, снижают нагрузку на персонал и обеспечивают умную автоматизацию любого масштаба.`,
            automationTitle: `Поток задач.`,
            automationText: `Мы создаем автоматизированные рабочие процессы, которые объединяют системы и устраняют рутину. Интеграция сайтов, приложений и внутренних инструментов повышает эффективность и обеспечивает полный контроль над бизнесом.

            Наши решения связывают CRM, почту и API, обеспечивая бесшовный обмен данными. Это ускоряет работу, минимизирует ошибки и делает бизнес-процессы стабильными.

            Нужна ли вам синхронизация данных или сложные многоступенчатые сценарии — мы строим масштабируемые процессы, адаптированные под ваши задачи.`,
        },
        company: {
            dna: `Наш ДНК`,
            dnaTitle: `Стремление к совершенству`,
            dnaText: `В DeepDev мы не просто пишем код; мы строим фундамент для вашего следующего успеха. Наш путь определяется технической точностью и уверенностью в предоставлении продуктов мирового уровня.`,
            projects: `Проектов реализовано`,
            uptime: `Гарантированная доступность`,
            support: `Поддержка 24/7`,
            title2022: `Истоки`,
            text2022: `Основана в Аргентине с видением превращения сложных идей в высокопроизводительные цифровые продукты.`,
            title2024: `Европейская экспансия и фокус на ИИ`,
            text2024: `Открытие базы в Испании и интеграция моделей ИИ в наши разработки, устанавливающая новые стандарты автоматизации.`,
            title2026: `Сегодня: DeepDev Global`,
            text2026: `Международная бутик-студия, специализирующаяся на заказном ПО и масштабируемых цифровых экосистемах.`,
            global: `ГЛОБАЛЬНОЕ ПРИСУТСТВИЕ`,
            globalTitle: `Талант без границ`,
            globalText: `Мы работаем из Испании и Аргентины, сочетая европейские инновации с изобретательностью и стойкостью латиноамериканских талантов.`,
            flagSpain: `Испания 🇪🇸`,
            flagArgentina: `Аргентина 🇦🇷`,
            talk: `Готовы начать трансформацию?`,
            talkButton: `Обсудить ваш проект`
        },
        raffles: {
            premiere: `Розыгрыш 2026`,
            premiereTitle: `Выводим вашу идею на новый уровень`,
            premiereText: `В честь запуска DeepDev мы разыгрываем проект по разработке Full Stack. Мы хотим, чтобы ваш проект получил достойное цифровое присутствие.`,
            performance: `Pro производительность`,
            performanceText: `Оптимизированные и сверхбыстрые сайты.`,
            design: `Эксклюзивный дизайн`,
            designText: `Интерфейс и пользовательский опыт, разработанные специально для вашего бренда.`,
            raffleTitle: `FullStack_Розыгрыш`,
            raffleText: `Участвуйте и получите шанс выиграть профессиональный сайт от DeepDev.`,
            days: `ДНЕЙ`,
            hours: `ЧАСОВ`,
            minutes: `МИН`,
            seconds: `СЕК`,
            name: `Полное имя`,
            email: `Email`,
            project: `Какой сайт вы хотите разработать?`,
            conditions: {
                before: `Я принимаю `,
                link: `условия и положения`,
                after: ` розыгрыша.`
            },
            error: `Вы должны принять условия и положения, чтобы продолжить.`,
            processing: `Генерация билета...`,
            verify: `Проверка email...`,
            analyzing: `Анализ запроса...`,
            status: `Статус: В процессе...`,
            registered: `Билет зарегистрирован!`,
            thanks: {
                before: `Спасибо. `,
                after: `Ваша заявка сохранена. Удачи!`
            },
            premio: `Приз в игре: Профессиональная веб-разработка`,
            buttonBack: `Назад`,
            button: `ПОЛУЧИТЬ БИЛЕТ УЧАСТНИКА`
        },
        contact: {
            name: `Имя:`,
            lastName: `Фамилия:`,
            companyName: `Название компании:`,
            role: `Должность в компании:`,
            email: `Email:`,
            phone: `Телефон / WhatsApp:`,
            project: `Тип проекта:`,
            projectOption: `Выберите вариант`,
            projectNew: `Новый проект`,
            projectRedisign: `Редизайн существующего сайта`,
            current: `Текущий сайт/приложение:`,
            type: [`Тип сайта/приложения:`, `Выберите вариант`, `Лендинг`, `Корпоративный сайт`, `E-commerce`, `Портфолио`, `Сайт услуг`, `Веб-платформа`, `Индивидуальная система`, `Пока не уверен`],
            projectGoal: [`Цель проекта:`, `Выберите цель`, `Получение заявок / Лидов`, `Продажа товаров или услуг`, `Укрепление бренда`, `Автоматизация процессов`, `Другое`],
            range: [`Бюджет:`, `Выберите диапазон`, `Меньше U$S 500`, `U$S 500 - U$S 1000`, `U$S 1000 - U$S 3000`, `Больше U$S 3000`, `Пока не уверен`],
            available: [`Сроки:`, `Выберите срок`, `Как можно скорее`, `1-2 месяца`, `+3 месяца`, `Гибкие сроки`],
            descriptionPlace: [`Описание проекта:`, `Расскажите подробнее о вашем проекте или идее`],
            button: `Отправить сообщение`,
        },
        nav: {
            promo: `Загляните в раздел розыгрышей, чтобы выиграть призы и получить скидки.`,
            products: `Продукты`,
            sales: `Продажи`,
            company: `Компания`,
            raffles: `Розыгрыши`,
            contact: `Контакты`,
            login: `Вход`
        },
        login: {
            title: `С возвращением`,
            text: `Войдите в свой аккаунт DeepDev`,
            email: `Email`,
            password: `Пароль`,
            button: `Войти`,
            register: {
                before: `Впервые в DeepDev? 
                `,
                after: `Создать аккаунт`
            },
            forgot: "Забыли пароль?"
        },
        register:{
            title: "Новый пользователь",
            email: "Email",
            password: "Пароль",
            verifyPassword: "Подтвердите пароль:",
            passMismatch: "Пароли не совпадают!",
            passError: "Ошибка кодирования пароля.",
            btnRegister: "Зарегистрироваться",
            footerText: "Уже есть аккаунт DeepDev?",
            footerLink: "Войти",
            reqMinChars: "Минимум 10 символов",
            reqUpper: "Одна заглавная буква",
            reqNumber: "Одна цифра",
            reqSpecial: "Спецсимвол (@$!%*?&)",
            errorRegister: "Ошибка при регистрации."
        },
        footer: {
            deepdev: [`Переосмысление цифрового опыта`, `Инженерия иммерсивных интерфейсов: дизайн, движение и интеллект.`],
            navigationTitle: `НАВИГАЦИЯ`,
            expertiseTitle: `ЭКСПЕРТИЗА`,
            connectTitle: `СВЯЗЬ`,
            navigation: [`Главная`, `Продукты`,"Продажи", `Компания`, `Розыгрыши`, `Контакты`],
            expertise: [`Frontend-инженерия`, `3D Web-опыт`, `Интеграция ИИ`, `Backend-системы`],
            connect: [`Удаленно по всему миру`, `Телефон`],
            rights: `Все права защищены.`,
            privacy: `Политика конфиденциальности`,
            terms: `Условия использования`
        },
        language: `Язы`,
        raffleTerm: {
            "terms_title": "Условия и положения",
            "terms_subtitle": "Участвуя в розыгрыше от DeepDev, вы полностью принимаете условия и положения, изложенные ниже.",
            "term1_title": "Требования к участию",
            "term1_text": "Для участия необходимо быть старше 18 лет. Поскольку целевая страница или интернет-магазин могут преследовать коммерческие цели, участник должен обладать дееспособностью для управления такими цифровыми активами.",
            "term2_title": "Приз и сфера действия",
            "term2_text": "Приз заключается исключительно в разработке и предоставлении целевой страницы или интернет-магазина на основе моделей нашего раздела продаж. DeepDev отвечает только за создание сайта. Расходы на управление, хостинг, обслуживание баз данных и приобретение домена являются исключительной финансовой ответственностью победителя.",
            "term3_title": "Отказ от ответственности",
            "term3_text": "DeepDev предоставляет технический инструмент, но снимает с себя всякую ответственность за цель, контент или дальнейшее использование веб-сайта. Мы не несем ответственности за неправомерное использование или незаконную деятельность после передачи сайта.",
            "term4_title": "Достоверность и претензии",
            "term4_text": "Любые недостоверные данные в форме аннулируют победу. После уведомления у победителя есть 72 часа, чтобы заявить права на приз; в противном случае будет выбран новый победитель.",
            "term5_title": "Согласие на обработку данных",
            "term5_text": "Данные будут использоваться только для целей розыгрыша и рекламы DeepDev. Участвуя, вы даете согласие на обработку информации и получение сообщений от компании.",
            "terms_footer": "DeepDev оставляет за собой право толкования данных правил."
        },
        error404: {
            title: "404 - Страница не найдена.",
            errorMessage: "Вы будете автоматически перенаправлены на главную страницу."
        },
        cookies: {
            title: "Политика в отношении файлов cookie",
            intro: "В DeepDev мы используем файлы cookie для улучшения вашего опыта просмотра и предложения персонализированного обслуживания. Продолжая просматривать наш сайт, вы подтверждаете свое согласие на их использование.",
            questionWhat: "Что такое файлы cookie?",
            answerWhat: "Файлы cookie — это небольшие текстовые файлы, которые сохраняются на вашем устройстве при посещении веб-сайта. Они служат для запоминания ваших предпочтений и помогают сделать работу с сайтом более удобной.",
            questionTypes: "Какие типы файлов cookie мы используем?",
            typeEssential: "Основные файлы cookie: Необходимы для работы сайта.",
            typePerformance: "Эксплуатационные файлы cookie: Анализируют использование сайта.",
            typeFunctionality: "Функциональные файлы cookie: Запоминают ваши предпочтения.",
            typeThirdParty: "Файлы cookie сторонних лиц: Внешние сервисы, такие как социальные сети.",
            questionManage: "Как я могу управлять файлами cookie?",
            answerManage: "Вы можете настроить свой браузер так, чтобы он принимал или отклонял файлы cookie. Имейте в виду, что отключение определенных файлов cookie может повлияen на функциональность сайта."
        },
        sessionErrors: {
            loginBanned: "Пользователь заблокирован. Свяжитесь с DeepDev.",
            loginTooManyAttempts: "Ваш аккаунт заблокирован из-за слишком большого количества неудачных попыток.",
            loginInvalidCredentials: "Неверные учетные данные.",
            loginAttemptsLeft: "Неверные учетные данные. У вас осталось {{attempts}} попыток.",
            loginGeneralError: "Ошибка при входе в систему. Попробуйте позже.",
            resetEmailRequired: "Пожалуйста, введите свой email для сброса пароля.",
            resetEmailSent: "Email отправлен! Проверьте папку входящие.",
            resetUserNotFound: "Аккаунта с такой почтой не существует.",
            resetInvalidEmail: "Неверный формат электронной почты.",
            resetTooManyRequests: "Слишком много попыток. Попробуйте позже.",
            logoutError: "Ошибка при выходе из системы."
        }
    }
};
    // Idiomas regionales del Home: heredan el resto del sitio de "es" / "de" y suman sus textos propios
    texts["es-AR"] = { ...texts.es, landing: LANDING["es-AR"] };
    texts["es-ES"] = { ...texts.es, landing: LANDING["es-ES"] };
    texts["de-CH"] = { ...texts.de, landing: LANDING["de-CH"] };
    texts.en = { ...texts.en, landing: LANDING.en };
    texts.fr = { ...texts.fr, landing: LANDING.fr };
    texts.it = { ...texts.it, landing: LANDING.it };
    return(
        <LanguageContext.Provider value={{ texts, language, handleLanguage }}>
            {children}
        </LanguageContext.Provider>
    )
}

export const UseLanguage = () => {
  const context = useContext(LanguageContext);

  if (!context) {
    throw new Error("useLanguage debe ser usado dentro de un ThemeProvider");
  }
  return context; 
};