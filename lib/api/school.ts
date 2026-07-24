import { apiFetch } from "@/lib/api/client";

export const schoolApi = {
  me: () => apiFetch<{ school: Record<string, unknown> }>("/schools/me"),
  updateMe: (body: Record<string, unknown>) =>
    apiFetch("/schools/me", { method: "PATCH", body }),
  dashboard: () => apiFetch<Record<string, unknown>>("/schools/dashboard"),
  academicYears: {
    list: () =>
      apiFetch<{ academicYears: Array<Record<string, unknown>> }>(
        "/academic-years",
      ),
    create: (body: Record<string, unknown>) =>
      apiFetch("/academic-years", { method: "POST", body }),
    update: (id: string, body: Record<string, unknown>) =>
      apiFetch(`/academic-years/${id}`, { method: "PATCH", body }),
  },
  classes: {
    list: (academicYearId?: string) => {
      const qs = academicYearId ? `?academicYearId=${academicYearId}` : "";
      return apiFetch<{ classes: Array<Record<string, unknown>> }>(
        `/classes${qs}`,
      );
    },
    create: (body: Record<string, unknown>) =>
      apiFetch("/classes", { method: "POST", body }),
    update: (id: string, body: Record<string, unknown>) =>
      apiFetch(`/classes/${id}`, { method: "PATCH", body }),
    assignTeacher: (id: string, body: Record<string, unknown>) =>
      apiFetch(`/classes/${id}/teachers`, { method: "POST", body }),
  },
  students: {
    list: (opts?: { academicYearId?: string; all?: boolean }) => {
      const params = new URLSearchParams();
      if (opts?.all) params.set("all", "1");
      else if (opts?.academicYearId) {
        params.set("academicYearId", opts.academicYearId);
      }
      const qs = params.toString();
      return apiFetch<{
        students: Array<Record<string, unknown>>;
        academicYearId: string | null;
      }>(`/students${qs ? `?${qs}` : ""}`);
    },
    get: (id: string) =>
      apiFetch<{ student: Record<string, unknown> }>(`/students/${id}`),
    create: (body: Record<string, unknown>) =>
      apiFetch("/students", { method: "POST", body }),
    update: (id: string, body: Record<string, unknown>) =>
      apiFetch(`/students/${id}`, { method: "PATCH", body }),
    purge: (id: string, password: string) =>
      apiFetch(`/students/${id}/purge`, {
        method: "POST",
        body: { password },
      }),
  },
  staff: {
    list: (staffType?: string) => {
      const qs = staffType ? `?staffType=${staffType}` : "";
      return apiFetch<{ staff: Array<Record<string, unknown>> }>(`/staff${qs}`);
    },
    get: (id: string) =>
      apiFetch<{ staff: Record<string, unknown> }>(`/staff/${id}`),
    create: (body: Record<string, unknown>) =>
      apiFetch("/staff", { method: "POST", body }),
    update: (id: string, body: Record<string, unknown>) =>
      apiFetch(`/staff/${id}`, { method: "PATCH", body }),
    remove: (id: string) => apiFetch(`/staff/${id}`, { method: "DELETE" }),
    purge: (id: string, password: string) =>
      apiFetch(`/staff/${id}/purge`, {
        method: "POST",
        body: { password },
      }),
  },
  billing: {
    summary: () => apiFetch<Record<string, unknown>>("/billing/summary"),
  },
  fees: {
    register: (academicYearId?: string) => {
      const qs = academicYearId
        ? `?academicYearId=${encodeURIComponent(academicYearId)}`
        : "";
      return apiFetch<{
        academicYear: Record<string, unknown>;
        months: Array<{
          year: number;
          month: number;
          key: string;
          label: string;
        }>;
        students: Array<Record<string, unknown>>;
      }>(`/fees/register${qs}`);
    },
    upsertPayment: (body: Record<string, unknown>) =>
      apiFetch("/fees/payments", { method: "PUT", body }),
  },
};

export const attendanceApi = {
  classAttendance: (classId: string, date: string) =>
    apiFetch<{
      classId: string;
      date: string;
      records: Array<Record<string, unknown>>;
    }>(
      `/attendance/students?classId=${classId}&date=${encodeURIComponent(date)}`,
    ),
  saveStudentAttendance: (body: {
    classId: string;
    date: string;
    records: Array<{ studentProfileId: string; status: "PRESENT" | "ABSENT" }>;
  }) => apiFetch("/attendance/students", { method: "POST", body }),
  classMonth: (
    classId: string | null | undefined,
    year: number,
    month: number,
  ) => {
    const params = new URLSearchParams({
      year: String(year),
      month: String(month),
    });
    if (classId) params.set("classId", classId);
    return apiFetch<{
      year: number;
      month: number;
      daysInMonth: number;
      days: number[];
      holidays: string[];
      classId: string | null;
      students: Array<Record<string, unknown>>;
    }>(`/attendance/students/month?${params.toString()}`);
  },
  saveStudentMonth: (body: Record<string, unknown>) =>
    apiFetch("/attendance/students/month", { method: "POST", body }),
  staffMonth: (year: number, month: number) =>
    apiFetch<{
      year: number;
      month: number;
      daysInMonth: number;
      days: number[];
      holidays: string[];
      staff: Array<Record<string, unknown>>;
    }>(`/attendance/staff/month?year=${year}&month=${month}`),
  saveStaffDay: (body: {
    staffProfileId: string;
    date: string;
    status: "PRESENT" | "ABSENT" | null;
    punchInAt?: string | null;
    punchOutAt?: string | null;
  }) =>
    apiFetch<{
      attendance?: Record<string, unknown>;
      deleted?: boolean;
      staffProfileId?: string;
      date?: string;
    }>("/attendance/staff/day", { method: "POST", body }),
};
