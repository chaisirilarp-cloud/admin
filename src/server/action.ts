import 'server-only';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { toUserMessage } from '@/lib/errors';

export type ActionState = { error?: string; ok?: string; at?: number } | undefined;

/**
 * ห่อ server action: จับ error เป็นข้อความภาษาไทย, revalidate ทั้งแอป, redirect เมื่อสำเร็จ
 * fn คืนค่า string = path ที่จะ redirect ไป, หรือ { ok } = ข้อความสำเร็จ
 */
export async function runAction(fn: () => Promise<string | { ok: string } | void>): Promise<ActionState> {
  let result: string | { ok: string } | void;
  try {
    result = await fn();
  } catch (e) {
    return { error: toUserMessage(e), at: Date.now() };
  }
  revalidatePath('/', 'layout');
  if (typeof result === 'string') redirect(result);
  return { ok: result?.ok ?? 'บันทึกเรียบร้อย', at: Date.now() };
}

/** path ภายในระบบพร้อมข้อความ flash (กัน open redirect) */
export function withFlash(returnTo: string, msg: string) {
  const safe = returnTo.startsWith('/') && !returnTo.startsWith('//') ? returnTo.split('?')[0] : '/';
  return `${safe}?flash=${encodeURIComponent(msg)}`;
}

export const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === 'string' ? v : '';
};
export const formObject = (fd: FormData) => {
  const o: Record<string, string> = {};
  fd.forEach((v, k) => {
    if (typeof v === 'string' && !k.startsWith('$')) o[k] = v;
  });
  return o;
};
export const fileOf = (fd: FormData, k: string): File | null => {
  const v = fd.get(k);
  return v && typeof v === 'object' && (v as File).size > 0 ? (v as File) : null;
};
