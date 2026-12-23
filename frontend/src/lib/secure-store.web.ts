// expo-secure-store has no web version. The tab's own storage ends with the tab.
export async function getItemAsync(key: string): Promise<string | null> {
  return sessionStorage.getItem(key);
}

export async function setItemAsync(key: string, value: string): Promise<void> {
  sessionStorage.setItem(key, value);
}

export async function deleteItemAsync(key: string): Promise<void> {
  sessionStorage.removeItem(key);
}
