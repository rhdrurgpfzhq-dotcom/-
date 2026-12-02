import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

type VapidKeys = { public_key: string; private_key: string };
type Delivery = {
  delivery_id: string;
  claim_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  kind: 'created' | 'reminder';
  title: string;
  start_date: string;
  job_id: string;
};

const supabaseUrl = Deno.env.get('SUPABASE_URL');
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const calendarUrl = 'https://rhdrurgpfzhq-dotcom.github.io/-/';

Deno.serve(async (request: Request) => {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const token = request.headers.get('x-calendar-push-token');
  if (!supabaseUrl || !serviceKey || !token || token.length > 256) return new Response('Unauthorized', { status: 401 });

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const auth = await admin.rpc('calendar_push_cron_authorized', { p_token: token });
  if (auth.error || auth.data !== true) return new Response('Unauthorized', { status: 401 });

  try {
    const stored = await admin.rpc('calendar_push_vapid_keys');
    if (stored.error) throw new Error('Failed to read signing configuration');
    let keys = (stored.data as VapidKeys[] | null)?.[0];
    if (!keys) {
      const generated = webpush.generateVAPIDKeys();
      const initial = await admin.rpc('calendar_push_init_vapid', { p_public: generated.publicKey, p_private: generated.privateKey });
      if (initial.error) throw new Error('Failed to initialize signing configuration');
      keys = (initial.data as VapidKeys[] | null)?.[0];
    }
    if (!keys) throw new Error('Signing configuration missing');
    webpush.setVapidDetails(calendarUrl, keys.public_key, keys.private_key);

    let processed = 0;
    for (let batch = 0; batch < 10; batch++) {
      const result = await admin.rpc('calendar_push_claim', { p_limit: 20 });
      if (result.error) throw new Error('Could not claim pending notifications');
      const deliveries = (result.data || []) as Delivery[];
      if (!deliveries.length) break;
      await Promise.all(deliveries.map(async delivery => {
        const title = delivery.kind === 'created' ? '새 일정이 등록됐어요' : '내일 일정이 있어요';
        const dateText = `${Number(delivery.start_date.slice(5, 7))}월 ${Number(delivery.start_date.slice(8, 10))}일`;
        const payload = JSON.stringify({ title, body: `${dateText} · ${delivery.title}`, tag: `school-${delivery.job_id}` });
        let outcome: 'sent' | 'retry' | 'expired' = 'sent';
        try {
          await webpush.sendNotification({ endpoint: delivery.endpoint, keys: { p256dh: delivery.p256dh, auth: delivery.auth } }, payload, { TTL: 3600 });
        } catch (error) {
          const status = typeof error === 'object' && error && 'statusCode' in error ? Number(error.statusCode) : 0;
          outcome = status === 404 || status === 410 ? 'expired' : 'retry';
        }
        const finished = await admin.rpc('calendar_push_finish', { p_delivery_id: delivery.delivery_id, p_claim_id: delivery.claim_id, p_result: outcome });
        if (finished.error) console.error('Could not update a notification delivery');
      }));
      processed += deliveries.length;
    }
    return Response.json({ ok: true, processed });
  } catch {
    // Never log credentials, push endpoints, or notification contents.
    console.error('School push dispatch failed');
    return Response.json({ ok: false }, { status: 500 });
  }
});
