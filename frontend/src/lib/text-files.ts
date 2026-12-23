import { File, Paths } from 'expo-file-system';

function fileFor(name: string): File {
  return new File(Paths.document, `${name}.json`);
}

export async function readText(name: string): Promise<string | null> {
  const file = fileFor(name);
  return file.exists ? file.text() : null;
}

export function writeText(name: string, text: string | null): void {
  const file = fileFor(name);
  if (text === null) {
    if (file.exists) {
      file.delete();
    }
    return;
  }
  if (!file.exists) {
    file.create();
  }
  file.write(text);
}
