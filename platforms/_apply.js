import { autoApplyToJob, shouldAutoApply } from "../utils/autoApply.js";
import logger from "../utils/logger.js";

export function createApplier(platform) {
  return async function applyToJob(job, pitch) {
    if (shouldAutoApply()) {
      return autoApplyToJob(job, pitch);
    }

    logger.info(`[DRAFT] Apply here: ${job.link}`, { platform });
    return { status: "draft", jobId: job.id, link: job.link, pitch };
  };
}
