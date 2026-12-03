# AuriaWallet — Frontend

Aplicación web frontend de **AuriaWallet** (Auria Tech), una billetera digital multidivisa (`ARS`, `USD`, `EUR`) desarrollada como proyecto integrador final (PF) de **Henry**. Permite consultar saldos en múltiples monedas, añadir fondos, realizar transferencias internas por alias o correo electrónico, convertir monedas con cotización en tiempo real, revisar el historial de movimientos con modal de resumen individual, gestionar notificaciones y preferencias, cambiar la contraseña y realizar consultas mediante el asistente integrado.

---

## Tabla de contenidos

1. [Arquitectura y stack tecnológico](#1-arquitectura-y-stack-tecnológico)
2. [Funcionalidades principales](#2-funcionalidades-principales)
3. [Estructura del proyecto](#3-estructura-del-proyecto)
4. [Integración con la API del backend](#4-integración-con-la-api-del-backend)
5. [Requisitos previos e instalación local](#5-requisitos-previos-e-instalación-local)
6. [Variables de entorno](#6-variables-de-entorno)
7. [Scripts disponibles](#7-scripts-disponibles)
8. [Despliegue en Vercel y flujo de Git](#8-despliegue-en-vercel-y-flujo-de-git)

---

## 1. Arquitectura y stack tecnológico

- **Core**: React 19 + TypeScript
- **Empaquetador y servidor de desarrollo**: Vite
- **Estilos y diseño responsivo**: Tailwind CSS (diseño _mobile-first_ con adaptaciones para escritorio)
- **Enrutamiento**: React Router (`BrowserRouter`, rutas protegidas y ruta de callback para autenticación con Google)
- **Cliente HTTP**: capa de servicios centralizada en `src/services/` (`apiClient.ts`, `walletService.ts`, `authService.ts`, `notificationService.ts`) con manejo de errores (`ApiError`), sesión/autenticación y generación/reutilización de `Idempotency-Key` en operaciones mutables
- **Funciones serverless**: endpoint en `api/transaction-receipt.ts` para el envío de comprobantes por correo mediante AWS SES
- **Despliegue continuo**: Vercel (con reescritura para SPA en `vercel.json` excluyendo `/api/`)

---

## 2. Funcionalidades principales

### Autenticación y gestión de sesión

- Formularios de inicio de sesión (`LoginPage`) y registro (`RegisterPage`) integrados con el backend y manejo de sesión (`AuthProvider` / `useAuth`).
- Flujo de inicio de sesión con **Google OAuth (flujo PKCE)** con helper dedicado en `src/services/`, intercambio de código (`authService.exchangeGoogleCode`) y vista de callback (`/auth/google/callback` en `GoogleCallbackPage`).
- Protección de rutas privadas para impedir el acceso no autenticado a vistas de billetera, operaciones, movimientos o cuenta.

### Panel principal (`WalletHomePage`)

- **Tarjeta de saldo principal**: muestra el saldo disponible de la moneda seleccionada (`ARS`, `USD` o `EUR`) con botón para mostrar u ocultar montos por privacidad.
- **Mis saldos**: selector rápido de cuentas por divisa con importes formateados según configuración regional (`es-AR`).
- **Acciones rápidas**: acceso directo a _Añadir dinero_, _Enviar dinero_ y _Convertir dinero_.
- **Cotizaciones (`ExchangeRatesSection`)**: consulta de tasas de cambio entre divisas.
- **Últimas transacciones (`TransactionHistorySection`)**: listado resumido de los movimientos recientes con etiquetas descriptivas, montos acreditados/debitados y modal de **Resumen del movimiento** al hacer clic en cada fila.

### Operaciones financieras

Las operaciones pasan por una pantalla de revisión y confirmación (`TransactionConfirmationPage`) antes de enviarse al backend y luego muestran el resultado en `TransactionSuccessPage`:

- **Añadir dinero (`AddMoneyPage`)**:
  - Selección de moneda (`ARS`, `USD`, `EUR`) y montos sugeridos rápidos.
  - Consulta en tiempo real del alias real de la cuenta mediante `GET /api/wallet/alias` y exhibición del correo electrónico asociado en el medio de transferencia bancaria, además de la alternativa de depósito con código.
  - Validación contra límites operativos por moneda.
- **Enviar dinero (`SendMoneyPage`)**:
  - Transferencias internas entre cuentas AuriaWallet sin comisión.
  - Admite tanto **correo electrónico** (`recipientEmail`) como **alias Auria** con formato `auria....` (`recipientAlias`), enviando el campo correspondiente en `POST /api/transactions/transfer`.
  - Validación de saldo disponible y límites por operación.
- **Convertir moneda (`ConversionPage`)**:
  - Conversión entre `ARS`, `USD` y `EUR` con consulta de cotización, inversión de divisas, cálculo de comisión (`1%`) y total neto a recibir.
- **Comprobante por email (`TransactionSuccessPage`)**:
  - Acción para disparar el envío del comprobante de la operación con estado de envío y aviso de confirmación o error al usuario.
- **Idempotencia en operaciones**:
  - Se genera una `Idempotency-Key` única por intento de operación y se reutiliza en reintentos para evitar duplicados ante fallos de red o respuestas lentas.

### Historial de movimientos y resumen (`TransactionHistoryPage`)

- Listado paginado (`limit` / `offset`) en la vista de **Movimientos** (`/transactions`) con títulos descriptivos según el tipo y dirección del movimiento (_Ingreso en billetera_, _Envío de dinero_, _Dinero recibido_, _Conversión_, _Compra de moneda_, _Venta de moneda_) y contenedor de ícono unificado.
- **Filtros combinables**:
  - Tipo de transacción (_Todos_, _Ingreso_, _Transferencia_, _Compra_, _Venta_, _Conversión_).
  - Moneda (_Todas_, _ARS_, _USD_, _EUR_).
  - Fecha (_Todo el historial_, _Últimos 7 días_, _Últimos 30 días_, _Este mes_, _Rango personalizado_ desde/hasta).
- **Modal de resumen del movimiento**: al hacer clic en cualquier transacción (en _Inicio_ o en _Movimientos_), se abre un modal con estado traducido, operación, monedas involucradas, monto debitado, monto acreditado, cotización aplicada, fecha y hora formateada e ID de operación.

### Notificaciones y cuenta (`NotificationsPopover` y `ProfilePage`)

- **Notificaciones (`NotificationsPopover` / `useNotifications` / `notificationService`)**:
  - Listado de notificaciones (`GET /api/notifications`), marcado individual como leída (`PATCH /api/notifications/:id/read`) y marcado masivo (`PATCH /api/notifications/read-all`).
  - Carga controlada y distribución con fecha y hora arriba del título.
- **Mi cuenta (`ProfilePage`)**:
  - **Datos personales**: visualización del nombre, correo electrónico y el alias de la cuenta consultado desde `GET /api/wallet/alias`.
  - **Seguridad y sesión**: estado de sesión y formulario para cambiar contraseña (`PATCH /api/auth/change-password`).
  - **Preferencias y límites**: gestión de notificaciones (`GET` y `PATCH /api/notifications/preferences`) y topes por operación para cada moneda (`ARS`, `USD`, `EUR`).

### Asistente virtual (`ChatWidget`)

- Widget de consultas y ayuda conectado a `POST /api/chat` para responder preguntas sobre saldos, movimientos, cotizaciones, conversiones y límites.
- Maneja estados de carga y error, muestra aviso cuando responde el sistema alternativo y no ejecuta operaciones monetarias directamente desde el chat.

---

## 3. Estructura del proyecto

```text
auriawallet-frontend/
├── api/
│   └── transaction-receipt.ts           # Función serverless en Vercel para envío de comprobantes por email
├── public/
│   ├── auria-logo.png                   # Logo público de AuriaWallet
│   └── favicon.svg                      # Ícono de la aplicación
├── src/
│   ├── components/
│   │   ├── layout/                      # MainLayout.tsx, Navbar.tsx, BottomNav.tsx
│   │   ├── ui/                          # Button.tsx, Card.tsx, Input.tsx, Modal.tsx, Select.tsx, CurrencyBadge.tsx, NotificationsPopover.tsx, index.ts
│   │   └── wallet/                      # ChatWidget.tsx
│   ├── config/                          # Configuración de monedas y formateadores (currencies.ts y auth.ts)
│   ├── contexts/                        # AuthContext, AuthProvider y AppProviders
│   ├── hooks/                           # useAuth.ts, useNotifications.ts
│   ├── pages/
│   │   ├── auth/                        # LoginPage.tsx, RegisterPage.tsx, GoogleCallbackPage.tsx
│   │   ├── operations/                  # AddMoneyPage.tsx, SendMoneyPage.tsx, ConversionPage.tsx, OperationsHubPage.tsx
│   │   ├── profile/                     # ProfilePage.tsx
│   │   ├── transaction-confirmation/    # TransactionConfirmationPage.tsx
│   │   ├── transaction-history/         # TransactionHistoryPage.tsx
│   │   ├── transaction-success/         # TransactionSuccessPage.tsx
│   │   └── wallet/                      # WalletHomePage.tsx, BalanceCard.tsx, ExchangeRatesSection.tsx, TransactionHistorySection.tsx, WalletQuickActions.tsx
│   ├── routes/                          # Rutas públicas y privadas de la aplicación (AppRoutes.tsx, ProtectedRoute.tsx y PublicOnlyRoute.tsx)
│   ├── services/                        # apiClient.ts, authService.ts, walletService.ts, notificationService.ts, googleAuth.ts, chatService.ts
│   ├── styles/                          # global.css
│   ├── types/                           # Tipos TypeScript (auth.ts, wallet.ts)
│   ├── App.tsx                          # Componente raíz de la aplicación
│   └── main.tsx                         # Punto de entrada
├── .env.example                         # Plantilla de variables de entorno
├── index.html                           # Plantilla HTML principal
├── package.json                         # Dependencias y scripts npm
├── tsconfig.json                        # Configuración de TypeScript
├── vercel.json                          # Reglas de reescritura para SPA en Vercel
└── vite.config.ts                       # Configuración de Vite y alias de importación
```

---

## 4. Integración con la API del backend

La aplicación consume los endpoints REST expuestos por el backend de **AuriaWallet** (por ejemplo, desplegado en Railway):

| Módulo                 | Método          | Endpoint                                    | Descripción del uso en el frontend                                          |
| :--------------------- | :-------------- | :------------------------------------------ | :-------------------------------------------------------------------------- |
| **Autenticación**      | `POST`          | `/api/auth/login`                           | Inicio de sesión con credenciales                                           |
| **Autenticación**      | `POST`          | `/api/auth/register`                        | Registro de nueva cuenta                                                    |
| **Autenticación**      | `POST`          | `/api/auth/google/exchange` (flujo PKCE)    | Intercambio de código de Google OAuth y apertura de sesión                  |
| **Autenticación**      | `GET`           | `/api/auth/me`                              | Consulta de datos del usuario autenticado                                   |
| **Cuenta / Seguridad** | `PATCH`         | `/api/auth/change-password`                 | Actualización de contraseña desde `ProfilePage`                             |
| **Billetera**          | `GET`           | `/api/wallet/balances`                      | Obtención de saldos actuales por moneda (`ARS`, `USD`, `EUR`)               |
| **Billetera**          | `GET`           | `/api/wallet/alias`                         | Obtención del alias único (`auria....`) de la cuenta autenticada            |
| **Cotizaciones**       | `GET`           | `/api/exchange-rates?from=&to=`             | Consulta de tipo de cambio para conversiones y cotizaciones                 |
| **Transacciones**      | `GET`           | `/api/transactions?limit=&offset=`          | Consulta paginada de movimientos para historial e inicio                    |
| **Transacciones**      | `POST`          | `/api/transactions/deposit`                 | Registro de ingreso/depósito con cabecera `Idempotency-Key`                 |
| **Transacciones**      | `POST`          | `/api/transactions/transfer`                | Transferencia por `recipientEmail` o `recipientAlias` con `Idempotency-Key` |
| **Transacciones**      | `POST`          | `/api/transactions/convert`                 | Conversión entre divisas con `Idempotency-Key`                              |
| **Transacciones**      | `POST`          | `/api/transactions/buy`                     | Compra de divisa con `Idempotency-Key`                                      |
| **Transacciones**      | `POST`          | `/api/transactions/sell`                    | Venta de divisa con `Idempotency-Key`                                       |
| **Notificaciones**     | `GET`           | `/api/notifications`                        | Listado de notificaciones del usuario                                       |
| **Notificaciones**     | `PATCH`         | `/api/notifications/:id/read`               | Marca una notificación específica como leída                                |
| **Notificaciones**     | `PATCH`         | `/api/notifications/read-all`               | Marca todas las notificaciones como leídas                                  |
| **Preferencias**       | `GET` / `PATCH` | `/api/notifications/preferences`            | Consulta y guardado de preferencias de notificaciones                       |
| **Chatbot**            | `POST`          | `/api/chat`                                 | Envío de mensajes y recepción de respuestas del asistente                   |
| **Comprobantes**       | `POST`          | `/api/transaction-receipt` (función Vercel) | Envío de comprobante por correo vía AWS SES validando Bearer secret         |

---

## 5. Requisitos previos e instalación local

### Requisitos previos

- **Node.js**: versión 18 o superior (recomendado LTS vigente)
- **npm**: incluido con Node.js (versión 9 o superior)
- **Git**: para clonar el repositorio y gestionar ramas

### Instalación paso a paso

1. **Clonar el repositorio e ingresar a la carpeta**:

   ```bash
   git clone <URL_DEL_REPOSITORIO>
   cd auriawallet-frontend
   ```

2. **Instalar las dependencias**:

   ```bash
   npm install
   ```

3. **Configurar las variables de entorno**:
   Tomá como referencia `.env.example` y creá un archivo `.env` en la raíz del proyecto (`auriawallet-frontend/.env`) con las variables detalladas en la [sección 6](#6-variables-de-entorno).

4. **Iniciar el servidor de desarrollo**:

   ```bash
   npm run dev
   ```

   Abrí en el navegador la URL indicada en consola (habitualmente `http://localhost:5173`).

5. **Verificar el build de producción antes de subir cambios**:

   ```bash
   npm run build
   ```

---

## 6. Variables de entorno

Creá un archivo `.env` a partir de `.env.example` en la raíz del proyecto (este archivo no debe subirse al repositorio si está ignorado en `.gitignore`):

```env
# URL base del servidor backend (ejemplo en Railway o entorno local)
VITE_API_BASE_URL=https://tu-backend.up.railway.app

# Client ID de Google OAuth (si el flujo de Google lo requiere en el frontend)
VITE_GOOGLE_CLIENT_ID=tu_client_id.apps.googleusercontent.com

# Variables usadas por la función serverless /api/transaction-receipt en Vercel (AWS SES)
AWS_REGION=
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
SES_FROM_EMAIL=
RECEIPT_FUNCTION_SECRET=
```

> **Importante**: en proyectos con **Vite**, toda variable que deba leerse desde el código del cliente debe comenzar con el prefijo `VITE_`. Nunca expongas secretos de servidor (`RECEIPT_FUNCTION_SECRET` o credenciales AWS) en variables `VITE_*`.

---

## 7. Scripts disponibles

En `package.json` se encuentran definidos los siguientes scripts:

```bash
# Levanta el servidor local de desarrollo con recarga en caliente (HMR)
npm run dev

# Compila TypeScript y genera el build optimizado de producción en dist/
npm run build

# Sirve localmente el contenido de dist/ para probar el build de producción
npm run preview

# Analiza el código con ESLint para detectar errores de estilo o lint
npm run lint
```

---

## 8. Despliegue en Vercel y flujo de Git

### Despliegue en Vercel

1. Conectá el repositorio `auriawallet-frontend` a **Vercel** e importá el proyecto (framework detectado: **Vite**).
2. En **Settings → Environment Variables** dentro de Vercel, cargá las variables necesarias (`VITE_API_BASE_URL`, `VITE_GOOGLE_CLIENT_ID` y las variables de servidor para `/api/transaction-receipt`) para _Preview_ y _Production_.
3. Asegurate de mantener el archivo `vercel.json` en la raíz con la regla de reescritura para Single Page Application (excluyendo `/api/`):
   ```json
   {
     "rewrites": [
       {
         "source": "/((?!api/).*)",
         "destination": "/index.html"
       }
     ]
   }
   ```
   Esto evita errores `404` al recargar páginas o entrar directamente a rutas como `/transactions`, `/operations/send` o `/auth/google/callback`, manteniendo intactas las funciones bajo `/api/`.
4. Cada `push` a las ramas configuradas dispara un nuevo deploy en Vercel; podés probar funcionalidades en la URL de _Preview_ antes de mergear a `develop` o `main`.

### Flujo de trabajo en Git

1. Actualizá la rama base antes de empezar:
   ```bash
   git checkout develop
   git pull origin develop
   ```
2. Creá una rama nueva para tu tarea:
   ```bash
   git checkout -b feat/nombre-de-la-funcionalidad
   ```
3. Verificá que el lint y el build pasen sin errores antes de commitear:
   ```bash
   npm run lint
   npm run build
   ```
4. Hacé `add`, `commit` y `push`, y abrí el **Pull Request** hacia `develop` (y luego mergeá a `main` según corresponda):
   ```bash
   git add .
   git commit -m "feat(wallet): descripcion del cambio"
   git push -u origin feat/nombre-de-la-funcionalidad
   ```
