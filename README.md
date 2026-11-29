# Emuná Pilates — Sistema de Gestión y Autogestión de Turnos

Aplicación web responsive integral desarrollada como Trabajo Final Integrador (TFI) para la **Tecnicatura Universitaria en Programación** de la **Universidad Tecnológica Nacional - Facultad Regional Resistencia (UTN FRRe)**.

---

## Finalidad del Proyecto

**Emuná Pilates** es un estudio especializado en Pilates Reformer ubicado en Resistencia, Chaco, que opera con un cupo físico estricto de **4 camas reformer por turno** para garantizar atención personalizada.

### Problemática que resuelve
La gestión diaria de turnos, el seguimiento de paquetes de clases, el control de asistencias y la conciliación de pagos recaían en planillas manuales y coordinación por WhatsApp, generando demoras en las respuestas, sobrecarga operativa para la instructora/administradora y camas ociosas por cancelaciones sobre la hora.

### Solución implementada
Una plataforma web *serverless* en tiempo real que digitaliza toda la operación del estudio:
- **Landing Pública y Asistente Virtual:** Presentación del estudio, pilares, ubicación, catálogo público de paquetes y chatbot conversacional con **Google Gemini** entrenado con contexto dinámico del estudio.
- **Portal de Alumnos (`customer`):** Autogestión de reservas sobre el calendario semanal, cancelación anticipada con reintegro automático de créditos, consulta de paquetes/historial, informe de pagos por transferencia, configuración de notificaciones por correo y gestión de perfil/seguridad (DNI, email con código de verificación, contraseña y Google).
- **Panel de Administración (`staff` / `administradora`):**
  - **Dashboard general:** Ocupación en vivo de las 4 camas por turno, check-in rápido (*Presente* / *Ausente*) y conciliación rápida de pagos pendientes.
  - **Calendario:** Gestión de horarios base, turnos personalizados, días cerrados y asignación manual de alumnos.
  - **Alumnos y Staff:** Alta, edición, activación/desactivación, restablecimiento de contraseña a DNI y exportación de listados.
  - **Cobros y Paquetes:** Conciliación de transferencias, registro de pagos en efectivo, vencimiento automático de pagos provisorios y administración del catálogo de paquetes.
  - **Emitir aviso:** Envío de comunicados institucionales por email a todos los alumnos activos, con texto justificado, vista previa en vivo y diseño oficial del estudio.
  - **Configuración y Mi perfil:** Datos de cuenta destino para transferencias, ventana de cancelación configurable, profesora por defecto y preferencias de notificaciones por email.

---

## Arquitectura de la Aplicación

El sistema adopta una arquitectura **desacoplada y Serverless** sobre el ecosistema Firebase, con separación estricta de entornos de datos (`emuna-testing` y `emuna-prod`).

```mermaid
flowchart LR
  U["Navegador (Alumna / Staff / Admin)"] --> SPA["Frontend SPA (React 19 + Vite + Tailwind)"]
  SPA --> Auth["Firebase Authentication (Email/DNI + Google)"]
  SPA --> FS["Cloud Firestore (emuna-testing / emuna-prod)"]
  SPA --> CF["Cloud Functions v2 (Node.js 22)"]
  CF --> FS
  CF --> Auth
  CF --> SMTP["Nodemailer + Brevo SMTP"]
  CF --> Gemini["Google Gemini API"]
```

### 1. Arquitectura Frontend (Atomic Design)
El código en `src/` sigue **Atomic Design** para maximizar la reutilización y mantener componentes pequeños y testeables:
- **`src/components/atoms/`**: Elementos base indivisibles (`Button`, `Input`, `Badge`, `Icon`, `Avatar`, `Switch`, `Skeleton`, `Time24Input`, `SelectChevron`).
- **`src/components/molecules/`**: Composiciones funcionales (`SearchBar`, `BedSlotBadge`, `ScheduleSlot`, `CobrosConfigCard`, `EmailNotificationsCard`, `CustomerBookTurnModal`, `ChatMessageBubble`, etc.).
- **`src/components/organisms/`**: Módulos completos de dominio (`WeeklyCalendarGrid`, `StudentsSection`, `CobrosSection`, `PackagesSection`, `AdminNoticeSection`, `AdminConfigSection`, `AdminDashboardOverview`, `DashboardSidebar`, etc.).
- **`src/layouts/`**: Estructuras de página reutilizables (`DashboardLayout`, `AuthLayout`).
- **`src/pages/`**: Vistas enrutadas (`LandingPage`, `LoginPage`, `RegisterPage`, `ForgotPasswordPage`, `ForcePasswordChangePage`, `AuthActionPage`, `CustomerPage`, `AdministratorPage`).
- **`src/hooks/` & `src/services/`**: Desacoplamiento total entre UI y acceso a datos/Cloud Functions (`useAuth`, `useCalendarManager`, `useStudentsManager`, `usePaymentsManager`, `noticeService`, `scheduleService`, etc.).
- **`src/utils/`**: Validadores, formateo de fechas (`es-AR`), parser de comprobantes, filtros y exportación.

### 2. Arquitectura Backend (Firebase Cloud Functions v2)
Ubicada en `functions/`:
- **`functions/index.js`**:
  - **Callables (`onCall`)**: Gestión segura de cuentas (`createStudentAccount`, `deleteStudentAccount`, `resetStudentPasswordToDni`, `createStaffAccount`, `deleteStaffAccount`), resolución de acceso por DNI (`resolveAuthEmailByDni`), verificación de cambio de email por código de 6 dígitos (`requestEmailChangeCode`, `confirmEmailChangeCode`), avisos masivos (`sendActiveStudentsNotice`), catálogo público (`getPublicPackages`), expiración de pagos provisorios (`expireProvisionalPayments`) y asistente IA (`askLandingAssistant`).
  - **Triggers Firestore (`onDocumentCreated` / `onDocumentUpdated`)**: Envío automático de correos ante bienvenida, confirmación/cancelación de reservas, aprobación/rechazo/vencimiento de pagos y alertas operativas a la administradora.
  - **Tareas programadas (`onSchedule`)**: Recordatorios diarios de clases próximas, resumen diario de jornada para administración y expiración periódica de pagos provisorios.
- **`functions/services/emailService.js`**: Plantillas HTML transaccionales con identidad de marca de Emuná Pilates y escape XSS, enviadas vía Nodemailer + Brevo SMTP.
- **`functions/services/assistantService.js`**: Integración con Gemini REST API con rate limiting por IP y contexto dinámico del estudio.

### 3. Persistencia y Seguridad (`Cloud Firestore` + `firestore.rules`)
- **Multi-base de datos** definida en [firebase.json](file:///Users/erickvicentin/utn/emunapp/firebase.json): `emuna-testing` y `emuna-prod`, ambas protegidas por [firestore.rules](file:///Users/erickvicentin/utn/emunapp/firestore.rules) basadas en Custom Claims (`rol: customer | staff | administradora`).
- **Colecciones principales:** `usuarios`, `turnos_clase`, `reservas`, `paquetes_catalogo`, `membresias_usuario`, `pagos`, `configuracion` y códigos de verificación de correo.

---

## Stack Tecnológico

| Capa | Tecnología | Uso principal |
| :--- | :--- | :--- |
| **Frontend** | React `^19.0.0`, Vite `^6.0.7`, React Router `^7.18.4` | SPA reactiva y enrutamiento por roles |
| **Estilos & UI** | Tailwind CSS `^3.4.17` | Sistema de diseño con tokens de color/tipografía propios |
| **Backend** | Node.js `22`, Firebase Cloud Functions v2 (`^6.3.2`), Firebase Admin (`^13.2.0`) | API callable, triggers reactivos y cron jobs |
| **Base de Datos & Auth** | Cloud Firestore, Firebase Authentication | Persistencia en tiempo real, Custom Claims, Google OAuth y acceso por DNI |
| **Emails** | Nodemailer `^10.6.1` + Brevo SMTP | Correos transaccionales, códigos OTP y avisos masivos |
| **IA Conversacional** | Google Gemini API | Asistente virtual de la landing page |
| **Calidad de Código** | Oxlint (`oxlint`), React Doctor (`>= 95%`), SonarQube rules | Análisis estático, hooks y prevención de regresiones |
| **Testing** | WebdriverIO `^10.1.0` + Cucumber `^9.32.0`, `node --test` | Pruebas E2E (con reporte HTML y video `.webm`) y unitarias de backend |
| **CI/CD** | GitHub Actions (`e2e-tests.yml`, `react-doctor.yml`), Vercel / Firebase | Validación automática en Pull Requests y despliegue continuo |

---

## Reglas de Negocio Clave

1. **Cupo Máximo Concurrente:** Cada turno admite estrictamente **4 camas reformer**. Las reservas y cancelaciones se resuelven mediante operaciones atómicas en Firestore.
2. **Ventana de Cancelación Configurable:** Por defecto configurada en **4 horas** (editable desde el panel de Configuración entre 1 y 48 horas). Las cancelaciones en término reintegran el crédito; fuera de término consumen la clase.
3. **Paquetes Móviles:** Paquetes configurables (4, 8, 12, 20 clases o personalizados) con vigencia corrida desde la acreditación.
4. **Conciliación Manual de Pagos:** Los alumnos informan transferencias bancarias (con soporte de parseo de comprobantes) o pagos en efectivo; la administradora aprueba o rechaza desde **Cobros**. Los pagos provisorios vencen automáticamente si no se acreditan dentro del plazo configurado.
5. **Control de Acceso y Roles:** `customer` (alumna), `staff` (instructora) y `administradora` (acceso total a precios, staff, configuración y emisión de avisos).

---

## Calidad, Testing y Documentación

- **Decisiones de Arquitectura:** Documentadas cronológicamente en [docs/ADR.md](file:///Users/erickvicentin/utn/emunapp/docs/ADR.md).
- **Reglas de desarrollo del proyecto:** Definidas en [GEMINI.md](file:///Users/erickvicentin/utn/emunapp/GEMINI.md) y [CONTEXT.md](file:///Users/erickvicentin/utn/emunapp/CONTEXT.md) (`data-testid` obligatorios, Atomic Design, Semantic Versioning y umbral mínimo de 95% en React Doctor).
- **Suite E2E (`tests/`):** Escenarios Gherkin en inglés (`tests/features/*.feature`) bajo patrón Page Object Model (`tests/pages/*.page.js`) con assertions aisladas en `tests/steps/*.steps.js`.

---

## Instalación y Ejecución Local

### Prerrequisitos
- **Node.js** `v22` (recomendado para paridad con Cloud Functions)
- **npm**
- **Firebase CLI** (`firebase-tools`) si se desean probar/desplegar Cloud Functions o reglas localmente

### Configuración
```bash
# 1. Clonar el repositorio
git clone git@github.com:erickvicentin/emunapp.git
cd emunapp

# 2. Instalar dependencias del frontend y de Cloud Functions
npm install
npm --prefix functions install

# 3. Configurar variables de entorno
cp .env.example .env
cp functions/.env.example functions/.env
# Completar credenciales de Firebase, VITE_FIREBASE_DATABASE_ID (emuna-testing),
# GEMINI_API_KEY y credenciales SMTP (SMTP_USER / SMTP_PASS) en functions/.env
```

### Scripts Disponibles

```bash
# Desarrollo frontend (Vite)
npm run dev

# Build de producción
npm run build

# Linter (oxlint) y chequeo de salud React Doctor (>= 95%)
npm run lint
npm run doctor

# Pruebas unitarias de Cloud Functions (Node test runner)
npm --prefix functions test

# Pruebas E2E (WebdriverIO + Cucumber)
npm run test:e2e
npm run test:e2e:headless
npm run report
```

---

## Equipo de Desarrollo (Clutch Software Studio)

- **Lautaro Höfer** — Maquetación y desarrollo Frontend (UI/UX)
- **Santiago Nickisch** — Diseño de base de datos y desarrollo Backend
- **Erick Vicentin** — Infraestructura backend, integraciones (DevOps & IA) y despliegue
