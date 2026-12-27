// Private file store. Nothing here has a public address: a file can only be
// read by code that calls getFile, so serve it from a route under /admin.
export interface StoredFile { data: ArrayBuffer; name: string; type: string }

export async function putFile(files: KVNamespace, key: string, file: File, keepDays?: number): Promise<void> {
  await files.put(key, await file.arrayBuffer(), { expirationTtl: keepDays && keepDays * 86400, metadata: { name: file.name.slice(0, 200), type: file.type } });
}

export async function getFile(files: KVNamespace, key: string): Promise<StoredFile | null> {
  const { value, metadata } = await files.getWithMetadata<{ name: string; type: string }>(key, 'arrayBuffer');
  return value && metadata ? { data: value, ...metadata } : null;
}

export const deleteFile = (files: KVNamespace, key: string) => files.delete(key);
