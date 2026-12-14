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
    get: (id: string) =>
      apiFetch<{ class: Record<string, unknown> }>(`/classes/${id}`),
    getTimetable: (id: string) =>
      apiFetch<{
        periodCount: number;
        recessAfter: number[];
        saturdayIsWorkingDay: boolean;
        slots: Array<Record<string, unknown>>;
      }>(`/classes/${id}/timetable`),
    setTimetable: (
      id: string,
      body: {
        slots: Array<{
          dayOfWeek: number;
          periodIndex: number;
          subjectId: string;
        }>;
      },
    ) =>
      apiFetch<{
        periodCount: number;
        recessAfter: number[];
        saturdayIsWorkingDay: boolean;
        slots: Array<Record<string, unknown>>;
      }>(`/classes/${id}/timetable`, { method: "PUT", body }),
    create: (body: Record<string, unknown>) =>
      apiFetch("/classes", { method: "POST", body }),
    update: (id: string, body: Record<string, unknown>) =>
      apiFetch<{ class: Record<string, unknown> }>(`/classes/${id}`, {
        method: "PATCH",
        body,
      }),
    setSubjects: (
      id: string,
      body: {
        subjects: Array<{
          subjectId: string;
          staffProfileId?: string | null;
        }>;
      },
    ) => apiFetch(`/classes/${id}/subjects`, { method: "PUT", body }),
    assignTeacher: (id: string, body: Record<string, unknown>) =>
      apiFetch(`/classes/${id}/teachers`, { method: "POST", body }),
  },
  subjects: {
    list: () =>
      apiFetch<{ subjects: Array<Record<string, unknown>> }>("/subjects"),
    create: (body: { name: string }) =>
      apiFetch<{ subject: Record<string, unknown> }>("/subjects", {
        method: "POST",
        body,
      }),
    update: (id: string, body: { name: string }) =>
      apiFetch<{ subject: Record<string, unknown> }>(`/subjects/${id}`, {
        method: "PATCH",
        body,
      }),
    remove: (id: string) =>
      apiFetch<{ ok: boolean }>(`/subjects/${id}`, { method: "DELETE" }),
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
    bulkCreate: (
      students: Array<Record<string, unknown>>,
      opts?: { rowOffset?: number },
    ) =>
      apiFetch<{
        created: number;
        failed: Array<{ row: number; email?: string; error: string }>;
      }>("/students/bulk", {
        method: "POST",
        body: {
          students,
          ...(opts?.rowOffset !== undefined
            ? { rowOffset: opts.rowOffset }
            : {}),
        },
      }),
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
  eventFees: {
    list: (opts?: { academicYearId?: string; includeInactive?: boolean }) => {
      const params = new URLSearchParams();
      if (opts?.academicYearId) {
        params.set("academicYearId", opts.academicYearId);
      }
      if (opts?.includeInactive) params.set("includeInactive", "1");
      const qs = params.toString();
      return apiFetch<{
        academicYear: Record<string, unknown>;
        eventFees: Array<Record<string, unknown>>;
      }>(`/event-fees${qs ? `?${qs}` : ""}`);
    },
    create: (body: Record<string, unknown>) =>
      apiFetch<{ eventFee: Record<string, unknown> }>("/event-fees", {
        method: "POST",
        body,
      }),
    get: (id: string) =>
      apiFetch<{ eventFee: Record<string, unknown> }>(`/event-fees/${id}`),
    update: (id: string, body: Record<string, unknown>) =>
      apiFetch<{ eventFee: Record<string, unknown> }>(`/event-fees/${id}`, {
        method: "PATCH",
        body,
      }),
    deactivate: (id: string) =>
      apiFetch<{ eventFee: Record<string, unknown> }>(`/event-fees/${id}`, {
        method: "DELETE",
      }),
    register: (id: string) =>
      apiFetch<{
        event: Record<string, unknown>;
        students: Array<Record<string, unknown>>;
      }>(`/event-fees/${id}/register`),
    upsertPayment: (id: string, body: Record<string, unknown>) =>
      apiFetch<{ payment: Record<string, unknown> }>(
        `/event-fees/${id}/payments`,
        { method: "PUT", body },
      ),
  },
  holidays: {
    list: (year: number, month: number) =>
      apiFetch<{
        year: number;
        month: number;
        holidays: Array<{
          id: string;
          date: string;
          name: string | null;
          notes: string | null;
          createdBy: { id: string; name: string; email: string } | null;
          createdAt: string;
          updatedAt: string;
        }>;
      }>(`/holidays?year=${year}&month=${month}`),
    create: (body: {
      date: string;
      name?: string | null;
      notes?: string | null;
    }) =>
      apiFetch<{ holiday: Record<string, unknown> }>("/holidays", {
        method: "POST",
        body,
      }),
    remove: (id: string) => apiFetch(`/holidays/${id}`, { method: "DELETE" }),
  },
};

export const examsApi = {
  list: (academicYearId?: string) => {
    const qs = academicYearId ? `?academicYearId=${academicYearId}` : "";
    return apiFetch<{ examinations: Array<Record<string, unknown>> }>(
      `/exams${qs}`,
    );
  },
  create: (body: Record<string, unknown>) =>
    apiFetch<{ examination: Record<string, unknown> }>("/exams", {
      method: "POST",
      body,
    }),
  get: (id: string) =>
    apiFetch<{ examination: Record<string, unknown> }>(`/exams/${id}`),
  update: (id: string, body: Record<string, unknown>) =>
    apiFetch<{ examination: Record<string, unknown> }>(`/exams/${id}`, {
      method: "PATCH",
      body,
    }),
  remove: (id: string) =>
    apiFetch<{ ok: boolean }>(`/exams/${id}`, { method: "DELETE" }),
  markSheets: (id: string, classId?: string, subjectId?: string) => {
    const params = new URLSearchParams();
    if (classId) params.set("classId", classId);
    if (subjectId) params.set("subjectId", subjectId);
    const qs = params.toString();
    return apiFetch<{ markSheets: Array<Record<string, unknown>> }>(
      `/exams/${id}/marksheets${qs ? `?${qs}` : ""}`,
    );
  },
  saveMarks: (
    id: string,
    body: { records: Array<{ id: string; marksObtained: number | null }> },
  ) =>
    apiFetch<{ ok: boolean; updated: number }>(`/exams/${id}/marksheets`, {
      method: "PUT",
      body,
    }),
  publish: (
    id: string,
    body: {
      publish?: boolean;
      ids?: string[];
      classId?: string;
      subjectId?: string;
    },
  ) =>
    apiFetch<{ ok: boolean; updated: number; published: boolean }>(
      `/exams/${id}/marksheets/publish`,
      { method: "POST", body },
    ),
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
  staffQr: () =>
    apiFetch<{ qr: { token: string; link: string; rotatedAt: string } }>(
      "/attendance/staff/qr",
    ),
  rotateStaffQr: () =>
    apiFetch<{ qr: { token: string; link: string; rotatedAt: string } }>(
      "/attendance/staff/qr/rotate",
      { method: "POST" },
    ),
  idCardPunch: (token: string) =>
    apiFetch<{
      action: "PUNCH_IN" | "PUNCH_OUT";
      attendance: Record<string, unknown>;
      staff: Record<string, unknown>;
    }>("/attendance/staff/id-card-punch", {
      method: "POST",
      body: { token },
    }),
};
