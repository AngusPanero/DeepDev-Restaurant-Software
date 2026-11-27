import LegalPage, { type LegalDoc, type LegalLang } from "./LegalPage";

/* ═══════════════════════════════════════════════════════════════════════════
   TÉRMINOS Y CONDICIONES — /policy-terms
   ─────────────────────────────────────────────────────────────────────────
   ⚠️ Si cambiás cualquier texto de este archivo:
      1. Subí TERMS_VERSION (y TERMS_UPDATED).
      2. Poné la MISMA versión en LEGAL_DOCUMENTS.terms del back.
   Con eso, el registro, el contacto y el envío de documentación exigen la
   versión nueva, y a los usuarios logueados se les pide aceptarla otra vez.
   ═══════════════════════════════════════════════════════════════════════════ */
export const TERMS_VERSION = "2.0";
export const TERMS_UPDATED = "2026-11-16";

const DOCS: Record<LegalLang, LegalDoc> = {
    es: {
        eyebrow: "Información legal",
        title: "Términos y condiciones",
        intro: "Condiciones generales que regulan el uso de {web} y la contratación de los servicios de {marca}: aplicaciones web, apps móviles, software a medida y automatizaciones. Recomendamos leerlas con atención antes de registrarse, escribirnos o enviar la documentación de un proyecto.",
        sections: [
            {
                id: "prestador",
                title: "Identificación del prestador",
                all: [
                    { p: "El sitio y los servicios los presta **{marca}**, que tiene su **sede fiscal y tributaria en España**, desde donde se emiten todas las facturas." },
                    { dl: [["Titular", "{titular}"], ["NIF", "{nif}"], ["Domicilio fiscal", "{domicilio}"], ["Correo electrónico", "{email}"], ["Teléfonos", "Argentina {telAR} · España {telES} · Suiza {telCH}"], ["Sitio web", "{web}"]] },
                ],
                AR: [{ p: "Información brindada conforme al deber de información del artículo 4 de la Ley 24.240 de Defensa del Consumidor. {marca} atiende a sus clientes de Argentina desde su equipo en Buenos Aires; la contratación y la facturación se realizan desde España." }],
                ES: [{ p: "Datos facilitados en cumplimiento del artículo 10 de la Ley 34/2002, de servicios de la sociedad de la información y de comercio electrónico (LSSI-CE)." }],
                CH: [{ p: "Información facilitada conforme al artículo 3, apartado 1, letra s, de la Ley federal suiza contra la competencia desleal (UWG), que exige identificar con claridad al prestador en el comercio electrónico." }],
            },
            {
                id: "objeto",
                title: "Objeto y aceptación",
                all: [
                    { p: "Estos términos regulan el uso del sitio web y del panel de clientes, y la contratación de proyectos. Se entiende por «Cliente» la persona física o jurídica que contrata y por «Usuario» cualquier persona que navega el sitio." },
                    { p: "Para crear una cuenta, enviar el formulario de contacto o enviar la documentación de un proyecto es necesario aceptar expresamente estos términos y la [política de privacidad]({privacidad}). Cada aceptación queda registrada con la versión del documento, la fecha, la dirección IP y el navegador." },
                    { p: "Cuando cambia una versión, se pide una nueva aceptación antes de seguir usando la cuenta o de enviar información nueva. Los proyectos ya contratados se rigen por la versión aceptada al contratarlos, salvo que el Cliente acepte la nueva." },
                    { p: "Para contratar es necesario ser mayor de 18 años y tener capacidad legal. Quien contrata en nombre de una empresa declara tener facultades para obligarla." },
                ],
            },
            {
                id: "servicios",
                title: "Servicios",
                all: [
                    { p: "{marca} diseña y desarrolla sitios y aplicaciones web, aplicaciones móviles para iOS y Android, software a medida, CRM, automatizaciones e integraciones, y presta servicios de mantenimiento." },
                    { p: "El alcance de cada proyecto (secciones, funcionalidades, panel de administración, plazos estimados y precio) es el acordado por escrito con el Cliente antes de empezar, por mensajería, correo o presupuesto. Toda funcionalidad que no figure en ese acuerdo se presupuesta por separado." },
                ],
            },
            {
                id: "precio",
                title: "Precio, pago y facturación",
                all: [
                    { ul: [
                        "El precio acordado se abona en dos partes: **50 % de seña** al confirmar el proyecto, que reserva el lugar en el calendario de producción, y **50 % contra entrega**, una vez aprobado el despliegue final en el servidor de producción.",
                        "Los presupuestos para Argentina se expresan en dólares estadounidenses y los de Europa en euros, salvo que se acuerde otra moneda.",
                        "Los servicios adicionales, como la carga del catálogo de un e-commerce (desde 65 €), se cotizan aparte.",
                        "La entrega final y el traspaso de accesos se realizan con el pago total acreditado.",
                    ] },
                    { p: "Las facturas las emite {marca} desde España, conforme a la normativa española del impuesto sobre el valor añadido (IVA). Los impuestos, tasas, retenciones o gastos bancarios que correspondan en el país del Cliente corren por su cuenta." },
                ],
                AR: [{ p: "A clientes de Argentina, los servicios se facturan desde España como prestación a un destinatario fuera de la Unión Europea. El Cliente es responsable de las obligaciones cambiarias e impositivas que tenga en Argentina para pagar al exterior." }],
                ES: [{ p: "A clientes establecidos en España se les factura con el IVA vigente. A empresas establecidas en otro Estado de la Unión Europea con número de IVA intracomunitario válido se les aplica, cuando corresponde, la inversión del sujeto pasivo." }],
                CH: [{ p: "A clientes de Suiza, los servicios se facturan desde España como prestación a un destinatario fuera de la Unión Europea. El IVA suizo (MWST) o las obligaciones de declaración que puedan corresponder en Suiza son del Cliente cuando la ley se las atribuye." }],
            },
            {
                id: "plazos",
                title: "Inicio, plazos y documentación",
                all: [
                    { p: "El plazo de entrega empieza a contar cuando {marca} recibe toda la información y el material solicitados en el formulario de inicio de proyecto del panel. Los plazos son estimativos y pueden variar según la agenda o el crecimiento del proyecto." },
                    { ul: [
                        "**Día 15:** si el material no está completo, el proyecto queda pendiente y se reprograma según disponibilidad.",
                        "**Día 30:** si sigue sin la documentación necesaria, el proyecto se da por desestimado. Lo que ocurre con la seña se explica en el apartado de cancelaciones.",
                    ] },
                    { p: "Si el Cliente todavía no envió fotos o textos definitivos, se avanza con material de simulación hasta recibir los originales." },
                ],
            },
            {
                id: "cliente",
                title: "Obligaciones del Cliente",
                all: [
                    { ul: [
                        "Facilitar información veraz, completa y a tiempo, y designar a **una sola persona** responsable de aprobar cambios: solo se tienen en cuenta sus decisiones.",
                        "Ser titular de los derechos sobre los textos, imágenes, logos, marcas y demás material que entregue, o tener autorización para usarlos, y mantener indemne a {marca} frente a reclamos de terceros por ese material.",
                        "No escribir contraseñas en los formularios del sitio. Los accesos a dominios, hosting o servicios se comparten invitando a {marca} como usuario o por un canal privado.",
                        "Abonar los servicios de terceros contratados para el proyecto: dominio, planes pagos, API keys y suscripciones.",
                        "Usar el sitio y el panel de forma lícita, sin intentar acceder a datos de otros usuarios ni vulnerar su seguridad.",
                    ] },
                ],
            },
            {
                id: "revisiones",
                title: "Revisiones y cambios",
                all: [
                    { p: "Cada proyecto incluye **2 rondas de revisión** sobre textos, fotografías y estética general del diseño aprobado. Las rondas contemplan ajustes, no la reestructuración completa del sitio, que se presupuesta como trabajo adicional." },
                    { p: "Una vez aprobado un estilo o una pantalla, los pedidos que modifiquen lo ya aprobado o que excedan el alcance acordado pueden rechazarse o presupuestarse aparte. Desde el panel, {marca} responde cada entrega como aceptada o rechazada, con su motivo." },
                ],
            },
            {
                id: "entrega",
                title: "Entrega, garantía y mantenimiento",
                all: [
                    { p: "El proyecto se entrega con su despliegue en el servidor de producción y la aprobación final del Cliente." },
                    { p: "Todo desarrollo incluye **15 días de garantía técnica** desde el lanzamiento para corregir errores y asegurar la estabilidad. La garantía y los planes de mantenimiento cubren el funcionamiento técnico y el diseño, no los cambios de alcance, los contenidos ni el marco legal del Cliente." },
                ],
                AR: [{ p: "Para clientes consumidores, esta garantía no limita las garantías legales de la Ley 24.240 y del Código Civil y Comercial de la Nación." }],
                ES: [{ p: "Para clientes consumidores, esta garantía se entiende sin perjuicio de los derechos de conformidad que reconoce el texto refundido de la Ley General para la Defensa de los Consumidores y Usuarios (Real Decreto Legislativo 1/2007), incluidos los relativos a contenidos y servicios digitales." }],
                CH: [{ p: "Para clientes de Suiza rige además la garantía legal del Código de Obligaciones suizo (OR) en la medida en que no pueda excluirse." }],
            },
            {
                id: "terceros",
                title: "Cuenta técnica y servicios de terceros",
                all: [
                    { p: "Para agilizar el trabajo, {marca} crea una cuenta de Gmail dedicada al proyecto, donde aloja GitHub, MongoDB Atlas, Render y los demás servicios necesarios. Al terminar, entrega el correo y la contraseña al Cliente, que puede cambiar las credenciales para quedar con la administración exclusiva. Se recomienda cambiar la contraseña y activar la verificación en dos pasos al recibirla." },
                    { p: "Servidores, bases de datos e imágenes se configuran en planes gratuitos, que pueden pausarse tras períodos de inactividad (en general, unos 30 días). El Cliente puede contratar planes pagos. {marca} no responde por fallos derivados de la falta de pago, la suspensión o los cambios de servicios de terceros." },
                ],
            },
            {
                id: "propiedad",
                title: "Propiedad intelectual",
                all: [
                    { p: "Con el pago total, el Cliente adquiere los derechos de uso y explotación sobre el desarrollo entregado para su proyecto, incluido su código fuente específico. Hasta entonces, esos derechos permanecen en {marca}. El material que aportó el Cliente sigue siendo suyo." },
                    { p: "{marca} conserva la titularidad de sus herramientas, librerías, componentes y conocimientos previos o genéricos, que puede reutilizar. Sobre los que formen parte de la entrega, el Cliente recibe una licencia de uso perpetua y no exclusiva." },
                    { p: "Salvo pedido en contrario, {marca} puede mostrar el proyecto publicado en su portfolio y en sus redes." },
                ],
            },
            {
                id: "cancelacion",
                title: "Cancelación, desistimiento y reembolsos",
                all: [
                    { p: "La seña reserva tiempo de producción. Si el proyecto se cancela o se desestima por causas ajenas a {marca} —por ejemplo, falta de documentación pasados 30 días—, **la seña no se reintegra**, y no hay reembolsos por demoras o cancelaciones ajenas a {marca}." },
                    { p: "Si {marca} no pudiera prestar el servicio por causas propias, reintegrará lo cobrado por trabajos no realizados." },
                    { note: "Lo anterior se aplica sin perjuicio de los derechos irrenunciables que la ley de cada país reconoce a los consumidores, detallados a continuación." },
                ],
                AR: [
                    { h: "Revocación (consumidores)" },
                    { p: "Si el Cliente es consumidor en los términos de la Ley 24.240 y contrató a distancia, puede revocar la aceptación dentro de los **10 días corridos** desde la celebración del contrato, sin costo ni responsabilidad (artículos 1110 y siguientes del Código Civil y Comercial y artículo 34 de la Ley 24.240). Se ejerce escribiendo a {email} con el asunto «Arrepentimiento»; {marca} confirma la recepción con un código de identificación." },
                    { p: "Las empresas y profesionales que contratan para su actividad no son consumidores a estos efectos." },
                ],
                ES: [
                    { h: "Desistimiento (consumidores)" },
                    { p: "Si el Cliente es consumidor y contrató a distancia, puede desistir en un plazo de **14 días naturales** desde la celebración del contrato, sin indicar el motivo (artículos 102 y siguientes del texto refundido de la Ley General para la Defensa de los Consumidores y Usuarios), comunicándolo a {email}." },
                    { p: "Si el Cliente pide expresamente que el trabajo empiece antes de que termine ese plazo —por ejemplo, al enviar la documentación del proyecto—, abonará la parte proporcional del servicio prestado hasta el desistimiento, y pierde el derecho cuando el servicio se haya ejecutado por completo (artículos 108 y 103.a)." },
                    { p: "Las empresas y profesionales no tienen derecho de desistimiento." },
                ],
                CH: [
                    { h: "Derecho de revocación" },
                    { p: "El derecho suizo no prevé un derecho general de revocación para los contratos celebrados por internet. Las cancelaciones se rigen por estos términos y por el Código de Obligaciones suizo (OR)." },
                ],
            },
            {
                id: "responsabilidad",
                title: "Responsabilidad",
                all: [
                    { p: "{marca} responde del correcto desarrollo de lo contratado. Salvo dolo o culpa grave, su responsabilidad total se limita al importe efectivamente pagado por el proyecto y no alcanza al lucro cesante, a la pérdida de datos imputable a terceros o al Cliente ni a las interrupciones de servicios de terceros." },
                    { p: "{marca} no es responsable del contenido que el Cliente publique, del uso que haga de la plataforma ni del cumplimiento de la normativa de su actividad." },
                ],
                AR: [{ p: "En contratos de consumo, esta limitación no rige en lo que contradiga la Ley 24.240 o el Código Civil y Comercial: las cláusulas que restrinjan derechos del consumidor se tienen por no convenidas (artículo 37 de la Ley 24.240)." }],
                ES: [{ p: "En contratos con consumidores no se excluye ni limita la responsabilidad en los casos en que lo prohíbe el texto refundido de la Ley General para la Defensa de los Consumidores y Usuarios." }],
                CH: [{ p: "La limitación no alcanza a los daños causados con dolo o negligencia grave (artículo 100 del Código de Obligaciones suizo)." }],
            },
            {
                id: "textos-cliente",
                title: "Textos legales del sitio del Cliente",
                all: [
                    { p: "Si el proyecto lo requiere, {marca} prepara a modo de propuesta la política de privacidad, los términos y la política de cookies del sitio del Cliente, tomando como referencia la normativa de su país. Son modelos orientativos: el Cliente, como titular del sitio, valida su contenido y su adecuación legal, y se recomienda la revisión de un asesor. {marca} no asume responsabilidad sobre el contenido jurídico de esos textos." },
                ],
            },
            {
                id: "ley",
                title: "Ley aplicable y reclamaciones",
                all: [
                    { p: "Estos términos se rigen por la legislación española. Para clientes empresa o profesionales, las partes se someten a los juzgados y tribunales de {jurisdiccion} (España)." },
                    { p: "Las consultas y reclamaciones se atienden en {email}. {marca} responde lo antes posible y, como máximo, en un mes." },
                ],
                AR: [{ p: "Si el Cliente es consumidor con domicilio en Argentina, esta elección no lo priva de la protección de la Ley 24.240: puede reclamar ante la autoridad de defensa del consumidor nacional o de su provincia, o ante los tribunales de su domicilio." }],
                ES: [{ p: "Si el Cliente es consumidor, son competentes los juzgados de su domicilio. También puede acudir a los servicios de consumo de su comunidad autónoma. {marca} no está adherida a ninguna entidad de resolución alternativa de litigios de consumo." }],
                CH: [{ p: "Si el Cliente es consumidor con domicilio en Suiza, puede demandar ante los tribunales de su domicilio conforme al Convenio de Lugano, y se aplican las disposiciones imperativas del derecho suizo que le sean más favorables." }],
            },
            {
                id: "versiones",
                title: "Modificaciones y versiones",
                all: [
                    { p: "{marca} puede actualizar estos términos. Cada versión indica su número y su fecha al principio de la página. Cuando cambia, se pide una nueva aceptación en el registro, en el formulario de contacto, al enviar documentación y a los usuarios con sesión iniciada. Lo ya contratado se rige por la versión aceptada en su momento." },
                ],
            },
        ],
    },

    en: {
        eyebrow: "Legal information",
        title: "Terms and conditions",
        intro: "General terms governing the use of {web} and the services of {marca}: web applications, mobile apps, custom software and automations. Please read them carefully before signing up, contacting us or sending a project's documentation.",
        sections: [
            {
                id: "provider",
                title: "Service provider",
                all: [
                    { p: "The website and services are provided by **{marca}**, whose **tax residence is in Spain**, from where all invoices are issued." },
                    { dl: [["Owner", "{titular}"], ["Tax ID (NIF)", "{nif}"], ["Registered address", "{domicilio}"], ["Email", "{email}"], ["Phone", "Argentina {telAR} · Spain {telES} · Switzerland {telCH}"], ["Website", "{web}"]] },
                ],
                AR: [{ p: "Information provided under the duty to inform in article 4 of Argentina's Consumer Protection Law 24,240. {marca} serves its Argentine clients from its team in Buenos Aires; contracting and invoicing take place from Spain." }],
                ES: [{ p: "Information provided under article 10 of Spanish Law 34/2002 on information society services and electronic commerce (LSSI-CE)." }],
                CH: [{ p: "Information provided under article 3(1)(s) of the Swiss Federal Act against Unfair Competition (UWG), which requires e-commerce providers to identify themselves clearly." }],
            },
            {
                id: "scope",
                title: "Purpose and acceptance",
                all: [
                    { p: "These terms govern the use of the website and the client dashboard, and the contracting of projects. “Client” means the individual or company that contracts; “User” means anyone browsing the site." },
                    { p: "Creating an account, sending the contact form or submitting a project's documentation requires express acceptance of these terms and of the [privacy policy]({privacidad}). Each acceptance is recorded with the document version, date, IP address and browser." },
                    { p: "When a version changes, a new acceptance is requested before you keep using your account or send new information. Projects already contracted remain governed by the version accepted at the time, unless the Client accepts the new one." },
                    { p: "You must be over 18 and legally capable to contract. Anyone contracting on behalf of a company confirms they are authorised to bind it." },
                ],
            },
            {
                id: "services",
                title: "Services",
                all: [
                    { p: "{marca} designs and builds websites and web applications, iOS and Android apps, custom software, CRMs, automations and integrations, and provides maintenance services." },
                    { p: "Each project's scope (pages, features, admin panel, estimated timeline and price) is the one agreed in writing with the Client before work starts, by message, email or quote. Any feature not included in that agreement is quoted separately." },
                ],
            },
            {
                id: "price",
                title: "Price, payment and invoicing",
                all: [
                    { ul: [
                        "The agreed price is paid in two parts: a **50% deposit** on confirming the project, which books its place in the production calendar, and **50% on delivery**, once the final deployment to the production server is approved.",
                        "Quotes for Argentina are in US dollars and quotes for Europe in euros, unless another currency is agreed.",
                        "Additional services, such as loading an e-commerce catalogue (from €65), are quoted separately.",
                        "Final delivery and handover of access take place once full payment is received.",
                    ] },
                    { p: "Invoices are issued by {marca} from Spain under Spanish VAT rules. Any taxes, levies, withholdings or bank charges applicable in the Client's country are borne by the Client." },
                ],
                AR: [{ p: "Clients in Argentina are invoiced from Spain for services supplied to a recipient outside the European Union. The Client is responsible for any foreign-exchange and tax obligations they have in Argentina to pay abroad." }],
                ES: [{ p: "Clients established in Spain are invoiced with the applicable VAT. Businesses established in another EU member state with a valid intra-community VAT number are invoiced under the reverse-charge mechanism where applicable." }],
                CH: [{ p: "Clients in Switzerland are invoiced from Spain for services supplied to a recipient outside the European Union. Swiss VAT (MWST) or any reporting obligation in Switzerland falls on the Client where the law assigns it to them." }],
            },
            {
                id: "timeline",
                title: "Start, timeline and documentation",
                all: [
                    { p: "The delivery timeline starts once {marca} has received all the information and materials requested in the project kickoff form in the dashboard. Timelines are estimates and may change with our schedule or as the project grows." },
                    { ul: [
                        "**Day 15:** if the materials are incomplete, the project is put on hold and rescheduled according to availability.",
                        "**Day 30:** if the required documentation is still missing, the project is considered dropped. What happens to the deposit is explained under cancellations.",
                    ] },
                    { p: "If final photos or copy haven't been sent yet, work continues with placeholder material until the originals arrive." },
                ],
            },
            {
                id: "client",
                title: "Client obligations",
                all: [
                    { ul: [
                        "Provide truthful, complete and timely information, and appoint **a single person** to approve changes: only their decisions are taken into account.",
                        "Hold the rights to any copy, images, logos, trademarks and other materials supplied, or be authorised to use them, and indemnify {marca} against third-party claims relating to them.",
                        "Never write passwords in the site's forms. Access to domains, hosting or services is shared by inviting {marca} as a user or through a private channel.",
                        "Pay for third-party services contracted for the project: domain, paid plans, API keys and subscriptions.",
                        "Use the site and the dashboard lawfully, without attempting to access other users' data or breach their security.",
                    ] },
                ],
            },
            {
                id: "revisions",
                title: "Revisions and changes",
                all: [
                    { p: "Each project includes **2 rounds of revisions** on copy, photos and the overall look of the approved design. Revisions cover adjustments, not a full restructure of the site, which is quoted as additional work." },
                    { p: "Once a style or screen is approved, requests that change what was approved or go beyond the agreed scope may be declined or quoted separately. In the dashboard, {marca} marks each submission as approved or rejected, with the reason." },
                ],
            },
            {
                id: "delivery",
                title: "Delivery, warranty and maintenance",
                all: [
                    { p: "The project is delivered when it is deployed to the production server and the Client gives final approval." },
                    { p: "Every build includes a **15-day technical warranty** from launch to fix bugs and ensure stability. The warranty and maintenance plans cover technical operation and design, not scope changes, content or the Client's legal framework." },
                ],
                AR: [{ p: "For consumer clients, this warranty does not limit the statutory warranties under Law 24,240 and Argentina's Civil and Commercial Code." }],
                ES: [{ p: "For consumer clients, this warranty is without prejudice to the conformity rights under Spain's consolidated Consumer Protection Act (Royal Legislative Decree 1/2007), including those on digital content and services." }],
                CH: [{ p: "For clients in Switzerland, the statutory warranty under the Swiss Code of Obligations (OR) also applies to the extent it cannot be excluded." }],
            },
            {
                id: "third-party",
                title: "Technical account and third-party services",
                all: [
                    { p: "To speed things up, {marca} creates a dedicated Gmail account for the project, which hosts GitHub, MongoDB Atlas, Render and any other services needed. At the end, the email and password are handed to the Client, who can change the credentials to take sole control. We recommend changing the password and enabling two-step verification on receipt." },
                    { p: "Servers, databases and image storage are set up on free plans, which may pause after periods of inactivity (usually about 30 days). The Client may upgrade to paid plans. {marca} is not liable for failures caused by non-payment, suspension or changes to third-party services." },
                ],
            },
            {
                id: "ip",
                title: "Intellectual property",
                all: [
                    { p: "On full payment, the Client acquires the rights to use and exploit the work delivered for their project, including its project-specific source code. Until then, those rights remain with {marca}. Materials supplied by the Client remain theirs." },
                    { p: "{marca} retains ownership of its tools, libraries, components and pre-existing or generic know-how, which it may reuse. For those included in the delivery, the Client receives a perpetual, non-exclusive licence to use them." },
                    { p: "Unless the Client objects, {marca} may show the published project in its portfolio and on social media." },
                ],
            },
            {
                id: "cancellation",
                title: "Cancellation, withdrawal and refunds",
                all: [
                    { p: "The deposit books production time. If the project is cancelled or dropped for reasons outside {marca}'s control —for example, missing documentation after 30 days— **the deposit is not refunded**, and there are no refunds for delays or cancellations outside {marca}'s control." },
                    { p: "If {marca} cannot provide the service for reasons of its own, it will refund any amounts charged for work not done." },
                    { note: "The above is without prejudice to the mandatory rights that each country's law grants consumers, set out below." },
                ],
                AR: [
                    { h: "Right of revocation (consumers)" },
                    { p: "If the Client is a consumer under Law 24,240 and contracted at a distance, they may revoke their acceptance within **10 calendar days** of entering into the contract, at no cost or liability (articles 1110 et seq. of the Civil and Commercial Code and article 34 of Law 24,240). To do so, email {email} with the subject “Arrepentimiento”; {marca} will confirm receipt with an identification code." },
                    { p: "Businesses and professionals contracting for their trade are not consumers for these purposes." },
                ],
                ES: [
                    { h: "Right of withdrawal (consumers)" },
                    { p: "If the Client is a consumer and contracted at a distance, they may withdraw within **14 calendar days** of entering into the contract without giving a reason (articles 102 et seq. of Spain's consolidated Consumer Protection Act), by notifying {email}." },
                    { p: "If the Client expressly asks for work to begin before that period ends —for example, by submitting the project documentation— they will pay the proportional part of the service provided up to withdrawal, and lose the right once the service has been fully performed (articles 108 and 103(a))." },
                    { p: "Businesses and professionals have no right of withdrawal." },
                ],
                CH: [
                    { h: "Right of revocation" },
                    { p: "Swiss law does not provide a general right of revocation for contracts concluded online. Cancellations are governed by these terms and the Swiss Code of Obligations (OR)." },
                ],
            },
            {
                id: "liability",
                title: "Liability",
                all: [
                    { p: "{marca} is responsible for building what was contracted properly. Except for wilful misconduct or gross negligence, its total liability is limited to the amount actually paid for the project and does not extend to loss of profit, data loss attributable to third parties or the Client, or interruptions of third-party services." },
                    { p: "{marca} is not responsible for content published by the Client, how the Client uses the platform, or the Client's compliance with the rules of their own business." },
                ],
                AR: [{ p: "In consumer contracts, this limitation does not apply to the extent it conflicts with Law 24,240 or the Civil and Commercial Code: clauses restricting consumer rights are deemed not agreed (article 37 of Law 24,240)." }],
                ES: [{ p: "In consumer contracts, liability is not excluded or limited where Spain's consolidated Consumer Protection Act prohibits it." }],
                CH: [{ p: "The limitation does not cover damage caused wilfully or through gross negligence (article 100 of the Swiss Code of Obligations)." }],
            },
            {
                id: "client-texts",
                title: "Legal texts for the Client's site",
                all: [
                    { p: "Where the project requires it, {marca} drafts proposed privacy, terms and cookie policies for the Client's site, based on the rules of their country. They are templates for guidance: the Client, as site owner, validates their content and legal suitability, and review by an adviser is recommended. {marca} accepts no liability for the legal content of those texts." },
                ],
            },
            {
                id: "law",
                title: "Governing law and complaints",
                all: [
                    { p: "These terms are governed by Spanish law. For business or professional clients, the parties submit to the courts of {jurisdiccion} (Spain)." },
                    { p: "Questions and complaints are handled at {email}. {marca} replies as soon as possible and within one month at the latest." },
                ],
                AR: [{ p: "If the Client is a consumer domiciled in Argentina, this choice does not deprive them of the protection of Law 24,240: they may complain to the national or provincial consumer protection authority, or before the courts of their domicile." }],
                ES: [{ p: "If the Client is a consumer, the courts of their domicile have jurisdiction. They may also contact the consumer services of their autonomous community. {marca} is not a member of any alternative consumer dispute resolution body." }],
                CH: [{ p: "If the Client is a consumer domiciled in Switzerland, they may sue before the courts of their domicile under the Lugano Convention, and the mandatory provisions of Swiss law that are more favourable to them apply." }],
            },
            {
                id: "versions",
                title: "Changes and versions",
                all: [
                    { p: "{marca} may update these terms. Each version shows its number and date at the top of the page. When it changes, a new acceptance is requested at sign-up, in the contact form, when submitting documentation and from users who are signed in. Work already contracted remains governed by the version accepted at the time." },
                ],
            },
        ],
    },

    de: {
        eyebrow: "Rechtliches",
        title: "Allgemeine Geschäftsbedingungen",
        intro: "Diese Bedingungen regeln die Nutzung von {web} und die Leistungen von {marca}: Webanwendungen, mobile Apps, Individualsoftware und Automatisierungen. Bitte lesen Sie sie sorgfältig, bevor Sie sich registrieren, uns schreiben oder die Unterlagen zu einem Projekt senden.",
        sections: [
            {
                id: "anbieter",
                title: "Anbieter",
                all: [
                    { p: "Website und Leistungen werden von **{marca}** erbracht. Der **Steuersitz befindet sich in Spanien**; von dort werden alle Rechnungen ausgestellt." },
                    { dl: [["Inhaber", "{titular}"], ["Steuernummer (NIF)", "{nif}"], ["Steuerlicher Sitz", "{domicilio}"], ["E-Mail", "{email}"], ["Telefon", "Argentinien {telAR} · Spanien {telES} · Schweiz {telCH}"], ["Website", "{web}"]] },
                ],
                AR: [{ p: "Angaben gemäss der Informationspflicht nach Artikel 4 des argentinischen Konsumentenschutzgesetzes Nr. 24.240. {marca} betreut Kundinnen und Kunden in Argentinien von seinem Team in Buenos Aires aus; Vertragsschluss und Rechnungsstellung erfolgen von Spanien aus." }],
                ES: [{ p: "Angaben gemäss Artikel 10 des spanischen Gesetzes 34/2002 über Dienste der Informationsgesellschaft und den elektronischen Geschäftsverkehr (LSSI-CE)." }],
                CH: [{ p: "Angaben gemäss Art. 3 Abs. 1 lit. s des Bundesgesetzes gegen den unlauteren Wettbewerb (UWG), das im elektronischen Geschäftsverkehr klare Angaben zur Identität des Anbieters verlangt." }],
            },
            {
                id: "gegenstand",
                title: "Gegenstand und Annahme",
                all: [
                    { p: "Diese Bedingungen regeln die Nutzung der Website und des Kunden-Dashboards sowie die Beauftragung von Projekten. «Kunde» ist die natürliche oder juristische Person, die einen Auftrag erteilt; «Nutzer» ist, wer die Website besucht." },
                    { p: "Für die Registrierung, das Kontaktformular und das Senden von Projektunterlagen ist die ausdrückliche Annahme dieser Bedingungen und der [Datenschutzerklärung]({privacidad}) nötig. Jede Annahme wird mit Version, Datum, IP-Adresse und Browser gespeichert." },
                    { p: "Ändert sich eine Version, wird erneut um Zustimmung gebeten, bevor Sie Ihr Konto weiter nutzen oder neue Angaben senden. Bereits beauftragte Projekte richten sich nach der damals angenommenen Version, sofern der Kunde nicht der neuen zustimmt." },
                    { p: "Für einen Auftrag müssen Sie volljährig und handlungsfähig sein. Wer im Namen eines Unternehmens handelt, bestätigt, dazu berechtigt zu sein." },
                ],
            },
            {
                id: "leistungen",
                title: "Leistungen",
                all: [
                    { p: "{marca} gestaltet und entwickelt Websites und Webanwendungen, Apps für iOS und Android, Individualsoftware, CRM, Automatisierungen und Integrationen und bietet Wartung an." },
                    { p: "Der Umfang jedes Projekts (Seiten, Funktionen, Admin-Bereich, geschätzte Termine und Preis) ist der vor Beginn schriftlich vereinbarte – per Nachricht, E-Mail oder Offerte. Nicht vereinbarte Funktionen werden separat offeriert." },
                ],
            },
            {
                id: "preis",
                title: "Preis, Zahlung und Rechnung",
                all: [
                    { ul: [
                        "Der vereinbarte Preis wird in zwei Teilen bezahlt: **50 % Anzahlung** bei Auftragsbestätigung, die den Platz im Produktionskalender reserviert, und **50 % bei Übergabe**, nach Freigabe des finalen Deployments auf dem Produktionsserver.",
                        "Offerten für Argentinien lauten auf US-Dollar, für Europa auf Euro, sofern nichts anderes vereinbart ist.",
                        "Zusatzleistungen wie das Erfassen eines Shop-Katalogs (ab 65 €) werden separat offeriert.",
                        "Die finale Übergabe und die Übertragung der Zugänge erfolgen nach vollständiger Zahlung.",
                    ] },
                    { p: "Die Rechnungen stellt {marca} von Spanien aus nach spanischem Mehrwertsteuerrecht aus. Steuern, Abgaben, Quellensteuern oder Bankspesen im Land des Kunden gehen zu dessen Lasten." },
                ],
                AR: [{ p: "Kundinnen und Kunden in Argentinien werden von Spanien aus für Leistungen an Empfänger ausserhalb der Europäischen Union fakturiert. Devisen- und steuerrechtliche Pflichten in Argentinien für Zahlungen ins Ausland liegen beim Kunden." }],
                ES: [{ p: "In Spanien ansässige Kunden werden mit der geltenden Mehrwertsteuer fakturiert. Unternehmen in einem anderen EU-Mitgliedstaat mit gültiger UID-Nummer werden, soweit anwendbar, im Reverse-Charge-Verfahren fakturiert." }],
                CH: [{ p: "Kundinnen und Kunden in der Schweiz werden von Spanien aus für Leistungen an Empfänger ausserhalb der Europäischen Union fakturiert. Eine allfällige Schweizer Mehrwertsteuer (z. B. Bezugsteuer) oder Meldepflicht trägt der Kunde, soweit das Gesetz sie ihm zuweist." }],
            },
            {
                id: "fristen",
                title: "Start, Fristen und Unterlagen",
                all: [
                    { p: "Die Lieferfrist beginnt, sobald {marca} alle im Projektstart-Formular des Dashboards verlangten Angaben und Materialien erhalten hat. Fristen sind Richtwerte und können sich je nach Auslastung oder Projektentwicklung ändern." },
                    { ul: [
                        "**Tag 15:** Sind die Unterlagen unvollständig, wird das Projekt zurückgestellt und nach Verfügbarkeit neu eingeplant.",
                        "**Tag 30:** Fehlen die nötigen Unterlagen weiterhin, gilt das Projekt als verworfen. Was mit der Anzahlung geschieht, steht im Abschnitt zu Kündigungen.",
                    ] },
                    { p: "Fehlen noch finale Fotos oder Texte, wird mit Platzhaltern weitergearbeitet, bis die Originale vorliegen." },
                ],
            },
            {
                id: "pflichten",
                title: "Pflichten des Kunden",
                all: [
                    { ul: [
                        "Wahrheitsgemässe, vollständige und rechtzeitige Angaben machen und **eine einzige Person** für Freigaben bestimmen: Nur ihre Entscheidungen zählen.",
                        "Inhaber der Rechte an gelieferten Texten, Bildern, Logos, Marken und weiteren Materialien sein oder zur Nutzung berechtigt sein und {marca} von Ansprüchen Dritter daraus freistellen.",
                        "Keine Passwörter in die Formulare der Website schreiben. Zugänge zu Domains, Hosting oder Diensten werden geteilt, indem {marca} als Benutzer eingeladen wird oder über einen privaten Kanal.",
                        "Die für das Projekt gebuchten Drittdienste bezahlen: Domain, kostenpflichtige Pläne, API-Schlüssel und Abonnements.",
                        "Website und Dashboard rechtmässig nutzen, ohne zu versuchen, auf Daten anderer Nutzer zuzugreifen oder die Sicherheit zu verletzen.",
                    ] },
                ],
            },
            {
                id: "korrekturen",
                title: "Korrekturen und Änderungen",
                all: [
                    { p: "Jedes Projekt umfasst **2 Korrekturrunden** zu Texten, Fotos und der Gesamtgestaltung des freigegebenen Designs. Sie umfassen Anpassungen, keine vollständige Neustrukturierung; diese wird als Zusatzaufwand offeriert." },
                    { p: "Ist ein Stil oder ein Screen freigegeben, können Wünsche, die Freigegebenes ändern oder den vereinbarten Umfang übersteigen, abgelehnt oder separat offeriert werden. Im Dashboard markiert {marca} jede Lieferung als freigegeben oder abgelehnt, mit Begründung." },
                ],
            },
            {
                id: "uebergabe",
                title: "Übergabe, Garantie und Wartung",
                all: [
                    { p: "Das Projekt gilt mit dem Deployment auf dem Produktionsserver und der finalen Freigabe durch den Kunden als übergeben." },
                    { p: "Jede Entwicklung umfasst **15 Tage technische Garantie** ab Launch zur Behebung von Fehlern und für die Stabilität. Garantie und Wartungspläne decken den technischen Betrieb und das Design ab, nicht Umfangsänderungen, Inhalte oder den rechtlichen Rahmen des Kunden." },
                ],
                AR: [{ p: "Für Konsumentinnen und Konsumenten schränkt diese Garantie die gesetzlichen Gewährleistungsrechte nach dem Gesetz 24.240 und dem argentinischen Zivil- und Handelsgesetzbuch nicht ein." }],
                ES: [{ p: "Für Verbraucher gilt diese Garantie unbeschadet der Rechte auf Vertragsmässigkeit nach dem spanischen Konsumentenschutzgesetz (Real Decreto Legislativo 1/2007), einschliesslich jener für digitale Inhalte und Dienstleistungen." }],
                CH: [{ p: "Für Kundinnen und Kunden in der Schweiz gilt zudem die gesetzliche Gewährleistung nach dem Obligationenrecht (OR), soweit sie nicht wegbedungen werden kann." }],
            },
            {
                id: "drittdienste",
                title: "Technisches Konto und Drittdienste",
                all: [
                    { p: "Zur Beschleunigung erstellt {marca} ein eigenes Gmail-Konto für das Projekt, über das GitHub, MongoDB Atlas, Render und weitere nötige Dienste laufen. Zum Schluss erhält der Kunde E-Mail und Passwort und kann die Zugangsdaten ändern, um die alleinige Verwaltung zu übernehmen. Wir empfehlen, das Passwort sofort zu ändern und die Zwei-Faktor-Authentifizierung zu aktivieren." },
                    { p: "Server, Datenbanken und Bildspeicher laufen auf kostenlosen Plänen, die nach Inaktivität (meist rund 30 Tage) pausieren können. Der Kunde kann kostenpflichtige Pläne buchen. {marca} haftet nicht für Ausfälle wegen Nichtzahlung, Sperrung oder Änderungen von Drittdiensten." },
                ],
            },
            {
                id: "rechte",
                title: "Geistiges Eigentum",
                all: [
                    { p: "Mit vollständiger Zahlung erwirbt der Kunde die Nutzungs- und Verwertungsrechte an der für sein Projekt gelieferten Entwicklung, einschliesslich des projektspezifischen Quellcodes. Bis dahin verbleiben diese Rechte bei {marca}. Vom Kunden geliefertes Material bleibt seines." },
                    { p: "{marca} behält die Rechte an eigenen Werkzeugen, Bibliotheken, Komponenten und vorbestehendem oder allgemeinem Know-how und darf diese wiederverwenden. Für Teile davon, die zur Lieferung gehören, erhält der Kunde eine unbefristete, nicht exklusive Nutzungslizenz." },
                    { p: "Sofern der Kunde nicht widerspricht, darf {marca} das veröffentlichte Projekt im Portfolio und in sozialen Netzwerken zeigen." },
                ],
            },
            {
                id: "kuendigung",
                title: "Kündigung, Widerruf und Rückerstattung",
                all: [
                    { p: "Die Anzahlung reserviert Produktionszeit. Wird das Projekt aus Gründen, die nicht bei {marca} liegen, gekündigt oder verworfen – etwa wegen fehlender Unterlagen nach 30 Tagen –, **wird die Anzahlung nicht zurückerstattet**; für Verzögerungen oder Kündigungen, die nicht {marca} zu vertreten hat, gibt es keine Rückerstattung." },
                    { p: "Kann {marca} die Leistung aus eigenen Gründen nicht erbringen, werden Beträge für nicht erbrachte Arbeiten zurückerstattet." },
                    { note: "Dies gilt unbeschadet der zwingenden Rechte, die das Recht des jeweiligen Landes Konsumentinnen und Konsumenten gewährt (siehe unten)." },
                ],
                AR: [
                    { h: "Widerrufsrecht (Konsumenten)" },
                    { p: "Ist der Kunde Konsument im Sinne des Gesetzes 24.240 und hat er im Fernabsatz bestellt, kann er seine Annahme innert **10 Kalendertagen** ab Vertragsschluss kosten- und folgenlos widerrufen (Art. 1110 ff. des Zivil- und Handelsgesetzbuchs und Art. 34 des Gesetzes 24.240). Dazu genügt eine E-Mail an {email} mit dem Betreff «Arrepentimiento»; {marca} bestätigt den Eingang mit einer Identifikationsnummer." },
                    { p: "Unternehmen und Fachpersonen, die für ihre Tätigkeit bestellen, gelten hierfür nicht als Konsumenten." },
                ],
                ES: [
                    { h: "Widerrufsrecht (Verbraucher)" },
                    { p: "Ist der Kunde Verbraucher und hat er im Fernabsatz bestellt, kann er innert **14 Kalendertagen** ab Vertragsschluss ohne Angabe von Gründen widerrufen (Art. 102 ff. des spanischen Konsumentenschutzgesetzes), durch Mitteilung an {email}." },
                    { p: "Verlangt der Kunde ausdrücklich, dass die Arbeit vor Fristende beginnt – etwa durch das Senden der Projektunterlagen –, bezahlt er den anteiligen Wert der bis zum Widerruf erbrachten Leistung; das Recht erlischt, sobald die Leistung vollständig erbracht ist (Art. 108 und 103 lit. a)." },
                    { p: "Unternehmen und Fachpersonen haben kein Widerrufsrecht." },
                ],
                CH: [
                    { h: "Widerrufsrecht" },
                    { p: "Das Schweizer Recht kennt kein allgemeines Widerrufsrecht für online geschlossene Verträge. Kündigungen richten sich nach diesen Bedingungen und dem Obligationenrecht (OR)." },
                ],
            },
            {
                id: "haftung",
                title: "Haftung",
                all: [
                    { p: "{marca} haftet für die korrekte Ausführung des Auftrags. Ausser bei Vorsatz oder grober Fahrlässigkeit ist die Gesamthaftung auf den für das Projekt tatsächlich bezahlten Betrag beschränkt; sie umfasst keinen entgangenen Gewinn, keinen Datenverlust durch Dritte oder den Kunden und keine Ausfälle von Drittdiensten." },
                    { p: "{marca} ist nicht verantwortlich für vom Kunden veröffentlichte Inhalte, seine Nutzung der Plattform oder die Einhaltung der für seine Tätigkeit geltenden Vorschriften." },
                ],
                AR: [{ p: "Bei Konsumentenverträgen gilt diese Beschränkung nicht, soweit sie dem Gesetz 24.240 oder dem Zivil- und Handelsgesetzbuch widerspricht; Klauseln, die Rechte der Konsumenten einschränken, gelten als nicht vereinbart (Art. 37 des Gesetzes 24.240)." }],
                ES: [{ p: "Bei Verbraucherverträgen wird die Haftung nicht ausgeschlossen oder beschränkt, soweit das spanische Konsumentenschutzgesetz dies verbietet." }],
                CH: [{ p: "Die Beschränkung gilt nicht für absichtlich oder grobfahrlässig verursachte Schäden (Art. 100 OR)." }],
            },
            {
                id: "kundentexte",
                title: "Rechtstexte für die Website des Kunden",
                all: [
                    { p: "Wenn das Projekt es erfordert, entwirft {marca} Vorschläge für Datenschutzerklärung, AGB und Cookie-Richtlinie der Kunden-Website auf Grundlage des Rechts im Land des Kunden. Es sind Vorlagen: Der Kunde als Websitebetreiber prüft Inhalt und rechtliche Eignung; eine Prüfung durch eine Fachperson wird empfohlen. {marca} übernimmt keine Haftung für den rechtlichen Inhalt dieser Texte." },
                ],
            },
            {
                id: "recht",
                title: "Anwendbares Recht und Beanstandungen",
                all: [
                    { p: "Diese Bedingungen unterstehen spanischem Recht. Für Unternehmen und Fachpersonen sind die Gerichte von {jurisdiccion} (Spanien) zuständig." },
                    { p: "Fragen und Beanstandungen richten Sie an {email}. {marca} antwortet so rasch wie möglich, spätestens innert eines Monats." },
                ],
                AR: [{ p: "Ist der Kunde Konsument mit Wohnsitz in Argentinien, verliert er durch diese Rechtswahl nicht den Schutz des Gesetzes 24.240: Er kann sich an die nationale oder provinzielle Konsumentenschutzbehörde oder an die Gerichte an seinem Wohnsitz wenden." }],
                ES: [{ p: "Ist der Kunde Verbraucher, sind die Gerichte an seinem Wohnsitz zuständig. Er kann sich auch an die Verbraucherstellen seiner autonomen Gemeinschaft wenden. {marca} ist keiner Stelle zur alternativen Streitbeilegung angeschlossen." }],
                CH: [{ p: "Ist der Kunde Konsument mit Wohnsitz in der Schweiz, kann er nach dem Lugano-Übereinkommen an seinem Wohnsitz klagen; zwingende, für ihn günstigere Bestimmungen des Schweizer Rechts bleiben vorbehalten." }],
            },
            {
                id: "versionen",
                title: "Änderungen und Versionen",
                all: [
                    { p: "{marca} kann diese Bedingungen anpassen. Jede Version nennt oben auf der Seite ihre Nummer und ihr Datum. Bei einer Änderung wird bei der Registrierung, im Kontaktformular, beim Senden von Unterlagen und bei angemeldeten Nutzern erneut um Zustimmung gebeten. Bereits beauftragte Leistungen richten sich nach der damals angenommenen Version." },
                ],
            },
        ],
    },
};

const TerminosCondiciones = () => (
    <LegalPage docKey="terms" docs={DOCS} version={TERMS_VERSION} updated={TERMS_UPDATED} />
);

export default TerminosCondiciones;