import { BlobPreconditionFailedError, get, put } from '@vercel/blob';

// Each successful conditional write reserves one provider call across all instances.
export async function reserveCall({read = get, write = put, now = new Date(), limit = 60} = {}) {
  const path = 'groq-calls/' + now.toISOString().slice(0, 10) + '.json';
  for (let attempt = 0; attempt < 4; attempt++) {
    const current = await read(path, {access: 'private', useCache: false});
    const count = current ? await new Response(current.stream).json() : 0;
    if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid quota counter');
    if (count >= limit) return false;
    try {
      await write(path, JSON.stringify(count + 1), {
        access: 'private', addRandomSuffix: false, contentType: 'application/json',
        ...(current ? {ifMatch: current.blob.etag} : {allowOverwrite: false})
      });
      return true;
    } catch (error) {
      if (!(error instanceof BlobPreconditionFailedError) && (current || !/already exists/i.test(error.message))) throw error;
    }
  }
  throw new Error('Quota counter busy');
}
