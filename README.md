# Eco Norte Website — AI Assistant Edition

A responsive environmental learning website based on the Eco Norte project. It preserves the municipality quizzes, province-wide quiz, environmental records, original BEFORE/AFTER photos, username/password accounts, server-saved learning progress, and the built-in Eco Norte AI Assistant.

## Features

- Responsive landing page and mobile navigation.
- Slideshow for all 12 municipalities of Camarines Norte.
- Environmental records, live search, and municipality filters.
- Record detail views with the original 12 municipality-specific BEFORE/AFTER image pairs.
- One separate 3-question multiple-choice quiz for each of the 12 municipalities (36 local questions total).
- Province-wide 12-question environmental and AI-literacy quiz.
- One implemented emerging technology: Artificial Intelligence, presented through the Eco Norte AI Assistant.
- Open-ended environmental chat that explains topics and helps visitors understand project-provided local records.
- Four Pocket Resources topics.
- User registration with a display name, unique username, and password.
- Secure sign-in and sign-out using HttpOnly session cookies.
- Passwords are stored as salted scrypt hashes; plain-text passwords are never saved.
- Account progress is stored on the server and restored after the user logs in again.
- App progress tracking for 12 environmental records, 4 Pocket Resources, and 1 main Knowledge Check (17 activities total).
- Guest browsing remains available, but guests must create an account or log in to save progress.
- PWA manifest and offline caching for website learning content and images. Live AI chat requires an internet connection.

## Accounts and progress tracking

Visitors can browse as guests or create an account with a display name, a unique username (3–24 characters; letters, numbers, dots, dashes, and underscores), and a password of at least 10 characters. They can log in later with the same username and password, and can sign out from the profile panel.

Authentication is handled by the Node.js server. Passwords are salted and hashed with Node.js `scrypt`; passwords are never stored as readable text. The server issues a random session token in an HttpOnly, SameSite=Lax cookie (Secure when served over HTTPS). Login and registration endpoints are rate-limited. Account progress is saved on the server and restored after sign-in.

The default account database is `data/accounts.json`. It is created automatically when the server starts and is excluded from Git. Keep the `data` folder private and include it in regular backups. To use a different persistent location, set `DATA_DIR` in `.env` or the hosting environment.

**Hosting note:** The default JSON database is suitable for a single local server or a single-instance demonstration deployment. On Render or another host, attach persistent storage and set `DATA_DIR` to its mounted path (for example, `/var/data`). Without persistent storage, account records may be lost when the hosting service replaces its filesystem. This JSON-file setup is not designed for multiple server instances or high-traffic production use; use a managed database such as PostgreSQL before scaling the public site.

Existing browser-only name profiles from earlier versions are not automatically converted into password accounts. Visitors can create a new account; the previous browser-local data is not used as an account credential.

## Implemented AI feature

The website includes a text-based environmental learning assistant. It can answer questions and explain environmental topics using general environmental knowledge and the project-provided Camarines Norte context. It does not connect to smart sensors, GIS/satellite analysis, drones, or automated image-detection tools. AI answers are for learning and should not be treated as official environmental assessments or current government advisories.

## Requirements

- Node.js 18 or newer.
- Internet connection to use the AI assistant.

## Configure the AI assistant

1. Open the project folder in VS Code.
2. In the VS Code terminal, make sure the current directory contains `server.js` and `package.json`.
3. Create your local environment file in PowerShell:

```powershell
Copy-Item .env.example .env
```

4. Open `.env` and add the private API key supplied for the AI service:

```env
AI_API_KEY=your_private_ai_api_key
PORT=5501
HOST=127.0.0.1
```

5. Save `.env`. Never place the key in `index.html`, `js/app.js`, screenshots, or a public repository. The server also recognizes the environment variable already used by the existing local project configuration, so your current `.env` file can continue working without changes.

## Start Eco Norte

The project uses Node.js built-in modules; no `npm install` is required. The account database is created automatically in `data/accounts.json` on first start. In the VS Code terminal, run:

```powershell
npm.cmd start
```

Keep the terminal open while using the website. Do not use Live Server for this version because Live Server does not run the `/api/chat` backend.

Open the website at [http://127.0.0.1:5501](http://127.0.0.1:5501).

The optional health endpoint at `/api/health` only confirms that the server has a configured key. It does not guarantee that every AI request will succeed. When the assistant cannot respond, the website displays a neutral message: “Sorry, I can’t respond right now. Please try again later.” Provider, model, credential, and service error details are kept out of the visitor-facing interface.

## Publish Eco Norte online

Deploy the project as a Node.js web service, not as a static-only site, because the AI assistant requires `server.js`.

Suggested settings:

- Build command: `npm install`
- Start command: `npm start`
- Health check path: `/api/health`
- Environment variable: `AI_API_KEY` (enter privately in the hosting dashboard)
- Host binding: the service should use `0.0.0.0`; the hosting platform supplies its port.

Keep `.env` out of Git. The `.gitignore` file already excludes it. Before making the website public, use a private repository where appropriate and review the host's secret-management and usage-limit settings.

## Security and content notes

- The browser sends chat messages to the local Node.js server; the private API key is not included in browser code.
- The server limits chat requests to 12 per minute per client IP and limits message length/history.
- Keep private credentials out of Git and screenshots.
- The municipal records are project-provided references and are not proof that every condition is current.
- The AI assistant is an educational tool, not an official environmental authority. It does not perform live web searches or verify current local alerts and laws.

## Troubleshooting

- **The assistant cannot respond:** Check that the server is running, the `.env` file exists, the private API key is present, and the computer has an internet connection. Restart the server after changing `.env`.
- **Account creation or login fails:** Confirm that you started the site with `npm.cmd start` (not Live Server), and check that the server can create/write to the `data` folder or the folder configured in `DATA_DIR`.
- **Accounts disappeared after deployment:** Confirm that the host has persistent storage mounted and that `DATA_DIR` points to that mount.
- **The website cannot open:** Confirm that `npm.cmd start` is still running and open `http://127.0.0.1:5501`, not the Live Server port `5500`.
- **PowerShell says npm scripts are disabled:** Run `npm.cmd start` instead of `npm start`.
- **Port 5501 is busy:** Stop the other server using that port or change `PORT` in `.env` and restart.

## Project structure

```text
econorte-website/
├── index.html
├── server.js
├── package.json
├── start-eco-norte.bat
├── .env.example
├── data/                 # Created automatically; private account database
├── .gitignore
├── README.md
├── manifest.webmanifest
├── service-worker.js
├── assets/
│   ├── eco-norte-mark.svg
│   └── images/
├── css/
│   └── styles.css
└── js/
    ├── app.js
    └── data.js
```

## Responsive layout update (build 14)

The website includes responsive layout refinements for desktop, tablet, and mobile screens, including a compact navigation menu, fluid hero and content sections, touch-friendly controls, mobile-safe dialogs, and more readable account and AI chat forms. See `RESPONSIVE_LAYOUT_UPDATE.txt` for the update and installation notes.


## Navigation (Build 15)

The site uses a hamburger-only navigation on desktop, tablet, and mobile. The links open in a dropdown when the menu button is selected. The menu can also be closed by selecting a link, clicking outside it, or pressing Escape.


## Visual redesign (build 16)

The homepage now uses an editorial environmental-guide style: a wide Camarines Norte landscape hero, warm off-white surfaces, forest-green and muted sage tones, serif display headings, carefully spaced feature cards, a locality showcase, and an evidence-focused strip explaining what each environmental record contains. The hamburger-only navigation remains visible on every screen size. All Eco Norte learning, account, record, quiz, and AI assistant functions are retained.


## Build 17 — Capalonga full-screen homepage cover

The homepage hero now uses the existing Capalonga coastal photograph (`assets/images/capalonga.jpg`) and identifies it in the image alt text and caption. The cover fills the first viewport edge-to-edge on desktop, tablet, and mobile. The header remains visible over the cover and retains the hamburger-only navigation. The service-worker cache version was incremented so browsers can fetch the updated design.

When updating an existing installation, preserve your private `.env` file and your `data` folder (including `accounts.json`) before replacing project files. The ZIP does not include private credentials or live account data.
