import Link from 'next/link';
export default function Forbidden() {
  return (
    <div className="card card-body mx-auto mt-10 max-w-md text-center">
      <div className="text-4xl">🔒</div>
      <h1 className="mt-2">ไม่มีสิทธิ์เข้าถึง</h1>
      <p className="mt-1 text-sm text-slate-500">บทบาทของคุณไม่มีสิทธิ์ใช้งานหน้านี้ หากต้องการสิทธิ์กรุณาติดต่อผู้ดูแลระบบ</p>
      <Link href="/" className="btn-primary mt-4">กลับหน้าแรก</Link>
    </div>
  );
}
