import LegalPage, { type LegalDoc, type LegalLang } from "./LegalPage";

/* ═══════════════════════════════════════════════════════════════════════════
   TÉRMINOS Y CONDICIONES — /policy-terms (web y app del restaurante)
   ─────────────────────────────────────────────────────────────────────────
   Cubre la cuenta del cliente, el club de fidelización (visitas, puntos y
   cupones), las reservas, los pagos en la mesa (QR de Stripe) y los alérgenos.
   El país lo define PAIS en legalInfo.ts; los datos fiscales salen del .env.
   ⚠️ Si cambiás cualquier texto de este archivo:
      1. Subí TERMS_VERSION (y TERMS_UPDATED).
      2. Poné la MISMA versión en LEGAL_DOCUMENTS.terms del back.
   ═══════════════════════════════════════════════════════════════════════════ */
export const TERMS_VERSION = "3.1";
export const TERMS_UPDATED = "2026-12-02";

const DOCS: Record<LegalLang, LegalDoc> = {
    es: {
        eyebrow: "Información legal",
        title: "Términos y condiciones",
        intro: "Condiciones que regulan el uso de {web} y de la app de {restaurante}: la cuenta de cliente, el club de fidelización, las reservas y los pagos en el local. Al crear una cuenta o unirte al club las aceptas expresamente.",
        sections: [
            {
                id: "titular",
                title: "Titular",
                all: [
                    { dl: [["Restaurante", "{restaurante}"], ["Titular", "{titular}"], ["Identificación fiscal", "{idFiscal}"], ["Domicilio", "{domicilio}"], ["Registro", "{registro}"], ["Correo electrónico", "{email}"], ["Teléfono", "{telefono}"], ["Sitio web", "{web}"]] },
                ],
                ES: [{ p: "Datos facilitados en cumplimiento del artículo 10 de la Ley 34/2002, de servicios de la sociedad de la información y de comercio electrónico (LSSI-CE)." }],
                CH: [{ p: "Datos facilitados conforme al artículo 3, apartado 1, letra s, de la Ley federal contra la competencia desleal (UWG)." }],
            },
            {
                id: "objeto",
                title: "Objeto y aceptación",
                all: [
                    { p: "Estos términos se aplican a quien navega el sitio o la app («Usuario») y a quien crea una cuenta («Cliente»). Para crear una cuenta y para unirse al club hay que aceptar expresamente estos términos, la [política de privacidad]({privacidad}) y la [política de cookies]({cookies}). Cada aceptación queda registrada con la versión, la fecha, la dirección IP y el navegador." },
                    { p: "Cuando cambia una versión, se pide una nueva aceptación para seguir usando la cuenta. El servicio lo presta {restaurante}, que es quien responde ante el Cliente." },
                ],
            },
            {
                id: "proveedor",
                title: "Proveedor técnico de la plataforma",
                all: [
                    { p: "La plataforma (software de gestión de restaurante: sala, cocina, caja, reservas, club y cobros) la desarrolla **{tecnico}** por encargo de {restaurante}. {tecnico} no presta el servicio de restauración, no vende ni cobra nada a los clientes y no decide qué datos se recogen ni para qué." },
                    { dl: [["Proveedor técnico", "{tecnico}"], ["Titular", "{tecnicoTitular}"], ["NIF", "{tecnicoNif}"], ["Domicilio fiscal", "{tecnicoDomicilio}"], ["Correo electrónico", "{tecnicoEmail}"], ["Sitio web", "{tecnicoWeb}"]] },
                    { ul: [
                        "**Alcance:** {tecnico} se encarga únicamente del desarrollo de la plataforma y de su mantenimiento técnico.",
                        "**Garantía técnica:** {garantiaDias} días desde el lanzamiento, para corregir errores del software. Después, el mantenimiento se presta solo mediante la cuota mensual acordada previamente con {restaurante}.",
                        "**Datos:** el responsable de los datos personales es {restaurante}. Ni durante la garantía ni durante el mantenimiento pago {tecnico} responde por el uso, el tratamiento, la conservación o la filtración de los datos que haga o permita el restaurante, ni por ataques informáticos o incidentes de ciberseguridad que puedan ocurrir en el futuro.",
                        "**Cobros:** {tecnico} no interviene ni responde por los cobros, devoluciones, importes, propinas o medios de pago gestionados con la plataforma (incluido Stripe), que son responsabilidad de {restaurante}.",
                        "**Uso:** {tecnico} no responde por el mal uso de la plataforma ni por su uso para fines distintos de aquellos para los que fue desarrollada (gestión de un restaurante).",
                    ] },
                    { note: "Las exclusiones anteriores se aplican en la medida máxima que permita la ley aplicable. No limitan la responsabilidad por dolo o culpa grave ni los derechos que la ley reconoce de forma imperativa a los consumidores y a los titulares de los datos. Cualquier reclamación sobre el servicio, los cobros o los datos se dirige a {restaurante}." },
                ],
            },
            {
                id: "cuenta",
                title: "Cuenta de cliente",
                all: [
                    { ul: [
                        "La cuenta es personal e intransferible: una por persona. Hay que ser mayor de 18 años.",
                        "Para activarla hay que confirmar el correo electrónico. La contraseña debe tener al menos 10 caracteres, una mayúscula, un número y un símbolo, y no se comparte con nadie: el personal del restaurante nunca la pide.",
                        "El registro está protegido contra robots (Cloudflare Turnstile) y con límites de intentos.",
                        "Desde la cuenta se pueden cambiar los datos personales y la contraseña, dejar de recibir correos y **borrar la cuenta**. Las acciones sensibles piden la contraseña otra vez.",
                        "Si hay indicios de fraude o de uso indebido, el restaurante puede suspender la cuenta, avisando al Cliente salvo que la ley o la seguridad lo impidan.",
                    ] },
                ],
            },
            {
                id: "club",
                title: "Club de fidelización",
                all: [
                    { p: "El club es **gratuito** y voluntario. Para entrar hay que tener la cuenta verificada, completar nombre, apellido y teléfono, y aceptar los tres documentos legales. Las reglas concretas (cuántas visitas para un premio, el valor de los puntos, los topes y los vencimientos) se muestran siempre en la cuenta del Cliente y forman parte de estas condiciones." },
                    { ul: [
                        "**Visitas:** se suma como máximo una por día, al cerrar una mesa pagada que alcance el consumo mínimo. Las suma el sistema, no el personal. Al llegar a la meta se emite el premio y la tarjeta vuelve a cero.",
                        "**Puntos:** se calculan solo sobre lo efectivamente cobrado, sin propinas. Una devolución resta los puntos correspondientes.",
                        "**Cupones:** de bienvenida (uno por persona y por teléfono, para siempre), de cumpleaños (uno por año, si se cargó la fecha) y de «te echamos de menos». Pueden tener consumo mínimo, tope y fecha de vencimiento.",
                        "**Un solo descuento por cuenta:** cupones y puntos no son acumulables entre sí ni con otras promociones o rebajas de precio. Se aplican antes del primer cobro.",
                        "El cupón de un producto solo se usa si ese producto está en la cuenta.",
                        "Para usar el club hay que mostrar en la mesa el QR de la cuenta, que dura 2 minutos y sirve una sola vez.",
                        "Visitas, puntos y cupones son personales, no tienen valor en dinero, no se canjean por efectivo ni se transfieren.",
                        "Al salir del club o borrar la cuenta se pierden las visitas, los puntos y los cupones sin usar.",
                    ] },
                    { p: "El restaurante puede modificar o terminar el programa avisando en la cuenta con al menos 15 días de antelación. Los cupones ya emitidos se respetan hasta su vencimiento. Cualquier manipulación o fraude (cuentas repetidas, uso de QR ajenos, acuerdos con el personal) permite anular lo obtenido de forma indebida." },
                    { p: "Al unirse al club, el Cliente recibe por correo los cupones y avisos del programa. Puede darse de baja en cualquier momento desde su cuenta o con el enlace de cada correo, sin perder el club." },
                ],
            },
            {
                id: "reservas",
                title: "Reservas",
                all: [
                    { ul: [
                        "La reserva es para la fecha, hora y cantidad de personas confirmadas. Si se necesita cambiarla, hay que avisar al restaurante lo antes posible.",
                        "La mesa se guarda un tiempo prudencial después de la hora. Pasado ese tiempo, la reserva puede marcarse como «no vino» y la mesa se libera.",
                        "Los menús especiales de eventos tienen precio cerrado por persona; los extras se cobran aparte.",
                    ] },
                ],
            },
            {
                id: "pagos",
                title: "Precios y pagos",
                all: [
                    { p: "Los precios de la carta incluyen los impuestos aplicables. El total lo calcula siempre el sistema del restaurante. Se puede pagar en efectivo, con tarjeta en el datáfono del local o con el QR de la mesa, que lleva a una página de pago de **Stripe**: los datos de la tarjeta los trata Stripe y el restaurante nunca los ve." },
                    { p: "El comprobante que llega por correo después de pagar con QR no es una factura; la factura se pide en el local. Las propinas son voluntarias." },
                    { p: "Las devoluciones (totales o parciales) las hace la caja del restaurante y vuelven al mismo medio de pago. Las de Stripe pueden tardar unos días en verse en la tarjeta según el banco." },
                ],
                ES: [{ p: "Precios con el IVA incluido." }],
                CH: [{ p: "Precios en francos suizos con el IVA (MWST) incluido." }],
            },
            {
                id: "alergenos",
                title: "Alérgenos e información alimentaria",
                all: [
                    { p: "La carta indica los alérgenos de cada plato. Si tienes una alergia o intolerancia, avísalo al personal antes de pedir. Aunque se toman precauciones, en una cocina compartida no se puede descartar por completo la presencia de trazas." },
                ],
                ES: [{ p: "Información conforme al Reglamento (UE) 1169/2011 sobre la información alimentaria facilitada al consumidor y al Real Decreto 126/2015." }],
                CH: [{ p: "Información conforme a la Ordenanza del DFI sobre la información de los productos alimenticios (LIV) y a la legislación suiza de productos alimenticios." }],
            },
            {
                id: "desistimiento",
                title: "Derecho de desistimiento",
                all: [{ p: "El club es gratuito y se puede abandonar en cualquier momento, sin costo." }],
                ES: [{ p: "Los servicios de restauración con fecha determinada (como una reserva) y los alimentos que se deterioran con rapidez están excluidos del derecho de desistimiento (artículo 103, letras d y l, del texto refundido de la Ley General para la Defensa de los Consumidores y Usuarios). Esto no limita los derechos de garantía si algo no es conforme." }],
                CH: [{ p: "El derecho suizo no prevé un derecho general de revocación para los contratos celebrados por internet. Se aplican estos términos y el Código de Obligaciones suizo (OR)." }],
            },
            {
                id: "uso",
                title: "Uso correcto",
                all: [
                    { p: "No está permitido usar el sitio o la app de forma ilícita, intentar acceder a datos de otras personas, automatizar registros, manipular precios, cupones o puntos, ni vulnerar la seguridad del servicio. Los intentos quedan registrados y pueden suponer la suspensión de la cuenta." },
                ],
            },
            {
                id: "propiedad",
                title: "Propiedad intelectual",
                all: [{ p: "Los textos, fotos, logos y diseño del contenido pertenecen a {restaurante} o a sus licenciantes. El software es de {tecnico}, que lo licencia al restaurante. No se pueden copiar ni reutilizar sin autorización." }],
            },
            {
                id: "responsabilidad",
                title: "Responsabilidad",
                all: [
                    { p: "El restaurante procura que el sitio y la app funcionen sin interrupciones, pero puede haber pausas por mantenimiento o por fallos de terceros (alojamiento, internet, Stripe). No responde por daños derivados de un uso contrario a estos términos." },
                ],
                ES: [{ p: "En las relaciones con consumidores no se excluye ni limita la responsabilidad en los casos en que lo prohíbe el texto refundido de la Ley General para la Defensa de los Consumidores y Usuarios." }],
                CH: [{ p: "La limitación no alcanza a los daños causados con dolo o negligencia grave (artículo 100 del Código de Obligaciones suizo)." }],
            },
            {
                id: "ley",
                title: "Ley aplicable y reclamaciones",
                all: [{ p: "Las consultas y reclamaciones se atienden en {email}. Respondemos lo antes posible y como máximo en un mes." }],
                ES: [{ p: "Se aplica la legislación española. Si el Cliente es consumidor, son competentes los juzgados de su domicilio; también puede acudir a los servicios de consumo de su comunidad autónoma y solicitar hojas de reclamaciones en el local. Para empresas, los juzgados de {jurisdiccion}." }],
                CH: [{ p: "Se aplica el derecho suizo. Si el Cliente es consumidor, puede demandar ante los tribunales de su domicilio; en los demás casos son competentes los tribunales de {jurisdiccion}." }],
            },
            {
                id: "versiones",
                title: "Modificaciones y versiones",
                all: [{ p: "Cada versión indica su número y su fecha al principio de la página. Cuando cambia, se pide una nueva aceptación a los usuarios con sesión iniciada." }],
            },
        ],
    },

    en: {
        eyebrow: "Legal information",
        title: "Terms and conditions",
        intro: "Terms governing the use of {web} and the {restaurante} app: the customer account, the loyalty club, reservations and payments at the venue. You expressly accept them when you create an account or join the club.",
        sections: [
            {
                id: "owner",
                title: "Owner",
                all: [{ dl: [["Restaurant", "{restaurante}"], ["Owner", "{titular}"], ["Tax ID", "{idFiscal}"], ["Address", "{domicilio}"], ["Register", "{registro}"], ["Email", "{email}"], ["Phone", "{telefono}"], ["Website", "{web}"]] }],
                ES: [{ p: "Information provided under article 10 of Spanish Law 34/2002 on information society services and electronic commerce (LSSI-CE)." }],
                CH: [{ p: "Information provided under article 3(1)(s) of the Swiss Federal Act against Unfair Competition (UWG)." }],
            },
            {
                id: "scope",
                title: "Purpose and acceptance",
                all: [
                    { p: "These terms apply to anyone browsing the site or app (“User”) and to anyone with an account (“Customer”). Creating an account and joining the club require express acceptance of these terms, the [privacy policy]({privacidad}) and the [cookie policy]({cookies}). Each acceptance is recorded with the version, date, IP address and browser." },
                    { p: "When a version changes, a new acceptance is requested to keep using the account. The service is provided by {restaurante}, which is responsible to the Customer." },
                ],
            },
            {
                id: "provider",
                title: "Platform technology provider",
                all: [
                    { p: "The platform (restaurant management software: floor, kitchen, till, reservations, club and payments) is built by **{tecnico}** on behalf of {restaurante}. {tecnico} does not provide the restaurant service, does not sell or charge anything to customers and does not decide which data is collected or why." },
                    { dl: [["Technology provider", "{tecnico}"], ["Owner", "{tecnicoTitular}"], ["Tax ID (NIF)", "{tecnicoNif}"], ["Registered address", "{tecnicoDomicilio}"], ["Email", "{tecnicoEmail}"], ["Website", "{tecnicoWeb}"]] },
                    { ul: [
                        "**Scope:** {tecnico} is responsible only for developing the platform and its technical maintenance.",
                        "**Technical warranty:** {garantiaDias} days from launch, to fix software bugs. After that, maintenance is provided only under the monthly fee agreed in advance with {restaurante}.",
                        "**Data:** the controller of personal data is {restaurante}. Neither during the warranty nor during paid maintenance is {tecnico} liable for the use, processing, retention or leakage of data carried out or allowed by the restaurant, or for cyberattacks or security incidents that may occur in the future.",
                        "**Payments:** {tecnico} is not involved in and is not liable for payments, refunds, amounts, tips or payment methods handled through the platform (including Stripe), which are the responsibility of {restaurante}.",
                        "**Use:** {tecnico} is not liable for misuse of the platform or its use for purposes other than those it was built for (running a restaurant).",
                    ] },
                    { note: "The above exclusions apply to the fullest extent permitted by applicable law. They do not limit liability for wilful misconduct or gross negligence, nor the mandatory rights the law grants consumers and data subjects. Any claim about the service, payments or data must be addressed to {restaurante}." },
                ],
            },
            {
                id: "account",
                title: "Customer account",
                all: [{ ul: [
                    "The account is personal and non-transferable: one per person. You must be over 18.",
                    "To activate it you must confirm your email. The password must have at least 10 characters, an uppercase letter, a number and a symbol, and must not be shared: restaurant staff will never ask for it.",
                    "Sign-up is protected against bots (Cloudflare Turnstile) and has attempt limits.",
                    "From the account you can update your details and password, stop receiving emails and **delete your account**. Sensitive actions ask for your password again.",
                    "If there are signs of fraud or misuse, the restaurant may suspend the account, notifying the Customer unless the law or security prevents it.",
                ] }],
            },
            {
                id: "club",
                title: "Loyalty club",
                all: [
                    { p: "The club is **free** and voluntary. To join you need a verified account, your first name, last name and phone number, and acceptance of the three legal documents. The specific rules (visits needed for a reward, point value, caps and expiry dates) are always shown in the Customer's account and form part of these terms." },
                    { ul: [
                        "**Visits:** at most one per day, counted when a paid table that reaches the minimum spend is closed. The system counts them, not the staff. When you reach the goal, the reward is issued and the card starts again.",
                        "**Points:** calculated only on amounts actually paid, excluding tips. A refund deducts the corresponding points.",
                        "**Coupons:** welcome (one per person and phone number, ever), birthday (one per year, if you added the date) and “we miss you”. They may have a minimum spend, a cap and an expiry date.",
                        "**One discount per bill:** coupons and points cannot be combined with each other or with other promotions or price reductions. They are applied before the first payment.",
                        "A product coupon can only be used if that product is on the bill.",
                        "To use the club you show the QR code in your account at the table; it lasts 2 minutes and works once.",
                        "Visits, points and coupons are personal, have no cash value and cannot be exchanged for money or transferred.",
                        "Leaving the club or deleting the account forfeits visits, points and unused coupons.",
                    ] },
                    { p: "The restaurant may change or end the programme with at least 15 days' notice in the account. Coupons already issued are honoured until they expire. Any manipulation or fraud (duplicate accounts, using someone else's QR, arrangements with staff) allows anything obtained improperly to be cancelled." },
                    { p: "When joining the club, the Customer receives the programme's coupons and notices by email. You can unsubscribe at any time from your account or with the link in each email, without leaving the club." },
                ],
            },
            {
                id: "reservations",
                title: "Reservations",
                all: [{ ul: [
                    "A reservation is for the confirmed date, time and number of people. If you need to change it, please let the restaurant know as soon as possible.",
                    "The table is held for a reasonable time after the reserved time. After that, the reservation may be marked as a no-show and the table released.",
                    "Special event menus have a fixed price per person; extras are charged separately.",
                ] }],
            },
            {
                id: "payments",
                title: "Prices and payments",
                all: [
                    { p: "Menu prices include applicable taxes. The total is always calculated by the restaurant's system. You can pay in cash, by card on the venue's terminal or with the table QR code, which opens a **Stripe** payment page: card details are handled by Stripe and the restaurant never sees them." },
                    { p: "The receipt emailed after a QR payment is not an invoice; invoices are available at the venue. Tips are voluntary." },
                    { p: "Refunds (full or partial) are made by the restaurant's cashier to the original payment method. Stripe refunds may take a few days to appear, depending on the bank." },
                ],
                ES: [{ p: "Prices include VAT." }],
                CH: [{ p: "Prices are in Swiss francs and include VAT (MWST)." }],
            },
            {
                id: "allergens",
                title: "Allergens and food information",
                all: [{ p: "The menu lists the allergens in each dish. If you have an allergy or intolerance, tell the staff before ordering. Although precautions are taken, traces cannot be fully ruled out in a shared kitchen." }],
                ES: [{ p: "Information under Regulation (EU) 1169/2011 on food information to consumers and Spanish Royal Decree 126/2015." }],
                CH: [{ p: "Information under the FDHA Ordinance on Food Information (LIV) and Swiss food legislation." }],
            },
            {
                id: "withdrawal",
                title: "Right of withdrawal",
                all: [{ p: "The club is free and you can leave it at any time at no cost." }],
                ES: [{ p: "Catering services for a specific date (such as a reservation) and goods that deteriorate rapidly are excluded from the right of withdrawal (article 103(d) and (l) of Spain's consolidated Consumer Protection Act). This does not limit your warranty rights if something is not as it should be." }],
                CH: [{ p: "Swiss law provides no general right of revocation for contracts concluded online. These terms and the Swiss Code of Obligations (OR) apply." }],
            },
            {
                id: "use",
                title: "Acceptable use",
                all: [{ p: "You may not use the site or app unlawfully, attempt to access other people's data, automate sign-ups, manipulate prices, coupons or points, or breach the service's security. Attempts are logged and may lead to suspension of the account." }],
            },
            {
                id: "ip",
                title: "Intellectual property",
                all: [{ p: "The text, photos, logos and design of the content belong to {restaurante} or its licensors. The software belongs to {tecnico}, which licenses it to the restaurant. They may not be copied or reused without permission." }],
            },
            {
                id: "liability",
                title: "Liability",
                all: [{ p: "The restaurant aims to keep the site and app running without interruption, but there may be breaks for maintenance or third-party failures (hosting, internet, Stripe). It is not liable for damage arising from use contrary to these terms." }],
                ES: [{ p: "In consumer relationships, liability is not excluded or limited where Spain's consolidated Consumer Protection Act prohibits it." }],
                CH: [{ p: "The limitation does not cover damage caused wilfully or through gross negligence (article 100 of the Swiss Code of Obligations)." }],
            },
            {
                id: "law",
                title: "Governing law and complaints",
                all: [{ p: "Questions and complaints are handled at {email}. We reply as soon as possible and within one month at the latest." }],
                ES: [{ p: "Spanish law applies. If the Customer is a consumer, the courts of their domicile have jurisdiction; they may also contact their regional consumer services and ask for a complaint form at the venue. For businesses, the courts of {jurisdiccion}." }],
                CH: [{ p: "Swiss law applies. Consumers may sue before the courts of their domicile; otherwise the courts of {jurisdiccion} have jurisdiction." }],
            },
            {
                id: "versions",
                title: "Changes and versions",
                all: [{ p: "Each version shows its number and date at the top of the page. When it changes, signed-in users are asked to accept it again." }],
            },
        ],
    },

    de: {
        eyebrow: "Rechtliches",
        title: "Allgemeine Geschäftsbedingungen",
        intro: "Diese Bedingungen regeln die Nutzung von {web} und der App von {restaurante}: Kundenkonto, Treueclub, Reservationen und Zahlungen im Lokal. Mit der Eröffnung eines Kontos oder dem Beitritt zum Club akzeptieren Sie sie ausdrücklich.",
        sections: [
            {
                id: "inhaber",
                title: "Inhaber",
                all: [{ dl: [["Restaurant", "{restaurante}"], ["Inhaber", "{titular}"], ["Steuernummer / UID", "{idFiscal}"], ["MWST-Nr.", "{iva}"], ["Adresse", "{domicilio}"], ["Register", "{registro}"], ["E-Mail", "{email}"], ["Telefon", "{telefono}"], ["Website", "{web}"]] }],
                ES: [{ p: "Angaben gemäss Artikel 10 des spanischen Gesetzes 34/2002 über Dienste der Informationsgesellschaft und den elektronischen Geschäftsverkehr (LSSI-CE)." }],
                CH: [{ p: "Angaben gemäss Art. 3 Abs. 1 lit. s des Bundesgesetzes gegen den unlauteren Wettbewerb (UWG)." }],
            },
            {
                id: "gegenstand",
                title: "Gegenstand und Annahme",
                all: [
                    { p: "Diese Bedingungen gelten für alle, die die Website oder App besuchen («Nutzer»), und für alle mit einem Konto («Kunde»). Für die Kontoeröffnung und den Clubbeitritt ist die ausdrückliche Annahme dieser Bedingungen, der [Datenschutzerklärung]({privacidad}) und der [Cookie-Richtlinie]({cookies}) nötig. Jede Annahme wird mit Version, Datum, IP-Adresse und Browser gespeichert." },
                    { p: "Ändert sich eine Version, wird für die weitere Nutzung erneut um Zustimmung gebeten. Anbieterin der Leistung und gegenüber dem Kunden verantwortlich ist {restaurante}." },
                ],
            },
            {
                id: "technik",
                title: "Technischer Anbieter der Plattform",
                all: [
                    { p: "Die Plattform (Software zur Restaurantverwaltung: Service, Küche, Kasse, Reservationen, Club und Zahlungen) wird von **{tecnico}** im Auftrag von {restaurante} entwickelt. {tecnico} erbringt keine Gastronomieleistungen, verkauft oder verrechnet den Gästen nichts und entscheidet nicht, welche Daten wozu erhoben werden." },
                    { dl: [["Technischer Anbieter", "{tecnico}"], ["Inhaber", "{tecnicoTitular}"], ["Steuernummer (NIF)", "{tecnicoNif}"], ["Steuerlicher Sitz", "{tecnicoDomicilio}"], ["E-Mail", "{tecnicoEmail}"], ["Website", "{tecnicoWeb}"]] },
                    { ul: [
                        "**Umfang:** {tecnico} ist ausschliesslich für die Entwicklung der Plattform und ihre technische Wartung zuständig.",
                        "**Technische Garantie:** {garantiaDias} Tage ab Launch zur Behebung von Softwarefehlern. Danach erfolgt die Wartung nur gegen die vorab mit {restaurante} vereinbarte Monatsgebühr.",
                        "**Daten:** Verantwortlich für die Personendaten ist {restaurante}. Weder während der Garantie noch während der bezahlten Wartung haftet {tecnico} für die Nutzung, Bearbeitung, Aufbewahrung oder das Abfliessen von Daten, die das Restaurant vornimmt oder zulässt, noch für künftige Cyberangriffe oder Sicherheitsvorfälle.",
                        "**Zahlungen:** {tecnico} ist nicht beteiligt an und haftet nicht für Zahlungen, Rückerstattungen, Beträge, Trinkgelder oder Zahlungsmittel, die über die Plattform abgewickelt werden (einschliesslich Stripe); dafür ist {restaurante} verantwortlich.",
                        "**Nutzung:** {tecnico} haftet nicht für eine missbräuchliche Nutzung der Plattform oder deren Einsatz zu anderen Zwecken als denen, für die sie entwickelt wurde (Restaurantverwaltung).",
                    ] },
                    { note: "Diese Ausschlüsse gelten im grösstmöglichen gesetzlich zulässigen Umfang. Sie beschränken weder die Haftung für Vorsatz oder grobe Fahrlässigkeit noch die zwingenden Rechte von Konsumenten und betroffenen Personen. Beanstandungen zu Leistung, Zahlungen oder Daten richten Sie an {restaurante}." },
                ],
            },
            {
                id: "konto",
                title: "Kundenkonto",
                all: [{ ul: [
                    "Das Konto ist persönlich und nicht übertragbar: eines pro Person. Sie müssen volljährig sein.",
                    "Zur Aktivierung bestätigen Sie Ihre E-Mail-Adresse. Das Passwort braucht mindestens 10 Zeichen, einen Grossbuchstaben, eine Zahl und ein Sonderzeichen und wird nicht weitergegeben: Das Personal fragt nie danach.",
                    "Die Registrierung ist gegen Bots geschützt (Cloudflare Turnstile) und hat Versuchslimits.",
                    "Im Konto können Sie Ihre Angaben und Ihr Passwort ändern, E-Mails abbestellen und **Ihr Konto löschen**. Heikle Aktionen verlangen erneut das Passwort.",
                    "Bei Hinweisen auf Betrug oder Missbrauch kann das Restaurant das Konto sperren und informiert den Kunden, sofern Gesetz oder Sicherheit dem nicht entgegenstehen.",
                ] }],
            },
            {
                id: "club",
                title: "Treueclub",
                all: [
                    { p: "Der Club ist **kostenlos** und freiwillig. Für den Beitritt brauchen Sie ein bestätigtes Konto, Vorname, Nachname und Telefonnummer sowie die Annahme der drei Rechtsdokumente. Die konkreten Regeln (Besuche bis zur Prämie, Punktwert, Obergrenzen und Verfallsdaten) werden immer im Konto angezeigt und sind Teil dieser Bedingungen." },
                    { ul: [
                        "**Besuche:** höchstens einer pro Tag, gezählt beim Abschluss eines bezahlten Tisches mit Mindestumsatz. Das System zählt sie, nicht das Personal. Bei Erreichen des Ziels wird die Prämie ausgestellt und die Karte beginnt von vorne.",
                        "**Punkte:** nur auf tatsächlich bezahlte Beträge ohne Trinkgeld. Eine Rückerstattung zieht die entsprechenden Punkte ab.",
                        "**Gutscheine:** Willkommen (einmal pro Person und Telefonnummer), Geburtstag (einmal pro Jahr, wenn das Datum erfasst ist) und «Wir vermissen Sie». Sie können Mindestumsatz, Obergrenze und Verfallsdatum haben.",
                        "**Ein Rabatt pro Rechnung:** Gutscheine und Punkte sind weder untereinander noch mit anderen Aktionen oder Preisreduktionen kombinierbar. Sie werden vor der ersten Zahlung eingelöst.",
                        "Ein Produktgutschein gilt nur, wenn das Produkt auf der Rechnung steht.",
                        "Zur Nutzung zeigen Sie am Tisch den QR-Code Ihres Kontos; er gilt 2 Minuten und nur einmal.",
                        "Besuche, Punkte und Gutscheine sind persönlich, haben keinen Geldwert und können weder bar ausbezahlt noch übertragen werden.",
                        "Mit dem Austritt aus dem Club oder der Kontolöschung verfallen Besuche, Punkte und unbenutzte Gutscheine.",
                    ] },
                    { p: "Das Restaurant kann das Programm mit mindestens 15 Tagen Vorankündigung im Konto ändern oder beenden. Bereits ausgestellte Gutscheine gelten bis zu ihrem Verfall. Bei Manipulation oder Betrug (Mehrfachkonten, fremde QR-Codes, Absprachen mit dem Personal) kann unrechtmässig Erhaltenes annulliert werden." },
                    { p: "Mit dem Beitritt erhält der Kunde Gutscheine und Mitteilungen des Programms per E-Mail. Er kann sie jederzeit im Konto oder über den Link in jeder E-Mail abbestellen, ohne den Club zu verlassen." },
                ],
            },
            {
                id: "reservationen",
                title: "Reservationen",
                all: [{ ul: [
                    "Die Reservation gilt für das bestätigte Datum, die Uhrzeit und die Personenzahl. Änderungen bitte so früh wie möglich mitteilen.",
                    "Der Tisch wird eine angemessene Zeit nach der reservierten Uhrzeit freigehalten. Danach kann die Reservation als «nicht erschienen» markiert und der Tisch freigegeben werden.",
                    "Spezielle Eventmenüs haben einen festen Preis pro Person; Extras werden separat verrechnet.",
                ] }],
            },
            {
                id: "zahlungen",
                title: "Preise und Zahlungen",
                all: [
                    { p: "Die Preise auf der Karte verstehen sich inklusive der anwendbaren Steuern. Der Gesamtbetrag wird immer vom System des Restaurants berechnet. Bezahlt werden kann bar, mit Karte am Terminal des Lokals oder per QR-Code am Tisch, der zu einer Zahlungsseite von **Stripe** führt: Die Kartendaten verarbeitet Stripe, das Restaurant sieht sie nie." },
                    { p: "Der Beleg per E-Mail nach einer QR-Zahlung ist keine Rechnung; eine Rechnung erhalten Sie im Lokal. Trinkgelder sind freiwillig." },
                    { p: "Rückerstattungen (ganz oder teilweise) nimmt die Kasse des Restaurants auf das ursprüngliche Zahlungsmittel vor. Bei Stripe kann es je nach Bank einige Tage dauern." },
                ],
                ES: [{ p: "Preise inklusive Mehrwertsteuer (IVA)." }],
                CH: [{ p: "Preise in Schweizer Franken inklusive MWST." }],
            },
            {
                id: "allergene",
                title: "Allergene und Lebensmittelinformation",
                all: [{ p: "Die Karte nennt die Allergene jedes Gerichts. Bei Allergien oder Unverträglichkeiten informieren Sie bitte vor der Bestellung das Personal. Trotz Vorsichtsmassnahmen lassen sich in einer gemeinsam genutzten Küche Spuren nicht ganz ausschliessen." }],
                ES: [{ p: "Angaben gemäss Verordnung (EU) 1169/2011 betreffend die Information der Verbraucher über Lebensmittel und dem spanischen Real Decreto 126/2015." }],
                CH: [{ p: "Angaben gemäss der Verordnung des EDI betreffend die Information über Lebensmittel (LIV) und dem Schweizer Lebensmittelrecht." }],
            },
            {
                id: "widerruf",
                title: "Widerrufsrecht",
                all: [{ p: "Der Club ist kostenlos und kann jederzeit ohne Kosten verlassen werden." }],
                ES: [{ p: "Gastronomieleistungen zu einem bestimmten Termin (z. B. eine Reservation) und schnell verderbliche Waren sind vom Widerrufsrecht ausgenommen (Art. 103 lit. d und l des spanischen Konsumentenschutzgesetzes). Gewährleistungsrechte bleiben unberührt." }],
                CH: [{ p: "Das Schweizer Recht kennt kein allgemeines Widerrufsrecht für online geschlossene Verträge. Es gelten diese Bedingungen und das Obligationenrecht (OR)." }],
            },
            {
                id: "nutzung",
                title: "Zulässige Nutzung",
                all: [{ p: "Es ist untersagt, Website oder App rechtswidrig zu nutzen, auf Daten anderer zuzugreifen, Registrierungen zu automatisieren, Preise, Gutscheine oder Punkte zu manipulieren oder die Sicherheit zu verletzen. Versuche werden protokolliert und können zur Sperrung des Kontos führen." }],
            },
            {
                id: "rechte",
                title: "Geistiges Eigentum",
                all: [{ p: "Texte, Fotos, Logos und Gestaltung der Inhalte gehören {restaurante} oder seinen Lizenzgebern. Die Software gehört {tecnico}, die sie dem Restaurant lizenziert. Eine Kopie oder Weiterverwendung ohne Erlaubnis ist nicht gestattet." }],
            },
            {
                id: "haftung",
                title: "Haftung",
                all: [{ p: "Das Restaurant bemüht sich um einen unterbruchsfreien Betrieb, es kann aber Unterbrüche wegen Wartung oder Störungen Dritter geben (Hosting, Internet, Stripe). Es haftet nicht für Schäden aus einer Nutzung entgegen diesen Bedingungen." }],
                ES: [{ p: "Bei Verbraucherverträgen wird die Haftung nicht ausgeschlossen oder beschränkt, soweit das spanische Konsumentenschutzgesetz dies verbietet." }],
                CH: [{ p: "Die Beschränkung gilt nicht für absichtlich oder grobfahrlässig verursachte Schäden (Art. 100 OR)." }],
            },
            {
                id: "recht",
                title: "Anwendbares Recht und Beanstandungen",
                all: [{ p: "Fragen und Beanstandungen richten Sie an {email}. Wir antworten so rasch wie möglich, spätestens innert eines Monats." }],
                ES: [{ p: "Es gilt spanisches Recht. Konsumenten können an ihrem Wohnsitz klagen, sich an die Verbraucherstellen ihrer autonomen Gemeinschaft wenden und im Lokal ein Beschwerdeformular verlangen. Für Unternehmen sind die Gerichte von {jurisdiccion} zuständig." }],
                CH: [{ p: "Es gilt Schweizer Recht. Konsumenten können an ihrem Wohnsitz klagen; im Übrigen sind die Gerichte von {jurisdiccion} zuständig." }],
            },
            {
                id: "versionen",
                title: "Änderungen und Versionen",
                all: [{ p: "Jede Version nennt oben auf der Seite ihre Nummer und ihr Datum. Bei Änderungen bitten wir angemeldete Nutzer erneut um Zustimmung." }],
            },
        ],
    },
};

const TerminosCondiciones = () => (
    <LegalPage docKey="terms" docs={DOCS} version={TERMS_VERSION} updated={TERMS_UPDATED} />
);

export default TerminosCondiciones;