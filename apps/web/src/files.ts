// A save as a file. Inside a Claude artifact the page may not download by itself, so it asks the viewer through
// the platform's `downloads` capability; in the normal web build it is an ordinary download.
type Downloads = { save(request: { filename: string; data: string }): Promise<{ status: string }> };
type Claude = { use(name: string): Promise<Downloads | null> };

const FILE_FORMAT = 'birth-of-the-federation-file';
const claude = () => (window as unknown as { claude?: Claude }).claude;

/** The save's compressed bytes as text: the file's contents, and what can be copied by hand. */
export function toText(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return JSON.stringify({ format: FILE_FORMAT, gzip: btoa(binary) });
}

/** The compressed bytes of a file or pasted text: the text form, or the bare gzip. */
export function fromFile(data: Uint8Array): Uint8Array {
  if (data[0] === 0x1f && data[1] === 0x8b) return data;
  try {
    const json = JSON.parse(new TextDecoder().decode(data).trim());
    if (json.format === FILE_FORMAT) return Uint8Array.from(atob(json.gzip), c => c.charCodeAt(0));
  } catch { /* said below */ }
  throw new Error('This file is not a saved game.');
}
export const fromText = (text: string) => fromFile(new TextEncoder().encode(text.trim()));

export type Exported = 'saved' | 'declined' | 'unavailable';
export async function saveFile(filename: string, text: string): Promise<Exported> {
  if (claude()) {
    try {
      const downloads = await claude()!.use('downloads');
      if (!downloads) return 'unavailable';
      await downloads.save({ filename, data: text });
      return 'saved';
    } catch (error) {
      return (error as { code?: string }).code === 'declined' ? 'declined' : 'unavailable';
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return 'saved';
}
