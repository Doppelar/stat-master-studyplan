# QuizMaster - Quiz Study Application

## Overview

QuizMaster is a Japanese-language quiz study application designed to help users create, organize, and practice multiple-choice questions. The application provides a clean, distraction-free learning environment with progress tracking, answer history, and category-based performance analysis. Users can create subjects, add questions with multiple choices, practice quizzes, and monitor their learning progress over time.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Routing**: Wouter (lightweight React router)
- **State Management**: TanStack React Query for server state, React Context for auth and theme
- **UI Components**: shadcn/ui component library built on Radix UI primitives
- **Styling**: Tailwind CSS with custom design tokens and dark mode support
- **Form Handling**: React Hook Form with Zod validation
- **Build Tool**: Vite with custom plugins for Replit integration

### Backend Architecture
- **Runtime**: Node.js with Express.js
- **Language**: TypeScript (ESM modules)
- **API Pattern**: RESTful JSON API under `/api` prefix
- **Authentication**: Session-based auth using express-session with memory store
- **Password Security**: scrypt hashing with random salts

### Data Storage
- **Database**: PostgreSQL
- **ORM**: Drizzle ORM with drizzle-zod for schema validation
- **Schema Location**: `shared/schema.ts` (shared between client and server)
- **Migrations**: Drizzle Kit with push-based migrations (`db:push`)

### Project Structure
```
├── client/           # React frontend
│   ├── src/
│   │   ├── components/   # UI components (shadcn/ui)
│   │   ├── pages/        # Route pages
│   │   ├── lib/          # Utilities, auth, theme
│   │   └── hooks/        # Custom React hooks
├── server/           # Express backend
│   ├── index.ts      # Server entry point
│   ├── routes.ts     # API route definitions
│   ├── storage.ts    # Database operations
│   └── db.ts         # Database connection
├── shared/           # Shared code
│   └── schema.ts     # Drizzle schema & Zod types
```

### Key Design Decisions

1. **Shared Schema**: Database schema defined once in `shared/schema.ts`, used by both frontend (for type safety) and backend (for database operations). Zod schemas derived from Drizzle schemas for validation.

2. **Session Authentication**: Uses in-memory session store (memorystore) for simplicity. Sessions are managed via cookies with `express-session`.

3. **Component Library**: shadcn/ui provides accessible, customizable components. Components are copied into the codebase (not installed as dependency) for full control.

4. **Dark Mode**: Theme toggle with localStorage persistence, using CSS variables for color tokens.

5. **API Client**: Centralized `apiRequest` function and React Query for data fetching with automatic caching.

## External Dependencies

### Database
- **PostgreSQL**: Primary database, connected via `DATABASE_URL` environment variable
- **Connection**: pg Pool with Drizzle ORM wrapper

### Key NPM Packages
- **UI**: @radix-ui/* primitives, lucide-react icons, class-variance-authority
- **Data**: @tanstack/react-query, drizzle-orm, drizzle-zod, zod
- **Server**: express, express-session, memorystore
- **Build**: vite, esbuild, tsx

### Environment Variables
- `DATABASE_URL`: PostgreSQL connection string (required)
- `NODE_ENV`: development/production mode

### Development Tools
- Replit-specific Vite plugins for dev experience
- TypeScript with strict mode
- Path aliases: `@/` for client/src, `@shared/` for shared