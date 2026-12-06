# POS System - Frontend

This frontend application manages sales, stores, branches, and cashier operations. It is built with Angular and supports user authentication, shift management, order creation, refunds, customers, inventory, and administrative functions.

## Technologies

- Angular 21
- TypeScript 5.9
- RxJS 7
- Tailwind CSS 4
- Spartan UI / Angular CDK
- TanStack Angular Charts
- Vitest for unit testing
- Angular SSR

## Main Features

- login, registration, and password reset;
- email confirmation and session renewal with refresh tokens;
- role-based and permission-based access;
- store and branch management;
- employee, category, and product management;
- branch inventory tracking;
- cashier shift management with shift start and end actions;
- order creation with cash, card, or UPI payment options;
- order refunds and order history;
- customer and loyalty data management;
- shift and sales report views;
- admin panel for users, stores, support, settings, and audit logs;
- store status management and restricted access for blocked or suspended stores.

## User Roles

The application supports the following roles and access scopes:

| Role | Available Features |
| --- | --- |
| `ADMIN` | Administrative panel and system-wide management |
| `STORE_ADMIN` | Management of their own store and branches |
| `STORE_MANAGER` | Store operations and branch oversight |
| `BRANCH_MANAGER` | Branch operations, customers, and reporting |
| `BRANCH_CASHIER` | Cashier operations, shifts, orders, and refunds |

Users without an assigned or complete scope are redirected to the account-access page.

## Running the Project

### Prerequisites

- Node.js compatible with Angular 21
- npm
- backend running at `http://localhost:8080`

### Installation

```bash
npm install
```

### Development Server

```bash
npm start
```

After startup, the application is available at:

```text
http://localhost:4200/
```

The Angular development server uses the proxy configuration from `proxy.conf.json` and forwards `/api` and `/auth` requests to `http://localhost:8080`.

## Available Pages

| Path | Description |
| --- | --- |
| `/login` | Login |
| `/signup` | Register a new store and store owner |
| `/confirm-email` | Confirm an email address |
| `/forgot-password` | Request a password reset |
| `/reset-password` | Set a new password |
| `/account-access` | View account access without an assigned scope |
| `/store-status` | Store status and moderation |
| `/store-dashboard` | Store overview and management |
| `/cashier` | Cashier panel, shifts, and order creation |
| `/refund` | Create refunds |
| `/customers` | Customers and customer details |
| `/shift-summary` | Shift summary |
| `/order-history` | Order history |
| `/admin` | Administrative panel |

## API Configuration

The frontend does not use a hardcoded production API address in its components; most requests use relative paths:

- `/auth/**` - login, registration, email confirmation, and password reset;
- `/api/**` - business API endpoints.

The backend address can be changed in `proxy.conf.json`:

```json
{
  "/api": {
    "target": "http://localhost:8080",
    "secure": false,
    "changeOrigin": true
  },
  "/auth": {
    "target": "http://localhost:8080",
    "secure": false,
    "changeOrigin": true
  }
}
```

JWT and refresh tokens are stored in the browser's `localStorage` under keys with the `cms_*` namespace. The interceptor adds a Bearer token to protected HTTP requests, and a 401 response triggers session renewal when a refresh token is available.

## NPM Scripts

```bash
npm start                   # start the development server
npm run build               # create a production build
npm run watch               # create a development build with rebuild on changes
npm test                    # run unit tests
npm run serve:ssr:POSSystem-frontend
                            # start the SSR server from the dist folder
```

## Tests

The project uses Angular unit-test integration with Vitest:

```bash
npm test
```

The tests cover authentication, route guards, the HTTP interceptor, API validation, and main pages such as the cashier, refunds, admin, and store management.

## Build

The production version is generated with:

```bash
npm run build
```

The generated files are stored in `dist/POSSystem-frontend/`. The project is configured for server-side rendering and uses `src/server.ts` as the SSR entry point.

## Project Structure

```text
src/
├── app/
│   ├── core/          # services, guards, interceptors, and shared models
│   ├── pages/         # pages and Angular components
│   └── shared/        # shared components
├── server.ts          # SSR server
├── main.ts            # application entry point
└── styles.css         # global styles
```

## Additional Resources

- [Angular documentation](https://angular.dev/)
- [Angular CLI](https://angular.dev/tools/cli)
- [RxJS documentation](https://rxjs.dev/)
- [Vitest documentation](https://vitest.dev/)
