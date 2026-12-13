const MS_PER_DAY = 86_400_000;

export function dhakaTodayIso(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function isoDayToUtcMs(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function formatCareerDate(iso?: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${iso}T12:00:00+06:00`));
}

export function jobApplicationWindow(
  job: { applicationsOpen: boolean; startDate?: string; closingDate?: string },
  now = new Date(),
) {
  const today = dhakaTodayIso(now);
  const isPastDeadline = Boolean(job.closingDate && today > job.closingDate);
  const isBeforeStart = Boolean(job.startDate && today < job.startDate);
  const isOpen = job.applicationsOpen && !isPastDeadline && !isBeforeStart;

  let daysRemaining: number | null = null;
  if (job.closingDate && !isPastDeadline) {
    daysRemaining = Math.round((isoDayToUtcMs(job.closingDate) - isoDayToUtcMs(today)) / MS_PER_DAY);
  }

  let statusLabel = "Applications open";
  if (!job.applicationsOpen || isPastDeadline) {
    statusLabel = "Closed";
  } else if (isBeforeStart && job.startDate) {
    statusLabel = `Opens ${formatCareerDate(job.startDate)}`;
  } else if (daysRemaining === 0) {
    statusLabel = "Closes today";
  } else if (daysRemaining === 1) {
    statusLabel = "Closes tomorrow";
  } else if (daysRemaining !== null) {
    statusLabel = `Closes in ${daysRemaining} days`;
  }

  return {
    isOpen,
    isPastDeadline,
    isBeforeStart,
    daysRemaining,
    statusLabel,
  };
}

export function isJobAcceptingApplications(
  job: { applicationsOpen: boolean; startDate?: string; closingDate?: string },
  now = new Date(),
): boolean {
  return jobApplicationWindow(job, now).isOpen;
}

