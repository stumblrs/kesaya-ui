# Kesaya Chat UI

Standalone Next.js chat interface for **Kesaya** (Igbo-only language model, GENESIS-50 framework).  
Designed to deploy directly to **Vercel** from this repository (`stumblrs/kesaya-ui`).

## Architecture

Vercel serverless functions cannot host the PyTorch model checkpoint, so the browser talks only to Next.js API routes (`/api/chat`, `/api/health`), which proxy server-side to your Kesaya inference server (`server/app.py` in the GENESIS-50 workspace). Neither the backend URL nor the API key is exposed to the browser.

## Environment variables

Set these in **Vercel → Project → Settings → Environment Variables** (or `web/.env.local` for local dev):

| Variable | Description |
| --- | --- |
| `KESAYA_API_URL` | Base URL of the running Kesaya FastAPI server (e.g. `https://your-tunnel.example.com`) |
| `KESAYA_API_KEY` | Shared secret matching `KESAYA_API_KEY` on the inference server |

## Local development

```bash
npm install
cp .env.example .env.local
# Edit .env.local with KESAYA_API_URL and KESAYA_API_KEY
npm run dev
```

Open `http://localhost:3000`.

## Production build check

```bash
npm run build
npm run start
```
