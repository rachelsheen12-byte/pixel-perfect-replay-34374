/**
 * Pilot mode: no payment anywhere. The Grow connection (webhook, link, price) stays in the code but is hidden:
 * no price is shown, the pay button is gone, and the full game opens only with the access code
 * (FREE_ACCESS_CODE on the server, 1234 if unset). Why: the owner runs a free pilot until the privacy policy
 * from her lawyer is ready. To start charging, set this to false.
 */
export const PILOT = true;
