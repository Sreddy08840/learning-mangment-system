import { PrismaClient, Role, AccountStatus, MentorApprovalStatus, CourseType, CourseStatus, SkillLevel, ResourceType, LiveClassProvider, EnrollmentStatus, PaymentStatus } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding AVGOVA LMS database...");

  const defaultPassword = await bcrypt.hash("AVGOVA@123", 12);

  // 1. Platform settings
  await prisma.platformSetting.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      platformName: "AVGOVA LMS",
      institutionName: "AVGOVA SOLUTIONS PRIVATE LIMITED",
      supportEmail: "support@avgovasolutions.com",
      allowMentorSignup: true,
      requireCourseApproval: true,
      platformFeePercent: 10.0,
      certificatePassMinPct: 60,
      maintenanceMode: false,
    },
  });

  // 2. Users (Admin, Approved Mentors, Pending Mentor, Students)
  const admin = await prisma.user.upsert({
    where: { email: "admin@avgovasolutions.com" },
    update: {},
    create: {
      email: "admin@avgovasolutions.com",
      passwordHash: defaultPassword,
      fullName: "Aarav Mehta",
      role: Role.ADMIN,
      status: AccountStatus.ACTIVE,
      phone: "+91-98000-10001",
    },
  });

  const mentor1 = await prisma.user.upsert({
    where: { email: "priya.nair@avgovasolutions.com" },
    update: {},
    create: {
      email: "priya.nair@avgovasolutions.com",
      passwordHash: defaultPassword,
      fullName: "Dr. Priya Nair",
      role: Role.MENTOR,
      status: AccountStatus.ACTIVE,
      phone: "+91-98000-20001",
      mentorProfile: {
        create: {
          headline: "Principal Full-Stack Architect & Cloud Instructor",
          bio: "12+ years building distributed TypeScript, Next.js, and PostgreSQL platforms at enterprise scale.",
          expertise: ["TypeScript", "Next.js", "PostgreSQL", "System Design", "Node.js"],
          experienceYears: 12,
          linkedinUrl: "https://linkedin.com/in/priya-nair-avgova",
          githubUrl: "https://github.com/priyanair-avgova",
          approvalStatus: MentorApprovalStatus.APPROVED,
          approvedAt: new Date(),
          approvedById: admin.id,
        },
      },
    },
  });

  const mentor2 = await prisma.user.upsert({
    where: { email: "rohan.kapoor@avgovasolutions.com" },
    update: {},
    create: {
      email: "rohan.kapoor@avgovasolutions.com",
      passwordHash: defaultPassword,
      fullName: "Rohan Kapoor",
      role: Role.MENTOR,
      status: AccountStatus.ACTIVE,
      phone: "+91-98000-20002",
      mentorProfile: {
        create: {
          headline: "Applied AI & Data Engineering Lead",
          bio: "Specializes in production Python pipelines, LLM engineering, and cloud MLOps architecture.",
          expertise: ["Python", "AI Engineering", "Data Pipelines", "Docker", "Kubernetes"],
          experienceYears: 9,
          linkedinUrl: "https://linkedin.com/in/rohan-kapoor-avgova",
          approvalStatus: MentorApprovalStatus.APPROVED,
          approvedAt: new Date(),
          approvedById: admin.id,
        },
      },
    },
  });

  await prisma.user.upsert({
    where: { email: "neha.sharma@avgovasolutions.com" },
    update: {},
    create: {
      email: "neha.sharma@avgovasolutions.com",
      passwordHash: defaultPassword,
      fullName: "Neha Sharma",
      role: Role.MENTOR,
      status: AccountStatus.PENDING,
      phone: "+91-98000-20003",
      mentorProfile: {
        create: {
          headline: "UI/UX Design Systems Specialist",
          bio: "Design systems architect focused on accessibility, Figma tokens, and Tailwind CSS.",
          expertise: ["UI/UX", "Design Systems", "Figma", "Tailwind CSS"],
          experienceYears: 6,
          approvalStatus: MentorApprovalStatus.PENDING,
        },
      },
    },
  });

  const student1 = await prisma.user.upsert({
    where: { email: "ananya.verma@student.avgovasolutions.com" },
    update: {},
    create: {
      email: "ananya.verma@student.avgovasolutions.com",
      passwordHash: defaultPassword,
      fullName: "Ananya Verma",
      role: Role.STUDENT,
      status: AccountStatus.ACTIVE,
      phone: "+91-98000-30001",
      studentProfile: {
        create: {
          bio: "Final-year B.Tech student aspiring to become a full-stack cloud engineer.",
          education: "B.Tech Computer Science",
          skills: ["JavaScript", "React", "SQL"],
          city: "Bengaluru",
          country: "India",
        },
      },
    },
  });

  const student2 = await prisma.user.upsert({
    where: { email: "kabir.singh@student.avgovasolutions.com" },
    update: {},
    create: {
      email: "kabir.singh@student.avgovasolutions.com",
      passwordHash: defaultPassword,
      fullName: "Kabir Singh",
      role: Role.STUDENT,
      status: AccountStatus.ACTIVE,
      studentProfile: {
        create: {
          bio: "Software developer transitioning into AI and scalable backend systems.",
          education: "MCA",
          skills: ["Python", "Node.js"],
          city: "Pune",
          country: "India",
        },
      },
    },
  });

  // 3. Categories
  const categoriesData = [
    {
      name: "Full-Stack Engineering",
      slug: "full-stack-engineering",
      description: "Master modern frontend frameworks, REST APIs, and relational databases.",
      iconName: "Code2",
    },
    {
      name: "Cloud & DevOps",
      slug: "cloud-devops",
      description: "Deploy resilient production systems with AWS, Docker, and CI/CD.",
      iconName: "Cloud",
    },
    {
      name: "AI & Data Science",
      slug: "ai-data-science",
      description: "Build applied machine learning, data engineering, and LLM applications.",
      iconName: "BrainCircuit",
    },
    {
      name: "UI/UX & Product Design",
      slug: "ui-ux-design",
      description: "Craft accessible interfaces, design systems, and user-centered products.",
      iconName: "Palette",
    },
  ];

  const categories: Record<string, string> = {};
  for (const cat of categoriesData) {
    const created = await prisma.courseCategory.upsert({
      where: { slug: cat.slug },
      update: {},
      create: cat,
    });
    categories[cat.slug] = created.id;
  }

  // 4. Courses (Free + Paid)
  const course1 = await prisma.course.upsert({
    where: { slug: "production-nextjs-express-postgresql-bootcamp" },
    update: {},
    create: {
      mentorId: mentor1.id,
      categoryId: categories["full-stack-engineering"],
      title: "Production Next.js, Express & PostgreSQL Bootcamp",
      slug: "production-nextjs-express-postgresql-bootcamp",
      subtitle: "Architect, secure, and deploy enterprise-grade TypeScript web applications.",
      description:
        "Learn how senior engineers at AVGOVA SOLUTIONS PRIVATE LIMITED design scalable full-stack platforms using Next.js App Router, Express REST APIs, Prisma ORM, PostgreSQL, JWT rotation, and automated testing.",
      courseType: CourseType.PAID,
      price: 4999.0,
      currency: "INR",
      status: CourseStatus.PUBLISHED,
      skillLevel: SkillLevel.INTERMEDIATE,
      language: "English",
      durationMinutes: 720,
      learningObjectives: [
        "Design normalized PostgreSQL schemas with Prisma ORM",
        "Build secure JWT access and refresh token rotation flows",
        "Implement responsive Next.js App Router dashboards with Tailwind",
        "Integrate Razorpay payments with webhook idempotency",
      ],
      prerequisites: ["Basic JavaScript or TypeScript knowledge", "Familiarity with React fundamentals"],
      publishedAt: new Date(),
    },
  });

  const course2 = await prisma.course.upsert({
    where: { slug: "typescript-clean-architecture-foundations" },
    update: {},
    create: {
      mentorId: mentor1.id,
      categoryId: categories["full-stack-engineering"],
      title: "TypeScript & Clean Architecture Foundations",
      slug: "typescript-clean-architecture-foundations",
      subtitle: "Free foundational program to write maintainable, type-safe production code.",
      description:
        "Start your software engineering journey with AVGOVA SOLUTIONS PRIVATE LIMITED. Master TypeScript strict mode, Zod validation, modular architecture, and automated unit testing.",
      courseType: CourseType.FREE,
      price: 0,
      currency: "INR",
      status: CourseStatus.PUBLISHED,
      skillLevel: SkillLevel.BEGINNER,
      language: "English",
      durationMinutes: 240,
      learningObjectives: [
        "Write strict, bug-resistant TypeScript code",
        "Validate runtime payloads using Zod schemas",
        "Structure scalable monorepo projects",
      ],
      prerequisites: ["Basic programming literacy"],
      publishedAt: new Date(),
    },
  });

  const course3 = await prisma.course.upsert({
    where: { slug: "applied-ai-engineering-rag-systems" },
    update: {},
    create: {
      mentorId: mentor2.id,
      categoryId: categories["ai-data-science"],
      title: "Applied AI Engineering & Production RAG Systems",
      slug: "applied-ai-engineering-rag-systems",
      subtitle: "Build evaluation-driven LLM workflows, vector search, and AI microservices.",
      description:
        "Hands-on engineering program covering embeddings, hybrid retrieval, prompt evaluation, observability, and cost-efficient AI API deployment.",
      courseType: CourseType.PAID,
      price: 5999.0,
      currency: "INR",
      status: CourseStatus.PUBLISHED,
      skillLevel: SkillLevel.ADVANCED,
      language: "English",
      durationMinutes: 600,
      learningObjectives: [
        "Design retrieval-augmented generation pipelines",
        "Implement automated evaluation suites for AI outputs",
        "Deploy containerized AI services cleanly",
      ],
      prerequisites: ["Intermediate Python or TypeScript", "REST API experience"],
      publishedAt: new Date(),
    },
  });

  // 5. Modules & Lessons for Course 1 & Course 2
  const existingModules = await prisma.courseModule.count({ where: { courseId: course1.id } });
  if (existingModules === 0) {
    const mod1 = await prisma.courseModule.create({
      data: {
        courseId: course1.id,
        title: "Module 1: System Architecture & Database Design",
        description: "Monorepo layout, PostgreSQL normalization, and Prisma migrations.",
        orderIndex: 0,
        lessons: {
          create: [
            {
              title: "Architecture Blueprint & Monorepo Setup",
              description: "Structuring apps/web, apps/api, and shared contracts.",
              durationSeconds: 900,
              orderIndex: 0,
              isPreview: true,
              resources: {
                create: [
                  {
                    title: "AVGOVA Architecture Checklist (PDF)",
                    resourceType: ResourceType.PDF,
                    fileUrl: "https://docs.avgovasolutions.com/resources/architecture-checklist.pdf",
                  },
                ],
              },
            },
            {
              title: "Relational Modeling with Prisma & PostgreSQL",
              description: "Foreign keys, indexes, Decimal types, and cascade policies.",
              durationSeconds: 1200,
              orderIndex: 1,
              isPreview: false,
            },
          ],
        },
      },
      include: { lessons: true },
    });

    await prisma.courseModule.create({
      data: {
        courseId: course1.id,
        title: "Module 2: Authentication, Security & Payments",
        description: "JWT rotation, RBAC middleware, and Razorpay signature verification.",
        orderIndex: 1,
        lessons: {
          create: [
            {
              title: "JWT Access & Refresh Token Rotation",
              description: "Protecting endpoints and revoking compromised token families.",
              durationSeconds: 1100,
              orderIndex: 0,
              isPreview: false,
            },
          ],
        },
      },
    });

    // Live class, assignment, quiz for Course 1
    const nextWeek = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
    await prisma.liveClass.create({
      data: {
        courseId: course1.id,
        mentorId: mentor1.id,
        title: "Live Architecture Review & Q&A",
        description: "Interactive walkthrough of Prisma schema tuning and API security.",
        provider: LiveClassProvider.ZOOM,
        meetingUrl: "https://zoom.us/j/99900011122",
        meetingId: "999-0001-1122",
        scheduledAt: nextWeek,
        durationMinutes: 60,
      },
    });

    await prisma.assignment.create({
      data: {
        courseId: course1.id,
        mentorId: mentor1.id,
        title: "Design a Multi-Tenant LMS Database Schema",
        instructions:
          "Submit an ER summary and Prisma schema design supporting courses, modules, lessons, and payment idempotency.",
        maxMarks: 100,
        dueDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
      },
    });

    await prisma.quiz.create({
      data: {
        courseId: course1.id,
        mentorId: mentor1.id,
        title: "Module 1 Readiness Assessment",
        description: "Verify your understanding of PostgreSQL data modeling and RBAC.",
        durationMinutes: 15,
        passingPercentage: 60,
        isPublished: true,
        questions: {
          create: [
            {
              prompt: "Which Prisma type should be used for storing currency amounts?",
              options: [
                { id: "a", text: "Float" },
                { id: "b", text: "Decimal" },
                { id: "c", text: "String" },
                { id: "d", text: "Boolean" },
              ],
              correctOptionId: "b",
              explanation: "Decimal avoids IEEE-754 floating-point rounding inaccuracies.",
              points: 1,
              orderIndex: 0,
            },
            {
              prompt: "Where should Razorpay payment signatures be verified?",
              options: [
                { id: "a", text: "Only in React frontend state" },
                { id: "b", text: "In browser localStorage" },
                { id: "c", text: "On the backend using HMAC SHA-256 and webhook verification" },
                { id: "d", text: "In CSS stylesheets" },
              ],
              correctOptionId: "c",
              explanation: "Never trust frontend payment confirmation alone.",
              points: 1,
              orderIndex: 1,
            },
          ],
        },
      },
    });

    // Enrollment + Progress + Payment for Student 1 on Course 1
    const enrollment = await prisma.enrollment.upsert({
      where: {
        studentId_courseId: { studentId: student1.id, courseId: course1.id },
      },
      update: {},
      create: {
        studentId: student1.id,
        courseId: course1.id,
        status: EnrollmentStatus.ACTIVE,
        progressPercent: 33,
      },
    });

    await prisma.payment.upsert({
      where: { razorpayOrderId: "order_seed_avgova_001" },
      update: {},
      create: {
        studentId: student1.id,
        courseId: course1.id,
        enrollmentId: enrollment.id,
        amount: 4999.0,
        currency: "INR",
        status: PaymentStatus.PAID,
        razorpayOrderId: "order_seed_avgova_001",
        razorpayPaymentId: "pay_seed_avgova_001",
        paidAt: new Date(),
      },
    });

    if (mod1.lessons[0]) {
      await prisma.lessonProgress.upsert({
        where: {
          studentId_lessonId: { studentId: student1.id, lessonId: mod1.lessons[0].id },
        },
        update: {},
        create: {
          studentId: student1.id,
          lessonId: mod1.lessons[0].id,
          isCompleted: true,
          watchedSeconds: 900,
          completedAt: new Date(),
        },
      });
    }
  }

  // Course 2 modules + completed enrollment + certificate for Student 1
  const existingC2Modules = await prisma.courseModule.count({ where: { courseId: course2.id } });
  if (existingC2Modules === 0) {
    const c2Mod = await prisma.courseModule.create({
      data: {
        courseId: course2.id,
        title: "Module 1: Strict TypeScript Essentials",
        description: "Interfaces, discriminated unions, and runtime Zod validation.",
        orderIndex: 0,
        lessons: {
          create: [
            {
              title: "Introduction to Strict TypeScript",
              description: "Configuring tsconfig for maximum safety.",
              durationSeconds: 600,
              orderIndex: 0,
              isPreview: true,
            },
          ],
        },
      },
      include: { lessons: true },
    });

    await prisma.enrollment.upsert({
      where: { studentId_courseId: { studentId: student1.id, courseId: course2.id } },
      update: {},
      create: {
        studentId: student1.id,
        courseId: course2.id,
        status: EnrollmentStatus.COMPLETED,
        progressPercent: 100,
        completedAt: new Date(),
      },
    });

    if (c2Mod.lessons[0]) {
      await prisma.lessonProgress.upsert({
        where: { studentId_lessonId: { studentId: student1.id, lessonId: c2Mod.lessons[0].id } },
        update: {},
        create: {
          studentId: student1.id,
          lessonId: c2Mod.lessons[0].id,
          isCompleted: true,
          watchedSeconds: 600,
          completedAt: new Date(),
        },
      });
    }

    await prisma.certificate.upsert({
      where: { studentId_courseId: { studentId: student1.id, courseId: course2.id } },
      update: {},
      create: {
        certificateCode: "AVX-2026-TS0001",
        studentId: student1.id,
        courseId: course2.id,
        studentName: student1.fullName,
        courseTitle: course2.title,
        mentorName: mentor1.fullName,
      },
    });

    // Free enrollment for Student 2
    await prisma.enrollment.upsert({
      where: { studentId_courseId: { studentId: student2.id, courseId: course2.id } },
      update: {},
      create: {
        studentId: student2.id,
        courseId: course2.id,
        status: EnrollmentStatus.ACTIVE,
        progressPercent: 0,
      },
    });
  }

  // Course 3 module
  const existingC3Modules = await prisma.courseModule.count({ where: { courseId: course3.id } });
  if (existingC3Modules === 0) {
    await prisma.courseModule.create({
      data: {
        courseId: course3.id,
        title: "Module 1: Vector Embeddings & Retrieval",
        description: "Chunking strategies, pgvector indexing, and hybrid search.",
        orderIndex: 0,
        lessons: {
          create: [
            {
              title: "Designing Production RAG Pipelines",
              description: "End-to-end architecture for enterprise knowledge assistants.",
              durationSeconds: 1050,
              orderIndex: 0,
              isPreview: true,
            },
          ],
        },
      },
    });
  }

  // Conversation & welcome notification
  const convo = await prisma.conversation.upsert({
    where: { studentId_mentorId: { studentId: student1.id, mentorId: mentor1.id } },
    update: {},
    create: {
      studentId: student1.id,
      mentorId: mentor1.id,
      courseId: course1.id,
      lastMessageAt: new Date(),
    },
  });

  const msgCount = await prisma.message.count({ where: { conversationId: convo.id } });
  if (msgCount === 0) {
    await prisma.message.createMany({
      data: [
        {
          conversationId: convo.id,
          senderId: mentor1.id,
          content: "Welcome to AVGOVA LMS! Feel free to reach out anytime about Module 1.",
          isRead: true,
          readAt: new Date(),
        },
        {
          conversationId: convo.id,
          senderId: student1.id,
          content: "Thank you Dr. Nair! Excited to build the database schema assignment.",
          isRead: false,
        },
      ],
    });
  }

  const notifCount = await prisma.notification.count({ where: { userId: student1.id } });
  if (notifCount === 0) {
    await prisma.notification.create({
      data: {
        userId: student1.id,
        title: "Welcome to AVGOVA LMS",
        body: "Your learning workspace is ready. Explore courses, join live classes, and earn verified certificates.",
        linkUrl: "/student",
      },
    });
  }

  const reviewCount = await prisma.review.count();
  if (reviewCount === 0) {
    await prisma.review.createMany({
      data: [
        {
          userId: student1.id,
          courseId: course1.id,
          reviewerName: "Ananya Verma",
          reviewerRole: "Full-Stack Engineering Graduate",
          rating: 5,
          comment:
            "The structured Next.js and PostgreSQL modules plus direct mentor code reviews helped me transition into a production full-stack role.",
          status: "APPROVED",
          isFeatured: true,
        },
        {
          userId: student2.id,
          courseId: course3.id,
          reviewerName: "Kabir Singh",
          reviewerRole: "Backend & AI Learner",
          rating: 5,
          comment:
            "Live architecture sessions and graded assignments made complex distributed systems intuitive and practical.",
          status: "APPROVED",
          isFeatured: true,
        },
        {
          userId: mentor1.id,
          courseId: course2.id,
          reviewerName: "Dr. Priya Nair",
          reviewerRole: "Principal Mentor, AVGOVA SOLUTIONS PRIVATE LIMITED",
          rating: 5,
          comment:
            "AVGOVA LMS gives mentors and students one unified workspace for recorded lectures, PDF study materials, quizzes, and live coaching.",
          status: "APPROVED",
          isFeatured: true,
        },
      ],
    });
  }

  console.log("Seed completed successfully.");
  console.log("Demo credentials (password: AVGOVA@123):");
  console.log("  Admin:   admin@avgovasolutions.com");
  console.log("  Mentor:  priya.nair@avgovasolutions.com");
  console.log("  Student: ananya.verma@student.avgovasolutions.com");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
