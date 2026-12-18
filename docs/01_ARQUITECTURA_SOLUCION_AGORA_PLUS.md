# 🏗️ 01. Arquitectura de la Solución — Ágora Plus SaaS

> **Versión:** 5.12.0  
> **Última actualización:** 18 de diciembre de 2026  
> **Dominio Producción:** [https://www.agora-lexlatin.com](https://www.agora-lexlatin.com)  
> **Repositorio:** `github.com/mov1datc1/agora_saas_plus` (`dev` → `main`)

---

## 1. Visión General de la Arquitectura

**Ágora Plus** es la plataforma SaaS B2B de inteligencia transaccional del mercado legal latinoamericano para **LexLatin**. Extrae, filtra, clasifica y normaliza las operaciones corporativas cargadas por el equipo de Data Entry en el CMS Drupal 8 de LexLatin y las sirve mediante una arquitectura Serverless de alta velocidad en **Next.js + Supabase PostgreSQL + Prisma + Vercel**.

```mermaid
flowchart LR
    subgraph DrupalCMS ["🏛️ CMS Drupal 8 (Cloudways)"]
        MySQL[("MySQL Producción\nzwcjasengh")]
        AgoraAPI["Módulo Custom REST\nGET /api/agora/transactions"]
        MySQL --> AgoraAPI
    end

    subgraph VercelEdge ["⚡ Vercel Serverless (Next.js 16 App Router)"]
        CronETL["Cron /api/sync-drupal\n(Cada 4 horas 0 */4 * * *)"]
        AdminSync["Sync Masiva / MySQL\n(/api/admin/mysql-sync)"]
        Classifier["Motor Clasificación 5 Fases\n(classificationEngine.ts)"]
        APIRoutes["APIs Server-Side\n(/api/operations, /api/metrics/*)"]
        CronSubs["Cron /api/cron/check-subscriptions\n(Auditoría Trials y Cortes)"]
        Copilot["Ágora Copilot IA\n(/api/chat + Prisma Tools)"]
    end

    subgraph SupabaseCloud ["🗄️ Supabase Cloud"]
        PgBouncer["Supavisor Pooler (:6543)"]
        Postgres[("PostgreSQL 15\nDatos Transaccionales & SaaS")]
        SupaAuth["Supabase Auth\n(PKCE + Password Recovery + Magic Link)"]
        PgBouncer --> Postgres
    end

    subgraph ExternalIntegrations ["🔗 Servicios Externos"]
        Stripe["💳 Stripe Live\n(Checkout, Portal, Webhooks)"]
        Resend["✉️ Resend\n(7 Plantillas Oficiales HTML)"]
        GHL["📣 CRM Ayudante X / GHL\n(Webhooks de Ciclo de Vida)"]
    end

    AgoraAPI ==>|"X-Agora-Token (JSON plano)"| CronETL
    MySQL -.->|"Sync Híbrida / Backfill"| AdminSync
    CronETL --> Classifier --> PgBouncer
    AdminSync --> Classifier
    APIRoutes <==> PgBouncer
    Copilot <==> PgBouncer
    CronSubs --> PgBouncer
    CronSubs --> Resend
    CronSubs --> GHL
    Stripe <==>|"Webhooks /api/webhook"| VercelEdge
```

---

## 2. Stack Tecnológico

| Capa | Tecnología | Versión / Configuración |
|---|---|---|
| **Framework Full-Stack** | Next.js (App Router + Server Actions) | `16.2.9` |
| **Librería UI** | React + Tailwind CSS v4 + Framer Motion | `19.2.4` |
| **ORM & Pooler** | Prisma ORM + `@prisma/adapter-pg` (`pg`) | `7.8.0` (Max 2 conn/instancia hacia puerto `6543`) |
| **Base de Datos** | PostgreSQL en Supabase | `15.x` |
| **Autenticación** | Supabase Auth (`@supabase/ssr`) | Sesiones vía cookies HTTP-only + verificación server-side `verifyOtp(token_hash)` en dominio propio |
| **Visualización** | Recharts + `react-simple-maps` + `d3-scale` | Mapas Mercator interactivos + gráficos dinámicos |
| **Copilot IA** | Vercel AI SDK + OpenAI `gpt-4o-mini` | Tool-Calling determinístico sobre Prisma |
| **Pagos y Facturación** | Stripe Live Mode (`acct_1NvmaWA8zDaMc9Ma`) | Checkout, Billing Portal y Webhook `/api/webhook` |
| **Emails Transaccionales** | Resend (`soporte@agora-lexlatin.com`) | 7 plantillas dinámicas administrables en BD (HTML + texto plano + `replyTo`) |
| **Fuente de Datos** | Módulo Drupal Custom `agora_api` | `GET https://lexlatin.com/api/agora/transactions` |

---

## 3. Modelo de Datos Relacional (Prisma Schema)

El esquema (`prisma/schema.prisma`) modela tanto el **Data Warehouse Transaccional** como el **Core SaaS B2B**:

```mermaid
erDiagram
    Transaction ||--o{ TransactionIndustry : "N:M industrias asociadas"
    Industry ||--o{ TransactionIndustry : "participa en"
    Transaction }o--o| Industry : "industryId (primaria/legacy)"
    Transaction ||--o{ TransactionAdvisor : "firmas asesoras"
    Firm ||--o{ TransactionAdvisor : "asesora en"
    Transaction ||--o{ TransactionCompany : "empresas y roles"
    Company ||--o{ TransactionCompany : "interviene en"
    Transaction ||--o{ TransactionLawyer : "abogados involucrados"
    Lawyer ||--o{ TransactionLawyer : "participa en"
    Firm ||--o{ Lawyer : "pertenece a"
    User ||--o| Subscription : "1:1 suscripción"
    User ||--o{ User : "parentId (Equipo Corporativo)"
    User ||--o{ DailyUsage : "límite diario trial"
    User ||--o{ CopilotUsage : "límite mensual IA"
```

### 3.1. Tablas Principales del Universo Transaccional
* **`Transaction`**: Núcleo de cada operación (`id = "drupal-{nid}"`, `title`, `type` [`M&A` | `Financiamientos` | `Emisiones` | `Operación General`], `value` en USD, `valueString`, `status`, `country` separado por comas para operaciones Crossborder, `isPublished`, `practiceArea`, `typeOverride`, `dateAnnounced`, `dateClosed`, `link`, `excerpt` HTML sanitizado).
* **`Industry` y `TransactionIndustry` (Soporte Multi-Industria N:M)**:
  * Cada operación puede tener **múltiples industrias asociadas** cargadas en Drupal (por ejemplo: *Gas Natural*, *Petróleo* y *Transporte y logística*).
  * La tabla puente `TransactionIndustry` (`@@unique([transactionId, industryId])`) almacena todas las industrias asociadas a la operación, mientras que `Transaction.industryId` conserva la primera industria por compatibilidad.
* **`Firm` y `TransactionAdvisor`**: Firmas legales asesoras (incluyendo sede, ej. `"Cuatrecasas - Santiago"`).
* **`Company` y `TransactionCompany`**: Empresas participantes con su rol normalizado (`Comprador`, `Vendedor`, `Target`, `Emisor`, `Prestatario`, `Prestamista`, `Líder Sindicato Bancos`, etc.).
* **`Lawyer` y `TransactionLawyer`**: Abogados participantes en la transacción.

### 3.2. Tablas del Core SaaS, Seguridad y Auditoría
* **`User`**: Usuarios con roles (`USER`, `ADMIN`, `SUPERADMIN`), tipo de cuenta (`INDIVIDUAL`, `CORPORATE`, `CORPORATE_3`), jerarquía corporativa (`parentId`), control de acceso (`isActive`), y auditoría de sesión (`firstLoginAt`, `lastLoginAt`).
* **`Subscription`**: Estado de suscripción sincronizado con Stripe (`TRIAL`, `ACTIVE`, `PAST_DUE`, `CANCELED`, `INCOMPLETE`), `trialEndsAt`, `trialReminderSentAt`, `currentPeriodEnd`, `cancelAtPeriodEnd`.
* **`EmailTemplate`**: Las 7 plantillas HTML editables desde `/dashboard/admin/smtp` (`WELCOME`, `REMINDER_TRIAL`, `TRIAL_CANCELLED`, `PAYMENT_SUCCESS`, `DUNNING`, `UPCOMING_RENEWAL`, `PASSWORD_RESET`).
* **`SystemConfig`**: Configuración global en vivo (restricciones de trial, visibilidad de métricas/rankings, modo mantenimiento, webhooks de CRM y etiquetas GHL).
* **`CronLog` y `SyncJob`**: Bitácora de ejecuciones automáticas y manuales del ETL y auditoría de suscripciones.

---

## 4. Módulos de la Aplicación y APIs Server-Side

1. **Explorador de Operaciones (`/dashboard/operations` → `GET /api/operations`)**:
   * Filtrado server-side combinado por **País(es)**, **Rango de Fechas** (usando fecha efectiva `COALESCE(dateClosed, dateAnnounced)`), **Valor Económico (USD)**, **Firma de Abogados (con sede)**, **Industria** (busca en todas las industrias asociadas vía `TransactionIndustry`), **Abogado**, **Tipo de Operación** (`M&A`, `Financiamientos`, `Emisiones`) y **Búsqueda de texto libre**.
   * Panel lateral de resumen con KPIs en vivo (Total operaciones, Valor Agregado USD, Ticket Promedio USD).
   * Drawer de detalle de transacción (`GET /api/transactions/[id]`) y exportación nativa a **PDF** y **Excel** (incluyendo columna `Extracto / Resumen` sanitizada).
2. **Clasificación de Firmas (`/dashboard/metrics/firms` → `GET /api/metrics/firms`)**:
   * Ranking centrado en país (por defecto México, con priorización de Latinoamérica) ordenable por número de operaciones o monto público acumulado (USD), desglosando operaciones públicas vs. confidenciales y tarjeta lateral sincronizada dinámicamente con el líder #1 de cada rubro.
   * **Alineación Canónica (`v5.11.5`)**: Utiliza el mismo criterio `COALESCE(dateClosed, dateAnnounced)` y agregación de país que `Operaciones` y `Jurisdicciones` para que los totales de operaciones y montos coincidan al 100%.
   * **Exportación Excel Multi-Hoja (`v5.11.8`)**: Hoja 1 (*Clasificación de Firmas*) con columna `Resumen de Operaciones` visible directamente + Hoja 2 (*Operaciones y Extractos*) con 1 fila por operación y extracto completo.
3. **Jurisdicciones e Industrias — Storytelling en 3 Niveles (`/dashboard/metrics/countries` → `GET /api/metrics/countries`)**:
   * **Nivel 1:** Mapa interactivo Mercator con volumen y monto acumulado por jurisdicción (sin doble conteo en transacciones multi-industria).
   * **Nivel 2:** Desglose de industrias activas en el país seleccionado (contabilizando todas las industrias asociadas en `TransactionIndustry`) + gráfico Donut de participación sectorial.
   * **Nivel 3:** Ranking de firmas líderes dentro del binomio `[Industria] × [País]` con exportación Excel Multi-Hoja incluyendo `Resumen de Operaciones` y `Operaciones y Extractos`.
4. **Ágora Copilot & BI Studio (`/dashboard/copilot` → `POST /api/chat`, `GET /api/reports/firms`, `POST /api/reports/intelligence` — `v5.12.0`)**:
   * **Pestaña Chat IA:** Asistente analítico conversacional impulsado por OpenAI `gpt-4o-mini` conectado directamente a Prisma.
   * **Pestaña Reportes Inteligentes 360° (PDF):** Estudio B2B para generar reportes ejecutivos vendibles a firmas legales (seleccionando firma consolidada o sedes específicas, jurisdicción, horizonte 3M/6M/4S/3A/YTD y servicio), con matriz Prime vs. Emergentes, evolución multi-horizonte, entidades financieras, radar White-Space, abogados líderes, corredores cross-border, diagnóstico IA y exportación a **PDF Ejecutivo Vectorial (8 páginas A4)** y **Excel BI (8 hojas)**.
5. **Autenticación, Recuperación de Contraseña y Enlace Mágico en Dominio Propio (`v5.11.10`)**:
   * **Rutas:** `/login` (`login`, `loginWithMagicLink`), `/forgot-password` (`sendPasswordResetLink`), `/auth/callback` (`verifyOtp` / `exchangeCodeForSession`) y `/reset-password` (`ResetPasswordClient`).
   * **Regla de Enlaces en Dominio Propio (`token_hash`):** Tanto la recuperación de contraseña como el Enlace Mágico generan el token vía `supabaseAdmin.auth.admin.generateLink` y construyen el enlace directamente sobre **`https://www.agora-lexlatin.com/auth/callback?token_hash=<hashed_token>&type=<recovery|magiclink>&next=<ruta>`** en lugar de exponer URLs de `*.supabase.co`. Esto evita que Supabase recorte `redirect_to` hacia `/` y alinea el dominio del botón con el remitente `soporte@agora-lexlatin.com` para asegurar entrega en bandeja principal de Gmail/Outlook.
   * **Envío y Validación Estricta:** Despachado vía **Resend** con versión HTML + texto plano (`text`) + `replyTo: soporte@agora-lexlatin.com`. Si Resend y el fallback fallan, el formulario muestra error explícito y nunca un falso positivo.
6. **Gatekeeper de Suscripciones, Cancelación Diferida y Candado Anti-Abuso (`v5.11.7` / `v5.11.9`)**:
   * Validación central en `src/app/dashboard/layout.tsx` y `src/app/(auth)/login/actions.ts`: bloquea cuentas con `isActive === false`, `status === 'CANCELED'`, `TRIAL` vencido o suscripción pagada con `cancelAtPeriodEnd === true` cuyo `currentPeriodEnd < now`.
   * **Cancelación Diferida:** Los usuarios con suscripción pagada (`ACTIVE`) que cancelan conservan acceso total hasta `currentPeriodEnd` (`cancel_at_period_end: true` en Stripe); las bajas durante `TRIAL` son inmediatas. Ver contrato detallado en [`04_INTEGRACION_STRIPE_Y_CICLO_SUSCRIPCIONES.md`](./04_INTEGRACION_STRIPE_Y_CICLO_SUSCRIPCIONES.md).
   * **Candado de 1 Prueba por Correo:** Si un email ya tuvo prueba previa, `/register`, `/api/checkout` y `/api/public-checkout` omiten los 15 días de trial y dirigen al pago inmediato.
7. **Pipeline de Sincronización ETL y Reconciliación Optimizada (`/api/sync-drupal` — `v5.11.6`)**:
   * **Frecuencia y Guardia de Idempotencia:** Automatizado vía Vercel Crons cada 4 horas (`0 */4 * * *`) con guardia anti-duplicados de 15 minutos.
   * **Extracción Consolidada (Bajo CPU en Drupal):** Lote único (`BATCH_SIZE = 50, MAX_BATCHES = 1`) en 1 sola llamada HTTP a `/api/agora/transactions` con reintento automático.
   * **Reconciliación 404 Secuencial:** Pre-filtra las últimas 200 transacciones contra los 250 nodos activos más recientes de Drupal y verifica un máximo de 4 candidatos ausentes (`HEAD /node/{nid}`, timeout `15s` para tolerar el módulo `search404` de Drupal, máximo 2 concurrentes).
   * **Filtrado Canónico de Clones:** Purga notas matrices con tipo `- None -` o multi-área y mantiene los clones no publicados que contienen los datos específicos de cada transacción.

