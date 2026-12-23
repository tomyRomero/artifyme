const keyFor = (name: string) => `artifyme.${name}`;

export async function readText(name: string): Promise<string | null> {
  return localStorage.getItem(keyFor(name));
}

export function writeText(name: string, text: string | null): void {
  if (text === null) {
    localStorage.removeItem(keyFor(name));
  } else {
    localStorage.setItem(keyFor(name), text);
  }
}
