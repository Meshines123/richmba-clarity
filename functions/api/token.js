// Cloudflare Pages Function: GET /api/token — a fresh signed form code (stops robot-speed sign-ups).
import { makeToken } from '../../lib/signup.mjs';

export async function onRequestGet({ env }) {
  const t = env.FORM_SECRET ? await makeToken(env.FORM_SECRET, Date.now()) : '';
  return new Response(JSON.stringify({ t }), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}
