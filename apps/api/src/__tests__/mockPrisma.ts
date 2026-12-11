import crypto from "node:crypto";

function cid(prefix = "id") {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}

export function createInMemoryPrisma() {
  const db: Record<string, any[]> = {
    user: [],
    refreshToken: [],
    mentorProfile: [],
    studentProfile: [],
    courseCategory: [],
    course: [],
    courseModule: [],
    lesson: [],
    lessonResource: [],
    enrollment: [],
    lessonProgress: [],
    payment: [],
    liveClass: [],
    assignment: [],
    submission: [],
    quiz: [],
    question: [],
    quizAttempt: [],
    certificate: [],
    conversation: [],
    message: [],
    notification: [],
    auditLog: [],
    platformSetting: [
      {
        id: "default",
        platformName: "AVGOVA LMS",
        institutionName: "AVGOVA SOLUTIONS PRIVATE LIMITED",
        supportEmail: "support@avgovasolutions.com",
        allowMentorSignup: true,
        requireCourseApproval: true,
        platformFeePercent: 10,
        certificatePassMinPct: 60,
        maintenanceMode: false,
        autoApproveFormRegistrations: false,
        autoEnrollFreeCourses: true,
        requirePaymentForPaidCourses: true,
        defaultTaxPercent: 0,
        defaultInvoiceDueDays: 7,
        googleSheetId: null,
        googleDriveFolderId: null,
        updatedAt: new Date(),
      },
    ],
    contactInquiry: [],
    review: [],
    domainCourseMapping: [],
    studentRegistration: [],
    invoice: [],
    accountActivationToken: [],
    otpVerification: [],
    automationDeliveryLog: [],
  };

  function matchWhere(row: any, where: any): boolean {
    if (!where) return true;
    for (const [key, val] of Object.entries(where)) {
      if (val === undefined) continue;
      if (key === "OR" && Array.isArray(val)) {
        if (!val.some((sub) => matchWhere(row, sub))) return false;
        continue;
      }
      if (key === "mentorProfile" && val && typeof val === "object") {
        const mp = db.mentorProfile.find((m) => m.userId === row.id);
        if (!mp || !matchWhere(mp, val)) return false;
        continue;
      }
      if (key === "course" && val && typeof val === "object") {
        const c = db.course.find((x) => x.id === row.courseId);
        if (!c || !matchWhere(c, val)) return false;
        continue;
      }
      if (key === "module" && val && typeof val === "object") {
        const mod = db.courseModule.find((m) => m.id === row.moduleId);
        if (!mod || !matchWhere(mod, val)) return false;
        continue;
      }
      if (key === "lesson" && val && typeof val === "object") {
        const les = db.lesson.find((l) => l.id === row.lessonId);
        if (!les || !matchWhere(les, val)) return false;
        continue;
      }
      if (key === "quiz" && val && typeof val === "object") {
        const q = db.quiz.find((x) => x.id === row.quizId);
        if (!q || !matchWhere(q, val)) return false;
        continue;
      }
      if (key === "assignment" && val && typeof val === "object") {
        const a = db.assignment.find((x) => x.id === row.assignmentId);
        if (!a || !matchWhere(a, val)) return false;
        continue;
      }
      if (val && typeof val === "object" && !Array.isArray(val) && !(val instanceof Date)) {
        const vObj = val as any;
        if ("in" in vObj && !vObj.in.includes(row[key])) return false;
        if ("not" in vObj) {
          if (vObj.not === null && (row[key] === null || row[key] === undefined)) return false;
          if (vObj.not !== null && row[key] === vObj.not) return false;
        }
        if ("gte" in vObj && new Date(row[key]) < new Date(vObj.gte)) return false;
        if ("lte" in vObj && new Date(row[key]) > new Date(vObj.lte)) return false;
        if (
          "contains" in vObj &&
          !String(row[key] || "")
            .toLowerCase()
            .includes(String(vObj.contains).toLowerCase())
        ) {
          return false;
        }
        continue;
      }
      if (val === null) {
        if (row[key] !== null && row[key] !== undefined) return false;
        continue;
      }
      if (row[key] !== val) return false;
    }
    return true;
  }

  function resolveUnique(table: string, where: any) {
    if (!where) return undefined;
    if (where.studentId_courseId) {
      return db[table].find(
        (r) =>
          r.studentId === where.studentId_courseId.studentId &&
          r.courseId === where.studentId_courseId.courseId,
      );
    }
    if (where.studentId_lessonId) {
      return db[table].find(
        (r) =>
          r.studentId === where.studentId_lessonId.studentId &&
          r.lessonId === where.studentId_lessonId.lessonId,
      );
    }
    if (where.studentId_mentorId) {
      return db[table].find(
        (r) =>
          r.studentId === where.studentId_mentorId.studentId &&
          r.mentorId === where.studentId_mentorId.mentorId,
      );
    }
    if (where.assignmentId_studentId) {
      return db[table].find(
        (r) =>
          r.assignmentId === where.assignmentId_studentId.assignmentId &&
          r.studentId === where.assignmentId_studentId.studentId,
      );
    }
    return db[table].find((r) => matchWhere(r, where));
  }

  function hydrate(table: string, row: any, include?: any): any {
    if (!row) return null;
    const copy = { ...row };
    if (!include) return copy;

    if (table === "user") {
      if (include.mentorProfile) {
        copy.mentorProfile = db.mentorProfile.find((m) => m.userId === row.id) || null;
      }
      if (include.studentProfile) {
        copy.studentProfile = db.studentProfile.find((s) => s.userId === row.id) || null;
      }
      if (include._count) {
        copy._count = {
          coursesCreated: db.course.filter((c) => c.mentorId === row.id).length,
          enrollments: db.enrollment.filter((e) => e.studentId === row.id).length,
          certificates: db.certificate.filter((c) => c.studentId === row.id).length,
        };
      }
    }
    if (table === "refreshToken" && include.user) {
      copy.user = hydrate("user", db.user.find((u) => u.id === row.userId), include.user);
    }
    if (table === "course") {
      if (include.mentor) {
        copy.mentor = hydrate("user", db.user.find((u) => u.id === row.mentorId), include.mentor);
      }
      if (include.category) {
        copy.category = db.courseCategory.find((c) => c.id === row.categoryId) || null;
      }
      if (include.modules) {
        copy.modules = db.courseModule
          .filter((m) => m.courseId === row.id)
          .sort((a, b) => a.orderIndex - b.orderIndex)
          .map((m) => hydrate("courseModule", m, include.modules.include));
      }
      if (include.quizzes) {
        copy.quizzes = db.quiz.filter((q) => q.courseId === row.id && (!include.quizzes.where || matchWhere(q, include.quizzes.where)));
      }
      if (include._count) {
        copy._count = {
          enrollments: db.enrollment.filter((e) => e.courseId === row.id).length,
          modules: db.courseModule.filter((m) => m.courseId === row.id).length,
          liveClasses: db.liveClass.filter((l) => l.courseId === row.id).length,
          assignments: db.assignment.filter((a) => a.courseId === row.id).length,
          quizzes: db.quiz.filter((q) => q.courseId === row.id).length,
        };
      }
    }
    if (table === "courseModule") {
      if (include.course) {
        copy.course = db.course.find((c) => c.id === row.courseId) || null;
      }
      if (include.lessons) {
        copy.lessons = db.lesson
          .filter((l) => l.moduleId === row.id)
          .sort((a, b) => a.orderIndex - b.orderIndex)
          .map((l) => hydrate("lesson", l, include.lessons.include));
      }
    }
    if (table === "lesson") {
      if (include.resources) {
        copy.resources = db.lessonResource.filter((r) => r.lessonId === row.id);
      }
      if (include.module) {
        copy.module = hydrate("courseModule", db.courseModule.find((m) => m.id === row.moduleId), include.module.include);
      }
    }
    if (table === "lessonResource" && include.lesson) {
      copy.lesson = hydrate("lesson", db.lesson.find((l) => l.id === row.lessonId), include.lesson.include);
    }
    if (table === "payment" && include.course) {
      copy.course = db.course.find((c) => c.id === row.courseId) || null;
    }
    if (table === "enrollment") {
      if (include.course) {
        copy.course = hydrate("course", db.course.find((c) => c.id === row.courseId), include.course.include);
      }
      if (include.student) {
        copy.student = hydrate("user", db.user.find((u) => u.id === row.studentId), include.student.select);
      }
    }
    if (table === "assignment") {
      if (include.course) copy.course = db.course.find((c) => c.id === row.courseId) || null;
      if (include.submissions) {
        copy.submissions = db.submission.filter((s) => s.assignmentId === row.id && matchWhere(s, include.submissions.where));
      }
      if (include._count) {
        copy._count = { submissions: db.submission.filter((s) => s.assignmentId === row.id).length };
      }
    }
    if (table === "submission" && include.assignment) {
      copy.assignment = hydrate("assignment", db.assignment.find((a) => a.id === row.assignmentId), include.assignment.include);
    }
    if (table === "quiz") {
      if (include.questions) {
        copy.questions = db.question.filter((q) => q.quizId === row.id).sort((a, b) => a.orderIndex - b.orderIndex);
      }
      if (include.course) copy.course = db.course.find((c) => c.id === row.courseId) || null;
      if (include._count) {
        copy._count = {
          questions: db.question.filter((q) => q.quizId === row.id).length,
          attempts: db.quizAttempt.filter((a) => a.quizId === row.id).length,
        };
      }
    }
    if (table === "quizAttempt" && include.student) {
      copy.student = db.user.find((u) => u.id === row.studentId) || null;
    }
    if (table === "conversation") {
      if (include.student) copy.student = db.user.find((u) => u.id === row.studentId) || null;
      if (include.mentor) copy.mentor = db.user.find((u) => u.id === row.mentorId) || null;
      if (include.course) copy.course = db.course.find((c) => c.id === row.courseId) || null;
      if (include.messages) copy.messages = db.message.filter((m) => m.conversationId === row.id);
      if (include._count) copy._count = { messages: db.message.filter((m) => m.conversationId === row.id && !m.isRead).length };
    }
    if (table === "message" && include.sender) {
      copy.sender = db.user.find((u) => u.id === row.senderId) || null;
    }
    if (table === "liveClass" && include.course) {
      copy.course = db.course.find((c) => c.id === row.courseId) || null;
    }
    if (table === "domainCourseMapping" && include.course) {
      copy.course = hydrate("course", db.course.find((c) => c.id === row.courseId), include.course.include);
    }
    if (table === "studentRegistration") {
      if (include.course) {
        copy.course = db.course.find((c) => c.id === row.courseId) || null;
      }
      if (include.invoice) {
        copy.invoice = db.invoice.find((inv) => inv.registrationId === row.id) || null;
      }
      if (include.user) {
        copy.user = hydrate("user", db.user.find((u) => u.id === row.userId), include.user);
      }
      if (include.deliveryLogs) {
        copy.deliveryLogs = db.automationDeliveryLog
          .filter((l) => l.registrationId === row.id)
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      }
    }
    if (table === "invoice") {
      if (include.registration) {
        copy.registration = db.studentRegistration.find((r) => r.id === row.registrationId) || null;
      }
      if (include.student) {
        copy.student = db.user.find((u) => u.id === row.studentId) || null;
      }
      if (include.course) {
        copy.course = db.course.find((c) => c.id === row.courseId) || null;
      }
    }
    if (table === "accountActivationToken") {
      if (include.user) {
        copy.user = hydrate("user", db.user.find((u) => u.id === row.userId), include.user.include);
      }
      if (include.registration) {
        copy.registration = db.studentRegistration.find((r) => r.id === row.registrationId) || null;
      }
    }
    return copy;
  }

  function makeModel(table: string) {
    return {
      findUnique: async ({ where, include, select }: any) => {
        const row = resolveUnique(table, where);
        return hydrate(table, row, include || (select ? select : undefined));
      },
      findFirst: async ({ where, include, select, orderBy }: any = {}) => {
        let rows = db[table].filter((r) => matchWhere(r, where));
        if (orderBy && typeof orderBy === "object") {
          const [field, dir] = Object.entries(orderBy)[0] || [];
          if (field) {
            if (dir === "desc") rows = rows.slice().reverse();
            rows = rows.sort((a, b) => {
              const av = a[field] instanceof Date ? a[field].getTime() : a[field];
              const bv = b[field] instanceof Date ? b[field].getTime() : b[field];
              if (av === bv) return 0;
              return dir === "desc" ? (bv > av ? 1 : -1) : av > bv ? 1 : -1;
            });
          }
        }
        return hydrate(table, rows[0], include || select);
      },
      findMany: async ({ where, include, select, take, skip }: any = {}) => {
        let rows = db[table].filter((r) => matchWhere(r, where));
        if (skip) rows = rows.slice(skip);
        if (take) rows = rows.slice(0, take);
        return rows.map((r) => hydrate(table, r, include || select));
      },
      count: async ({ where }: any = {}) => db[table].filter((r) => matchWhere(r, where)).length,
      aggregate: async ({ where, _max, _sum }: any = {}) => {
        const rows = db[table].filter((r) => matchWhere(r, where));
        const res: any = {};
        if (_max?.orderIndex !== undefined) {
          res._max = {
            orderIndex: rows.length ? Math.max(...rows.map((r) => r.orderIndex ?? 0)) : null,
          };
        }
        if (_sum?.amount !== undefined) {
          res._sum = {
            amount: rows.reduce((s, r) => s + Number(r.amount || 0), 0),
          };
        }
        return res;
      },
      create: async ({ data, include, select }: any) => {
        const now = new Date();
        const { mentorProfile, studentProfile, questions, lessons, invoice, ...rest } = data;
        const row: any = {
          id: rest.id || cid(table.slice(0, 3)),
          createdAt: now,
          updatedAt: now,
          ...rest,
        };
        if (table === "course") {
          row.learningObjectives = row.learningObjectives || [];
          row.prerequisites = row.prerequisites || [];
          row.durationMinutes = row.durationMinutes ?? 0;
        }
        if (table === "enrollment") {
          row.progressPercent = row.progressPercent ?? 0;
          row.enrolledAt = now;
        }
        if (table === "certificate") row.issuedAt = now;
        if (table === "quizAttempt") row.submittedAt = now;
        if (table === "submission") row.submittedAt = now;
        if (table === "invoice") row.issuedAt = row.issuedAt || now;
        if (table === "otpVerification") {
          row.attempts = row.attempts ?? 0;
          row.verifiedAt = row.verifiedAt ?? null;
        }
        if (table === "accountActivationToken") {
          row.usedAt = row.usedAt ?? null;
        }
        if (table === "studentRegistration") {
          row.registrationStatus = row.registrationStatus || "PENDING";
          row.lmsAccountStatus = row.lmsAccountStatus || "PENDING_CREATION";
          row.enrollmentStatus = row.enrollmentStatus || "PENDING";
          row.offerLetterStatus = row.offerLetterStatus || "PENDING";
          row.invoiceStatus = row.invoiceStatus || "PENDING";
          row.invoiceDocStatus = row.invoiceDocStatus || "PENDING";
          row.emailDeliveryStatus = row.emailDeliveryStatus || "PENDING";
          row.smsDeliveryStatus = row.smsDeliveryStatus || "PENDING";
          row.sheetSyncStatus = row.sheetSyncStatus || "PENDING";
        }
        db[table].push(row);

        if (table === "user" && mentorProfile?.create) {
          db.mentorProfile.push({
            id: cid("mp"),
            userId: row.id,
            expertise: [],
            experienceYears: 0,
            approvalStatus: "PENDING",
            ...mentorProfile.create,
          });
        }
        if (table === "user" && studentProfile?.create) {
          db.studentProfile.push({ id: cid("sp"), userId: row.id, skills: [], ...studentProfile.create });
        }
        if (table === "studentRegistration" && invoice?.create) {
          db.invoice.push({
            id: cid("inv"),
            registrationId: row.id,
            issuedAt: now,
            createdAt: now,
            updatedAt: now,
            ...invoice.create,
          });
        }
        if (table === "quiz" && questions?.create) {
          for (const q of questions.create) {
            db.question.push({ id: cid("q"), quizId: row.id, ...q });
          }
        }
        if (table === "courseModule" && lessons?.create) {
          for (const l of lessons.create) {
            db.lesson.push({ id: cid("les"), moduleId: row.id, ...l });
          }
        }
        return hydrate(table, row, include || select);
      },
      update: async ({ where, data, include, select }: any) => {
        const row = resolveUnique(table, where);
        if (!row) throw new Error(`Record not found in ${table}`);
        const { mentorProfile, studentProfile, ...rest } = data;
        Object.assign(row, rest, { updatedAt: new Date() });

        if (table === "user" && mentorProfile?.upsert) {
          const mp = db.mentorProfile.find((m) => m.userId === row.id);
          if (mp) Object.assign(mp, mentorProfile.upsert.update);
          else db.mentorProfile.push({ id: cid("mp"), userId: row.id, ...mentorProfile.upsert.create });
        }
        if (table === "user" && mentorProfile?.update) {
          const mp = db.mentorProfile.find((m) => m.userId === row.id);
          if (mp) Object.assign(mp, mentorProfile.update);
        }
        return hydrate(table, row, include || select);
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const r of db[table]) {
          if (matchWhere(r, where)) {
            Object.assign(r, data, { updatedAt: new Date() });
            count++;
          }
        }
        return { count };
      },
      upsert: async ({ where, create, update, include }: any) => {
        const existing = resolveUnique(table, where);
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return hydrate(table, existing, include);
        }
        return makeModel(table).create({ data: create, include });
      },
      delete: async ({ where }: any) => {
        const idx = db[table].findIndex((r) => matchWhere(r, where));
        if (idx === -1) throw new Error(`Not found in ${table}`);
        const [removed] = db[table].splice(idx, 1);
        return removed;
      },
    };
  }

  const client: any = {
    __db: db,
    $transaction: async (fn: (tx: any) => Promise<any>) => fn(client),
  };
  for (const key of Object.keys(db)) {
    client[key] = makeModel(key);
  }
  return client;
}
