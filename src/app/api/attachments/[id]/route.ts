import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getActor } from '@/server/session';
import { readAttachmentFile } from '@/server/attachments';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const att = await prisma.attachment.findUnique({ where: { id: Number((await params).id) } });
  if (!att || att.isDeleted) return NextResponse.json({ error: 'not found' }, { status: 404 });
  const buf = await readAttachmentFile(att.storedName).catch(() => null);
  if (!buf) return NextResponse.json({ error: 'file missing' }, { status: 410 });
  const download = new URL(req.url).searchParams.has('download');
  const inline = !download && (att.mimeType.startsWith('image/') || att.mimeType === 'application/pdf');
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      'Content-Type': att.mimeType,
      'Content-Length': String(buf.length),
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(att.fileName)}`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, max-age=3600',
    },
  });
}
