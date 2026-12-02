import { prisma } from '../src/lib/db';
import type { Actor } from '../src/server/actor';
import type { PermissionCode } from '../src/lib/permissions';

export async function actor(username: string): Promise<Actor> {
  const u = await prisma.user.findUniqueOrThrow({ where: { username }, include: { role: { include: { permissions: { include: { permission: true } } } } } });
  return {
    id: u.id, username: u.username, fullName: u.fullName, roleId: u.roleId, roleCode: u.role.code, roleName: u.role.name,
    departmentId: u.departmentId, permissions: u.role.permissions.map((p) => p.permission.code as PermissionCode), ip: '127.0.0.1',
  };
}

export async function ref() {
  const d = async (code: string) => prisma.department.findUniqueOrThrow({ where: { code } });
  const cc = async (code: string) => prisma.costCenter.findUniqueOrThrow({ where: { code } });
  const loc = async (code: string) => prisma.location.findUniqueOrThrow({ where: { code } });
  return {
    company: await prisma.company.findUniqueOrThrow({ where: { code: 'C001' } }),
    com: await prisma.assetClass.findUniqueOrThrow({ where: { code: 'COM' } }),
    sl: await prisma.depreciationMethod.findUniqueOrThrow({ where: { code: 'SL' } }),
    IT: await d('IT'), HR: await d('HR'), CC_IT: await cc('CC-IT'), CC_HR: await cc('CC-HR'),
    L5: await loc('HQ-5F'), L6: await loc('HQ-6F'),
  };
}
export { prisma };
