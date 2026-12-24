type Job = { status: string; result?: { imageUri?: string } | null };

/** How many try-ons came out with a picture: a failed one, one still running or one waiting for a retry is no look yet. */
export const finishedLooks = (jobs: Job[]) => jobs.reduce((n, job) => n + (job.status === 'succeeded' && job.result?.imageUri ? 1 : 0), 0);
