import { createFileRoute } from "@tanstack/react-router";
import { PRICE_ILS } from "@/lib/grow";
import { cleanEmail } from "@/lib/email";

function safeEqual(a: string, b: string) {
  if (!a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Grow notifies here after a payment. Accepted only with ?key=<GROW_WEBHOOK_KEY>
// or Grow's own body "webhookKey" equal to GROW_WEBHOOK_TOKEN. Matches the newest unpaid checkout by the payer's email.
export const Route = createFileRoute("/api/public/grow-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const raw = await request.text();
        if (raw.length > 16384) return new Response("too large", { status: 413 });
        const body: Record<string, string> = {};
        try {
          if (/^\s*[{[]/.test(raw)) {
            const flat = (o: Record<string, unknown>) => {
              for (const [k, v] of Object.entries(o)) {
                if (v && typeof v === "object") flat(v as Record<string, unknown>);
                else if (v != null && !(k in body)) body[k] = String(v);
              }
            };
            flat(JSON.parse(raw));
          } else {
            new URLSearchParams(raw).forEach((v, k) => {
              body[k] = v;
              const m = /^data\[(?:customFields\]\[)?([^\]]+)\]$/.exec(k);
              if (m?.[1] && !(m[1] in body)) body[m[1]] = v;
            });
          }
        } catch {
          return new Response("bad request", { status: 400 });
        }

        const urlKey = process.env["GROW_WEBHOOK_KEY"] ?? "";
        const token = process.env["GROW_WEBHOOK_TOKEN"] ?? "";
        const givenKey = new URL(request.url).searchParams.get("key") ?? "";
        const trusted = (!!urlKey && safeEqual(givenKey, urlKey)) || (!!token && safeEqual(body["webhookKey"] ?? "", token));
        // Every outcome is logged with field names only (never values), so Vercel's logs show why a payment did not open a game.
        const fields = Object.keys(body);
        if (!trusted) {
          console.warn("[grow-webhook] rejected: key does not match", { hasUrlKey: !!urlKey, gotUrlKey: !!givenKey, hasToken: !!token, gotWebhookKey: "webhookKey" in body, fields });
          return new Response("forbidden", { status: 403 });
        }

        if (body["statusCode"] && body["statusCode"] !== "2") {
          console.warn("[grow-webhook] ignored: statusCode is not 2", { statusCode: body["statusCode"], fields });
          return new Response("ok");
        }
        const sum = Number(body["sum"] ?? body["paymentSum"] ?? "0");
        if (!(sum >= PRICE_ILS)) {
          console.warn("[grow-webhook] ignored: sum below price", { sum, price: PRICE_ILS, fields });
          return new Response("ok");
        }
        const tx = (body["transactionId"] ?? body["transactionCode"] ?? body["asmachta"] ?? "").slice(0, 100);
        const email = cleanEmail(body["payerEmail"] ?? body["email"] ?? body["Email"] ?? body["payer_email"] ?? "");
        const phone = (body["payerPhone"] ?? body["phone"] ?? "").replace(/[^\d]/g, "").replace(/^972/, "0");
        if (!tx) {
          console.warn("[grow-webhook] ignored: no transaction id", { fields });
          return new Response("ok");
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: dup } = await supabaseAdmin.from("games").select("id").eq("grow_transaction_id", tx).maybeSingle();
        if (dup) {
          console.info("[grow-webhook] already handled this transaction");
          return new Response("ok");
        }
        // Match by the email the player typed before going to Grow (newest checkout with it, last 24 hours) among games
        // not yet paid, or opened on return from Grow and still waiting for this confirmation (buyer_name "unconfirmed").
        const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        let g = email
          ? (await supabaseAdmin.from("games").select("id").or("paid.eq.false,buyer_name.eq.unconfirmed").is("grow_transaction_id", null).eq("buyer_email", email)
              .gte("checkout_at", since).order("checkout_at", { ascending: false }).limit(1).maybeSingle()).data
          : null;
        if (!g && phone)
          g = (await supabaseAdmin.from("games").select("id").eq("paid", false).eq("buyer_phone", phone)
            .gte("created_at", since).order("created_at", { ascending: false }).limit(1).maybeSingle()).data;
        if (!g) {
          // Field names only, never values: shows which email field Grow sent if matching fails.
          console.warn("[grow-webhook] no matching game (email typed in the app differs from the one paid with, or older than 24h)", { hasEmail: !!email, hasPhone: !!phone, fields });
          return new Response("ok");
        }
        const { error } = await supabaseAdmin.from("games")
          // The free-stage summaries are cleared so the full game gets its own.
          .update({ paid: true, grow_transaction_id: tx, buyer_name: "confirmed" })
          .eq("id", g.id).is("grow_transaction_id", null);
        if (error) console.error("[grow-webhook] could not mark game paid", error);
        else {
          const { markCarriedDone } = await import("@/lib/game.functions");
          await markCarriedDone(g.id);
          console.info("[grow-webhook] game opened", { gameId: g.id });
        }
        return new Response("ok");
      },
    },
  },
});
