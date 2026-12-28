# Changelog — Ágora Plus SaaS

Todas las versiones notables del proyecto Ágora Plus están documentadas aquí.

## [5.14.2] — 2026-12-28 📽️ Exportación Nativa PowerPoint (.pptx) Editable para Reportes 360° + Limpieza de Telemetría en Vista de Reporte

### 📽️ Descarga Directa en PowerPoint 16:9 Editable (`POST /api/reports/export-pptx` + `reportPptxGenerator.ts`)
- **Nuevo motor de presentaciones ejecutivas (`pptxgenjs` en servidor Node.js)**: genera en 1 clic un deck **16:9 Widescreen** (hasta **9 diapositivas** según las secciones marcadas en *Customizar*, o **6 diapositivas** en formato *Mensual/Trimestral*):
  1. **Portada Ejecutiva Dark Navy** con 4 tarjetas KPI de resumen, metadatos de alcance y sello de firma/tier.
  2. **Diagnóstico Ejecutivo, Scorecard, Desglose por Área (`M&A · Financiamientos · Emisiones`) y Narrativa Estratégica IA** (fortalezas, white-space BD y hoja de ruta).
  3. **Evolución Temporal 6M · 4 Semestres · 3 Años** con **3 gráficas nativas editables** (Mercado vs. Firma y Prime vs. Otras en volumen y monto) + tabla numérica de 6 meses.
  4. **Matriz KPI de Concentración (4 Pares)** y **Ranking Top 10 Firmas Prime Multi-Año** con fila `Totales Top 10`.
  5. **Mix de Áreas, Desempeño por Sede y Firmas Emergentes (#11–#20)**.
  6. **Top 10 Industrias (incl. `1er Semestre`) + Gráfica Nativa + Radar White-Space Comercial**.
  7. **Top 10 Entidades Financieras + Gráfica Nativa y Tabla de Corporativos Líderes (`✓ Cliente` vs. `Objetivo BD`)**.
  8. **Inteligencia Interna 360°**: Top Socios Dealmakers, Corredores Cross-Border (gráfica nativa + tabla) y Firmas Co-Asesoras.
  9. **Casos Emblemáticos (3 Pilares)**: Firma, Mercado General y Entidades Financieras.
- **Botón `PowerPoint (N slides)`** disponible tanto en la cabecera del Studio como en el banner del reporte generado, junto a **PDF** y **Excel BI (10 hojas)**.

### 🧹 Separación Limpia de Telemetría IA (Solo Configurador Admin)
- **Removida la tarjeta de tokens/costos del interior de la vista previa del reporte** (`IntelligenceReportStudio.tsx`) para garantizar que el cuerpo del reporte (incluso en capturas o pantallas compartidas con firmas clientes) nunca exponga datos internos de OpenAI.
- **Toda la telemetría de costos y tokens** (incluyendo el consumo del **Último reporte**, **Mes actual**, **Histórico** e historial desplegable de los últimos 15 reportes) permanece centralizada exclusivamente en la barra **`Consumo IA · Solo Admin`** del panel configurador superior.

---

## [5.14.1] — 2026-12-28 🔭 Telemetría de Tokens y Costos IA en Reportes 360° + Historial de Últimas 10 Conexiones de Usuarios

### 💰 Observabilidad IA Exclusiva para Administradores (`/dashboard/copilot` + `ReportUsageLog`)
- **Telemetría en vivo por reporte generado (`POST /api/reports/intelligence` + `src/lib/aiPricing.ts`)**: captura el modelo ejecutado (`gpt-6.1-terra`, `gpt-6-luna` o motor determinístico), **tokens de entrada** (incluyendo caché), **tokens de salida** (con desglose `razonamiento` vs. `texto`), **total de tokens**, **tiempo de generación IA** y **costo estimado en USD** según tarifas oficiales de OpenAI.
- **Panel Admin-Only de Consumo Mensual, Histórico e Historial de Reportes (`GET /api/reports/usage` + `IntelligenceReportStudio.tsx`)**:
  - Nueva tabla `ReportUsageLog` en Supabase PostgreSQL para persistir el consumo de todos los reportes generados por el equipo admin.
  - Barra superior en el Studio mostrando consumo acumulado del **Mes Actual** e **Histórico Total**, con tabla desplegable de los últimos 15 reportes generados (fecha, firma, mercado, modelo, tokens entrada/salida/total, costo USD, latencia y administrador).
  - Tarjeta de telemetría por reporte visible **únicamente en la vista Admin** (excluida por diseño del PDF y Excel exportados para firmas clientes).

### 🕒 Monitoreo de Frecuencia de Uso y Últimas 10 Conexiones (`/dashboard/admin/users` + `UserLoginLog`)
- **Registro Persistente de Conexiones (`UserLoginLog` + `src/lib/recordUserLogin.ts`)**:
  - Registra automáticamente cada acceso de usuarios por **Contraseña (`password`)**, **Magic Link (`magiclink`)**, **Recuperación (`recovery`)** y **Sesión activa recurrente (`session` con throttle de 30 min)** para capturar visitas reales aun con cookies persistentes.
  - Backfill inicial ejecutado para preservar los registros previos (`lastLoginAt` / `firstLoginAt`) como entradas `Histórico`.
- **Columna `Último Acceso` + Tooltip Interactivo de Últimas 10 Conexiones (`LastLoginCell.tsx`)**:
  - Integrado en **Clientes SaaS (Stripe)**, **Clientes Acuerdos / Legacy** (incluyendo titulares corporativos y miembros del equipo) y **Administradores**.
  - Muestra fecha/hora exacta, frescura relativa con semáforo de actividad (verde ≤ 7d, ámbar 8–30d, gris > 30d) y contador de conexiones registradas.
  - Al pasar el mouse (o hacer clic) despliega un tooltip flotante en portal (`document.body`, sin recortes de tabla) con las **últimas 10 conexiones numeradas**, hora exacta, método de ingreso y fecha de primer acceso, más botón para ordenar la tabla por última conexión.

---

## [5.14.0] — 2026-12-28 📊 Cobertura 100% Modelo BI GRSoluciones (Storytelling, Customizar, Prime vs. Otras 6M/4S/3A & Tarjetas Gancho Firmas)

### ✨ 7 Mejoras Integrales en Ágora BI Studio (`Reportes Inteligentes 360°`) y Clasificación
1. **Filtro Opcional por Industria y Corredor País Origen ↔ Destino (`GET /api/reports/firms` + `POST /api/reports/intelligence`)**: permite generar reportes 360° focalizados en una industria específica (ej. *Energía*, *Banca*, *Infraestructura*) o en un corredor transfronterizo exacto (`País A ↔ País B`).
2. **Modo "Costumizar" y 2 Cadencias de Entrega (Semestral/Anual Completo vs. Mensual/Trimestral Rápido)**: selector de formato + checkboxes por sección para armar PDFs a la medida con numeración dinámica de páginas (`Página X de N`) y encabezados storytelling por capítulo.
3. **Matriz KPI Completa (4 Pares de Columnas)**: incorpora las 2 columnas de `Entidades Financieras · Otras Firmas` (`finOtherDeals` y `finOtherValue`) tanto en PDF (Pág. 4) como en UI y Excel BI.
4. **Evolución Temporal 6M · 4 Semestres · 3 Años — Firma vs. Mercado y Prime (Top 10) vs. Otras (Volumen y Monto)**: incluye tabla numérica de los 6 meses, gráfica trienal de montos Prime vs. Otras, toggles interactivos en UI y nueva pestaña `Evolución 6M 4S 3A` en Excel BI (ahora **10 hojas**).
5. **Ordenamiento por Monto vs. Volumen + Filas `Totales` + Columna `1er Semestre` + Gráfica Horizontal de Empresas**: permite ordenar los rankings del reporte por **Monto Divulgado (USD)** o **Volumen (Ops)**, añade fila `Totales Top 10` a todas las tablas, columna `1er Semestre` en Industrias y gráfica horizontal de Top Empresas en Pág. 7.
6. **Top 3 Casos Emblemáticos por los 3 Pilares**: agrega bloque dedicado de **Casos Emblemáticos con Entidades Financieras** junto a Firma y Mercado/Industrias (PDF, UI y Excel).
7. **Tarjetas "Gancho" para Firmas (Admin-Only en `/dashboard/metrics/firms`)**: nuevo estudio `FirmCardStudioModal` + `firmCardGenerator.ts` para descargar en 1 clic tarjetas LinkedIn PNG Retina HD (`2400×3000 px`) de **Top 10 Firmas Prime** y **Firmas Emergentes (#11–#20)** + plantillas HTML de email prospección.

---

## [5.13.1] — 2026-12-28 🔒 Bloqueo Estricto Admin-Only para Dealmakers y Endpoints de Reportes 360°

### 🛡️ Control de Acceso RBAC (Exclusivo `ADMIN` / `SUPERADMIN`)
- **Módulo Dealmakers 100% restringido a Administradores**:
  - **Sidebar (`Sidebar.tsx`)**: oculto para usuarios SaaS, Trial y Legacy incluso cuando `showRankingsToUsers` está activo (solo visible para `ADMIN` y `SUPERADMIN` con etiqueta `Admin`).
  - **Protección Server-Side de Ruta (`/dashboard/metrics/dealmakers/page.tsx`)**: valida sesión Supabase y rol en Prisma en el servidor; cualquier usuario no administrador que intente ingresar por URL directa es redirigido automáticamente a `/dashboard`.
  - **Protección API (`/api/metrics/dealmakers`)**: exige sesión autenticada y rol `ADMIN` o `SUPERADMIN` (retorna `401` / `403` para cualquier otro usuario).
- **Refuerzo de Seguridad en Reportes 360° (`/api/reports/intelligence` y `/api/reports/firms`)**:
  - Ahora exige además `SystemConfig.copilotEnabled === true` para usuarios no administradores, igualando exactamente la visibilidad del menú **Ágora Copilot**.

---

## [5.13.0] — 2026-12-28 🏆 Nuevo Módulo Ranking de Dealmakers (Abogados) + Estudio de Tarjetas LinkedIn HD & Email Marketing

### 🚀 Nuevo Sub-Módulo en Rankings Analíticos (`/dashboard/metrics/dealmakers`)
- **Motor Analítico de Dealmakers (`GET /api/metrics/dealmakers`)**:
  - Calcula en tiempo real el ranking de abogados/socios líderes por **Número de Operaciones** y **Monto Divulgado (USD)** con filtros combinables por **Jurisdicción**, **Área Transaccional** (`Todas`, `M&A`, `Financiamientos`, `Emisiones`), **Firma Legal**, **Rango de Fechas** (con accesos rápidos `2026 YTD`, `Ene–Nov 2026`, `2025`, `Histórico`), **Alcance de Firmas** (`Solo Firmas Locales` vs. `Incl. Internacionales`) y filtro opcional **Excluir megadeals globales (> \$8B multi-país)** para comparativas homogéneas estilo TTR Data.
  - **Inferencia Inteligente de Firma Principal por Co-ocurrencia Histórica**: resuelve automáticamente la firma real de cada abogado cruzando su historial completo de operaciones, eliminando inconsistencias heredadas en `Lawyer.firmId` (ej. casos donde una contraparte internacional figuraba erróneamente como firma del abogado).
- **Estudio Editorial de Tarjetas Ejecutivas & Email Marketing (`DealmakerCardStudioModal` + `dealmakerCardGenerator.ts`)**:
  - **Tarjetas LinkedIn HD (`PNG 2x Retina` + `SVG Vectorial`)** en 3 temas editoriales (`Dark Navy`, `Ágora Coral`, `Prensa Claro`):
    - **Ranking del País (`1200×1500` 4:5)**: modo *Doble Ranking (Top 7 Volumen + Top 7 Monto)*, *Top 10 Volumen* y *Top 10 Monto*.
    - **Tarjeta Individual de Abogado (`1200×1200` 1:1)**: sello de posición, firma, desglose por áreas (`M&A · Fin · Emi`), ticket promedio y operación emblemática verificada.
  - **Generador de Post LinkedIn (Copy)**: texto editorial editable listo para copiar y publicar tanto del ranking completo como de felicitación individual a un socio/firma.
  - **Plantillas HTML Responsive para Email Marketing**: genera correo *Felicitación Directa a Firma/Socio* (con gancho comercial hacia Reportes Inteligentes 360°) y *Newsletter Ranking del País* con CSS inline compatible con Mailchimp, HubSpot, Brevo, Outlook y Gmail (vista previa en vivo + copiar HTML + descargar `.html`).
- **Exportación Excel (2 Hojas)** e **Inspector Lateral de Operaciones**: desglose completo de transacciones verificadas del abogado seleccionado y descarga a Excel.

---

## [5.12.2] — 2026-12-28 🚀 Migración a OpenAI GPT-6 (`gpt-6.1-terra` & `gpt-6-luna`), Unificación Terminológica y Pulido Editorial PDF

### 🤖 Migración Preventiva de Modelos OpenAI (Antes del apagado de `gpt-4o-mini` el 14 ene 2027)
- **Reportes Inteligentes 360° (`/api/reports/intelligence`) → `gpt-6.1-terra`** (configurable vía `OPENAI_REPORT_MODEL`, con fallback automático a `gpt-6-luna` y síntesis determinística BI): mayor precisión analítica y redacción ejecutiva en español, usando `forceReasoning: true` y `reasoningEffort: 'low'` sin `temperature` conforme a las reglas de la API GPT-6.
- **Ágora Copilot Chat (`/api/chat`) → `gpt-6-luna`** (configurable vía `OPENAI_CHAT_MODEL`): reemplazo oficial directo de `gpt-4o-mini`, 33% más económico y con ventana de contexto de 1M tokens.

### 📄 Pulido Editorial, Terminológico y Visual de Reportes 360° (Feedback Completo LexLatin)
- **Rango Histórico Exacto (`20XX–2026`)**: la tarjeta *Track Record Histórico* ahora calcula y muestra el año inicial y final real de las operaciones verificadas de la firma en Ágora (PDF, UI y Excel).
- **Unificación Terminológica Completa**:
  - Se unificó **"Áreas Transaccionales"** (`Consolidado (3 Áreas Transaccionales)`, `M&A`, `Financiamientos`, `Emisiones`) eliminando referencias ambiguas a *"Servicios"* en selector, matriz KPI, rankings, tablas y narrativa IA.
  - Se reemplazó **"Monto Público / Ticket Promedio (Público)"** por **"Monto Acumulado (Divulgado)"** y **"Ticket Promedio (Divulgado)"** para evitar cualquier confusión con *sector público / gobierno*.
- **Distinción Clara entre Dato Verificado vs. Recomendación Estratégica IA**: subtítulos explícitos en *Oportunidades Comerciales (White-Space BD)*, *Hoja de Ruta — Próximo Trimestre* y *Posicionamiento Frente a Competidores*, más reglas estrictas en prompt para especificar a qué área(s) aplica cada hallazgo.
- **Corrección de Superposición en Gráficos SVG (Página 3) + Guía de Lectura**: se movió la leyenda (`Mercado Total` / `Firma Evaluada`) a su propia línea debajo del título para eliminar el solapamiento en gráficos angostos (4 Semestres y 3 Años) y se añadió guía explicativa de lectura.
- **Alcance Explícito en Rankings Consolidados y Tabla de Sedes**: *Top 10 Firmas Prime* y *Firmas Emergentes* aclaran en título y subtítulo que resumen las 3 áreas transaccionales combinadas (referenciando Págs. 2 y 5 para el desglose por área), y *Desempeño por Sede* especifica que contabiliza únicamente las operaciones dentro de la jurisdicción benchmark.

---

## [5.12.1] — 2026-12-28 🎯 Desglose Ejecutivo por Área (Monto, Ranking y Ticket Promedio) y Consistencia Sede-Jurisdicción

### 📊 Mejoras en Reportes Inteligentes 360° (Feedback Directo del Equipo LexLatin)
- **Desglose Explícito por Área Transaccional (`M&A`, `Financiamientos`, `Emisiones`)**:
  - **Monto Acumulado por Área**, **Posición en Ranking por Área (`#Vol` / `#Monto` sobre el total de firmas activas en el área)** y **Ticket Promedio por Área (Firma vs. Mercado)** ahora se presentan de forma directa en:
    - **Portada PDF (Página 1)** mediante tarjetas ejecutivas por área.
    - **Resumen Ejecutivo PDF (Página 2)** con tabla compacta de desglose por área + total consolidado.
    - **Mix de Servicios PDF (Página 5)** con comparativa completa de volumen, monto, ranking y tickets.
    - **Dashboard Interactivo** dentro del Scorecard Hero en `/dashboard/copilot`.
    - **Excel BI (9 hojas)** con nueva pestaña dedicada `Desglose por Área` y resumen detallado en Hoja 1.
- **Corrección Crítica de Consistencia en Selección de Sede Única (`POST /api/reports/intelligence`)**:
  - Al seleccionar una sede específica (ej. *Cuatrecasas - Santiago*), el motor de ranking ahora aísla estrictamente las operaciones de la(s) sede(s) elegida(s) respecto a sedes hermanas no seleccionadas (agrupadas como `<Marca> (Otras sedes)`), garantizando 100% de coincidencia entre Scorecard, Ranking y Narrativa IA.
  - Se alinea el ranking por monto para evaluar únicamente firmas con valor público `> 0` y se exige comparación estricta dentro de la jurisdicción benchmark seleccionada.
- **Sincronización Automática Sede → Jurisdicción en UI (`IntelligenceReportStudio.tsx`)**:
  - Al seleccionar una única sede, la jurisdicción benchmark se ajusta automáticamente al país de dicha sede (ej. *Santiago → Chile*, *Bogotá → Colombia*). Si el usuario cambia manualmente a otro país, se muestra una alerta informativa con botón de 1 clic para realinear el mercado benchmark.
- **Narrativa Estratégica IA Más Clara y Sin Ambigüedades**:
  - El prompt de `gpt-4o-mini` y el fallback determinístico ahora declaran explícitamente en el primer párrafo el alcance analizado (`las 3 áreas transaccionales combinadas: M&A, Financiamientos y Emisiones` o el área filtrada) y resumen cifras exactas por cada área activa.

---

## [5.12.0] — 2026-12-18 📊 Ágora BI Studio: Generador de Reportes Inteligentes 360° en PDF Ejecutivo y Excel BI

### 🚀 Nuevo Modelo de Producto B2B dentro de Ágora Copilot (`/dashboard/copilot`)
- **Nueva Pestaña `Reportes Inteligentes 360° (PDF)` en Ágora Copilot**:
  - Diseñada para que el equipo de LexLatin genere reportes ejecutivos personalizados de alto valor comercial para cualquier firma legal (y sus sedes individuales o consolidadas) con cadencia trimestral, semestral, anual o personalizada, sin que la firma necesite un analista de datos interno.
- **Selector Inteligente de Firma + Multi-Sede (`GET /api/reports/firms`)**:
  - Agrupa automáticamente todas las firmas activas de Ágora por nombre base y permite elegir **toda la firma consolidada** o **1 o varias sedes específicas** (ej. *Cuatrecasas - México*, *Cuatrecasas - Chile*, *Cuatrecasas - Colombia*, *DLA Piper*, *Ritch Mueller*, etc.), junto con jurisdicción benchmark y alcance de servicio (`Agregado`, `M&A`, `Financiamientos`, `Emisiones`).
- **Motor Analítico 360° Multi-Horizonte (`POST /api/reports/intelligence`)**:
  - **Scorecard 360°**: Operaciones, monto acumulado, cuota de mercado por volumen y valor, ranking competitivo, ticket promedio, % cross-border y track record histórico.
  - **Narrativa Estratégica con IA (`gpt-4o-mini` + fallback determinístico)**: Resumen ejecutivo, fortalezas competitivas, oportunidades comerciales White-Space, posicionamiento frente a competidores y hoja de ruta trimestral.
  - **Evolución Temporal en 3 Horizontes**: Mes a mes (últimos 6 meses), últimos 4 semestres y evolución trienal (últimos 3 años) con gráficos interactivos Recharts y SVG vectoriales.
  - **Matriz de KPIs Prime (Top 10) vs. Otras Firmas**: Cruce por servicio y por operaciones con Entidades Financieras + índice de concentración Prime.
  - **Rankings Multi-Año**: Top 10 Firmas Prime, Top 10 Firmas Emergentes (#11–#20), Mix por Servicio, Desempeño por Sede, Top 10 Industrias + **Radar White-Space**, Top 10 **Entidades Financieras** y Top 10 **Empresas Corporativas** (con etiqueta automática `Relación Activa` vs. `★ Prospecto Objetivo`).
  - **Inteligencia Interna 360°**: Abogados/Socios más activos, Corredores Cross-Border, Firmas Co-Asesoras frecuentes y Top 5 Casos Emblemáticos de la Firma y del Mercado.
- **Exportador PDF Ejecutivo Vectorial (8 Páginas A4) + Paquete Excel BI (8 Hojas)** (`src/lib/reportPdfGenerator.ts`):
  - Genera un PDF listo para Comité de Dirección con portada editorial oscura de Ágora/LexLatin, gráficos SVG vectoriales nítidos, encabezados/pies de página y saltos de página exactos A4, más exportación complementaria a libro Excel BI de 8 pestañas.

---

## [5.11.11] — 2026-12-18 🧹 Reconciliación Rotativa 404 Sin Repetición y Purga Preventiva Oct–Dic 2026

### 🔄 Corrección de Bloqueo en Rotación de Reconciliación 404 (`/api/sync-drupal`)
- **Fin del Ciclo Repetitivo sobre los Mismos 4 Nodos**:
  - Se detectó que en la versión anterior, `recentTxs` consultaba los últimos 200 registros ordenados por `id DESC` sin excluir registros ya verificados recientemente, provocando que `.slice(0, 4)` evaluara repetidamente los mismos 4 nodos en cada ejecución del cron e impidiera alcanzar nodos borrados semanas después (como `drupal-137113`, *Parque Eólico Tizimín II*).
  - Ahora el paso 4:
    1. Lee las páginas secuenciales `0` y `1` (`limit=100`, cubriendo los **200 nodos modificados más recientes sin huecos**) y actualiza en bloque (`updateMany`) su `updatedAt` para marcarlos como verificados.
    2. Rota estrictamente por **`updatedAt ASC`** sobre transacciones de los últimos **12 meses** con `updatedAt < hace 24h`, verificando hasta **6 nodos no verificados por corrida** (máximo 2 en paralelo, timeout `15s`). Esto garantiza un barrido continuo del 100% del año activo (~36 nodos únicos/día) sin repetir nodos ni sobrecargar el CPU de Drupal.
- **Purga Inmediata y Auditoría Preventiva Oct–Dic 2026**:
  - Se purgó de forma atómica `drupal-137113` (*El parque eólico Tizimín II recibe financiamiento del Banco Sabadell y Bancomext*, confirmado HTTP 404) y se ejecutó un barrido preventivo de todos los nodos recientes (`drupal-136500+`) frente a Drupal.
  - Se verificó en producción que `drupal-137076` (*Telecentro acuerda la compra de iPlan por USD 260 millones*) ya se encuentra sincronizado y visible en Ágora (`M&A`, `USD 260.0M`, `08/10/2026`).

---

## [5.11.10] — 2026-11-27 🔐 Enlaces de Recuperación y Magic Link en Dominio Propio (`token_hash`) y Validación Real de Entrega

### ✉️ Corrección en Recuperación de Contraseña (`/forgot-password`) y Enlace Mágico (`/login`)
- **Migración a Enlaces Directos en Dominio Propio (`www.agora-lexlatin.com/auth/callback?token_hash=...`)**:
  - Se detectó que `supabaseAdmin.auth.admin.generateLink` devolvía un `action_link` en el dominio `*.supabase.co` que además recortaba `redirect_to` hacia la portada `/` (omitiendo `/reset-password`) y activaba filtros anti-phishing/spam de Gmail y Outlook por desalineación de dominio respecto al remitente `soporte@agora-lexlatin.com`.
  - Ahora tanto **Recuperación de Contraseña** (`/forgot-password`) como **Enlace Mágico** (`/login`) construyen el botón directamente con `hashed_token` sobre `https://www.agora-lexlatin.com/auth/callback?token_hash=...&type=recovery&next=/reset-password` (o `type=magiclink&next=/dashboard`), verificando la sesión del lado del servidor con `verifyOtp` sin perder nunca la ruta de destino.
- **Mejora de Entregabilidad y Cero Falsos Positivos en Envío**:
  - Se añadió versión `text` (texto plano) y `replyTo: soporte@agora-lexlatin.com` a los envíos vía Resend.
  - Se validan explícitamente tanto `sendError` de Resend como cualquier error del fallback, evitando mostrar mensajes de éxito cuando la entrega falla.

---

## [5.11.9] — 2026-11-23 🛡️ Bloqueo de Correos `UPCOMING_RENEWAL` a Suscripciones Canceladas y Validación Estricta en Stripe

### 💳 Protección contra Cobros y Correos de Renovación Indebidos
- **Filtro Estricto en Webhook `invoice.upcoming` (`/api/webhook`)**:
  - Ahora consulta la suscripción del usuario antes de despachar la plantilla `UPCOMING_RENEWAL`. Si la suscripción figura como `CANCELED`, tiene `cancelAtPeriodEnd: true` o el monto a cobrar es `0`, **suprime el envío del correo**.
  - Incluye un mecanismo de **auto-sanación (`self-heal`)**: si Stripe llegara a emitir `invoice.upcoming` para una cuenta marcada como cancelada o programada para baja en base de datos, el webhook fuerza automáticamente `cancel_at_period_end: true` en Stripe.
- **Cero Fallos Silenciosos al Cancelar en Stripe (`/api/subscription/cancel`)**:
  - Se eliminó el `catch` silencioso que permitía marcar una suscripción como cancelada en Prisma aunque la llamada a la API de Stripe hubiera fallado. Ahora, si Stripe rechaza la cancelación (salvo que el recurso ya esté cancelado), el endpoint devuelve error `502` explícito para evitar discrepancias entre Ágora y Stripe.

---

## [5.11.8] — 2026-11-23 📑 Columna "Resumen de Operaciones" Visible en Hoja 1 de Excel (Clasificación y Jurisdicciones)

### 📊 Mejora en Exportaciones Excel (Feedback Henry Infante)
- **Columna `Resumen de Operaciones` Directamente en Hoja 1 (`Clasificación de Firmas` y `Firmas en Sector`)**:
  - Se incorporó la columna H (`Resumen de Operaciones`) directamente en la primera hoja del Excel descargado desde **Clasificación** (`/dashboard/metrics/firms`) y **Jurisdicciones** (`/dashboard/metrics/countries`), mostrando de forma inmediata el listado numerado de operaciones con su tipo, monto y extracto resumido sin necesidad de cambiar de pestaña.
  - Se mantiene la **Hoja 2 (`Operaciones y Extractos`)** con una fila individual por transacción y el texto completo del `Extracto / Resumen` para auditorías detalladas.
- **Auto-ajuste de Anchos de Columna y Protección de Celdas en `exportUtils.ts`**:
  - Ajuste automático de ancho de columnas (`!cols`) para evitar encabezados recortados al abrir en Excel y truncamiento seguro a 32,000 caracteres por celda conforme al límite nativo de Excel.

---

## [5.11.7] — 2026-11-23 💳 Acceso Completo Hasta Fin de Ciclo al Cancelar Suscripción Pagada

### 🛡️ Retención de Acceso Durante el Periodo Pagado (Feedback Equipo LexLatin / Caso Ángela Castillo)
- **Cancelación Diferida al Fin de Ciclo en Stripe (`/api/subscription/cancel`)**:
  - Se diferenció el comportamiento entre cancelación durante **prueba gratuita** (`TRIAL`) y cancelación con **suscripción mensual ya pagada** (`ACTIVE`):
    - **Suscripción Pagada (`ACTIVE`)**: Ahora utiliza `stripe.subscriptions.update(id, { cancel_at_period_end: true })` en lugar de cancelar de forma inmediata. El usuario conserva `status: 'ACTIVE'`, `isActive: true` y `cancelAtPeriodEnd: true`, manteniendo acceso total a la plataforma hasta su `currentPeriodEnd` (fin del mes ya cobrado) sin cargos futuros.
    - **Prueba Gratuita (`TRIAL`)**: Mantiene la cancelación inmediata en Stripe para garantizar cero cargos al usuario que desiste durante el trial.
- **Experiencia de Usuario en Facturación (`/dashboard/billing` y `CancelSubscriptionModal`)**:
  - El modal de confirmación muestra mensajes dinámicos según el estado del usuario: para suscriptores pagos indica la fecha exacta hasta la cual conservarán acceso y, tras confirmar, los mantiene dentro de la plataforma recargando la vista con el aviso de cancelación programada (sin expulsarlos a `/deactivated`).
- **Cierre Automático al Vencer el Periodo Pagado**:
  - Al llegar `currentPeriodEnd`, el webhook `customer.subscription.deleted` de Stripe desactiva la cuenta automáticamente; adicionalmente se incorporó validación en tiempo real en `DashboardLayout`, `login()` y el cron diario `/api/cron/check-subscriptions` como red de seguridad.
- **Restauración de Cuenta de Prueba (`angelalilianacastillo@gmail.com`)**:
  - Se restableció su acceso activo con `cancelAtPeriodEnd: true` hasta el `30/11/2026` (fin de su mes pagado), con cierre automático al expirar el periodo.

---

## [5.11.6] — 2026-11-11 ⚡ Optimización de Huella de CPU en Sincronización con Drupal (`/api/sync-drupal`)

### 🚀 Reducción del 85% en Peticiones por Ventana de Sincronización
- **Consolidación de Lote Único (`BATCH_SIZE = 50, MAX_BATCHES = 1`)**:
  - Se reemplazó el bucle de 10 peticiones de 5 registros (`limit=5` × 10) por **1 única petición HTTP** (`page=0&limit=50`) hacia `/api/agora/transactions`, reduciendo en un 90% la ejecución de `SELECT COUNT(*)` y `JOIN`s en el MySQL de Drupal durante cada ventana de sincronización cada 4 horas.
- **Reconciliación 404 Secuencial y de Bajo Impacto**:
  - Se reemplazó la consulta paralela de páginas adicionales por 2 páginas secuenciales (`page=1..2`, cubriendo los 250 nodos activos más recientes) y se limitó la verificación `HEAD /node/{nid}` a un máximo de **4 nodos por corrida** (máximo 2 en paralelo), evitando disparar múltiples instancias concurrentes del módulo `search404` de Drupal.
- **Guardia de Idempotencia (`15m Dedup`)**:
  - Previene ejecuciones duplicadas dentro de una misma ventana de 15 minutos cuando el cron se dispara desde múltiples dominios o reintentos.

---

## [5.11.5] — 2026-11-09 🔄 Unificación de Conteos Transaccionales entre Módulos y Reconciliación Inteligente 404

### 📊 Consistencia 100% entre Operaciones, Jurisdicciones y Clasificación (Feedback Daniela Bernal)
- **Unificación de Filtros de Fecha Efectiva (`COALESCE(dateClosed, dateAnnounced)`)**:
  - Se homologó la lógica de filtrado temporal en **Clasificación de Firmas** (`/api/metrics/firms`) y **Jurisdicciones** (`/api/metrics/countries`) para utilizar exactamente la misma fecha efectiva (`dateClosed` si existe; en su defecto `dateAnnounced`) y el filtro de familias transaccionales (`M&A`, `Emisiones`, `Financiamientos`) que el módulo de **Operaciones** (`/api/operations`).
- **Alineación Canónica de KPIs de País y Periodo**:
  - En **Clasificación de Firmas**, las tarjetas de *Operaciones Registradas* y *Monto Acumulado (USD)* ahora calculan el universo canónico de transacciones del país y periodo seleccionado, eliminando la discrepancia previa donde se omitían operaciones de ese país asesoradas exclusivamente por firmas internacionales o se duplicaba el monto cuando múltiples firmas participaban en un mismo caso.
  - En **Jurisdicciones**, el cálculo de *Monto Acumulado* del país suma una única vez el valor de cada transacción única (`countryTxs`), evitando que las operaciones multi-industria duplicaran su valor respecto al mapa interactivo y al módulo de Operaciones.
  - **Resultado verificado (`México`, `01/01/2026` – `30/06/2026`)**: Los 3 módulos reportan de manera idéntica **123 operaciones** y **$142.91B USD** (`$142,905,785,731.70`).

### 🧹 Purga de Nodos Eliminados en Drupal y Reconciliación Inteligente en Cron (`/api/sync-drupal`)
- **Purga de *Brava Energía* (`drupal-136682`) y Auditoría Completa 2026**:
  - Se ejecutó una auditoría cruzada de las 1,514 transacciones de 2026 en Ágora frente a la API de Drupal (`/api/agora/transactions`), detectando y purgando de forma atómica los 5 nodos eliminados en Drupal que respondían HTTP 404: `drupal-136682` (*Brava Energía*), `drupal-134078` (*Termocandelaria Power*), `drupal-135402` (*Credicuotas Consumo*), `drupal-135864` (*ETB*) y `drupal-136224` (*Malambo Solar*).
- **Reconciliación 404 de Alto Alcance en `/api/sync-drupal`**:
  - Se amplió la ventana de inspección de las últimas 40 a las **últimas 450 transacciones** (`orderBy: { id: 'desc' }, take: 450`) pre-filtrándolas contra los **1,000 nodos activos más recientes** de `/api/agora/transactions` (páginas `0..9`).
  - Solo los nodos ausentes del listado activo de Drupal se verifican mediante `HEAD https://lexlatin.com/node/{nid}` con un timeout extendido de **15 segundos** (dado que Drupal tarda ~10–12s en renderizar su página de búsqueda 404), garantizando que cualquier eliminación futura sea detectada y purgada automáticamente sin sufrir abortos por timeout.

---

## [5.11.4] — 2026-11-05 📊 Exportación de Extractos en Excel y Sincronización Dinámica de Clasificación

### 📑 Exportación de Data y Extractos (Feedback Henry Infante)
- **Columna de Extracto / Resumen en Módulo de Operaciones (`/dashboard/operations`)**:
  - Incorporada la columna `Extracto / Resumen` tanto en la exportación rápida de la vista como en la exportación de todo el universo filtrado (`Descargar Excel (N ops)`).
  - Sanitización automática de etiquetas HTML (`<p>`, `<span>`, `&nbsp;`, `&amp;`) para que las celdas de Excel contengan texto limpio y directamente utilizable en investigaciones editoriales y periodísticas.
- **Libro Excel Multi-Hoja en Clasificación de Firmas (`/dashboard/metrics/firms`)**:
  - Al pulsar el botón de descarga en Clasificación, el sistema genera ahora un archivo `.xlsx` estructurado en dos hojas:
    - **Hoja 1 ("Clasificación de Firmas")**: Resumen ejecutivo con ranking, número de operaciones públicas/confidenciales y monto acumulado en USD.
    - **Hoja 2 ("Operaciones y Extractos")**: Detalle exhaustivo de todas las operaciones de las firmas clasificadas con su correspondiente extracto periodístico completo.
- **Exportación Individual y Modal de Detalle**:
  - Incorporado botón directo en la tarjeta lateral de la firma seleccionada para descargar sus operaciones y extractos a Excel con un clic.
  - Agregada la sección `Extracto / Resumen` dentro del modal de detalle de transacción (`EntityDetailModal`) en Clasificación.

### 🎯 Corrección de Sincronización en Panel Lateral de Clasificación
- **Fin del Bloqueo Estático en Tarjeta Lateral**:
  - Solucionada la discrepancia donde la tarjeta oscura lateral permanecía congelada en la firma número uno previa (ej. *Demarest Advogados* con 18 operaciones de M&A) a pesar de haber cambiado a pestañas como *Financiamientos* o *Emisiones*.
  - Ahora, al alternar entre pestañas (*Todas*, *M&A*, *Financiamientos*, *Emisiones*), cambiar de país o modificar el ordenamiento, el panel lateral selecciona y despliega de inmediato al líder legítimo (#1) de esa categoría específica (ej. *Pinheiro Neto Advogados* en Financiamientos de Brasil con sus 3 operaciones reales y métricas exactas).

---

## [5.11.3] — 2026-11-05 🔑 Flujo Completo de Recuperación y Restablecimiento de Contraseña ("¿Olvidaste tu contraseña?")

### 🔐 Authentication & Security
- **Activación del Enlace "¿Olvidaste tu contraseña?" en `/login`**:
  - Se sustituyó el enlace muerto anterior (`<a href="#">`) por una navegación reactiva mediante `<Link href="/forgot-password">`.
- **Nueva Página de Solicitud de Recuperación (`/forgot-password`)**:
  - Permite a los usuarios suscriptores y administradores ingresar su correo electrónico registrado para solicitar el restablecimiento seguro de su contraseña.
  - Verifica la existencia del usuario en la base de datos PostgreSQL (`prisma.user`).
  - Genera enlaces de recuperación de uso único y vigencia limitada mediante la API administrativa de Supabase (`supabaseAdmin.auth.admin.generateLink({ type: 'recovery' })`), eludiendo las restricciones de cuota y bloqueos de spam de los servidores de correo predeterminados.
- **Nueva Página de Restablecimiento de Contraseña (`/reset-password`)**:
  - Valida el token y la sesión autenticada establecida a través del callback `/auth/callback?next=/reset-password`.
  - Proporciona un formulario intuitivo con validación de longitud (mínimo 6 caracteres), verificación de coincidencia y visualización/ocultación de caracteres.
  - Actualiza la contraseña en Supabase Auth (`supabase.auth.updateUser({ password })`) y redirige automáticamente al usuario a su Dashboard de Ágora Plus.
  - Muestra un estado claro con botón para reintentar en caso de enlaces vencidos o ya utilizados.
- **Resiliencia en `AuthListener` (`src/components/auth/AuthListener.tsx`)**:
  - Evita redirecciones involuntarias al Dashboard cuando el evento de autenticación es `PASSWORD_RECOVERY`, asegurando que el usuario permanezca en `/reset-password` hasta definir su nueva contraseña.
- **Plantilla de Correo `PASSWORD_RESET` Integrada**:
  - Creada e insertada la plantilla de recuperación en la base de datos (`EmailTemplate`), panel SMTP administrativo (`/dashboard/admin/smtp`) y script semilla (`scripts/seed-email-templates.ts`).
  - Envío automático con diseño corporativo de Ágora Plus a través de **Resend** (`soporte@agora-lexlatin.com`) con fallback al mailer interno.

---

## [5.11.2] — 2026-11-05 ✉️ Ajuste en Plantillas de Correo Transaccional (Exclusión de Servicios no Activos)

### ✉️ Email Templates & Communications
- **Depuración de Beneficios en Plantilla de Cobro Exitoso (`PAYMENT_SUCCESS`)**:
  - Se eliminaron las menciones a *Ágora Copilot (IA)* y *Rankings interactivos de firmas, abogados e industrias* del listado de beneficios activos del correo de confirmación de suscripción PRO.
  - La plantilla ahora resalta únicamente los servicios disponibles y estables de la plataforma: *Acceso completo a la base histórica de M&A, emisiones y financiamientos de América Latina* y *Exportación de datos e informes de mercado personalizados*.
  - Actualización aplicada directamente en la base de datos de producción (`EmailTemplate`), en el panel de configuración SMTP (`src/app/dashboard/admin/smtp/page.tsx`), en el script semilla (`scripts/seed-email-templates.ts`) y en los manejadores de fallback del webhook de Stripe (`src/app/api/webhook/route.ts`).
- **Limpieza Preventiva en Plantillas `WELCOME` y `TRIAL_CANCELLED`**:
  - Ajustados los textos de bienvenida y cancelación de prueba para no prometer herramientas que aún se encuentran en fase de desarrollo o despliegue controlado.

---

## [5.11.1] — 2026-10-29 🔄 Estabilización del Cron ETL, Reconciliación 404 y Sincronización Integral

### 🐛 Fixed & Resolved
- **Caso 1 — Ingesta de Clones y Purga de Nodos Principales ("None")**:
  - Eliminado el nodo principal (`drupal-136899`) que estaba marcado como *None* en Drupal pero había quedado rezagado por falta de ejecución del cron.
  - Sincronizados y confirmados los 3 clones no publicados correspondientes (`drupal-136907`, `drupal-136908`, `drupal-136909`) con sus respectivas firmas asesoras, abogados participantes, empresas y sectores asociados.
- **Caso 2 — Actualización de Abogados y Empresas en Inversora Juramento (`drupal-136898`)**:
  - Ingesta exitosa de los 10 abogados involucrados y las 3 empresas (*Inversora Juramento S.A.*, *El Quebrachal S.A.*, *Estancia Lote 5*) editadas en Drupal. Verificado y activo en la API `/api/transactions/drupal-136898` y en el drawer de detalle.
- **Caso 3 — Purga de Operación Eliminada en Drupal (Greystar `drupal-136856`)**:
  - Eliminación atómica en base de datos (`Transaction` y todas sus tablas puente `TransactionAdvisor`, `TransactionLawyer`, `TransactionCompany`, `TransactionIndustry`) del nodo `136856` que había sido borrado en Drupal tras consolidarse en una operación múltiple.
- **Caso 4 — Sincronización de Operaciones del 28 de Octubre**:
  - Las 10 operaciones reportadas (incluyendo *YPF*, *Grenergy*, *ETB*, *Cloronor*, *Natan Ventures / Fonder*, *Cerro de Pasco*, *Interseguro*, *Solarity*, *Creditech VIII*, y *Capitânia Shoppings / Amazonas Shopping*) se encuentran completamente sincronizadas y disponibles en el módulo de Operaciones.

### ⚡ Reliability & Performance
- **Mayor Frecuencia de Sincronización en Vercel (`vercel.json`)**:
  - Se incrementó la frecuencia del cron de sincronización de 1 vez al día (`0 9 * * *`) a cada 4 horas (`0 */4 * * *`), garantizando que cualquier operación o edición realizada por el equipo de redacción durante la jornada laboral aparezca en Ágora pocas horas después.
- **Resiliencia en Conexión HTTP con Drupal (`/api/sync-drupal`)**:
  - Implementación de reintento automático con retroceso exponencial (`fetchWithRetry`) ante caídas transitorias de red o respuestas 5xx de Drupal.
- **Reconciliación Concurrente por Lotes para Nodos 404**:
  - Reemplazo del envío masivo de 80 peticiones paralelas simultáneas por procesamiento en lotes de 5 solicitudes concurrentes con timeout de 4.5s, evitando bloqueos por firewall o saturación de Nginx en Cloudways.

---

## [5.11.0] — 2026-10-28 🏭 Soporte Multi-Industria (N:M), Backfill Histórico y Organización Documental

### ✨ Added & Enhanced
- **Soporte Multi-Industria en Base de Datos (`TransactionIndustry` N:M)**:
  - Nuevo modelo puente `TransactionIndustry` (`transactionId`, `industryId` con índice único `@@unique([transactionId, industryId])`) en `prisma/schema.prisma`, permitiendo que una operación tenga múltiples industrias asociadas simultáneamente (comportamiento análogo a operaciones *Crossborder* por país), manteniendo `Transaction.industryId` por retrocompatibilidad.
- **Ingesta Completa de Industrias Asociadas en el ETL**:
  - Actualización de `src/app/api/sync-drupal/route.ts`, `src/app/api/admin/mysql-sync/route.ts` y `scripts/sync-mysql-hybrid.js` para iterar y vincular **todas** las industrias enviadas por Drupal en `post.industries[]` (eliminando el truncamiento previo que solo tomaba `post.industries[0]`).
  - Limpieza e inserción atómica de `TransactionIndustry` en cada re-sincronización y en las acciones administrativas de purga (`sync-actions.ts`, `/api/sync-drupal/reset`).
- **Filtro de Operaciones, Detalle, Exportación y Rankings Multi-Industria**:
  - **`GET /api/operations` y `GET /api/operations/filters`**: Al filtrar por una industria, ahora retorna toda operación que tenga dicha industria entre cualquiera de sus industrias asociadas (`industries.some`), devolviendo todas las industrias de la operación separadas por coma.
  - **Drawer de Detalle (`OperationsClient.tsx`) y Exportación PDF/Excel (`exportUtils.ts`)**: Despliegan la lista completa de industrias asociadas con viñetas.
  - **Métricas, Rankings y Copilot (`/api/metrics/industries`, `/api/metrics/countries`, `/api/metrics/firms`, `/dashboard`, `/api/chat`)**: Contabilizan cada industria asociada a la operación en los desgloses sectoriales.
- **Backfill Histórico desde el API de Drupal (`scripts/backfill-industries.js`)**:
  - Migración de `17,975` relaciones base y escaneo completo de las `25,400` publicaciones en el API de Drupal.
  - **`5,403` transacciones multi-industria actualizadas** en producción con **`6,327` nuevos vínculos de industria** (verificado con el caso *Tidewater* `drupal-131758`, ahora visible bajo *Gas Natural*, *Petróleo* y *Transporte y logística*).

### 🐛 Fixed
- **UX en Selector de Filtros (`SearchableSelect.tsx`)**:
  - Se amplió el ancho mínimo del menú desplegable (`sm:min-w-[380px]`) y se habilitó el salto de línea (`break-words`) con tooltip `title` para evitar que industrias con prefijos largos idénticos (*"Energía y recursos naturales | No Renovable - Carbón / Gas Natural / Petróleo"*) se vieran truncadas e indistinguibles en el listado.

### 📚 Documentation
- **Estructuración y Actualización de Documentación Maestra (`docs/`)**:
  - Creación de `docs/01_ARQUITECTURA_SOLUCION_AGORA_PLUS.md`, `docs/02_CONTRATO_API_DRUPAL.md` y `docs/03_REGLAS_NEGOCIO_Y_PIPELINE_ETL.md`.
  - Organización de documentos históricos, diagramas, reportes de auditoría y scripts auxiliares en subcarpetas dedicadas.

---

## [5.10.0] — 2026-10-24 🔒 Bloqueo Estricto Post-Cancelación, Candado Anti-Abuso y Enrutamiento al Checkout

### ✨ Added & Enforced
- **Revocación Estricta e Inmediata de Acceso (`DashboardLayout`)**:
  - Implementación de gatekeeper central en `src/app/dashboard/layout.tsx` para usuarios regulares (`USER`):
    - Bloqueo y redirección inmediata a `/deactivated` si `subscription.status === 'CANCELED'`.
    - Bloqueo por desactivación explícita (`user.isActive === false`).
    - Bloqueo por prueba vencida (`status === 'TRIAL'` con `trialEndsAt < now` sin conversión a plan activo).
    - Bloqueo en cuentas corporativas hijas si la cuenta matriz (`parentId`) está inactiva o cancelada.
    - Excepción de acceso total garantizada para administradores (`ADMIN` y `SUPERADMIN`).
- **Candado Anti-Abuso de Pruebas Gratuitas (1 Prueba por Correo de por Vida)**:
  - **En Registro (`/register`)**: Si un correo ya existía en la base de datos y utilizó o canceló una prueba previa, el sistema le impide registrarse gratis de nuevo y despliega un banner destacado: *"Este correo ya se registró para una prueba gratuita. Si deseas suscribirte a Ágora Plus, puedes ingresar al checkout para pagar tu plan oficial"* junto a un botón directo `Ir al Checkout y Pagar`.
  - **En Checkout Público e Interno (`/api/public-checkout` y `/api/checkout`)**: Detección inteligente por email o usuario autenticado. Si el usuario ya disfrutó de una prueba previa o canceló, **se elimina el parámetro `trial_period_days: 15`** y Stripe procesa el cobro del primer mes de forma inmediata al ingresar la tarjeta.
  - **En Pantalla de Cuenta Desactivada (`/deactivated`)**: Para usuarios cancelados o con prueba concluida, se integró el botón directo `Suscribirme con Plan Oficial` prellenado con su correo para reactivación inmediata sin soporte manual.
- **Cancelación Inmediata y Definitiva (`/api/subscription/cancel`)**:
  - Al procesar la cancelación en la app, se ejecuta `stripe.subscriptions.cancel(subId)` inmediatamente en lugar de diferirlo a fin de ciclo.
  - Sincronización atómica en Prisma: `subscription.status = 'CANCELED'`, `cancelAtPeriodEnd = false`, y `user.isActive = false`.
  - Modal de cancelación actualizado en `CancelSubscriptionModal.tsx` aclarando el corte inmediato de acceso, garantía de cero cargos futuros y redirección inmediata a `/deactivated`.
- **Sincronización Bidireccional en Webhooks y Panel Admin**:
  - Webhooks de Stripe (`customer.subscription.deleted` / `canceled` y `checkout.session.completed`) sincronizan automáticamente `user.isActive` (false en cancelación, true en pago).
  - Acciones de administrador (`deactivateUser` / `reactivateUser` en `actions.ts` y `toggleUserActiveStatus` en `user-actions.ts`) sincronizan tanto `user.isActive` como `subscription.status`.
  - Cron diario (`check-subscriptions`) audita pruebas vencidas (`diffDays < 0`) y desactiva el acceso en automático.
- **Limpieza de Datos en Producción**:
  - Normalización de las cuentas canceladas existentes en la base de datos (incluyendo la cuenta de prueba de Henry Infante `henryjinfantec2366@gmail.com`) con `isActive: false` para expulsión inmediata.

---

## [5.9.0] — 2026-10-22 🔔 Auditoría de Actividad, Contingencia de Trials y Garantía de Cero Cargos

### ✨ Added & Enhanced
- **Auditoría de Actividad y Primer Acceso (`User.firstLoginAt` / `User.lastLoginAt`)**:
  - Nuevas columnas en el modelo `User` en PostgreSQL para registrar el primer acceso a la plataforma y la última fecha de actividad de sesión.
  - Captura transparente y regulada en `DashboardLayout`, `auth/callback` y Server Action de login.
  - Indicadores visuales en el panel de administración (`UsersClient.tsx`): `✓ Accedió: DD/MM/AAAA` vs `⚠️ Nunca ha ingresado` para segmentar leads en el CRM de Ayudante X.
- **Motor de Contingencia para Periodos de Prueba (`/api/cron/check-subscriptions`)**:
  - El cron diario ahora audita proactivamente todas las suscripciones en estado `TRIAL`.
  - Evalúa la ventana de expiración a ≤ 3 días y dispara en automático el correo `REMINDER_TRIAL` por Resend (`soporte@agora-lexlatin.com`).
  - Candado anti-spam con el campo `Subscription.trialReminderSentAt` para evitar duplicidad de envíos.
  - Disparo en tiempo real del evento comercial `TRIAL_EXPIRING` hacia Ayudante X / GoHighLevel.
  - Acceso seguro al endpoint mediante token `CRON_SECRET` o sesión autenticada de Administrador.
- **Botón Manual de Aviso de Cobro (`UsersClient.tsx`)**:
  - Incorporación de botón directo `Aviso Cobro` (`Mail`) para forzar o reenviar la notificación de fin de prueba a cualquier usuario en `TRIAL` en 1 clic.
- **Validación del Ciclo Completo de Cancelación (Caso Henry Infante)**:
  - Entrega exitosa del recordatorio preventivo con 1 día de anticipación a `henryjinfantec2366@gmail.com`.
  - Cancelación anticipada procesada de forma impecable vía portal y webhook de Stripe.
  - Despacho inmediato del correo de *Garantía de Cero Cargos* (`TRIAL_CANCELLED`) confirmando la anulación total de la suscripción sin cargos a la tarjeta.

---

## [5.8.0] — 2026-10-20 🌐 Fusión de "Jurisdicciones" e "Industrias" (3-Level Storytelling)

### ✨ Added & Unified
- **Fusión de Módulos (Jurisdicciones + Industrias)**:
  - Se eliminó el enlace independiente de *Industrias* en la barra lateral (`Sidebar.tsx`) y en el panel de configuración de administradores (`RankingsToggleClient.tsx`). La sección **RANKINGS ANALÍTICOS** ahora contiene únicamente **`Clasificación`** (icono `Building2`) y **`Jurisdicciones`** (icono `Globe`).
  - La ruta heredada `/dashboard/metrics/industries` redirige automáticamente a `/dashboard/metrics/countries` (`redirect`).
- **Storytelling Analítico en 3 Niveles en `Jurisdicciones` (`/dashboard/metrics/countries`)**:
  1. **Nivel 1 (Macro / Mapa Interactivo)**:
     - Mapa interactivo Mercator global/latinoamericano destacado en la cabecera. Se retiraron las tarjetas superiores de KPIs globales para darle protagonismo absoluto a la geografía.
     - Hover dinámico con tooltip enriquecido mostrando volumen de operaciones y monto acumulado por país.
     - Barra de herramientas con selector de país `SearchableSelect` con buscador en vivo, por defecto configurado en **México** con prioridad a jurisdicciones de Latinoamérica.
  2. **Nivel 2 (Sectores por País)**:
     - Tabla de industrias activas del país seleccionado con columnas: `Industria`, `Operaciones` (con badge del % que representa del total del país), y `Monto Acumulado (USD)` (estrictamente operaciones públicas; confidenciales = $0).
     - Ordenable interactivamente tanto por número de transacciones como por monto acumulado.
     - Gráfico Donut (`PieChart` / `recharts`) con desglose visual del % de participación de los sectores principales.
  3. **Nivel 3 (Clímax: Firmas Asesoras Líderes por Sector)**:
     - Al seleccionar cualquier industria (por defecto la industria #1 del país seleccionado, e.g. "Banca"), se despliega la tabla de firmas: `Firmas Asesoras en [Industria] — [País]`.
     - Columnas: `#` (clasificación limpia: 1, 2, 3... sin emojis ni medallas), `Firma`, `Número de Operaciones en Sector`, y `Monto Acumulado en Sector (USD)`.
     - Ordenable por operaciones (#) o monto ($).
     - Botón de acceso directo para explorar las transacciones de dicho sector en el módulo de Operaciones.
- **Motor Server-Side (`/api/metrics/countries`)**:
  - Consultas paralelas vía `Promise.all` que entregan en una sola respuesta atómica los datos del mapa global (`mapData`), el catálogo de países, el desglose sectorial del país (`industries`) y las firmas asesoras locales por sector con cálculo de montos públicos.
- **Exportación a Excel**:
  - Exporta el reporte consolidado de industrias y firmas del país seleccionado.

---

## [5.7.0] — 2026-10-20 🏆 Rediseño de "Clasificación de Firmas" (Country-Centric Ranking)

### ✨ Added & Redesigned
- **Módulo "Clasificación" (anteriormente "Firmas Asesoras")**:
  - Renombrado en la barra lateral (`Sidebar.tsx`) y en el panel de configuración de administradores (`RankingsToggleClient.tsx`).
  - **Filtro Principal por País**: Selector estilizado `SearchableSelect` con buscador interno (`Buscar país...`), ubicado en la barra de herramientas directamente encima de la tabla. País por defecto: **México**, con priorización de jurisdicciones de Latinoamérica (*México, Brasil, Chile, Colombia, Perú, Argentina...*).
  - **Tabla de Clasificación Consolidada (1 fila por firma)**:
    1. **`#` (Clasificación)**: Numeración limpia (1, 2, 3...) sin emojis ni medallas.
    2. **`Firma`**: Nombre de la firma legal y país, con opción de ordenamiento alfabético.
    3. **`Número de Operaciones`**: Total de transacciones asesoradas con desglose contextual de públicas vs. confidenciales. Criterio de ordenamiento por defecto (`sortBy=deals&sortOrder=desc`).
    4. **`Monto Acumulado (USD)`**: Suma matemática exacta de operaciones con valor público en dólares (transacciones confidenciales suman $0 al monto acumulado pero se cuentan en el total de operaciones). Ordenable con 1 clic (`sortBy=value&sortOrder=desc`).
- **Motor Server-Side (`/api/metrics/firms`)**:
  - Agregación eficiente en Prisma agrupando operaciones por firma local (`firm.country = selectedCountry`).
  - Filtros cruzados dinámicos por tipo (`M&A`, `Financiamientos`, `Emisiones`) y rango de fechas (`dateAnnounced`).
  - Mapeo de ranking positions consistente incluso al filtrar por búsqueda de texto de firma.
- **Panel Lateral de Detalle Interactivo**:
  - Al hacer clic en cualquier firma de la tabla, despliega la lista desglosada de operaciones asesoradas con montos y acceso directo al modal de detalle completo (`EntityDetailModal`).
- **Exportación a Excel**:
  - Exporta las columnas consolidadas: `Clasificación`, `Firma`, `País`, `Número de Operaciones`, `Operaciones Públicas`, `Operaciones Confidenciales`, `Monto Acumulado (USD)`.

---

### 🐛 Fixed & Diagnosed
- **Error al Abrir Portal de Facturación ("Gestionar Suscripción")** — Al pulsar *"Gestionar Suscripción"*, Stripe devolvía `StripeInvalidRequestError: No such customer: 'cus_VP706vnkkzEY5u'; a similar object exists in live mode, but a test mode key was used to make this request` (500 en `/api/portal`). Vercel tenía configurada la clave `sk_test_...` de la cuenta de LexLatin (`acct_1NvmaWA8zDaMc9Ma`), mientras que los checkouts ocurrían en Live Mode.
  - Se recreó `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` como tipo **Config** (resolviendo el bloqueo de seguridad de Vercel para prefijos de framework públicos) con la clave `pk_live_...`.
  - Se actualizó `STRIPE_SECRET_KEY` con la clave de producción `sk_live_...`.
  - Se diagnosticó y verificó en vivo la generación exitosa de URLs del Customer Portal (`urlGenerated: true`) para clientes de producción.
- **Bloqueo de Cambio de Contraseña para Usuarios de Enlace Mágico** — Los usuarios suscritos vía Stripe Checkout y Magic Link no poseían contraseña previa en Supabase Auth. El modal en `Header.tsx` (`PasswordChangeModal`) y la Server Action `changeOwnPassword` (`/profile/actions.ts`) exigían `currentPassword` obligatoria y llamaban a `signInWithPassword`, arrojando siempre *"La contraseña actual es incorrecta"*.
  - `changeOwnPassword` ahora trata `currentPassword` como opcional: si el usuario no tiene contraseña previa, actualiza directamente en Supabase Auth mediante `supabase.auth.updateUser({ password })`. Si se provee, valida primero la contraseña anterior.

### ✨ Added
- **Modal de "Establecer o Cambiar Contraseña" en Header**:
  - Título y descripción actualizados para permitir a cualquier usuario definir su contraseña personal directamente desde su sesión activa.
  - Campo *"Contraseña Actual"* marcado como opcional con texto de ayuda contextual: *"💡 Si accediste mediante enlace a tu correo y aún no tienes contraseña, puedes dejar este campo vacío"*.
  - Menú de perfil renombrado a *"Establecer / Cambiar Contraseña"*.
- **Herramienta de Asignación / Reseteo de Contraseña en Admin (`UsersClient.tsx`)**:
  - Botón de acción con ícono de llave (`KeyRound` - *"Password"*) incorporado en la tabla de usuarios de suscripción regular (`/dashboard/admin/users`).
  - Permite a los administradores generar una contraseña temporal segura en Supabase Auth (`resetUserPassword`) y copiarla en 1 clic para compartirla con el cliente.
- **Restauración de Ciclo de Prueba**:
  - Suscripción de Henry Infante confirmada en estado `TRIAL` con `cancelAtPeriodEnd: false` y vencimiento hasta el 23 de octubre de 2026.

---

## [5.3.0] — 2026-10-07 💳 Stripe Webhooks & Ciclo Completo de Correos Transaccionales (Resend)

### 🐛 Fixed & Diagnosed
- **Stripe Webhook Inactivo en Producción** — El destino de webhook `agora-produccion` (`https://www.agora-lexlatin.com/api/webhook`) en la cuenta Stripe de LexLatin (`acct_1NvmaWA8zDaMc9Ma`) estaba marcado como *Deshabilitado*. La URL sin `www.` devolvía `HTTP 308` (redirección no soportada por Stripe). Se habilitó el webhook con `www.` y se actualizó `STRIPE_WEBHOOK_SECRET` en Vercel.
- **Supabase Auth Redirect URL Desfasado** — La configuración de Supabase Auth tenía `Site URL = https://agora-saas-plus.vercel.app`, lo que causaba redirecciones fallidas y error `otp_expired`. Se actualizó el Site URL a `https://www.agora-lexlatin.com` y se agregaron las URLs permitidas en Redirect URLs.
- **Doble soporte en Auth Callback (`/auth/callback`)** — Se actualizó el endpoint para soportar tanto el intercambio de código PKCE (`exchangeCodeForSession(code)`) como la verificación de OTP por hash (`verifyOtp({ token_hash, type })`), garantizando inicio de sesión instantáneo desde enlaces de correo en móvil y escritorio.

### ✨ Added
- **6 Plantillas Dinámicas de Correo Transaccional (`EmailTemplate` model)**:
  1. `WELCOME`: Bienvenida con enlace mágico de acceso directo al Dashboard tras checkout de prueba de 15 días.
  2. `REMINDER_TRIAL`: Aviso preventivo enviado automáticamente 3 días antes de finalizar la prueba gratuita con enlace a `/billing`.
  3. `TRIAL_CANCELLED`: Confirmación formal de cancelación con "Garantía de Cero Cargos", confirmando que no se realizó ni realizará cobro alguno.
  4. `PAYMENT_SUCCESS`: Confirmación de cobro exitoso al pasar a PRO, bienvenida formal y detalle de beneficios activos.
  5. `DUNNING`: Alerta inmediata de cobro fallido/tarjeta rechazada con enlace directo al Portal de Clientes de Stripe.
  6. `UPCOMING_RENEWAL`: Notificación 3 días antes de cada renovación mensual recurrente.
- **Editor Admin Tabulado en `/dashboard/admin/smtp`**: Panel con 6 pestañas interactivas, guía de variables dinámicas (`{{userFirstname}}`, `{{dashboardUrl}}`) y guardado directo en PostgreSQL.
- **Flujo de Dunning y Recuperación**: Banner persistente de alerta roja (`DunningBanner.tsx`) cuando el estado es `PAST_DUE`, integración con Stripe Billing Portal (`/api/portal`) y reactivación automática a `ACTIVE` con correo de confirmación al recibir `invoice.payment_succeeded`.
- **Scripts de Soporte**:
  - `scripts/seed-email-templates.ts`: Inicialización de plantillas en PostgreSQL.
  - `scripts/rescue-user.ts`: Provisionamiento manual de usuarios de prueba.
  - `scripts/delete-test-user.ts`: Depuración atómica de usuarios en Prisma y Supabase Auth para pruebas limpias.

---

## [5.2.0] — 2026-09-03 🧹 Sincronización Destructiva y Purga de Nodos Eliminados / 'None'

### 🐛 Fixed
- **Notas eliminadas en Drupal persistían en Ágora (Nodos 404)** — Los nodos eliminados en Drupal (ej. 132999 Mercado Pago, 133004 Chubut, 133243 Banco Provincia Buenos Aires, 133487 Banco Comafi) dejaban de ser devueltos por la API REST de Drupal. Ágora solo realizaba `upsert`, por lo que nunca los eliminaba de Supabase.
- **Notas principales con `None` aparecían indebidamente** — En operaciones múltiples consolidadas con clones, la nota principal tiene `field_tipo_de_noticia = null` (`- None -`). `sync-drupal/route.ts` saltaba el post pero nunca lo borraba si ya existía en la BD. En `mysql-sync/route.ts` y `scripts/sync-mysql-hybrid.js`, la condición `if (p.tipo && p.tipo !== 'Transacción')` evaluaba `null` como falso e importaba los registros.

### ✨ Added
- **Sincronización destructiva activa en `sync-drupal/route.ts`**: Cuando un post viene en `None`, sin evidencia transaccional, o como portal original (2+ áreas), se elimina automáticamente en cascada de Ágora si ya existía.
- **Herramienta de Purga en UI (`MassiveSyncClient.tsx`) y Server Action (`sync-actions.ts`)**: Botón *"Purgar Eliminadas/None"* en Configuración Admin para limpiar notas eliminadas en Drupal y notas en `None`.
- **Script autónomo de mantenimiento (`scripts/purge-deleted-and-none.ts`)**: Depuración directa y segura de registros obsoletos y huérfanos.

### 📊 Resultados de la Purga
- 68 transacciones obsoletas / eliminadas removidas de la base de datos de producción.
- 177 relaciones de asesores, 486 de abogados y 254 de empresas eliminadas en cascada.
- Clones legítimos con montos específicos (ej. 134459, 134460, 134461) preservados intactos.

---

## [5.1.0] — 2026-08-05 🏢 Companies Fix

### 🐛 Fixed
- **Companies endpoint returning empty arrays** — Root cause: Drupal's `loadCompaniesWithRoles()` had LEFT JOINs to `paragraph__field_rol_arrendamientos` which **doesn't exist** in the database. The `SQLSTATE[42S02]` error was caught silently by try/catch → returned `[]` for all companies.
- Fixed by Drupal team (Editorial Group) removing non-existent table references from `$roleTables` array and the COALESCE role resolution.

### 📊 Post-Fix Verification
| Metric | Value |
|---|---|
| Transacciones totales | 18,751 |
| Empresas únicas | 46,924 |
| Links transacción↔empresa | 66,742 |
| Cobertura | **91%** (17,129/18,751) |
| Top empresa | Banco Itaú BBA S.A. (966 tx) |

### 📋 Top Roles
- Colocador/Estructurador: 10,974
- Comprador: 9,236
- Emisor: 7,102
- Prestamista: 6,576
- Vendedor: 6,496
- Target: 5,710

### 📝 Documentation
- Created `FIX_EMPRESAS_DRUPAL_v2.md` — technical spec for Drupal team
- Created `MENSAJE_DRUPAL_FIX_EMPRESAS.md` — communication doc
- Created `FIX_FINAL_EMPRESAS.md` — root cause and resolution
- Documented Drupal 3-tier paragraph schema: Node → Paragraph → Company Node
- Mapped all role tables: `paragraph__field_rol_fusiones_y_adquisicion`, `paragraph__field_rol_em`, `paragraph__field_rol_financiamiento`, `paragraph__field_tipo_de_operacion`

### ⚠️ Known Issue
- `paragraph__field_rol_arrendamientos` — Still referenced in some Drupal watchdog logs. Drupal team should clean up the reference to prevent log noise.

---

## [5.0.0] — 2026-07-21 🔄 Custom REST API Migration

### Added
- Custom Drupal REST API module (`agora_api`) at `/api/agora/transactions`
- Token auth via `X-Agora-Token` header (replaces Basic Auth)
- Pre-joined data with all relationships resolved (firms, lawyers, companies, monetary)
- CronLog audit system with date-filterable admin panel
- Repair Excerpts fast-path tool (200 records/call)
- MassiveSyncClient with offset tracking and retry logic

### Changed
- Migrated from Drupal JSON:API to Custom REST API
- HTML-preserving body rendering with sanitized tags
- UTC date boundary fix across all metrics APIs
- MassiveSyncClient offset counter fix (was inflating 10:1)

### Removed
- JSON:API includes parsing
- Basic Auth credential management
- PHP Proxy (`agora-bulk-export.php`) — deprecated, returns 404

---

## [4.1.0] — 2026-06-26 🔐 RBAC v4.1

### Added
- SUPERADMIN role (3-tier: USER/ADMIN/SUPERADMIN)
- B2B account types (INDIVIDUAL/CORPORATE)
- Admin Control Panel with conditional rendering
- Server Action role protections

---

## [4.0.0] — 2026-06-22 🚀 Enterprise SaaS Launch

### Added
- Stripe Billing with subscription management
- Agentic AI Copilot (Vercel AI SDK + OpenAI)
- Resend transactional emails
- Operations and Analytics modules (Recharts, React Simple Maps)
- Excel export for Operations (SaaS users)
- Marketing tracking (GA4 + Meta Pixel)
