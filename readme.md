# Student Task Manager

A full-stack web application where students can register, log in, and manage their personal tasks from a private dashboard.

> **Project Status:** Planning / Setup phase. All features listed below are **planned** and not yet completed.

---

## Planned Features

- [ ] **User Authentication:** Register a new account, log in, and log out securely.
- [ ] **Protected Dashboard:** Restrict access to the task dashboard to logged-in users only.
- [ ] **Task Management:** Add, view, edit, and delete personal tasks.
- [ ] **Task Status:** Mark tasks as `pending` or `completed`.
- [ ] **Search and Filter:** Search tasks by keyword and filter by status.
- [ ] **Dashboard Task Summary:** Display counts of total, pending, and completed tasks.

---

## Technology Stack

- **Frontend:** HTML, CSS, JavaScript
- **Backend:** Node.js, Express.js
- **Database:** SQLite with `better-sqlite3`
- **Authentication:** `bcryptjs` (password hashing) and `express-session` (session management)
- **Configuration:** `dotenv`
- **CORS:** `cors`
- **Tools:** Antigravity, Git, and GitHub

---

## Folder Structure

All frontend files live directly inside the `public/` folder.

```text
student-task-manager/
├── public/
│   ├── index.html
│   ├── dashboard.html
│   ├── style.css
│   ├── auth.js
│   └── dashboard.js
├── db.js
├── server.js
├── .env
├── .env.example
├── .gitignore
├── README.md
├── package.json
└── package-lock.json
```

### File Overview

- `public/index.html` — Registration and login page.
- `public/dashboard.html` — Protected task manager dashboard.
- `public/style.css` — Shared styles for all pages.
- `public/auth.js` — Client-side logic for registration and login.
- `public/dashboard.js` — Client-side logic for tasks, search, filters, summary, and logout.
- `db.js` — SQLite connection and table setup using `better-sqlite3`.
- `server.js` — Express server, middleware, session configuration, and API routes.
- `.env` — Private environment variables (excluded from Git).
- `.env.example` — Sample environment variables template for setup.
- `.gitignore` — Lists files and folders ignored by Git (such as `node_modules/` and `.env`).

---

## Database Design

The application uses an SQLite database with two tables: `Users` and `Tasks`.

### `Users` Table

| Column          | Key / Constraint | Description                            |
| --------------- | ---------------- | -------------------------------------- |
| `id`            | Primary Key      | Unique identifier for each student     |
| `name`          | Not Null         | Student's full name                    |
| `email`         | Unique, Not Null | Student's email address used for login |
| `password_hash` | Not Null         | Password hashed with `bcryptjs`        |

### `Tasks` Table

| Column        | Key / Constraint         | Description                           |
| ------------- | ------------------------ | ------------------------------------- |
| `id`          | Primary Key              | Unique identifier for each task       |
| `user_id`     | Foreign Key (`Users.id`) | ID of the user who owns the task      |
| `title`       | Not Null                 | Short title of the task               |
| `description` | Optional                 | Additional task details               |
| `status`      | Not Null                 | Task state (`pending` or `completed`) |
| `created_at`  | Not Null                 | Timestamp when the task was created   |

### Relationships and Access Rules

- **One-to-Many Relationship:** One user can own many tasks, and each task belongs to exactly one user via `Tasks.user_id` referencing `Users.id`.
- **Ownership Enforcement:** Users must only view, edit, or delete their own tasks. The backend identifies task ownership using the logged-in user's active session (`express-session`), never trusting a user ID sent from the browser.

---

## Application Workflow

1. **Visit Landing Page:** A student opens `public/index.html`.
2. **Register:** The student creates an account with their name, email, and password. The backend hashes the password with `bcryptjs` and saves the user in SQLite.
3. **Log In:** The student submits their email and password. The backend verifies the password and creates a server-side session with `express-session`.
4. **Access Dashboard:** After login, the student is redirected to `public/dashboard.html`. The page calls `GET /api/me` to confirm an active session; unauthenticated visitors are redirected back to `index.html`.
5. **Manage Tasks:** On the dashboard, the student can add new tasks, view their task list, edit details, toggle status between `pending` and `completed`, delete tasks, search/filter tasks, and see their task summary.
6. **Log Out:** Clicking **Logout** calls `POST /api/logout`, destroys the session on the backend, and redirects the student back to `index.html`.

---

## API Endpoints

All `/api/tasks` endpoints and `/api/me` require an active logged-in session. Task routes only operate on records belonging to the logged-in user.

| Method   | Endpoint         | Auth Required | Purpose                                                    |
| -------- | ---------------- | ------------- | ---------------------------------------------------------- |
| `POST`   | `/api/register`  | No            | Register a new student account with a hashed password      |
| `POST`   | `/api/login`     | No            | Authenticate credentials and start a user session          |
| `POST`   | `/api/logout`    | Yes           | End the current session and log the user out               |
| `GET`    | `/api/me`        | Yes           | Return the currently logged-in student's profile info      |
| `GET`    | `/api/tasks`     | Yes           | Retrieve all tasks owned by the logged-in student          |
| `POST`   | `/api/tasks`     | Yes           | Create a new task linked to the logged-in student          |
| `PUT`    | `/api/tasks/:id` | Yes           | Update a task's title, description, or status (owner only) |
| `DELETE` | `/api/tasks/:id` | Yes           | Delete a specific task (owner only)                        |

---

## Environment Variables

Create a `.env` file in the project root (based on `.env.example`) with the following variables:

```env
PORT=3000
SESSION_SECRET=replace_with_a_strong_random_secret
```

- `PORT`: The port number where the Express backend runs (default: `3000`).
- `SESSION_SECRET`: A secret string used by `express-session` to sign session cookies. Keep this value private and never commit `.env` to GitHub.

---

## Installation and Setup

Make sure **Node.js** and **Git** are installed on your computer.

### 1. Initialize the Project and Install Dependencies

Run these commands inside the `student-task-manager/` directory:

```bash
npm init -y
npm install express cors better-sqlite3 bcryptjs express-session dotenv
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and set your own `SESSION_SECRET`.

### 3. Start the Backend Server

Start the Express server with:

```bash
node server.js
```

The backend API will run on `http://localhost:3000` (or the `PORT` configured in `.env`).

### 4. Run the Frontend with Live Server

1. Open `public/index.html` using **Live Server**.
2. Check the exact origin (protocol, host, and port) shown in your browser's address bar when Live Server opens.
3. **Important CORS Note:** Live Server's port can vary from one computer to another. Do not assume a single universal frontend port. Make sure the backend's `cors` configuration allows your actual Live Server origin (and enables credentials so session cookies work between the frontend and backend).

---

## Git and GitHub Workflow

Use Git to track changes locally and GitHub to back up and share your repository.

1. **Initialize Git (first time only):**
   ```bash
   git init
   ```
2. **Verify `.gitignore`:** Ensure `.env` and `node_modules/` are listed in `.gitignore` before making your first commit.
3. **Check modified files:**
   ```bash
   git status
   ```
4. **Stage and commit your work:**
   ```bash
   git add .
   git commit -m "Describe your change clearly"
   ```
5. **Connect to GitHub (first time only):**
   ```bash
   git remote add origin <your-github-repository-url>
   git branch -M main
   ```
6. **Push changes to GitHub:**
   ```bash
   git push -u origin main
   ```
7. **Pull latest updates (when working across machines):**
   ```bash
   git pull origin main
   ```

---

## Development Phases (Planned)

- **Phase 1 — Project Setup:** Create the folder structure, install packages, configure `.env`, `.env.example`, `.gitignore`, and initialize Git/GitHub.
- **Phase 2 — Database & Server Setup:** Configure `db.js` with `Users` and `Tasks` tables, set up `server.js` with Express, CORS, and `express-session`.
- **Phase 3 — Authentication System:** Implement `/api/register`, `/api/login`, `/api/logout`, `/api/me`, and frontend forms in `public/index.html` and `public/auth.js`.
- **Phase 4 — Task CRUD & Ownership:** Implement `/api/tasks` routes with session-based ownership checks and build `public/dashboard.html` and `public/dashboard.js`.
- **Phase 5 — Polish & Testing:** Add search, status filtering, dashboard task summary, styling in `public/style.css`, and complete the testing checklist.

---

## Testing Checklist (Planned)

### Authentication and Security

- [ ] A new student can register with a unique email; duplicate emails are rejected.
- [ ] Passwords are stored hashed in SQLite, never in plain text.
- [ ] A registered student can log in with valid credentials; invalid credentials show an error.
- [ ] Visiting `public/dashboard.html` without logging in redirects to `public/index.html`.
- [ ] Logging out clears the session and prevents further access to protected routes.

### Task Management and Isolation

- [ ] Logged-in students can create, view, edit, and delete their own tasks.
- [ ] Tasks can be toggled between `pending` and `completed`.
- [ ] Search and status filters accurately narrow the displayed task list.
- [ ] Dashboard summary counts update automatically when tasks are added, toggled, or deleted.
- [ ] User A cannot view, edit, or delete User B's tasks through the UI or API.

### Environment and Connectivity

- [ ] Backend starts cleanly with `node server.js`.
- [ ] Frontend served via Live Server communicates with the backend without CORS or session cookie errors.
