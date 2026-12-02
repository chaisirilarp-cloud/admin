'use client';
export function PrintButton({ label = '🖨 พิมพ์' }: { label?: string }) {
  return <button className="btn-secondary" onClick={() => window.print()}>{label}</button>;
}
