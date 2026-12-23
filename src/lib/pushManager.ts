import { api } from "./api";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function requestAndSubscribeWebPush(): Promise<boolean> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    console.warn("Web Push API is not supported in this browser.");
    return false;
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      console.warn("Push notification permission denied by user.");
      return false;
    }

    const registration = await navigator.serviceWorker.ready;

    // Fetch VAPID public key from backend API
    const res = await api.fetchVapidKey();
    const vapidPublicKey = res?.public_key;
    if (!vapidPublicKey) {
      console.warn("Push notifications are not configured on the server.");
      return false;
    }

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      const convertedKey = urlBase64ToUint8Array(vapidPublicKey);
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: convertedKey,
      });
    }

    // Persist subscription in backend DB and fail cleanly if rejected
    const subJson = subscription.toJSON();
    const subRes = await api.subscribePush({
      endpoint: subJson.endpoint,
      keys: subJson.keys,
    });
    if (!subRes?.ok) {
      console.warn("Web Push backend registration rejected:", subRes?.detail || "unknown error");
      return false;
    }

    console.info("Web Push subscription active.");
    return true;
  } catch (error) {
    console.error("Failed to subscribe to Web Push notifications:", error);
    return false;
  }
}
