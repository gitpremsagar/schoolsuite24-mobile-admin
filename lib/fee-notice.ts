import { formatClassLabel } from "@/lib/class-levels";

export type FeeNoticeMonth = {
  year: number;
  month: number;
  key: string;
  label: string;
};

export type FeeNoticeCell = {
  status?: string;
  amountDue?: number | null;
  isApplicable?: boolean;
};

export type FeeNoticeStudent = Record<string, unknown> & {
  studentProfileId?: string;
  name?: string;
  classLevel?: string;
  className?: string;
  section?: string | null;
  months?: Record<string, FeeNoticeCell>;
};

export type DueMonthLine = {
  key: string;
  labelEn: string;
  labelHi: string;
  amount: number;
};

export type StudentDueNotice = {
  student: FeeNoticeStudent;
  studentName: string;
  classLabel: string;
  dueMonths: DueMonthLine[];
  totalDue: number;
};

const HINDI_MONTHS = [
  "जनवरी",
  "फ़रवरी",
  "मार्च",
  "अप्रैल",
  "मई",
  "जून",
  "जुलाई",
  "अगस्त",
  "सितंबर",
  "अक्टूबर",
  "नवंबर",
  "दिसंबर",
] as const;

function text(value: unknown): string {
  return value == null ? "" : String(value);
}

function ordinal(year: number, month: number): number {
  return year * 12 + month;
}

function monthEnglish(month: FeeNoticeMonth): string {
  return new Date(Date.UTC(month.year, month.month - 1, 1)).toLocaleString(
    "en-IN",
    { month: "long", year: "numeric", timeZone: "UTC" },
  );
}

function monthHindi(month: FeeNoticeMonth): string {
  return `${HINDI_MONTHS[month.month - 1] ?? month.label} ${month.year}`;
}

export function noticeClassLabel(student: FeeNoticeStudent): string {
  return formatClassLabel(
    text(student.classLevel || student.className),
    text(student.section) || null,
  );
}

export function getDueMonthsForStudent(
  student: FeeNoticeStudent,
  months: FeeNoticeMonth[],
  upToKey: string,
): DueMonthLine[] {
  const upTo = months.find((month) => month.key === upToKey);
  if (!upTo) return [];
  const maxOrdinal = ordinal(upTo.year, upTo.month);
  const monthMap = student.months ?? {};

  return months.flatMap((month) => {
    if (ordinal(month.year, month.month) > maxOrdinal) return [];
    const cell = monthMap[month.key];
    if (
      !cell ||
      cell.isApplicable === false ||
      (cell.status !== "UNPAID" && cell.status !== "PARTIAL")
    ) {
      return [];
    }
    const amount = Number(cell.amountDue);
    if (!Number.isFinite(amount) || amount <= 0) return [];
    return [
      {
        key: month.key,
        labelEn: monthEnglish(month),
        labelHi: monthHindi(month),
        amount,
      },
    ];
  });
}

export function buildStudentDueNotice(
  student: FeeNoticeStudent,
  months: FeeNoticeMonth[],
  upToKey: string,
): StudentDueNotice | null {
  const dueMonths = getDueMonthsForStudent(student, months, upToKey);
  if (dueMonths.length === 0) return null;
  return {
    student,
    studentName: text(student.name),
    classLabel: noticeClassLabel(student),
    dueMonths,
    totalDue: dueMonths.reduce((sum, month) => sum + month.amount, 0),
  };
}

export function studentsWithDues(
  students: FeeNoticeStudent[],
  months: FeeNoticeMonth[],
  upToKey: string,
): StudentDueNotice[] {
  return students.flatMap((student) => {
    const notice = buildStudentDueNotice(student, months, upToKey);
    return notice ? [notice] : [];
  });
}

function money(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDueDate(value: string, locale: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export type SchoolNoticeInfo = {
  name: string;
  address?: string;
  phone?: string;
};

export function buildFeeNoticeHtml({
  notices,
  school,
  dueDate,
}: {
  notices: StudentDueNotice[];
  school: SchoolNoticeInfo;
  dueDate: string;
}): string {
  const slips = notices
    .map((notice) => {
      const rows = notice.dueMonths
        .map(
          (month) => `
          <tr>
            <td>${escapeHtml(`${month.labelEn} / ${month.labelHi}`)}</td>
            <td style="text-align:right">${escapeHtml(money(month.amount))}</td>
          </tr>`,
        )
        .join("");
      return `
      <section style="border:1px solid #6b7280;border-radius:6px;padding:16px;margin-bottom:18px;page-break-inside:avoid">
        <header style="text-align:center;margin-bottom:8px">
          <h1 style="margin:0;font-size:20px">${escapeHtml(school.name)}</h1>
          ${school.address ? `<p style="margin:2px 0;color:#4b5563;font-size:11px">${escapeHtml(school.address)}</p>` : ""}
          ${school.phone ? `<p style="margin:2px 0;color:#4b5563;font-size:11px">Phone / फ़ोन: ${escapeHtml(school.phone)}</p>` : ""}
        </header>
        <h2 style="text-align:center;font-size:15px;margin:10px 0">FEE DUE NOTICE / शुल्क देय सूचना</h2>
        <p style="margin:4px 0"><strong>Student Name / विद्यार्थी का नाम:</strong> ${escapeHtml(notice.studentName)}</p>
        <p style="margin:4px 0"><strong>Class / कक्षा:</strong> ${escapeHtml(notice.classLabel)}</p>
        <table style="width:100%;border-collapse:collapse;margin:10px 0;font-size:13px">
          <thead>
            <tr>
              <th style="border:1px solid #9ca3af;background:#f3f4f6;padding:6px;text-align:left">Month / माह</th>
              <th style="border:1px solid #9ca3af;background:#f3f4f6;padding:6px;text-align:right">Due / देय राशि</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <p style="display:flex;justify-content:space-between;font-weight:700">
          <span>Total Due / कुल देय राशि</span>
          <span>${escapeHtml(money(notice.totalDue))}</span>
        </p>
        <p style="display:flex;justify-content:space-between">
          <span>Due Date / भुगतान की अंतिम तिथि</span>
          <strong>${escapeHtml(`${formatDueDate(dueDate, "en-IN")} / ${formatDueDate(dueDate, "hi-IN")}`)}</strong>
        </p>
        <p style="margin-top:10px;font-size:12px;color:#4b5563">
          Kindly clear the outstanding fee by the due date. / कृपया देय तिथि तक बकाया शुल्क जमा करें।
        </p>
      </section>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #111827; padding: 16px; }
  </style>
</head>
<body>${slips}</body>
</html>`;
}
