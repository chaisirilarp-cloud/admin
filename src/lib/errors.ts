import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';

/** ข้อผิดพลาดทางธุรกิจที่แสดงให้ผู้ใช้เห็นได้ */
export class AppError extends Error {
  constructor(message: string, public code: string = 'BUSINESS_RULE') {
    super(message);
    this.name = 'AppError';
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'คุณไม่มีสิทธิ์ดำเนินการนี้') {
    super(message, 'FORBIDDEN');
  }
}

export function toUserMessage(e: unknown): string {
  if (e instanceof AppError) return e.message;
  if (e instanceof ZodError) return e.issues.map((i) => `${i.path.join('.') || 'ข้อมูล'}: ${i.message}`).join(', ');
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === 'P2002') {
      const target = (e.meta?.target as string[] | string | undefined) ?? '';
      return `ข้อมูลซ้ำกับที่มีอยู่แล้ว (${Array.isArray(target) ? target.join(', ') : target})`;
    }
    if (e.code === 'P2003') return 'ข้อมูลอ้างอิงไม่ถูกต้อง หรือถูกใช้งานอยู่';
    if (e.code === 'P2025') return 'ไม่พบข้อมูล หรือข้อมูลถูกแก้ไขโดยผู้อื่นแล้ว';
    if (e.code === 'P2034') return 'มีผู้ใช้อื่นแก้ไขข้อมูลพร้อมกัน กรุณาลองใหม่';
  }
  if (e instanceof Prisma.PrismaClientUnknownRequestError && /check constraint/i.test(e.message)) {
    return 'ข้อมูลไม่ผ่านเงื่อนไขของระบบ (เช่น มูลค่าซากต้องไม่เกินราคาทุน)';
  }
  console.error(e);
  return 'เกิดข้อผิดพลาดที่ไม่คาดคิด กรุณาลองใหม่หรือติดต่อผู้ดูแลระบบ';
}
