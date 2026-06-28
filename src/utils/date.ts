/**
 * Formats a given ISO date string into a polite, readable format.
 * Example: June 25, 2026, 3:00 PM
 */
export function formatHeaderTodayDate(): string {
  try {
    const d = new Date();
    return d.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

export function formatFriendlyDate(isoString: string): string {
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return "No deadline";
    return d.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "No deadline";
  }
}

/**
 * Returns a conversational relative time string, e.g. "Overdue by 2 hours" or "In 3 days".
 */
export function getRelativeTimeStatus(isoString: string): {
  text: string;
  isOverdue: boolean;
  isClose: boolean; // within 24 hours
} {
  try {
    const val = new Date(isoString).getTime();
    if (isNaN(val)) {
      return { text: "No set deadline", isOverdue: false, isClose: false };
    }
    const now = Date.now();
    const diffMs = val - now;
    const isOverdue = diffMs < 0;
    const absDiff = Math.abs(diffMs);

    const m = 60 * 1000;
    const h = 60 * m;
    const d = 24 * h;

    if (absDiff < h) {
      const minutes = Math.round(absDiff / m);
      return {
        text: isOverdue ? `Overdue by ${minutes}m` : `In ${minutes}m`,
        isOverdue,
        isClose: !isOverdue,
      };
    } else if (absDiff < d) {
      const hours = Math.round(absDiff / h);
      return {
        text: isOverdue ? `Overdue by ${hours}h` : `In ${hours}h`,
        isOverdue,
        isClose: !isOverdue,
      };
    } else {
      const days = Math.round(absDiff / d);
      return {
        text: isOverdue ? `Overdue by ${days} days` : `In ${days} days`,
        isOverdue,
        isClose: !isOverdue && days < 2,
      };
    }
  } catch {
    return { text: "Unknown", isOverdue: false, isClose: false };
  }
}
