import LegalPage, { type LegalDoc, type LegalLang } from "./LegalPage";

/* ═══════════════════════════════════════════════════════════════════════════
   POLÍTICA DE PRIVACIDAD — /policy-privacy
   ─────────────────────────────────────────────────────────────────────────
   ⚠️ Si cambiás cualquier texto de este archivo:
      1. Subí PRIVACY_VERSION (y PRIVACY_UPDATED).
      2. Poné la MISMA versión en LEGAL_DOCUMENTS.privacy del back.
   ═══════════════════════════════════════════════════════════════════════════ */
export const PRIVACY_VERSION = "2.0";
export const PRIVACY_UPDATED = "2026-11-16";

const DOCS: Record<LegalLang, LegalDoc> = {
    es: {
        eyebrow: "Información legal",
        title: "Política de privacidad",
        intro: "Cómo trata {marca} los datos personales de quienes visitan {web}, crean una cuenta, nos escriben o nos confían un proyecto: qué datos, para qué, durante cuánto tiempo, con quién se comparten y qué derechos tiene cada persona según su país.",
        sections: [
            {
                id: "responsable",
                title: "Responsable del tratamiento",
                all: [
                    { dl: [["Responsable", "{titular} ({marca})"], ["NIF", "{nif}"], ["Domicilio fiscal", "{domicilio}"], ["Contacto de privacidad", "{email}"]] },
                    { p: "{marca} no ha designado un delegado de protección de datos porque no es obligatorio para su actividad. Todas las consultas sobre privacidad se atienden en {email}." },
                ],
                AR: [{ p: "Para las personas en Argentina rige la Ley 25.326 de Protección de los Datos Personales y su Decreto Reglamentario 1558/2001." }],
                ES: [{ p: "Para las personas en España y en la Unión Europea rigen el Reglamento (UE) 2016/679 (RGPD) y la Ley Orgánica 3/2018, de Protección de Datos Personales y garantía de los derechos digitales (LOPDGDD)." }],
                CH: [{ p: "Para las personas en Suiza rige la Ley federal de protección de datos (nDSG), vigente en su versión revisada desde el 1 de septiembre de 2023, y su Ordenanza (DSV)." }],
            },
            {
                id: "datos",
                title: "Qué datos tratamos",
                all: [
                    { ul: [
                        "**Cuenta:** correo electrónico y fecha de alta. La contraseña la gestiona Firebase Authentication (Google): {marca} nunca la ve ni la guarda.",
                        "**Formulario de contacto:** nombre, apellido, correo, país, teléfono, rango de presupuesto, mensaje e idioma.",
                        "**Documentación de proyectos:** lo que el Cliente carga en el panel: datos del negocio y de contacto, enlaces a logos, fotos y textos, estructura del sitio, integraciones, la forma de compartir accesos (nunca contraseñas) y la persona responsable de aprobaciones.",
                        "**Comunicaciones:** mensajes, avisos y respuestas de revisión entre el Cliente y {marca}.",
                        "**Prueba de aceptación:** versión de cada documento aceptado, fecha y hora, dirección IP y navegador.",
                        "**Seguridad:** dirección IP, navegador, intentos de acceso fallidos y registros técnicos del servidor.",
                        "**Facturación:** nombre o razón social, documento fiscal, domicilio e importes.",
                    ] },
                    { p: "No tratamos categorías especiales de datos, no elaboramos perfiles y no tomamos decisiones automatizadas con efectos jurídicos." },
                ],
            },
            {
                id: "finalidades",
                title: "Para qué los usamos y durante cuánto tiempo",
                all: [
                    { table: { head: ["Finalidad", "Datos", "Conservación"], rows: [
                        ["Gestionar la cuenta y el panel", "Cuenta y seguridad", "Mientras la cuenta esté activa"],
                        ["Responder consultas y preparar presupuestos", "Contacto", "Hasta 12 meses desde la última comunicación, salvo que se contrate"],
                        ["Ejecutar el proyecto y comunicarnos con el Cliente", "Documentación y comunicaciones", "Mientras dure el proyecto y, después, el plazo de prescripción de las acciones (en general, 5 años)"],
                        ["Facturar y cumplir las obligaciones fiscales", "Facturación", "6 años (Código de Comercio) y, en todo caso, el plazo de prescripción tributaria en España"],
                        ["Probar la aceptación de los documentos legales", "Prueba de aceptación", "Mientras exista la cuenta o el proyecto, más el plazo de prescripción"],
                        ["Seguridad y prevención de abusos", "Seguridad", "Registros: períodos cortos. Incidentes: el tiempo necesario para investigarlos"],
                    ] } },
                    { p: "Cumplidos esos plazos, los datos se suprimen o se bloquean mientras puedan ser requeridos por autoridades o tribunales." },
                ],
                AR: [{ p: "Los datos se tratan con el consentimiento libre, expreso e informado del titular, que se presta al aceptar esta política, o sin él cuando derivan de una relación contractual y son necesarios para cumplirla (artículo 5 de la Ley 25.326). Facilitarlos es necesario para registrarse, contactarnos o ejecutar el proyecto: sin ellos no es posible prestar el servicio (artículo 6)." }],
                ES: [
                    { h: "Base jurídica (RGPD)" },
                    { table: { head: ["Finalidad", "Base jurídica"], rows: [
                        ["Cuenta, panel y proyecto", "Ejecución del contrato o de medidas precontractuales (art. 6.1.b)"],
                        ["Consultas y presupuestos", "Medidas precontractuales a petición del interesado (art. 6.1.b)"],
                        ["Facturación", "Obligación legal (art. 6.1.c): Ley 58/2003 General Tributaria, Ley 37/1992 del IVA y Código de Comercio"],
                        ["Prueba de aceptación", "Responsabilidad proactiva (arts. 5.2 y 7.1) e interés legítimo (art. 6.1.f)"],
                        ["Seguridad", "Interés legítimo en proteger el servicio (art. 6.1.f)"],
                    ] } },
                ],
                CH: [{ p: "Tratamos los datos conforme a los principios de la nDSG: licitud, buena fe, proporcionalidad, finalidad y transparencia. Cuando la ley lo exige, nos basamos en el consentimiento, en la ejecución del contrato o en un interés preponderante, como la seguridad del sitio (artículos 6 y 31 nDSG)." }],
            },
            {
                id: "destinatarios",
                title: "Con quién compartimos los datos",
                all: [
                    { p: "No vendemos ni cedemos datos con fines comerciales. Solo los comunicamos a autoridades cuando la ley lo exige (por ejemplo, la Agencia Tributaria española) y a los proveedores que necesitamos para prestar el servicio, que actúan como encargados y solo para ese fin:" },
                    { table: { head: ["Proveedor", "Servicio", "Ubicación"], rows: [
                        ["Google Firebase", "Autenticación de cuentas y enlaces de verificación", "EE. UU. / UE"],
                        ["MongoDB Atlas", "Base de datos", "Según la región configurada"],
                        ["Render", "Alojamiento del servidor y de la web", "EE. UU. / UE"],
                        ["Cloudflare", "DNS, protección y distribución del sitio", "Red global"],
                        ["Brevo", "Envío de correos electrónicos", "UE (Francia)"],
                        ["Google Fonts", "Tipografías del sitio (recibe la dirección IP al cargarlas)", "EE. UU."],
                        ["Google (Gmail) y GitHub", "Cuenta técnica y código de cada proyecto", "EE. UU."],
                    ] } },
                ],
            },
            {
                id: "transferencias",
                title: "Transferencias internacionales",
                all: [
                    { p: "{marca} trabaja desde Argentina, España y Suiza, por lo que su equipo puede acceder a los datos desde esos tres países. Algunos proveedores los tratan fuera del país del usuario, principalmente en Estados Unidos." },
                ],
                AR: [{ p: "Las transferencias se realizan a países con protección adecuada según la Agencia de Acceso a la Información Pública (como los Estados de la Unión Europea y Suiza) o con cláusulas contractuales que garantizan una protección equivalente, conforme al artículo 12 de la Ley 25.326." }],
                ES: [{ p: "Argentina y Suiza cuentan con decisión de adecuación de la Comisión Europea. Las transferencias a Estados Unidos se amparan en el Marco de Privacidad de Datos UE-EE. UU. cuando el proveedor está adherido, o en cláusulas contractuales tipo de la Comisión Europea (artículos 45 y 46 RGPD)." }],
                CH: [{ p: "España y los demás Estados de la Unión Europea, así como Argentina, figuran en la lista de países con protección adecuada del Consejo Federal (anexo 1 DSV). Las transferencias a Estados Unidos se basan en el Swiss-U.S. Data Privacy Framework cuando el proveedor está certificado, o en cláusulas contractuales tipo reconocidas por el EDÖB (artículo 16 nDSG)." }],
            },
            {
                id: "derechos",
                title: "Derechos",
                all: [
                    { p: "En cualquier momento y sin costo, escribiendo a {email}, se puede solicitar:" },
                    { ul: [
                        "**Acceso:** saber qué datos tratamos.",
                        "**Rectificación:** corregir datos inexactos o incompletos.",
                        "**Supresión:** borrarlos, salvo que debamos conservarlos por ley.",
                        "**Oposición y limitación** del tratamiento, en los casos previstos por la ley.",
                        "**Portabilidad:** recibir los datos facilitados en un formato estructurado.",
                        "**Retirar el consentimiento**, sin que afecte a lo tratado antes.",
                    ] },
                    { p: "Si hay dudas razonables sobre la identidad de quien lo pide, podremos solicitar información adicional para confirmarla." },
                ],
                AR: [
                    { p: "En Argentina, los derechos de acceso, rectificación, actualización y supresión se rigen por los artículos 14 a 16 de la Ley 25.326. El acceso se responde dentro de los 10 días corridos y la rectificación o supresión, dentro de los 5 días hábiles." },
                    { note: "El titular de los datos personales tiene la facultad de ejercer el derecho de acceso a los mismos en forma gratuita a intervalos no inferiores a seis meses, salvo que se acredite un interés legítimo al efecto conforme lo establecido en el artículo 14, inciso 3 de la Ley N° 25.326. La AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA, en su carácter de Órgano de Control de la Ley N° 25.326, tiene la atribución de atender las denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por incumplimiento de las normas vigentes en materia de protección de datos personales." },
                ],
                ES: [{ p: "Respondemos en el plazo de un mes, ampliable dos meses más en casos complejos. Si la respuesta no es satisfactoria, se puede reclamar ante la **Agencia Española de Protección de Datos** (C/ Jorge Juan, 6, 28001 Madrid · [www.aepd.es](https://www.aepd.es))." }],
                CH: [{ p: "En Suiza se puede pedir información sobre los propios datos (artículo 25 nDSG), su corrección o eliminación, y su entrega en un formato electrónico habitual (artículo 28). La autoridad de control es el **Encargado Federal de Protección de Datos y de Transparencia** (EDÖB · [www.edoeb.admin.ch](https://www.edoeb.admin.ch))." }],
            },
            {
                id: "seguridad",
                title: "Seguridad",
                all: [
                    { p: "Aplicamos medidas técnicas y organizativas adecuadas: conexión cifrada (HTTPS), sesión en una cookie que el código del navegador no puede leer, contraseñas gestionadas por Firebase, control de acceso por rol, firma con clave para las acciones de administración, límites de intentos y registro de auditoría." },
                    { p: "Ningún sistema es infalible. Si detectamos una brecha de seguridad que afecte a datos personales, la notificaremos a la autoridad y a las personas afectadas cuando la ley lo exija." },
                ],
                ES: [{ p: "Notificación de brechas conforme a los artículos 33 y 34 RGPD." }],
                CH: [{ p: "Notificación de violaciones de la seguridad de los datos conforme al artículo 24 nDSG." }],
            },
            {
                id: "menores",
                title: "Menores de edad",
                all: [{ p: "El sitio y los servicios no están dirigidos a menores de 18 años y no recopilamos sus datos a sabiendas." }],
            },
            {
                id: "cookies",
                title: "Cookies",
                all: [{ p: "El uso de cookies y de almacenamiento local se explica en la [política de cookies]({cookies})." }],
            },
            {
                id: "versiones",
                title: "Cambios y versiones",
                all: [{ p: "Podemos actualizar esta política por cambios legales o del servicio. La versión y la fecha figuran al principio de la página, y en cada aceptación queda registrada la versión vigente. Cuando cambia, se pide una nueva aceptación." }],
            },
        ],
    },

    en: {
        eyebrow: "Legal information",
        title: "Privacy policy",
        intro: "How {marca} handles the personal data of people who visit {web}, create an account, contact us or entrust us with a project: which data, why, for how long, who it is shared with, and the rights each person has depending on their country.",
        sections: [
            {
                id: "controller",
                title: "Data controller",
                all: [
                    { dl: [["Controller", "{titular} ({marca})"], ["Tax ID (NIF)", "{nif}"], ["Registered address", "{domicilio}"], ["Privacy contact", "{email}"]] },
                    { p: "{marca} has not appointed a data protection officer because it is not required for its activity. All privacy questions are handled at {email}." },
                ],
                AR: [{ p: "For people in Argentina, Personal Data Protection Law 25,326 and its Regulatory Decree 1558/2001 apply." }],
                ES: [{ p: "For people in Spain and the European Union, Regulation (EU) 2016/679 (GDPR) and Spanish Organic Law 3/2018 (LOPDGDD) apply." }],
                CH: [{ p: "For people in Switzerland, the revised Federal Act on Data Protection (FADP), in force since 1 September 2023, and its Ordinance (DPO) apply." }],
            },
            {
                id: "data",
                title: "What data we process",
                all: [
                    { ul: [
                        "**Account:** email address and sign-up date. Passwords are handled by Firebase Authentication (Google): {marca} never sees or stores them.",
                        "**Contact form:** first and last name, email, country, phone, budget range, message and language.",
                        "**Project documentation:** what the Client enters in the dashboard: business and contact details, links to logos, photos and copy, site structure, integrations, how access will be shared (never passwords) and the person responsible for approvals.",
                        "**Communications:** messages, notifications and review responses between the Client and {marca}.",
                        "**Proof of acceptance:** version of each accepted document, date and time, IP address and browser.",
                        "**Security:** IP address, browser, failed sign-in attempts and technical server logs.",
                        "**Invoicing:** name or company name, tax ID, address and amounts.",
                    ] },
                    { p: "We do not process special categories of data, build profiles or make automated decisions with legal effects." },
                ],
            },
            {
                id: "purposes",
                title: "Why we use it and for how long",
                all: [
                    { table: { head: ["Purpose", "Data", "Retention"], rows: [
                        ["Run the account and dashboard", "Account and security", "While the account is active"],
                        ["Answer enquiries and prepare quotes", "Contact", "Up to 12 months after the last contact, unless a contract follows"],
                        ["Deliver the project and communicate with the Client", "Documentation and communications", "For the duration of the project and then the limitation period for claims (generally 5 years)"],
                        ["Invoice and meet tax obligations", "Invoicing", "6 years (Spanish Commercial Code) and in any case the Spanish tax limitation period"],
                        ["Prove acceptance of legal documents", "Proof of acceptance", "While the account or project exists, plus the limitation period"],
                        ["Security and abuse prevention", "Security", "Logs: short periods. Incidents: as long as needed to investigate"],
                    ] } },
                    { p: "After those periods, data is deleted or blocked while it may be required by authorities or courts." },
                ],
                AR: [{ p: "Data is processed with the free, express and informed consent of the data subject, given by accepting this policy, or without it where it arises from a contractual relationship and is needed to perform it (article 5 of Law 25,326). Providing it is necessary to sign up, contact us or deliver the project: without it the service cannot be provided (article 6)." }],
                ES: [
                    { h: "Legal basis (GDPR)" },
                    { table: { head: ["Purpose", "Legal basis"], rows: [
                        ["Account, dashboard and project", "Performance of a contract or pre-contractual steps (art. 6(1)(b))"],
                        ["Enquiries and quotes", "Pre-contractual steps at the person's request (art. 6(1)(b))"],
                        ["Invoicing", "Legal obligation (art. 6(1)(c)): Spanish General Tax Law 58/2003, VAT Law 37/1992 and Commercial Code"],
                        ["Proof of acceptance", "Accountability (arts. 5(2) and 7(1)) and legitimate interest (art. 6(1)(f))"],
                        ["Security", "Legitimate interest in protecting the service (art. 6(1)(f))"],
                    ] } },
                ],
                CH: [{ p: "We process data in line with the FADP principles: lawfulness, good faith, proportionality, purpose limitation and transparency. Where the law requires it, we rely on consent, performance of a contract or an overriding interest such as the site's security (articles 6 and 31 FADP)." }],
            },
            {
                id: "recipients",
                title: "Who we share data with",
                all: [
                    { p: "We do not sell or share data for commercial purposes. We only disclose it to authorities where the law requires (for example, the Spanish Tax Agency) and to the providers we need to deliver the service, who act as processors and only for that purpose:" },
                    { table: { head: ["Provider", "Service", "Location"], rows: [
                        ["Google Firebase", "Account authentication and verification links", "USA / EU"],
                        ["MongoDB Atlas", "Database", "Depending on the configured region"],
                        ["Render", "Server and website hosting", "USA / EU"],
                        ["Cloudflare", "DNS, protection and content delivery", "Global network"],
                        ["Brevo", "Email delivery", "EU (France)"],
                        ["Google Fonts", "Site typefaces (receives the IP address when they load)", "USA"],
                        ["Google (Gmail) and GitHub", "Technical account and code for each project", "USA"],
                    ] } },
                ],
            },
            {
                id: "transfers",
                title: "International transfers",
                all: [
                    { p: "{marca} works from Argentina, Spain and Switzerland, so its team may access data from those three countries. Some providers process data outside the user's country, mainly in the United States." },
                ],
                AR: [{ p: "Transfers are made to countries with adequate protection according to Argentina's Agency for Access to Public Information (such as EU member states and Switzerland) or under contractual clauses ensuring equivalent protection, as required by article 12 of Law 25,326." }],
                ES: [{ p: "Argentina and Switzerland benefit from European Commission adequacy decisions. Transfers to the United States rely on the EU-U.S. Data Privacy Framework where the provider is certified, or on the Commission's standard contractual clauses (articles 45 and 46 GDPR)." }],
                CH: [{ p: "Spain and the other EU member states, as well as Argentina, are on the Federal Council's list of countries with adequate protection (Annex 1 DPO). Transfers to the United States rely on the Swiss-U.S. Data Privacy Framework where the provider is certified, or on standard contractual clauses recognised by the FDPIC (article 16 FADP)." }],
            },
            {
                id: "rights",
                title: "Rights",
                all: [
                    { p: "At any time and free of charge, by writing to {email}, you can request:" },
                    { ul: [
                        "**Access:** find out what data we process.",
                        "**Rectification:** correct inaccurate or incomplete data.",
                        "**Erasure:** have it deleted, unless we must keep it by law.",
                        "**Objection and restriction** of processing, where the law provides.",
                        "**Portability:** receive the data you provided in a structured format.",
                        "**Withdrawal of consent**, without affecting earlier processing.",
                    ] },
                    { p: "If there is reasonable doubt about the requester's identity, we may ask for additional information to confirm it." },
                ],
                AR: [
                    { p: "In Argentina, the rights of access, rectification, updating and deletion are governed by articles 14 to 16 of Law 25,326. Access requests are answered within 10 calendar days and rectification or deletion within 5 business days." },
                    { note: "The data subject may exercise the right of access free of charge at intervals of no less than six months, unless a legitimate interest is shown, as provided in article 14(3) of Law 25,326. The Agency for Access to Public Information, as the supervisory authority under Law 25,326, has the power to handle complaints from anyone whose rights are affected by breaches of data protection rules." },
                ],
                ES: [{ p: "We reply within one month, extendable by two further months in complex cases. If the answer is not satisfactory, you can complain to the **Spanish Data Protection Agency** (C/ Jorge Juan, 6, 28001 Madrid · [www.aepd.es](https://www.aepd.es))." }],
                CH: [{ p: "In Switzerland you can request information about your data (article 25 FADP), its correction or deletion, and its delivery in a common electronic format (article 28). The supervisory authority is the **Federal Data Protection and Information Commissioner** (FDPIC · [www.edoeb.admin.ch](https://www.edoeb.admin.ch))." }],
            },
            {
                id: "security",
                title: "Security",
                all: [
                    { p: "We apply appropriate technical and organisational measures: encrypted connection (HTTPS), a session cookie that browser scripts cannot read, passwords handled by Firebase, role-based access control, PIN-signed admin actions, attempt limits and audit logs." },
                    { p: "No system is infallible. If we detect a security breach affecting personal data, we will notify the authority and the people affected where the law requires." },
                ],
                ES: [{ p: "Breach notification under articles 33 and 34 GDPR." }],
                CH: [{ p: "Notification of data security breaches under article 24 FADP." }],
            },
            {
                id: "minors",
                title: "Minors",
                all: [{ p: "The site and services are not aimed at people under 18 and we do not knowingly collect their data." }],
            },
            {
                id: "cookies",
                title: "Cookies",
                all: [{ p: "Our use of cookies and local storage is explained in the [cookie policy]({cookies})." }],
            },
            {
                id: "versions",
                title: "Changes and versions",
                all: [{ p: "We may update this policy because of legal or service changes. The version and date appear at the top of the page, and each acceptance records the version in force. When it changes, a new acceptance is requested." }],
            },
        ],
    },

    de: {
        eyebrow: "Rechtliches",
        title: "Datenschutzerklärung",
        intro: "Wie {marca} Personendaten von Personen bearbeitet, die {web} besuchen, ein Konto eröffnen, uns schreiben oder uns ein Projekt anvertrauen: welche Daten, wozu, wie lange, an wen sie gehen und welche Rechte jede Person je nach Land hat.",
        sections: [
            {
                id: "verantwortlich",
                title: "Verantwortliche Stelle",
                all: [
                    { dl: [["Verantwortlich", "{titular} ({marca})"], ["Steuernummer (NIF)", "{nif}"], ["Steuerlicher Sitz", "{domicilio}"], ["Kontakt Datenschutz", "{email}"]] },
                    { p: "{marca} hat keinen Datenschutzbeauftragten ernannt, da dies für seine Tätigkeit nicht vorgeschrieben ist. Alle Datenschutzanfragen werden unter {email} bearbeitet." },
                ],
                AR: [{ p: "Für Personen in Argentinien gelten das Datenschutzgesetz Nr. 25.326 und die Ausführungsverordnung 1558/2001." }],
                ES: [{ p: "Für Personen in Spanien und der Europäischen Union gelten die Verordnung (EU) 2016/679 (DSGVO) und das spanische Organgesetz 3/2018 (LOPDGDD)." }],
                CH: [{ p: "Für Personen in der Schweiz gelten das revidierte Datenschutzgesetz (DSG), in Kraft seit 1. September 2023, und die Datenschutzverordnung (DSV)." }],
            },
            {
                id: "daten",
                title: "Welche Daten wir bearbeiten",
                all: [
                    { ul: [
                        "**Konto:** E-Mail-Adresse und Registrierungsdatum. Passwörter verwaltet Firebase Authentication (Google): {marca} sieht oder speichert sie nie.",
                        "**Kontaktformular:** Vor- und Nachname, E-Mail, Land, Telefon, Budgetrahmen, Nachricht und Sprache.",
                        "**Projektunterlagen:** was der Kunde im Dashboard erfasst: Unternehmens- und Kontaktangaben, Links zu Logos, Fotos und Texten, Seitenstruktur, Integrationen, die Art, wie Zugänge geteilt werden (nie Passwörter), und die für Freigaben verantwortliche Person.",
                        "**Kommunikation:** Nachrichten, Mitteilungen und Prüfungsantworten zwischen Kunde und {marca}.",
                        "**Nachweis der Zustimmung:** Version jedes akzeptierten Dokuments, Datum und Uhrzeit, IP-Adresse und Browser.",
                        "**Sicherheit:** IP-Adresse, Browser, fehlgeschlagene Anmeldeversuche und technische Serverprotokolle.",
                        "**Rechnungsstellung:** Name oder Firma, Steuernummer, Adresse und Beträge.",
                    ] },
                    { p: "Wir bearbeiten keine besonders schützenswerten Personendaten, erstellen keine Profile und treffen keine automatisierten Einzelentscheidungen mit Rechtswirkung." },
                ],
            },
            {
                id: "zwecke",
                title: "Wozu wir sie verwenden und wie lange",
                all: [
                    { table: { head: ["Zweck", "Daten", "Aufbewahrung"], rows: [
                        ["Konto und Dashboard betreiben", "Konto und Sicherheit", "Solange das Konto aktiv ist"],
                        ["Anfragen beantworten und Offerten erstellen", "Kontakt", "Bis 12 Monate nach dem letzten Kontakt, ausser es kommt ein Auftrag zustande"],
                        ["Projekt umsetzen und mit dem Kunden kommunizieren", "Unterlagen und Kommunikation", "Während des Projekts und danach während der Verjährungsfrist (in der Regel 5 Jahre)"],
                        ["Rechnungen stellen und Steuerpflichten erfüllen", "Rechnungsstellung", "6 Jahre (spanisches Handelsgesetzbuch) und in jedem Fall die spanische Steuerverjährungsfrist"],
                        ["Zustimmung zu Rechtsdokumenten nachweisen", "Nachweis der Zustimmung", "Solange Konto oder Projekt bestehen, zuzüglich Verjährungsfrist"],
                        ["Sicherheit und Missbrauchsschutz", "Sicherheit", "Protokolle: kurze Fristen. Vorfälle: so lange wie für die Abklärung nötig"],
                    ] } },
                    { p: "Danach werden die Daten gelöscht oder gesperrt, solange Behörden oder Gerichte sie verlangen können." },
                ],
                AR: [{ p: "Die Daten werden mit der freien, ausdrücklichen und informierten Einwilligung der betroffenen Person bearbeitet, die mit der Annahme dieser Erklärung erteilt wird, oder ohne sie, wenn sie aus einem Vertragsverhältnis stammen und zu dessen Erfüllung nötig sind (Art. 5 des Gesetzes 25.326). Ihre Angabe ist für Registrierung, Kontakt und Projektumsetzung erforderlich (Art. 6)." }],
                ES: [
                    { h: "Rechtsgrundlage (DSGVO)" },
                    { table: { head: ["Zweck", "Rechtsgrundlage"], rows: [
                        ["Konto, Dashboard und Projekt", "Vertragserfüllung oder vorvertragliche Massnahmen (Art. 6 Abs. 1 lit. b)"],
                        ["Anfragen und Offerten", "Vorvertragliche Massnahmen auf Anfrage (Art. 6 Abs. 1 lit. b)"],
                        ["Rechnungsstellung", "Rechtliche Verpflichtung (Art. 6 Abs. 1 lit. c): spanisches Steuergesetz 58/2003, MWST-Gesetz 37/1992 und Handelsgesetzbuch"],
                        ["Nachweis der Zustimmung", "Rechenschaftspflicht (Art. 5 Abs. 2 und 7 Abs. 1) und berechtigtes Interesse (Art. 6 Abs. 1 lit. f)"],
                        ["Sicherheit", "Berechtigtes Interesse am Schutz des Dienstes (Art. 6 Abs. 1 lit. f)"],
                    ] } },
                ],
                CH: [{ p: "Wir bearbeiten Daten nach den Grundsätzen des DSG: Rechtmässigkeit, Treu und Glauben, Verhältnismässigkeit, Zweckbindung und Transparenz. Wo das Gesetz es verlangt, stützen wir uns auf Einwilligung, Vertragserfüllung oder ein überwiegendes Interesse wie die Sicherheit der Website (Art. 6 und 31 DSG)." }],
            },
            {
                id: "empfaenger",
                title: "An wen wir Daten weitergeben",
                all: [
                    { p: "Wir verkaufen keine Daten und geben sie nicht zu Werbezwecken weiter. Wir übermitteln sie nur Behörden, wenn das Gesetz es verlangt (etwa der spanischen Steuerbehörde), und den Anbietern, die wir für unsere Leistungen brauchen; diese handeln als Auftragsbearbeiter und nur zu diesem Zweck:" },
                    { table: { head: ["Anbieter", "Leistung", "Standort"], rows: [
                        ["Google Firebase", "Kontoauthentifizierung und Bestätigungslinks", "USA / EU"],
                        ["MongoDB Atlas", "Datenbank", "Je nach konfigurierter Region"],
                        ["Render", "Hosting von Server und Website", "USA / EU"],
                        ["Cloudflare", "DNS, Schutz und Auslieferung der Website", "Globales Netzwerk"],
                        ["Brevo", "E-Mail-Versand", "EU (Frankreich)"],
                        ["Google Fonts", "Schriften der Website (erhält beim Laden die IP-Adresse)", "USA"],
                        ["Google (Gmail) und GitHub", "Technisches Konto und Code jedes Projekts", "USA"],
                    ] } },
                ],
            },
            {
                id: "ausland",
                title: "Bekanntgabe ins Ausland",
                all: [
                    { p: "{marca} arbeitet aus Argentinien, Spanien und der Schweiz; das Team kann daher aus diesen drei Ländern auf Daten zugreifen. Einige Anbieter bearbeiten Daten ausserhalb des Landes der Nutzer, vor allem in den USA." },
                ],
                AR: [{ p: "Übermittlungen erfolgen in Länder mit angemessenem Schutz gemäss der argentinischen Agentur für den Zugang zu öffentlichen Informationen (etwa EU-Staaten und die Schweiz) oder mit Vertragsklauseln, die einen gleichwertigen Schutz sichern (Art. 12 des Gesetzes 25.326)." }],
                ES: [{ p: "Für Argentinien und die Schweiz bestehen Angemessenheitsbeschlüsse der Europäischen Kommission. Übermittlungen in die USA stützen sich auf das EU-U.S. Data Privacy Framework, wenn der Anbieter zertifiziert ist, oder auf Standardvertragsklauseln der Kommission (Art. 45 und 46 DSGVO)." }],
                CH: [{ p: "Spanien und die übrigen EU-Staaten sowie Argentinien stehen auf der Liste der Staaten mit angemessenem Datenschutz des Bundesrates (Anhang 1 DSV). Übermittlungen in die USA stützen sich auf das Swiss-U.S. Data Privacy Framework, wenn der Anbieter zertifiziert ist, oder auf vom EDÖB anerkannte Standardvertragsklauseln (Art. 16 DSG)." }],
            },
            {
                id: "rechte",
                title: "Ihre Rechte",
                all: [
                    { p: "Jederzeit und kostenlos können Sie per E-Mail an {email} Folgendes verlangen:" },
                    { ul: [
                        "**Auskunft:** welche Daten wir bearbeiten.",
                        "**Berichtigung:** unrichtige oder unvollständige Daten korrigieren.",
                        "**Löschung:** sofern keine gesetzliche Aufbewahrungspflicht besteht.",
                        "**Widerspruch und Einschränkung** der Bearbeitung, wo das Gesetz es vorsieht.",
                        "**Datenherausgabe:** Erhalt der bereitgestellten Daten in einem strukturierten Format.",
                        "**Widerruf der Einwilligung**, ohne Wirkung auf frühere Bearbeitungen.",
                    ] },
                    { p: "Bei begründeten Zweifeln an der Identität können wir zusätzliche Angaben zur Bestätigung verlangen." },
                ],
                AR: [
                    { p: "In Argentinien richten sich Auskunft, Berichtigung, Aktualisierung und Löschung nach Art. 14 bis 16 des Gesetzes 25.326. Auskunftsgesuche werden innert 10 Kalendertagen beantwortet, Berichtigung oder Löschung innert 5 Arbeitstagen." },
                    { note: "Die betroffene Person kann ihr Auskunftsrecht in Abständen von mindestens sechs Monaten kostenlos ausüben, sofern kein berechtigtes Interesse nachgewiesen wird (Art. 14 Abs. 3 des Gesetzes 25.326). Die Agentur für den Zugang zu öffentlichen Informationen ist als Aufsichtsbehörde nach dem Gesetz 25.326 befugt, Anzeigen und Beschwerden von Personen zu behandeln, deren Rechte durch Verstösse gegen den Datenschutz verletzt werden." },
                ],
                ES: [{ p: "Wir antworten innert eines Monats, in komplexen Fällen verlängerbar um zwei weitere Monate. Ist die Antwort unbefriedigend, kann bei der **spanischen Datenschutzbehörde** Beschwerde eingereicht werden (AEPD, C/ Jorge Juan, 6, 28001 Madrid · [www.aepd.es](https://www.aepd.es))." }],
                CH: [{ p: "In der Schweiz können Sie Auskunft über Ihre Daten verlangen (Art. 25 DSG), deren Berichtigung oder Löschung sowie die Herausgabe in einem gängigen elektronischen Format (Art. 28 DSG). Aufsichtsbehörde ist der **Eidgenössische Datenschutz- und Öffentlichkeitsbeauftragte** (EDÖB · [www.edoeb.admin.ch](https://www.edoeb.admin.ch))." }],
            },
            {
                id: "sicherheit",
                title: "Sicherheit",
                all: [
                    { p: "Wir treffen angemessene technische und organisatorische Massnahmen: verschlüsselte Verbindung (HTTPS), ein Sitzungs-Cookie, das Skripte im Browser nicht lesen können, von Firebase verwaltete Passwörter, rollenbasierte Zugriffskontrolle, PIN-signierte Admin-Aktionen, Versuchslimits und Audit-Protokolle." },
                    { p: "Kein System ist unfehlbar. Stellen wir eine Verletzung der Datensicherheit fest, melden wir sie der Behörde und den Betroffenen, soweit das Gesetz es verlangt." },
                ],
                ES: [{ p: "Meldung von Datenschutzverletzungen nach Art. 33 und 34 DSGVO." }],
                CH: [{ p: "Meldung von Verletzungen der Datensicherheit nach Art. 24 DSG." }],
            },
            {
                id: "minderjaehrige",
                title: "Minderjährige",
                all: [{ p: "Website und Leistungen richten sich nicht an Personen unter 18 Jahren; wir erheben ihre Daten nicht wissentlich." }],
            },
            {
                id: "cookies",
                title: "Cookies",
                all: [{ p: "Die Verwendung von Cookies und lokalem Speicher erklären wir in der [Cookie-Richtlinie]({cookies})." }],
            },
            {
                id: "versionen",
                title: "Änderungen und Versionen",
                all: [{ p: "Wir können diese Erklärung bei rechtlichen oder betrieblichen Änderungen anpassen. Version und Datum stehen oben auf der Seite; bei jeder Zustimmung wird die geltende Version gespeichert. Bei Änderungen bitten wir erneut um Zustimmung." }],
            },
        ],
    },
};

const PoliticaPrivacidad = () => (
    <LegalPage docKey="privacy" docs={DOCS} version={PRIVACY_VERSION} updated={PRIVACY_UPDATED} />
);

export default PoliticaPrivacidad;