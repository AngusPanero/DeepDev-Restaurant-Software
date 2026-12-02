import LegalPage, { type LegalDoc, type LegalLang } from "./LegalPage";

/* ═══════════════════════════════════════════════════════════════════════════
   POLÍTICA DE PRIVACIDAD — /policy-privacy (web y app del restaurante)
   ─────────────────────────────────────────────────────────────────────────
   Refleja lo que el sistema guarda de verdad: cuenta, club (visitas, puntos,
   cupones, QR de 2 min), reservas, pagos (Stripe), mails (SMTP), seguridad
   (Turnstile, registros) y plazos (mesas y comandas 30 días, ventas según ley).
   Si sumás un proveedor o un dato nuevo, actualizá la tabla correspondiente.
   ⚠️ Si cambiás cualquier texto de este archivo:
      1. Subí PRIVACY_VERSION (y PRIVACY_UPDATED).
      2. Poné la MISMA versión en LEGAL_DOCUMENTS.privacy del back.
   ═══════════════════════════════════════════════════════════════════════════ */
export const PRIVACY_VERSION = "3.1";
export const PRIVACY_UPDATED = "2026-12-02";

const DOCS: Record<LegalLang, LegalDoc> = {
    es: {
        eyebrow: "Información legal",
        title: "Política de privacidad",
        intro: "Cómo trata {restaurante} los datos de quienes usan {web} y su app: qué datos, para qué, durante cuánto tiempo, con quién se comparten y qué derechos tienes.",
        sections: [
            {
                id: "responsable",
                title: "Responsable del tratamiento",
                all: [
                    { dl: [["Responsable", "{titular} ({restaurante})"], ["Identificación fiscal", "{idFiscal}"], ["Domicilio", "{domicilio}"], ["Contacto de privacidad", "{emailPrivacidad}"]] },
                    { p: "El único responsable de los datos es {restaurante}: decide qué datos se recogen, para qué y durante cuánto tiempo. {tecnico} ({tecnicoTitular}, NIF {tecnicoNif}) solo desarrolla y mantiene la plataforma: durante la garantía técnica de {garantiaDias} días y, después, mientras esté vigente el mantenimiento mensual acordado con el restaurante. Si en ese marco tiene que acceder a datos, lo hace como encargado del tratamiento, únicamente para resolver un problema técnico, siguiendo las instrucciones del restaurante y con acceso registrado." },
                    { p: "{tecnico} no usa los datos para fines propios y, en la medida en que lo permita la ley, no responde por el tratamiento, la conservación o la filtración de datos que realice o permita el restaurante, ni por ataques informáticos que puedan producirse en el futuro. Las solicitudes y reclamaciones sobre datos se dirigen a {restaurante} en {emailPrivacidad}." },
                ],
                ES: [{ p: "Rigen el Reglamento (UE) 2016/679 (RGPD) y la Ley Orgánica 3/2018 de Protección de Datos Personales y garantía de los derechos digitales (LOPDGDD)." }],
                CH: [{ p: "Rige la Ley federal de protección de datos (nDSG), vigente en su versión revisada desde el 1 de septiembre de 2023, y su Ordenanza (DSV)." }],
            },
            {
                id: "datos",
                title: "Qué datos tratamos",
                all: [
                    { ul: [
                        "**Cuenta:** correo electrónico, fecha de alta y verificación. La contraseña la gestiona Firebase Authentication (Google): el restaurante nunca la ve ni la guarda.",
                        "**Datos personales del club:** nombre, apellido, teléfono y, si quieres, día y mes de cumpleaños (sin año).",
                        "**Club:** visitas, puntos, cupones, el historial de esos movimientos y en qué mesa y local se usaron. El QR de la cuenta se guarda solo como huella cifrada y se borra a los pocos minutos.",
                        "**Consumo y pagos:** lo pedido en la mesa, importes, forma de pago y devoluciones. Si pagas con el QR, los datos de la tarjeta los trata Stripe; el correo que dejas en Stripe se usa solo para enviarte el comprobante y no se guarda.",
                        "**Reservas:** nombre, teléfono, cantidad de personas, fecha y las notas que nos dejes.",
                        "**Prueba de aceptación:** versión de cada documento aceptado, fecha y hora, dirección IP y navegador; también cada alta o baja de los correos del club.",
                        "**Seguridad:** dirección IP, navegador, intentos de acceso fallidos, la verificación antirrobots y registros técnicos del servidor.",
                    ] },
                    { p: "Si en una reserva nos cuentas una alergia o intolerancia, la usamos solo para atenderte bien y se borra con la reserva. No elaboramos perfiles ni tomamos decisiones automatizadas con efectos jurídicos." },
                ],
            },
            {
                id: "finalidades",
                title: "Para qué los usamos y durante cuánto tiempo",
                all: [
                    { table: { head: ["Finalidad", "Datos", "Conservación"], rows: [
                        ["Gestionar la cuenta", "Cuenta y seguridad", "Hasta que borres la cuenta"],
                        ["Gestionar el club (visitas, puntos, cupones)", "Datos del club", "Mientras seas socio. Al salir del club o borrar la cuenta se anulan saldos y cupones"],
                        ["Enviarte los cupones y avisos del club", "Correo y datos del club", "Hasta que te des de baja (desde tu cuenta o el enlace de cada correo)"],
                        ["Atender la mesa y cobrar", "Consumo y pagos", "Cuenta de la mesa y comandas: 30 días. Ventas y cobros: el plazo que exige la ley contable y fiscal"],
                        ["Reservas", "Reservas", "Hasta 30 días después de la fecha (el restaurante puede fijar menos)"],
                        ["Evitar que se cobre dos veces la bienvenida", "Huella del teléfono", "Mientras el programa esté activo, aun después de borrar la cuenta. No permite saber el número"],
                        ["Probar la aceptación de los documentos legales", "Prueba de aceptación", "Mientras exista la cuenta, más el plazo de prescripción"],
                        ["Seguridad y prevención de fraude", "Seguridad e historial del club", "Registros: períodos cortos. Incidentes: el tiempo necesario para investigarlos"],
                    ] } },
                    { p: "Al borrar la cuenta se eliminan tus datos personales del club y tu usuario de acceso. Se conservan, sin datos que te identifiquen, los movimientos del club y las ventas, porque forman parte de la contabilidad del restaurante." },
                ],
                ES: [
                    { h: "Base jurídica (RGPD)" },
                    { table: { head: ["Finalidad", "Base jurídica"], rows: [
                        ["Cuenta, club, mesa, pagos y reservas", "Ejecución del contrato que aceptas (art. 6.1.b)"],
                        ["Correos del club", "Relación con el cliente del propio club, con baja en cualquier momento (art. 6.1.b y f RGPD y art. 21.2 LSSI-CE)"],
                        ["Cumpleaños y notas de una reserva", "Consentimiento: son datos opcionales (art. 6.1.a y, si se trata de salud, art. 9.2.a)"],
                        ["Ventas y cobros", "Obligación legal (art. 6.1.c): Código de Comercio (6 años) y normativa tributaria"],
                        ["Prueba de aceptación, seguridad y prevención de fraude", "Responsabilidad proactiva e interés legítimo (arts. 5.2 y 6.1.f)"],
                    ] } },
                ],
                CH: [{ p: "Tratamos los datos conforme a los principios de la nDSG (licitud, buena fe, proporcionalidad, finalidad y transparencia), sobre la base del contrato, de tu consentimiento para los datos opcionales y de intereses preponderantes como la seguridad y la prevención del fraude (artículos 6 y 31 nDSG). Ventas y cobros se conservan 10 años (artículo 958f del Código de Obligaciones)." }],
            },
            {
                id: "correos",
                title: "Correos del club",
                all: [
                    { p: "Al unirte al club recibes por correo los cupones y avisos del programa (bienvenida, cumpleaños, premios y «te echamos de menos»). Cada correo trae un enlace para darte de baja en un clic, y también puedes hacerlo desde tu cuenta. Darte de baja no te saca del club: los cupones siguen apareciendo en tu cuenta. Además recibes los correos necesarios para la cuenta (verificación, cambio de contraseña) y, si pagas con QR, el comprobante." },
                ],
                ES: [{ p: "Conforme al artículo 21 de la LSSI-CE, solo enviamos comunicaciones del propio programa al que te uniste y puedes oponerte gratis en cada envío." }],
                CH: [{ p: "Conforme al artículo 3, apartado 1, letra o, de la UWG, solo enviamos comunicaciones del propio programa al que te uniste, con indicación del remitente y una forma sencilla y gratuita de darte de baja." }],
            },
            {
                id: "destinatarios",
                title: "Con quién compartimos los datos",
                all: [
                    { p: "No vendemos ni cedemos datos. Solo los comunicamos a autoridades cuando la ley lo exige y a estos proveedores, que los tratan por cuenta del restaurante y solo para prestar el servicio:" },
                    { table: { head: ["Proveedor", "Servicio", "Ubicación"], rows: [
                        ["{tecnico}", "Desarrollo y mantenimiento técnico de la plataforma (encargado; solo accede si hace falta para un problema técnico)", "España / Argentina / Suiza"],
                        ["MongoDB Atlas", "Base de datos", "{region}"],
                        ["Render", "Servidor de la web y la app", "{region}"],
                        ["Google Firebase", "Inicio de sesión y enlaces de verificación", "EE. UU. / UE"],
                        ["Cloudflare", "DNS, protección, verificación antirrobots (Turnstile)", "Red global"],
                        ["{correo}", "Envío de correos", "EE. UU. / UE"],
                        ["Stripe", "Pagos con QR (responsable de los datos de pago)", "UE / EE. UU."],
                        ["Cloudinary", "Fotos de la carta (no guarda datos de clientes)", "EE. UU. / UE"],
                    ] } },
                ],
            },
            {
                id: "transferencias",
                title: "Transferencias internacionales",
                all: [{ p: "Algunos proveedores pueden tratar datos fuera del país, principalmente en Estados Unidos, y el soporte técnico puede acceder desde España, Argentina o Suiza." }],
                ES: [{ p: "Argentina y Suiza cuentan con decisión de adecuación de la Comisión Europea. Las transferencias a Estados Unidos se amparan en el Marco de Privacidad de Datos UE-EE. UU. cuando el proveedor está adherido, o en cláusulas contractuales tipo (artículos 45 y 46 RGPD)." }],
                CH: [{ p: "Los Estados de la Unión Europea y Argentina figuran en la lista de países con protección adecuada del Consejo Federal (anexo 1 DSV). Las transferencias a Estados Unidos se basan en el Swiss-U.S. Data Privacy Framework cuando el proveedor está certificado, o en cláusulas contractuales tipo reconocidas por el EDÖB (artículo 16 nDSG)." }],
            },
            {
                id: "derechos",
                title: "Tus derechos",
                all: [
                    { p: "Desde tu cuenta puedes corregir tus datos, dejar de recibir correos y borrar la cuenta. Además, escribiendo a {emailPrivacidad}, puedes pedir gratis:" },
                    { ul: [
                        "**Acceso:** saber qué datos tratamos.",
                        "**Rectificación** de datos inexactos.",
                        "**Supresión**, salvo lo que debamos conservar por ley.",
                        "**Oposición y limitación** del tratamiento, en los casos previstos por la ley.",
                        "**Portabilidad:** recibir tus datos en un formato estructurado.",
                        "**Retirar el consentimiento** de los datos opcionales, sin que afecte a lo tratado antes.",
                    ] },
                    { p: "Si hay dudas razonables sobre tu identidad, podremos pedirte información para confirmarla." },
                ],
                ES: [{ p: "Respondemos en un mes, ampliable dos meses en casos complejos. Puedes reclamar ante la **Agencia Española de Protección de Datos** (C/ Jorge Juan, 6, 28001 Madrid · [www.aepd.es](https://www.aepd.es))." }],
                CH: [{ p: "Puedes pedir información sobre tus datos (artículo 25 nDSG), su corrección o eliminación y su entrega en un formato electrónico habitual (artículo 28). La autoridad de control es el **Encargado Federal de Protección de Datos y de Transparencia** (EDÖB · [www.edoeb.admin.ch](https://www.edoeb.admin.ch))." }],
            },
            {
                id: "seguridad",
                title: "Seguridad",
                all: [
                    { p: "Conexión cifrada (HTTPS), sesión en una cookie que el código del navegador no puede leer, contraseñas gestionadas por Firebase, contraseña para las acciones sensibles de la cuenta, límites de intentos, equipos del local firmados y con clave por empleado, y registro de auditoría. Los importes y descuentos los calcula siempre el servidor." },
                    { p: "Si detectamos una brecha que afecte a datos personales, la notificaremos a la autoridad y a las personas afectadas cuando la ley lo exija." },
                ],
                ES: [{ p: "Notificación de brechas conforme a los artículos 33 y 34 RGPD." }],
                CH: [{ p: "Notificación de violaciones de la seguridad conforme al artículo 24 nDSG." }],
            },
            {
                id: "menores",
                title: "Menores de edad",
                all: [{ p: "La cuenta y el club son para mayores de 18 años. No recopilamos a sabiendas datos de menores." }],
            },
            {
                id: "cookies",
                title: "Cookies",
                all: [{ p: "El uso de cookies y del almacenamiento del navegador se explica en la [política de cookies]({cookies})." }],
            },
            {
                id: "versiones",
                title: "Cambios y versiones",
                all: [{ p: "La versión y la fecha figuran al principio de la página, y cada aceptación registra la versión vigente. Cuando cambia, se pide una nueva aceptación." }],
            },
        ],
    },

    en: {
        eyebrow: "Legal information",
        title: "Privacy policy",
        intro: "How {restaurante} handles the data of people using {web} and its app: which data, why, for how long, who it is shared with and your rights.",
        sections: [
            {
                id: "controller",
                title: "Data controller",
                all: [
                    { dl: [["Controller", "{titular} ({restaurante})"], ["Tax ID", "{idFiscal}"], ["Address", "{domicilio}"], ["Privacy contact", "{emailPrivacidad}"]] },
                    { p: "The sole controller of the data is {restaurante}: it decides which data is collected, why and for how long. {tecnico} ({tecnicoTitular}, Tax ID {tecnicoNif}) only builds and maintains the platform: during the {garantiaDias}-day technical warranty and, afterwards, while the monthly maintenance agreed with the restaurant is in force. If it needs to access data within that scope, it does so as a processor, solely to fix a technical issue, following the restaurant's instructions, and access is logged." },
                    { p: "{tecnico} does not use the data for its own purposes and, to the extent permitted by law, is not liable for processing, retention or leakage of data carried out or allowed by the restaurant, or for cyberattacks that may occur in the future. Data requests and complaints must be addressed to {restaurante} at {emailPrivacidad}." },
                ],
                ES: [{ p: "Regulation (EU) 2016/679 (GDPR) and Spanish Organic Law 3/2018 (LOPDGDD) apply." }],
                CH: [{ p: "The revised Federal Act on Data Protection (FADP), in force since 1 September 2023, and its Ordinance (DPO) apply." }],
            },
            {
                id: "data",
                title: "What data we process",
                all: [
                    { ul: [
                        "**Account:** email address, sign-up date and verification. Passwords are handled by Firebase Authentication (Google): the restaurant never sees or stores them.",
                        "**Club personal details:** first name, last name, phone and, if you choose, your birthday day and month (no year).",
                        "**Club:** visits, points, coupons, the history of those movements and at which table and venue they were used. The account QR code is stored only as an encrypted fingerprint and deleted within minutes.",
                        "**Orders and payments:** what was ordered at the table, amounts, payment method and refunds. If you pay by QR, card details are handled by Stripe; the email you give Stripe is used only to send your receipt and is not stored.",
                        "**Reservations:** name, phone, number of people, date and any notes you leave.",
                        "**Proof of acceptance:** version of each accepted document, date and time, IP address and browser; also each opt-in or opt-out of club emails.",
                        "**Security:** IP address, browser, failed sign-in attempts, the anti-bot check and technical server logs.",
                    ] },
                    { p: "If you tell us about an allergy or intolerance in a reservation, we use it only to serve you properly and it is deleted with the reservation. We do not build profiles or make automated decisions with legal effects." },
                ],
            },
            {
                id: "purposes",
                title: "Why we use it and for how long",
                all: [
                    { table: { head: ["Purpose", "Data", "Retention"], rows: [
                        ["Run the account", "Account and security", "Until you delete the account"],
                        ["Run the club (visits, points, coupons)", "Club data", "While you are a member. Leaving the club or deleting the account cancels balances and coupons"],
                        ["Send you club coupons and notices", "Email and club data", "Until you unsubscribe (in your account or via the link in each email)"],
                        ["Serve the table and take payment", "Orders and payments", "Table bill and orders: 30 days. Sales and payments: as long as accounting and tax law requires"],
                        ["Reservations", "Reservations", "Up to 30 days after the date (the restaurant may set less)"],
                        ["Prevent the welcome gift being claimed twice", "Phone fingerprint", "While the programme is active, even after deleting the account. It cannot reveal the number"],
                        ["Prove acceptance of legal documents", "Proof of acceptance", "While the account exists, plus the limitation period"],
                        ["Security and fraud prevention", "Security and club history", "Logs: short periods. Incidents: as long as needed to investigate"],
                    ] } },
                    { p: "Deleting the account removes your club personal details and your login. Club movements and sales are kept without data that identifies you, as part of the restaurant's accounts." },
                ],
                ES: [
                    { h: "Legal basis (GDPR)" },
                    { table: { head: ["Purpose", "Legal basis"], rows: [
                        ["Account, club, table, payments and reservations", "Performance of the contract you accept (art. 6(1)(b))"],
                        ["Club emails", "Customer relationship within the club itself, with opt-out at any time (art. 6(1)(b) and (f) GDPR and art. 21.2 LSSI-CE)"],
                        ["Birthday and reservation notes", "Consent: optional data (art. 6(1)(a) and, for health data, art. 9(2)(a))"],
                        ["Sales and payments", "Legal obligation (art. 6(1)(c)): Commercial Code (6 years) and tax rules"],
                        ["Proof of acceptance, security and fraud prevention", "Accountability and legitimate interest (arts. 5(2) and 6(1)(f))"],
                    ] } },
                ],
                CH: [{ p: "We process data in line with the FADP principles (lawfulness, good faith, proportionality, purpose limitation and transparency), based on the contract, your consent for optional data and overriding interests such as security and fraud prevention (articles 6 and 31 FADP). Sales and payment records are kept for 10 years (article 958f of the Code of Obligations)." }],
            },
            {
                id: "emails",
                title: "Club emails",
                all: [{ p: "When you join the club you receive the programme's coupons and notices by email (welcome, birthday, rewards and “we miss you”). Every email has a one-click unsubscribe link, and you can also unsubscribe in your account. Unsubscribing does not remove you from the club: coupons still appear in your account. You also receive emails needed for your account (verification, password change) and, if you pay by QR, your receipt." }],
                ES: [{ p: "Under article 21 of the LSSI-CE, we only send communications about the programme you joined, and you can object free of charge in every message." }],
                CH: [{ p: "Under article 3(1)(o) UWG, we only send communications about the programme you joined, identifying the sender and offering a simple, free way to unsubscribe." }],
            },
            {
                id: "recipients",
                title: "Who we share data with",
                all: [
                    { p: "We do not sell or share data. We only disclose it to authorities where the law requires and to these providers, who process it on the restaurant's behalf and only to provide the service:" },
                    { table: { head: ["Provider", "Service", "Location"], rows: [
                        ["{tecnico}", "Platform development and technical maintenance (processor; accesses data only when needed for a technical issue)", "Spain / Argentina / Switzerland"],
                        ["MongoDB Atlas", "Database", "{region}"],
                        ["Render", "Web and app server", "{region}"],
                        ["Google Firebase", "Sign-in and verification links", "USA / EU"],
                        ["Cloudflare", "DNS, protection, anti-bot check (Turnstile)", "Global network"],
                        ["{correo}", "Email delivery", "USA / EU"],
                        ["Stripe", "QR payments (controller for payment data)", "EU / USA"],
                        ["Cloudinary", "Menu photos (stores no customer data)", "USA / EU"],
                    ] } },
                ],
            },
            {
                id: "transfers",
                title: "International transfers",
                all: [{ p: "Some providers may process data outside the country, mainly in the United States, and technical support may access it from Spain, Argentina or Switzerland." }],
                ES: [{ p: "Argentina and Switzerland benefit from European Commission adequacy decisions. Transfers to the United States rely on the EU-U.S. Data Privacy Framework where the provider is certified, or on standard contractual clauses (articles 45 and 46 GDPR)." }],
                CH: [{ p: "EU member states and Argentina are on the Federal Council's list of countries with adequate protection (Annex 1 DPO). Transfers to the United States rely on the Swiss-U.S. Data Privacy Framework where the provider is certified, or on standard contractual clauses recognised by the FDPIC (article 16 FADP)." }],
            },
            {
                id: "rights",
                title: "Your rights",
                all: [
                    { p: "In your account you can correct your details, stop receiving emails and delete the account. You can also write to {emailPrivacidad} to request, free of charge:" },
                    { ul: [
                        "**Access:** find out what data we process.",
                        "**Rectification** of inaccurate data.",
                        "**Erasure**, except what we must keep by law.",
                        "**Objection and restriction** of processing, where the law provides.",
                        "**Portability:** receive your data in a structured format.",
                        "**Withdrawal of consent** for optional data, without affecting earlier processing.",
                    ] },
                    { p: "If there is reasonable doubt about your identity, we may ask for information to confirm it." },
                ],
                ES: [{ p: "We reply within one month, extendable by two months in complex cases. You can complain to the **Spanish Data Protection Agency** (C/ Jorge Juan, 6, 28001 Madrid · [www.aepd.es](https://www.aepd.es))." }],
                CH: [{ p: "You can request information about your data (article 25 FADP), its correction or deletion, and its delivery in a common electronic format (article 28). The supervisory authority is the **Federal Data Protection and Information Commissioner** (FDPIC · [www.edoeb.admin.ch](https://www.edoeb.admin.ch))." }],
            },
            {
                id: "security",
                title: "Security",
                all: [
                    { p: "Encrypted connection (HTTPS), a session cookie that browser scripts cannot read, passwords handled by Firebase, password confirmation for sensitive account actions, attempt limits, signed venue devices with a PIN per employee, and audit logs. Amounts and discounts are always calculated by the server." },
                    { p: "If we detect a breach affecting personal data, we will notify the authority and the people affected where the law requires." },
                ],
                ES: [{ p: "Breach notification under articles 33 and 34 GDPR." }],
                CH: [{ p: "Notification of data security breaches under article 24 FADP." }],
            },
            {
                id: "minors",
                title: "Minors",
                all: [{ p: "The account and the club are for people over 18. We do not knowingly collect data from minors." }],
            },
            {
                id: "cookies",
                title: "Cookies",
                all: [{ p: "Our use of cookies and browser storage is explained in the [cookie policy]({cookies})." }],
            },
            {
                id: "versions",
                title: "Changes and versions",
                all: [{ p: "The version and date appear at the top of the page, and each acceptance records the version in force. When it changes, a new acceptance is requested." }],
            },
        ],
    },

    de: {
        eyebrow: "Rechtliches",
        title: "Datenschutzerklärung",
        intro: "Wie {restaurante} die Daten der Nutzerinnen und Nutzer von {web} und der App bearbeitet: welche Daten, wozu, wie lange, an wen sie gehen und welche Rechte Sie haben.",
        sections: [
            {
                id: "verantwortlich",
                title: "Verantwortliche Stelle",
                all: [
                    { dl: [["Verantwortlich", "{titular} ({restaurante})"], ["Steuernummer / UID", "{idFiscal}"], ["Adresse", "{domicilio}"], ["Kontakt Datenschutz", "{emailPrivacidad}"]] },
                    { p: "Allein verantwortlich für die Daten ist {restaurante}: Es entscheidet, welche Daten wozu und wie lange erhoben werden. {tecnico} ({tecnicoTitular}, NIF {tecnicoNif}) entwickelt und wartet nur die Plattform: während der technischen Garantie von {garantiaDias} Tagen und danach, solange die mit dem Restaurant vereinbarte monatliche Wartung läuft. Muss sie dabei auf Daten zugreifen, tut sie dies als Auftragsbearbeiterin, nur zur Behebung eines technischen Problems, nach Weisung des Restaurants und protokolliert." },
                    { p: "{tecnico} verwendet die Daten nicht für eigene Zwecke und haftet, soweit gesetzlich zulässig, nicht für Bearbeitung, Aufbewahrung oder Abfliessen von Daten, die das Restaurant vornimmt oder zulässt, noch für künftige Cyberangriffe. Anfragen und Beschwerden zu Daten richten Sie an {restaurante} unter {emailPrivacidad}." },
                ],
                ES: [{ p: "Es gelten die Verordnung (EU) 2016/679 (DSGVO) und das spanische Organgesetz 3/2018 (LOPDGDD)." }],
                CH: [{ p: "Es gelten das revidierte Datenschutzgesetz (DSG), in Kraft seit 1. September 2023, und die Datenschutzverordnung (DSV)." }],
            },
            {
                id: "daten",
                title: "Welche Daten wir bearbeiten",
                all: [
                    { ul: [
                        "**Konto:** E-Mail-Adresse, Registrierungsdatum und Bestätigung. Passwörter verwaltet Firebase Authentication (Google): Das Restaurant sieht oder speichert sie nie.",
                        "**Persönliche Clubangaben:** Vorname, Nachname, Telefon und, falls gewünscht, Tag und Monat des Geburtstags (ohne Jahr).",
                        "**Club:** Besuche, Punkte, Gutscheine, deren Verlauf sowie an welchem Tisch und in welchem Lokal sie eingelöst wurden. Der QR-Code des Kontos wird nur als verschlüsselter Fingerabdruck gespeichert und nach wenigen Minuten gelöscht.",
                        "**Konsumation und Zahlungen:** Bestelltes, Beträge, Zahlungsart und Rückerstattungen. Bei Zahlung per QR verarbeitet Stripe die Kartendaten; die bei Stripe angegebene E-Mail dient nur dem Beleg und wird nicht gespeichert.",
                        "**Reservationen:** Name, Telefon, Personenzahl, Datum und Ihre Notizen.",
                        "**Nachweis der Zustimmung:** Version jedes akzeptierten Dokuments, Datum und Uhrzeit, IP-Adresse und Browser; ebenso jede An- oder Abmeldung der Club-E-Mails.",
                        "**Sicherheit:** IP-Adresse, Browser, fehlgeschlagene Anmeldeversuche, die Anti-Bot-Prüfung und technische Serverprotokolle.",
                    ] },
                    { p: "Teilen Sie uns bei einer Reservation eine Allergie oder Unverträglichkeit mit, verwenden wir sie nur, um Sie richtig zu bedienen, und löschen sie mit der Reservation. Wir erstellen keine Profile und treffen keine automatisierten Einzelentscheidungen mit Rechtswirkung." },
                ],
            },
            {
                id: "zwecke",
                title: "Wozu wir sie verwenden und wie lange",
                all: [
                    { table: { head: ["Zweck", "Daten", "Aufbewahrung"], rows: [
                        ["Konto betreiben", "Konto und Sicherheit", "Bis Sie das Konto löschen"],
                        ["Club betreiben (Besuche, Punkte, Gutscheine)", "Clubdaten", "Solange Sie Mitglied sind. Austritt oder Kontolöschung annulliert Guthaben und Gutscheine"],
                        ["Gutscheine und Mitteilungen des Clubs senden", "E-Mail und Clubdaten", "Bis zur Abmeldung (im Konto oder über den Link in jeder E-Mail)"],
                        ["Tisch bedienen und kassieren", "Konsumation und Zahlungen", "Tischrechnung und Bestellungen: 30 Tage. Verkäufe und Zahlungen: so lange wie Buchführungs- und Steuerrecht es verlangen"],
                        ["Reservationen", "Reservationen", "Bis 30 Tage nach dem Datum (das Restaurant kann weniger festlegen)"],
                        ["Doppelte Willkommensgutscheine verhindern", "Fingerabdruck der Telefonnummer", "Solange das Programm besteht, auch nach Kontolöschung. Die Nummer lässt sich daraus nicht ermitteln"],
                        ["Zustimmung zu Rechtsdokumenten nachweisen", "Nachweis der Zustimmung", "Solange das Konto besteht, zuzüglich Verjährungsfrist"],
                        ["Sicherheit und Betrugsprävention", "Sicherheit und Clubverlauf", "Protokolle: kurze Fristen. Vorfälle: so lange wie für die Abklärung nötig"],
                    ] } },
                    { p: "Mit der Kontolöschung werden Ihre persönlichen Clubangaben und Ihr Login gelöscht. Clubbewegungen und Verkäufe bleiben ohne identifizierende Angaben als Teil der Buchhaltung des Restaurants erhalten." },
                ],
                ES: [
                    { h: "Rechtsgrundlage (DSGVO)" },
                    { table: { head: ["Zweck", "Rechtsgrundlage"], rows: [
                        ["Konto, Club, Tisch, Zahlungen und Reservationen", "Erfüllung des akzeptierten Vertrags (Art. 6 Abs. 1 lit. b)"],
                        ["Club-E-Mails", "Kundenbeziehung im Rahmen des Clubs, jederzeit abbestellbar (Art. 6 Abs. 1 lit. b und f DSGVO und Art. 21.2 LSSI-CE)"],
                        ["Geburtstag und Reservationsnotizen", "Einwilligung: freiwillige Angaben (Art. 6 Abs. 1 lit. a und bei Gesundheitsdaten Art. 9 Abs. 2 lit. a)"],
                        ["Verkäufe und Zahlungen", "Rechtliche Verpflichtung (Art. 6 Abs. 1 lit. c): Handelsgesetzbuch (6 Jahre) und Steuerrecht"],
                        ["Zustimmungsnachweis, Sicherheit und Betrugsprävention", "Rechenschaftspflicht und berechtigtes Interesse (Art. 5 Abs. 2 und 6 Abs. 1 lit. f)"],
                    ] } },
                ],
                CH: [{ p: "Wir bearbeiten Daten nach den Grundsätzen des DSG (Rechtmässigkeit, Treu und Glauben, Verhältnismässigkeit, Zweckbindung und Transparenz), gestützt auf den Vertrag, Ihre Einwilligung für freiwillige Angaben und überwiegende Interessen wie Sicherheit und Betrugsprävention (Art. 6 und 31 DSG). Verkäufe und Zahlungen werden 10 Jahre aufbewahrt (Art. 958f OR)." }],
            },
            {
                id: "emails",
                title: "Club-E-Mails",
                all: [{ p: "Mit dem Clubbeitritt erhalten Sie Gutscheine und Mitteilungen des Programms per E-Mail (Willkommen, Geburtstag, Prämien und «Wir vermissen Sie»). Jede E-Mail enthält einen Abmeldelink mit einem Klick; abmelden können Sie sich auch im Konto. Die Abmeldung beendet die Mitgliedschaft nicht: Gutscheine erscheinen weiterhin im Konto. Zudem erhalten Sie die für das Konto nötigen E-Mails (Bestätigung, Passwortänderung) und bei QR-Zahlung den Beleg." }],
                ES: [{ p: "Gemäss Art. 21 LSSI-CE senden wir nur Mitteilungen zum Programm, dem Sie beigetreten sind, und Sie können in jeder Nachricht kostenlos widersprechen." }],
                CH: [{ p: "Gemäss Art. 3 Abs. 1 lit. o UWG senden wir nur Mitteilungen zum Programm, dem Sie beigetreten sind, mit Angabe des Absenders und einer einfachen, kostenlosen Abmeldemöglichkeit." }],
            },
            {
                id: "empfaenger",
                title: "An wen wir Daten weitergeben",
                all: [
                    { p: "Wir verkaufen keine Daten und geben sie nicht weiter. Wir übermitteln sie nur Behörden, wenn das Gesetz es verlangt, und diesen Anbietern, die sie im Auftrag des Restaurants und nur zur Leistungserbringung bearbeiten:" },
                    { table: { head: ["Anbieter", "Leistung", "Standort"], rows: [
                        ["{tecnico}", "Entwicklung und technische Wartung der Plattform (Auftragsbearbeiterin; Zugriff nur bei technischen Problemen)", "Spanien / Argentinien / Schweiz"],
                        ["MongoDB Atlas", "Datenbank", "{region}"],
                        ["Render", "Server von Website und App", "{region}"],
                        ["Google Firebase", "Anmeldung und Bestätigungslinks", "USA / EU"],
                        ["Cloudflare", "DNS, Schutz, Anti-Bot-Prüfung (Turnstile)", "Globales Netzwerk"],
                        ["{correo}", "E-Mail-Versand", "USA / EU"],
                        ["Stripe", "QR-Zahlungen (verantwortlich für Zahlungsdaten)", "EU / USA"],
                        ["Cloudinary", "Fotos der Karte (keine Kundendaten)", "USA / EU"],
                    ] } },
                ],
            },
            {
                id: "ausland",
                title: "Bekanntgabe ins Ausland",
                all: [{ p: "Einige Anbieter können Daten ausserhalb des Landes bearbeiten, vor allem in den USA; der technische Support kann aus Spanien, Argentinien oder der Schweiz zugreifen." }],
                ES: [{ p: "Für Argentinien und die Schweiz bestehen Angemessenheitsbeschlüsse der Europäischen Kommission. Übermittlungen in die USA stützen sich auf das EU-U.S. Data Privacy Framework, wenn der Anbieter zertifiziert ist, oder auf Standardvertragsklauseln (Art. 45 und 46 DSGVO)." }],
                CH: [{ p: "Die EU-Staaten und Argentinien stehen auf der Liste der Staaten mit angemessenem Datenschutz des Bundesrates (Anhang 1 DSV). Übermittlungen in die USA stützen sich auf das Swiss-U.S. Data Privacy Framework, wenn der Anbieter zertifiziert ist, oder auf vom EDÖB anerkannte Standardvertragsklauseln (Art. 16 DSG)." }],
            },
            {
                id: "rechte",
                title: "Ihre Rechte",
                all: [
                    { p: "Im Konto können Sie Ihre Angaben berichtigen, E-Mails abbestellen und das Konto löschen. Zudem können Sie per E-Mail an {emailPrivacidad} kostenlos verlangen:" },
                    { ul: [
                        "**Auskunft:** welche Daten wir bearbeiten.",
                        "**Berichtigung** unrichtiger Daten.",
                        "**Löschung**, soweit keine gesetzliche Aufbewahrungspflicht besteht.",
                        "**Widerspruch und Einschränkung** der Bearbeitung, wo das Gesetz es vorsieht.",
                        "**Datenherausgabe** in einem strukturierten Format.",
                        "**Widerruf der Einwilligung** für freiwillige Angaben, ohne Wirkung auf frühere Bearbeitungen.",
                    ] },
                    { p: "Bei begründeten Zweifeln an Ihrer Identität können wir zusätzliche Angaben verlangen." },
                ],
                ES: [{ p: "Wir antworten innert eines Monats, in komplexen Fällen verlängerbar um zwei Monate. Beschwerden sind bei der **spanischen Datenschutzbehörde** möglich (AEPD, C/ Jorge Juan, 6, 28001 Madrid · [www.aepd.es](https://www.aepd.es))." }],
                CH: [{ p: "Sie können Auskunft über Ihre Daten verlangen (Art. 25 DSG), deren Berichtigung oder Löschung sowie die Herausgabe in einem gängigen elektronischen Format (Art. 28 DSG). Aufsichtsbehörde ist der **Eidgenössische Datenschutz- und Öffentlichkeitsbeauftragte** (EDÖB · [www.edoeb.admin.ch](https://www.edoeb.admin.ch))." }],
            },
            {
                id: "sicherheit",
                title: "Sicherheit",
                all: [
                    { p: "Verschlüsselte Verbindung (HTTPS), ein Sitzungs-Cookie, das Skripte im Browser nicht lesen können, von Firebase verwaltete Passwörter, Passwortbestätigung für heikle Kontoaktionen, Versuchslimits, signierte Geräte im Lokal mit PIN pro Mitarbeitende und Audit-Protokolle. Beträge und Rabatte berechnet immer der Server." },
                    { p: "Stellen wir eine Verletzung der Datensicherheit fest, melden wir sie der Behörde und den Betroffenen, soweit das Gesetz es verlangt." },
                ],
                ES: [{ p: "Meldung von Datenschutzverletzungen nach Art. 33 und 34 DSGVO." }],
                CH: [{ p: "Meldung von Verletzungen der Datensicherheit nach Art. 24 DSG." }],
            },
            {
                id: "minderjaehrige",
                title: "Minderjährige",
                all: [{ p: "Konto und Club sind für volljährige Personen. Wir erheben nicht wissentlich Daten von Minderjährigen." }],
            },
            {
                id: "cookies",
                title: "Cookies",
                all: [{ p: "Die Verwendung von Cookies und Browser-Speicher erklären wir in der [Cookie-Richtlinie]({cookies})." }],
            },
            {
                id: "versionen",
                title: "Änderungen und Versionen",
                all: [{ p: "Version und Datum stehen oben auf der Seite; bei jeder Zustimmung wird die geltende Version gespeichert. Bei Änderungen bitten wir erneut um Zustimmung." }],
            },
        ],
    },
};

const PoliticaPrivacidad = () => (
    <LegalPage docKey="privacy" docs={DOCS} version={PRIVACY_VERSION} updated={PRIVACY_UPDATED} />
);

export default PoliticaPrivacidad;