# cPanel Zero-Terminal Deployment Guide — SerawitLaw Portal

Configured specifically for your two live cPanel domains:
- **Frontend**: `https://serawitlaw.alikohub.com`
- **Backend API**: `https://serawitlawbackend.alikohub.com`

No SSH or terminal access on cPanel is needed.

---

## Step 1: Create the MySQL Database (cPanel GUI)
1. Open **cPanel → MySQL® Database Wizard**.
2. Create database (e.g. `alikohub_serawitlaw`) and database user, grant **ALL PRIVILEGES**, and save `DB_NAME`, `DB_USER`, and `DB_PASSWORD`.
3. *You do not need any DB import or CLI command* — Express automatically creates all tables and seeds the baseline firm (`Serawit Abebe`), staff roles (`serawit@serawitlaw.com`, `attorney@serawitlaw.com`, `sarah.paralegal@serawitlaw.com`), practice templates, and USCIS forms on first boot.

---

## Step 2: Deploy the Backend (`serawitlawbackend.alikohub.com`)
1. Open **cPanel → File Manager**, create `/home/<cpaneluser>/serawitlaw-backend` (outside `public_html`).
2. **Upload** `cpanel-backend-deploy.zip` -> right-click **Extract** -> delete the zip.
3. Open **cPanel → Setup Node.js App → Create Application**:
   - **Node.js version**: `20.x` or `22.x`
   - **Application mode**: `Production`
   - **Application root**: `serawitlaw-backend`
   - **Application URL**: `serawitlawbackend.alikohub.com`
   - **Application startup file**: `passenger.cjs`
4. Click **Create**, then click **Run NPM Install** inside that cPanel screen.
5. Add these **Environment Variables** in the cPanel UI (values in [`backend/.env.production.example`](backend/.env.production.example)):
   - `NODE_ENV` = `production`
   - `SERVE_FRONTEND` = `false`
   - `FRONTEND_URL` = `https://serawitlaw.alikohub.com`
   - `CORS_ORIGIN` = `https://serawitlaw.alikohub.com,https://www.serawitlaw.alikohub.com,https://serawitlawbackend.alikohub.com`
   - `DB_HOST` = `localhost`
   - `DB_PORT` = `3306`
   - `DB_NAME`, `DB_USER`, `DB_PASSWORD` (from Step 1)
   - `JWT_SECRET` = strong random 64-char secret
   - `SMTP_ENABLED` = `true`, `SMTP_SERVICE` = `gmail`, `SMTP_HOST` = `smtp.gmail.com`, `SMTP_PORT` = `465`, `SMTP_SECURE` = `true`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `MAIL_FROM_NAME`
   - `STRIPE_PUBLIC_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
   - `FIREBASE_PROJECT_ID` = `entrance-zone`
   - `FIREBASE_SERVICE_ACCOUNT_PATH` = `./src/config/firebase-service-account.json`
6. Click **Save** and **Restart**.
7. Test `https://serawitlawbackend.alikohub.com/api/health` -> should return `{"status":"ok"}`.

---

## Step 3: Deploy the Frontend (`serawitlaw.alikohub.com`)
1. Open **cPanel → File Manager** -> navigate to the document root folder for **`serawitlaw.alikohub.com`**.
2. **Upload** `cpanel-frontend-public_html.zip` -> right-click **Extract** -> delete the zip.
3. Confirm `index.html`, `.htaccess`, and `assets/` sit directly inside that domain's root folder (note: enable **Settings → Show Hidden Files (dotfiles)** in cPanel File Manager if you want to confirm `.htaccess` extracted).
4. Visit `https://serawitlaw.alikohub.com` -> pre-compiled to call `https://serawitlawbackend.alikohub.com/api` automatically!

---

## Step 4: Connect Stripe & Firebase Domains
1. **Firebase Console (`entrance-zone`) → Authentication → Settings → Authorized domains**:
   - Click **Add domain** and add `serawitlaw.alikohub.com` (and verify **Google** is enabled under **Sign-in method**).
2. **Stripe Dashboard → Developers → Webhooks → Add endpoint**:
   - Endpoint URL: `https://serawitlawbackend.alikohub.com/api/payments/stripe/webhook`
   - Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`.
3. Confirm SSL (AutoSSL / HTTPS) is active on both `serawitlaw.alikohub.com` and `serawitlawbackend.alikohub.com` in cPanel.
