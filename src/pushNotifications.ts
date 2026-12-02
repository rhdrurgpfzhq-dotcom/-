import { supabase } from './supabase';

const tokenKey = 'seolhwa-push-device-token-v1';
const enabledKey = 'seolhwa-push-enabled-v1';

export function pushSupported(): boolean {
  return !!supabase && window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function workerUrl(): URL {
  return new URL('push-worker.js', new URL(import.meta.env.BASE_URL, location.href));
}

function deviceToken(create = false): string | null {
  let token = localStorage.getItem(tokenKey);
  if (!token && create) {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    token = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(tokenKey, token);
  }
  return token;
}

function publicKeyBytes(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob((value + '='.repeat((4 - value.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function existingRegistration(): Promise<ServiceWorkerRegistration | undefined> {
  return navigator.serviceWorker.getRegistration(new URL(import.meta.env.BASE_URL, location.href).href);
}

export async function isPushEnabled(): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== 'granted' || localStorage.getItem(enabledKey) !== '1' || !deviceToken()) return false;
  const registration = await existingRegistration();
  return !!(await registration?.pushManager.getSubscription());
}

async function saveSubscription(subscription: PushSubscription, classTag: string, token: string): Promise<void> {
  if (!supabase) throw new Error('서버에 연결할 수 없어요.');
  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) throw new Error('알림 기기 정보를 확인할 수 없어요.');
  const { error } = await supabase.rpc('register_calendar_push', {
    p_device_token: token,
    p_class_tag: classTag,
    p_endpoint: json.endpoint,
    p_p256dh: json.keys.p256dh,
    p_auth: json.keys.auth,
  });
  if (error) throw new Error('알림 설정을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
}

export async function enablePush(classTag: string): Promise<void> {
  if (!pushSupported()) throw new Error('이 브라우저에서는 알림을 사용할 수 없어요. 삼성 인터넷이나 Chrome에서 열어 주세요.');
  if (!classTag) throw new Error('먼저 학급을 선택해 주세요.');
  // The permission request must follow the user's click, before other asynchronous work.
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('알림이 허용되지 않았어요. 브라우저의 사이트 알림 설정을 확인해 주세요.');
  const { data: publicKey, error } = await supabase!.rpc('calendar_push_public_key');
  if (error || typeof publicKey !== 'string' || !publicKey) throw new Error('알림을 준비하고 있어요. 잠시 후 다시 시도해 주세요.');
  const previousToken = deviceToken();
  const token = deviceToken(true)!;
  const registration = await navigator.serviceWorker.register(workerUrl());
  const ready = await navigator.serviceWorker.ready;
  let subscription = await ready.pushManager.getSubscription();
  // If site storage was cleared, the previous server record cannot be safely taken over.
  if (subscription && !previousToken) {
    await subscription.unsubscribe();
    subscription = null;
  }
  if (subscription?.options.applicationServerKey) {
    const actual = new Uint8Array(subscription.options.applicationServerKey);
    const expected = publicKeyBytes(publicKey);
    if (actual.length !== expected.length || actual.some((byte, i) => byte !== expected[i])) {
      await subscription.unsubscribe();
      subscription = null;
    }
  }
  const wasNew = !subscription;
  subscription ||= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKeyBytes(publicKey) });
  try {
    await saveSubscription(subscription, classTag, token);
    localStorage.setItem(enabledKey, '1');
  } catch (error) {
    if (wasNew) await subscription.unsubscribe().catch(() => false);
    throw error;
  }
}

export async function disablePush(): Promise<void> {
  if (!pushSupported() || !supabase) return;
  const token = deviceToken();
  if (token) {
    const { error } = await supabase.rpc('unregister_calendar_push', { p_device_token: token });
    if (error) throw new Error('알림을 끄지 못했어요. 연결 상태를 확인한 뒤 다시 시도해 주세요.');
  }
  const registration = await existingRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (subscription && !(await subscription.unsubscribe())) throw new Error('기기의 알림 설정을 끄지 못했어요. 다시 시도해 주세요.');
  localStorage.removeItem(enabledKey);
  localStorage.removeItem(tokenKey);
}

export async function syncPushClass(classTag: string): Promise<void> {
  if (!await isPushEnabled()) return;
  const token = deviceToken();
  const registration = await existingRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (token && subscription) await saveSubscription(subscription, classTag, token);
}
