# R.A.K.S.H.A — Confidential Cyber Harassment, Sextortion & Image-Abuse Support (v2.0)

> **R.A.K.S.H.A** *(Reporting Assistance for Kids, Survivors, Harassment & Abuse)*  
> Founded by **Pushkar Sharma (IBR Achiever)** · Co-Founder: **Harsh Sharma**

A **safety-first, legal-safe, multilingual (`EN` / `हिन्दी` / `Hinglish`), `₹0`-cost** platform helping survivors of online blackmail, sextortion, leaked/morphed intimate images, stalking, and hacked accounts in India report safely and anonymously.

---

## Key Features & Safety Upgrades

1. **True Anonymous Intake (No Login Forced)**
   - Survivors can submit complaints anonymously without creating an account or entering their name/email/phone.
   - Generates a unique **Reference ID (`CC-XXXXXX`)** + **6-digit Secret Tracking PIN** + downloadable receipt (`.txt`).
   - Backend strictly masks reporter identity and account emails from Admin & Agent responses whenever `anonymous: true`.
2. **Legal-Safe Media & IT Act / POCSO Protection**
   - **Never collects or stores raw intimate/nude images on R.A.K.S.H.A servers.**
   - Built-in **Photo Takedown Hub (`/takedown`)** guides survivors step-by-step to **StopNCII.org** (18+) and **TakeItDown.ncmec.org** (under 18), where images are hashed privately on the survivor's own device with zero upload.
   - Under-18 cases automatically escalate to Critical priority with POCSO / Childline **1098** guidance.
3. **Automated Triage, Cyber Crime Portal Packet & Takedown Notices**
   - Auto-calculates risk score (`0–100`) & priority (`Critical` / `High` / `Standard`).
   - Auto-generates a copy-ready **4-Part `cybercrime.gov.in` Filing Packet** (`Women/Child Related Crime` anonymous track vs `Other Cyber Crime`) + relevant Indian law awareness (IT Act 66E/67/67A, BNS 77/78/79/308, IT Rules 2021 24-hour removal).
   - Auto-generates platform takedown / Grievance Officer letters for Instagram, WhatsApp, Telegram, Facebook, X, YouTube, Google Search, and Snapchat.
4. **Multilingual AI Assistant + Live Human Agent Chat (`Socket.IO`)**
   - Speaks **English, Hindi (`हिन्दी`), and Hinglish**.
   - Supports free-tier **Gemini** (`GEMINI_API_KEY`) or **Groq** (`GROQ_API_KEY`) APIs (auto-halting on free-tier caps), with a rich built-in offline multilingual triage fallback so it always works at `₹0`.
   - 1-click **"Talk to Agent"** connects survivors in real time to both **Admins** and active **Agents**.
   - **Zero Paid Services / No SMS OTP:** Phone numbers stay **Unverified** unless optionally verified via free Email or Instagram confirmation.
5. **Safety-First UX**
   - Sticky Panic Bar (`112`, `1930`, `181`, `1098`), **Discreet Browser Tab Title** toggle, and instant **Quick Exit (`Shift + ESC`)**.
   - Strictly opt-in geolocation banner (never runs background GPS without permission).
   - Self-serve case deletion (`/track`) and self-serve account deletion (`/dashboard`).

---

## Project Structure

- `frontend/` — React + Vite SPA + SEO files (`robots.txt`, `sitemap.xml`, `_redirects`), deployable to **Netlify** via `netlify.toml`.
- `backend/` — Node.js + Express + Socket.IO + MongoDB (with automatic local `.data/db.json` fallback for zero-config local runs), deployable to **Render** via `render.yaml`.

---

## Local Development

```bash
# 1. Install backend & frontend dependencies
npm --prefix backend install
npm --prefix frontend install

# 2. Configure env files (optional for local dev — local JSON DB & dev OTPs work out-of-the-box)
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env

# 3. Start backend (http://localhost:5000) and frontend (http://localhost:5173) in two terminals:
npm run dev:backend
npm run dev:frontend
```

> **Note:** On Windows PowerShell if `npm.ps1` execution policy is restricted, run `npm.cmd` instead of `npm`.

---

## Free (`₹0`) Production Deployment Checklist

### 1. Database (MongoDB Atlas — Free M0 Tier)
1. Create a free M0 cluster on [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a database user and allow network access (`0.0.0.0/0` for Render).
3. Copy your `MONGODB_URI` connection string.

### 2. Emails (Brevo — 300 Free Emails/Day)
1. Sign up on [Brevo](https://www.brevo.com/) and verify your sender (`raksha.india.support@gmail.com` or custom domain).
2. Create a v3 API key (`BREVO_API_KEY`).

### 3. Free AI Key (Google AI Studio or Groq)
- Get a free API key from [Google AI Studio](https://aistudio.google.com/) (`GEMINI_API_KEY`) or [Groq Console](https://console.groq.com/) (`GROQ_API_KEY`). Even without a key, the built-in multilingual triage assistant works at `₹0`.

### 4. Backend Hosting (Render — Free Web Service)
1. Push this repo to GitHub.
2. On [Render](https://render.com/), click **New > Blueprint** (uses `render.yaml`), or create a Web Service with Root Directory `backend`, Build Command `npm install`, Start Command `npm start`.
3. Set environment variables: `MONGODB_URI`, `JWT_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `FRONTEND_ORIGIN=https://raksha.website,https://www.raksha.website`, `BREVO_API_KEY`, and optionally `GEMINI_API_KEY` / `GROQ_API_KEY`.

### 5. Frontend Hosting (Netlify — Free Starter Plan)
1. Connect your GitHub repo on [Netlify](https://www.netlify.com/) — `netlify.toml` automatically sets `base = "frontend"`, `publish = "dist"`, `command = "npm run build"`, SPA rewrites, and security headers.
2. Add Netlify environment variable: `VITE_BACKEND_URL=https://<your-render-service>.onrender.com`.
3. Connect custom domain `raksha.website` / `www.raksha.website` (Netlify provides free SSL).

---

## ₹0 Publicity, SEO & Nationwide Reach Playbook (India)

Because R.A.K.S.H.A is a free social-impact service, here is how to build massive organic trust and reach across India without spending money on ads:

1. **Google Search & Indexing (Day 1)**
   - Submit `https://raksha.website/sitemap.xml` inside **Google Search Console** and **Bing Webmaster Tools**.
   - Target high-intent panic search keywords already built into `/guides/*` and `/takedown`: *"someone threatening to leak photos india"*, *"morphed photo complaint india"*, *"how to remove leaked photo from instagram india"*, *"anonymous cyber crime complaint india"*.
2. **Short-Form Awareness Reels / Shorts (`₹0` Organic Virality)**
   - Post 30–45 second Hindi/Hinglish explainer Reels on Instagram (`@pushkar.sharma__`), YouTube Shorts, and X (`@PushkarSharmaRA`) solving **one real fear at a time**:
     - *"Agar koi boyfriend/ex private photos leak karne ki dhamki de toh gharwalon ko bataye bina kaise rokein?"* (Explain StopNCII.org + R.A.K.S.H.A!)
     - *"Cyber Crime Portal par bina naam bataye anonymous complaint kaise karein?"*
     - *"Blackmailer ko ₹1 bhi kyun nahi dena chahiye?"*
   - Pin your WhatsApp Channel + `https://raksha.website` link in bio & comments.
3. **Campus, Girls' Hostel & NGO QR Network**
   - Use the **free QR code generator inside `/support`** to print simple A4 awareness posters for college noticeboards, girls' hostels, NCC/NSS cells, and coaching hubs (Kota, Delhi University, Mumbai, Pune, Jaipur, Patna, Lucknow).
   - Invite law/psychology students and college clubs to join as **Campus Partners (`/associates`)** and verified volunteer agents (`/team`) for free certificates/experience.
4. **Community Q&A & Press Leverage**
   - Answer genuine distress questions empathetically on **Reddit (`r/india`, `r/LegalAdviceIndia`, `r/TwoXIndia`)** and **Quora** with helpful StopNCII/1930/181 steps and link to the relevant guide (`/guides/stop-sextortion-blackmail`).
   - Leverage your **IBR Achiever (India Book of Records)** recognition for free local newspaper, youth podcast, college seminar, and regional press interviews — journalists actively cover student-led women/cyber-safety initiatives.
5. **WhatsApp & Telegram Broadcast Loops**
   - Share concise Hindi/Hinglish awareness cards (from `/support`'s 1-click WhatsApp share button) across college student groups, hostel groups, and women's safety communities.
