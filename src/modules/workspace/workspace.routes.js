import { Router } from "express";
import { ROLES } from "../../config/constants.js";
import { authenticate, authorize } from "../../middlewares/auth.js";
import { ok } from "../../utils/apiResponse.js";
import { logger } from "../../utils/logger.js";
import * as tasks from "../tasks/task.service.js";
import * as submissions from "../submissions/submission.service.js";
import * as feedback from "../feedback/feedback.service.js";
import * as projects from "../projects/project.service.js";
import * as users from "../users/user.admin.service.js";
import * as admin from "../admin/admin.service.js";

const router = Router();
const PAGE = { page: 1, limit: 500 }; // same window the individual list endpoints used
const items = (result) => result.items;

/**
 * One request that returns everything the dashboard needs, scoped to the signed-in person's role.
 * It replaces six or seven separate calls (each with its own auth lookup) and runs the same
 * services in parallel, so permissions and shapes are identical to the individual endpoints.
 * A section that fails is left out and named in meta.failed; the rest still arrives.
 */
router.get(
  "/",
  authenticate,
  authorize(ROLES.ADMIN, ROLES.MENTOR, ROLES.INTERN),
  async (req, res) => {
    const { user } = req;
    const isStaff = user.role !== ROLES.INTERN;

    const jobs = {
      tasks: () => tasks.list(user, PAGE).then(items),
      submissions: () => submissions.list(user, PAGE).then(items),
      feedback: () => feedback.list(user, PAGE).then(items),
      projects: () => projects.list(user, PAGE).then(items),
      mentorOptions: () => users.mentorOptions(),
      ...(isStaff && {
        users: () => users.list(user, PAGE).then(items),
        overview: () => admin.overview(user),
      }),
    };

    const names = Object.keys(jobs);
    const settled = await Promise.allSettled(names.map((name) => jobs[name]()));
    const data = {};
    const failed = [];
    settled.forEach((result, index) => {
      if (result.status === "fulfilled") data[names[index]] = result.value;
      else {
        failed.push(names[index]);
        logger.error({ err: result.reason, section: names[index] }, "Workspace section failed");
      }
    });

    // Always revalidate (ETag/304 saves bandwidth); never let a shared cache keep someone's data.
    res.set("Cache-Control", "private, no-cache");
    res.set("Vary", "Authorization");
    return ok(res, { ...data, generatedAt: new Date().toISOString() }, { meta: { failed } });
  },
);

export default router;
