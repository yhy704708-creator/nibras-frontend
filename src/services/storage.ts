export const MEDIA_STORAGE_URL =
  'https://api-cloud-storage.yhyhyj41253.workers.dev/s/d05b4f6030584da8';

export const FILE_STORAGE_URL =
  'https://dark-paper-630c.umj744xom.workers.dev/';

export interface UploadedStorageMeta {
  original_name: string;
  mime_type: string;
  size: number;
  storage_url: string;
  url?: string;
}

async function parseStorageResponse(response: Response): Promise<string> {
  const raw = (await response.text()).trim();
  if (!response.ok) {
    throw new Error(raw || `فشل رفع الملف (${response.status})`);
  }

  if (raw.startsWith('{')) {
    try {
      const json = JSON.parse(raw);
      const url =
        json.url ||
        json.storage_url ||
        json.fileUrl ||
        json.downloadUrl ||
        json.data?.url;
      if (typeof url === 'string' && url.trim()) {
        return url.trim();
      }
    } catch {
      // fall through
    }
  }

  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    return raw;
  }

  throw new Error('لم يتم استلام رابط صالح من خدمة التخزين');
}

export async function uploadMediaFile(file: File): Promise<UploadedStorageMeta> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(MEDIA_STORAGE_URL, {
    method: 'POST',
    body: formData,
  });

  const storageUrl = await parseStorageResponse(response);
  return {
    original_name: file.name,
    mime_type: file.type || 'application/octet-stream',
    size: file.size,
    storage_url: storageUrl,
    url: storageUrl,
  };
}

export async function uploadDocumentFile(
  file: File,
  _folder?: string
): Promise<UploadedStorageMeta> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(FILE_STORAGE_URL, {
    method: 'POST',
    body: formData,
  });

  const storageUrl = await parseStorageResponse(response);
  return {
    original_name: file.name,
    mime_type: file.type || 'application/octet-stream',
    size: file.size,
    storage_url: storageUrl,
    url: storageUrl,
  };
}
