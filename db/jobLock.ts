export class DeleteWhileJobRunningError extends Error {
  constructor() {
    super("Deleting is not allowed while a job is running.");
    this.name = "DeleteWhileJobRunningError";
  }
}

let activeJobCount = 0;

export function beginJob(): void {
  activeJobCount += 1;
}

export function endJob(): void {
  if (activeJobCount > 0) {
    activeJobCount -= 1;
  }
}

export function isJobRunning(): boolean {
  return activeJobCount > 0;
}

export async function runJob<Result>(job: () => Promise<Result>): Promise<Result> {
  beginJob();

  try {
    return await job();
  } finally {
    endJob();
  }
}

export function assertNoJobRunning(): void {
  if (isJobRunning()) {
    throw new DeleteWhileJobRunningError();
  }
}
