/**
 * คำนวณค่าเสื่อมราคาแบบรายเดือน (Full-month convention: เริ่มคิดเดือนที่ได้มา)
 *  SL   = เส้นตรง (Straight-line)
 *  DDB  = ยอดลดลงทวีคูณ (Double-declining balance) สลับเป็นเส้นตรงเมื่อคุ้มกว่า
 *  NONE = ไม่คิดค่าเสื่อม (เช่น ที่ดิน)
 */
export type DepInput = {
  cost: number;
  salvageValue: number;
  usefulLifeMonths: number;
  acquisitionDate: Date;
  methodCode: string;
};

export type DepResult = {
  monthsElapsed: number;
  monthlyDep: number; // ค่าเสื่อมเดือนล่าสุด
  accumDep: number;
  bookValue: number;
};

const r2 = (n: number) => Math.round(n * 100) / 100;

export function monthsBetween(from: Date, to: Date): number {
  // จำนวนเดือน "ที่เริ่มแล้ว" นับรวมเดือนที่ได้มา
  if (to < from) return 0;
  return (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth()) + 1;
}

export function calcDepreciation(input: DepInput, asOf: Date = new Date()): DepResult {
  const cost = Number(input.cost);
  const salvage = Number(input.salvageValue);
  const life = Math.max(1, input.usefulLifeMonths);
  const base = Math.max(0, cost - salvage);
  const months = Math.min(monthsBetween(input.acquisitionDate, asOf), life);
  const code = input.methodCode.toUpperCase();

  if (code === 'NONE' || base === 0 || months === 0) {
    return { monthsElapsed: months, monthlyDep: 0, accumDep: 0, bookValue: r2(cost) };
  }

  if (code === 'DDB') {
    const monthlyRate = 2 / life;
    let nbv = cost;
    let accum = 0;
    let last = 0;
    for (let m = 1; m <= months; m++) {
      const remaining = life - m + 1;
      const ddb = nbv * monthlyRate;
      const sl = (nbv - salvage) / remaining;
      let dep = Math.max(ddb, sl);
      if (nbv - dep < salvage) dep = nbv - salvage;
      dep = Math.max(0, dep);
      nbv -= dep;
      accum += dep;
      last = dep;
    }
    return { monthsElapsed: months, monthlyDep: r2(last), accumDep: r2(accum), bookValue: r2(cost - accum) };
  }

  // default: straight-line
  const monthly = base / life;
  const accum = months >= life ? base : monthly * months;
  return { monthsElapsed: months, monthlyDep: r2(monthly), accumDep: r2(accum), bookValue: r2(cost - accum) };
}

/** ตารางค่าเสื่อมรายปี (ใช้แสดงในหน้ารายละเอียด) */
export function depreciationSchedule(input: DepInput): { year: number; dep: number; accum: number; nbv: number }[] {
  const rows: { year: number; dep: number; accum: number; nbv: number }[] = [];
  const start = input.acquisitionDate;
  const endYear = new Date(start.getFullYear(), start.getMonth() + input.usefulLifeMonths - 1, 1).getFullYear();
  let prevAccum = 0;
  for (let y = start.getFullYear(); y <= endYear; y++) {
    const r = calcDepreciation(input, new Date(y, 11, 31));
    rows.push({ year: y, dep: r2(r.accumDep - prevAccum), accum: r.accumDep, nbv: r.bookValue });
    prevAccum = r.accumDep;
  }
  return rows;
}
