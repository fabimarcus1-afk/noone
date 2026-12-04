import { z } from 'zod';

const storedBioRefSchema = z
  .object({
    identifierMasked: z.string().min(1).max(64),
    sealedReference: z.string().min(16).max(4096),
    detectionScore: z.number().min(0).max(1),
    enrolledAt: z.string().min(1).max(64),
  })
  .strict();

export type StoredHalisiBioRef = z.infer<typeof storedBioRefSchema>;

const KEY_PREFIX = 'vuna_halisi_bio_ref:';

export function getStoredHalisiBioRef(userId: string): StoredHalisiBioRef | null {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    const raw = window.localStorage.getItem(`${KEY_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = storedBioRefSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function saveStoredHalisiBioRef(
  userId: string,
  record: StoredHalisiBioRef,
): StoredHalisiBioRef {
  const clean = storedBioRefSchema.parse(record);
  if (typeof window !== 'undefined' && userId) {
    try {
      window.localStorage.setItem(`${KEY_PREFIX}${userId}`, JSON.stringify(clean));
    } catch {
      // ignore storage quota errors
    }
  }
  return clean;
}

export function clearStoredHalisiBioRef(userId: string): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.removeItem(`${KEY_PREFIX}${userId}`);
  } catch {
    // ignore storage errors
  }
}
