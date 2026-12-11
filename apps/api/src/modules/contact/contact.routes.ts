import { Router } from "express";
import { contactInquirySchema } from "@avigenx/shared";
import { prisma } from "../../config/prisma";
import { validateBody } from "../../middleware/validate";
import { sendEmailNotification } from "../../services/notification.service";
import { sendSuccess } from "../../utils/response";

const router = Router();

router.post("/", validateBody(contactInquirySchema), async (req, res, next) => {
  try {
    const inquiry = await prisma.contactInquiry.create({
      data: {
        name: req.body.name,
        email: req.body.email,
        subject: req.body.subject,
        message: req.body.message,
      },
    });

    await sendEmailNotification({
      to: req.body.email,
      recipientName: req.body.name,
      subject: "We received your inquiry | AVGOVA SOLUTIONS PRIVATE LIMITED",
      heading: "Thank you for contacting AVGOVA SOLUTIONS PRIVATE LIMITED",
      body: `We received your message regarding "${req.body.subject}". Our team will respond within 1 business day.`,
    });

    return sendSuccess(res, inquiry, "Your inquiry has been submitted to AVGOVA SOLUTIONS PRIVATE LIMITED", 201);
  } catch (err) {
    next(err);
  }
});

export default router;
