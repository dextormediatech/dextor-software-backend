const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

export async function sendPushNotification(expoPushToken, { title, body, data = {} }) {
  try {
    const token = String(expoPushToken || "").trim();
    if (!token || (!token.startsWith("ExponentPushToken[") && !token.startsWith("ExpoPushToken["))) {
      return false;
    }

    const res = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Accept-encoding": "gzip, deflate",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        to: token,
        sound: "default",
        title,
        body,
        data,
        priority: "high",
        channelId: "projects",
      }),
    });

    return res.ok;
  } catch (err) {
    console.warn("Push notification send error:", err?.message || err);
    return false;
  }
}
