export const AndroidImportance = {
  DEFAULT: 3
};

export function setNotificationHandler(): void {}

export async function setNotificationChannelAsync(): Promise<void> {}

export async function getPermissionsAsync(): Promise<{ status: string }> {
  return { status: "undetermined" };
}

export async function requestPermissionsAsync(): Promise<{ status: string }> {
  return { status: "denied" };
}

export async function getExpoPushTokenAsync(): Promise<{ data: string }> {
  return { data: "ExponentPushToken[test-token]" };
}

export async function getLastNotificationResponseAsync(): Promise<null> {
  return null;
}

export function addNotificationResponseReceivedListener(): {
  remove: () => void;
} {
  return { remove: () => undefined };
}
