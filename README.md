# לפני הדייט

The app runs on **Vercel**, with its database on **Supabase** and AI summaries from **Claude** (Anthropic API).

## הקמה (פעם אחת)

### 1. Supabase
1. נכנסים ל-[supabase.com](https://supabase.com) ← **New project**.
2. בפרויקט: **SQL Editor** ← **New query** ← מדביקים את כל התוכן של `supabase/setup.sql` ← **Run**.
3. **Project Settings → API Keys** (או כפתור **Connect**): מעתיקים את
   - Project URL
   - Publishable / anon key
   - Secret / service_role key (סודי!)

### 2. Claude
ב-[console.anthropic.com](https://console.anthropic.com) ← **API Keys** ← **Create Key**. צריך להוסיף אמצעי תשלום / קרדיט בחשבון.

### 3. Vercel
**Project → Settings → Environment Variables** ומוסיפים (Production + Preview):

| Name | Value |
|---|---|
| `VITE_SUPABASE_URL` | Project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable / anon key |
| `SUPABASE_URL` | Project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Publishable / anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret / service_role key |
| `ANTHROPIC_API_KEY` | מפתח Claude |
| `GROW_WEBHOOK_KEY`, `GROW_WEBHOOK_TOKEN` | רק אם משתמשים בתשלומי Grow |

ואז **Deployments → Redeploy**. Framework preset: **Other** (ברירת המחדל). Build command: `npm run build`.

אם משתמשים בתשלומי Grow, יש לעדכן אצל Grow את כתובת ה-webhook ל:
`https://<הדומיין-שלך>/api/public/grow-webhook?key=<GROW_WEBHOOK_KEY>`

## פיתוח מקומי

```sh
cp .env.example .env   # ממלאים את הערכים
npm install
npm run dev
```
