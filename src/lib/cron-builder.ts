export type ScheduleFrequency = "minutes" | "hourly" | "daily" | "weekly" | "monthly";

export interface ScheduleConfig {
  frequency: ScheduleFrequency;
  minute?: number; // 0-59
  hour?: number; // 0-23
  dayOfMonth?: number; // 1-31
  daysOfWeek?: number[]; // 0-6 (Sun-Sat)
  intervalMinutes?: number; // for 'minutes' frequency
}

export function buildCronExpression(config: ScheduleConfig): string {
  switch (config.frequency) {
    case "minutes":
      // Every N minutes: */N * * * *
      const interval = config.intervalMinutes || 5;
      return `*/${interval} * * * *`;

    case "hourly":
      // Every hour at minute 0: 0 * * * *
      return "0 * * * *";

    case "daily":
      // Daily at specific time: MM HH * * *
      const dailyMinute = config.minute ?? 0;
      const dailyHour = config.hour ?? 9;
      return `${dailyMinute} ${dailyHour} * * *`;

    case "weekly":
      // Weekly at specific time on specific days: MM HH * * DOW
      const weeklyMinute = config.minute ?? 0;
      const weeklyHour = config.hour ?? 9;
      const days = config.daysOfWeek?.length
        ? config.daysOfWeek.sort().join(",")
        : "1"; // Default to Monday if no days specified
      return `${weeklyMinute} ${weeklyHour} * * ${days}`;

    case "monthly":
      // Monthly at specific time on specific day of month: MM HH DOM * *
      const monthlyMinute = config.minute ?? 0;
      const monthlyHour = config.hour ?? 9;
      const dayOfMonth = config.dayOfMonth ?? 1;
      return `${monthlyMinute} ${monthlyHour} ${dayOfMonth} * *`;

    default:
      return "* * * * *";
  }
}

export function parseCronExpression(cron: string): ScheduleConfig | null {
  const parts = cron.trim().split(/\s+/);
  if (parts.length !== 5) return null;

  const [minute, hour, dayOfMonth, month, dayOfWeek] = parts;

  // Every N minutes: */N * * * *
  if (minute.startsWith("*/") && hour === "*" && dayOfMonth === "*" && month === "*" && dayOfWeek === "*") {
    const interval = parseInt(minute.slice(2), 10);
    if (isNaN(interval) || interval < 1 || interval > 59) return null;
    return { frequency: "minutes", intervalMinutes: interval };
  }

  // Hourly: 0 * * * *
  if (minute === "0" && hour === "*" && dayOfMonth === "*" && month === "*" && dayOfWeek === "*") {
    return { frequency: "hourly" };
  }

  // Daily: MM HH * * *
  if (minute !== "*" && hour !== "*" && dayOfMonth === "*" && month === "*" && dayOfWeek === "*") {
    const min = parseInt(minute, 10);
    const hr = parseInt(hour, 10);
    if (isNaN(min) || isNaN(hr)) return null;
    if (min < 0 || min > 59 || hr < 0 || hr > 23) return null;
    return { frequency: "daily", minute: min, hour: hr };
  }

  // Weekly: MM HH * * DOW
  if (minute !== "*" && hour !== "*" && dayOfMonth === "*" && month === "*" && dayOfWeek !== "*") {
    const min = parseInt(minute, 10);
    const hr = parseInt(hour, 10);
    if (isNaN(min) || isNaN(hr)) return null;
    if (min < 0 || min > 59 || hr < 0 || hr > 23) return null;
    const days = dayOfWeek.split(",").map((d) => parseInt(d, 10));
    if (days.some((d) => isNaN(d) || d < 0 || d > 6)) return null;
    return { frequency: "weekly", minute: min, hour: hr, daysOfWeek: days };
  }

  // Monthly: MM HH DOM * *
  if (minute !== "*" && hour !== "*" && dayOfMonth !== "*" && month === "*" && dayOfWeek === "*") {
    const min = parseInt(minute, 10);
    const hr = parseInt(hour, 10);
    const dom = parseInt(dayOfMonth, 10);
    if (isNaN(min) || isNaN(hr) || isNaN(dom)) return null;
    if (min < 0 || min > 59 || hr < 0 || hr > 23 || dom < 1 || dom > 31) return null;
    return { frequency: "monthly", minute: min, hour: hr, dayOfMonth: dom };
  }

  return null;
}

const DAY_NAMES_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_NAMES_KO = ["일", "월", "화", "수", "목", "금", "토"];
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function getHumanDescription(cron: string, locale: string = "en"): string {
  const config = parseCronExpression(cron);
  if (!config) return locale === "ko" ? "사용자 지정 스케줄" : "Custom schedule";

  const padZero = (n: number) => String(n).padStart(2, "0");

  const formatTime = (minute: number, hour: number) => {
    if (locale === "ko") {
      const ampm = hour < 12 ? "오전" : "오후";
      const h = hour % 12 || 12;
      return `${ampm} ${h}:${padZero(minute)}`;
    } else {
      const h = hour % 12 || 12;
      const ampm = hour < 12 ? "AM" : "PM";
      return `${h}:${padZero(minute)} ${ampm}`;
    }
  };

  const dayNames = locale === "ko" ? DAY_NAMES_KO : DAY_NAMES_EN;

  switch (config.frequency) {
    case "minutes":
      return locale === "ko"
        ? `${config.intervalMinutes}분마다`
        : `Every ${config.intervalMinutes} minutes`;

    case "hourly":
      return locale === "ko" ? "매시간" : "Every hour";

    case "daily":
      const dailyTime = formatTime(config.minute ?? 0, config.hour ?? 9);
      return locale === "ko"
        ? `매일 ${dailyTime}`
        : `Daily at ${dailyTime}`;

    case "weekly": {
      const dayNamesStr = (config.daysOfWeek ?? []).map((d) => dayNames[d]).join(", ");
      const weeklyTime = formatTime(config.minute ?? 0, config.hour ?? 9);
      return locale === "ko"
        ? `매주 ${dayNamesStr}요일 ${weeklyTime}`
        : `Weekly on ${dayNamesStr} at ${weeklyTime}`;
    }

    case "monthly":
      const monthlyTime = formatTime(config.minute ?? 0, config.hour ?? 9);
      if (locale === "ko") {
        return `매월 ${config.dayOfMonth ?? 1}일 ${monthlyTime}`;
      } else {
        const ordinal = getOrdinal(config.dayOfMonth ?? 1);
        return `Monthly on the ${ordinal} at ${monthlyTime}`;
      }

    default:
      return locale === "ko" ? "사용자 지정 스케줄" : "Custom schedule";
  }
}

function getOrdinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function getNextRuns(cron: string, count: number = 5): Date[] {
  const config = parseCronExpression(cron);
  if (!config) return [];

  const now = new Date();
  const runs: Date[] = [];

  // Simple next-run calculation
  const current = new Date(now);

  try {
    switch (config.frequency) {
      case "minutes": {
        const interval = config.intervalMinutes || 5;
        current.setSeconds(0, 0);
        const nextMinute = Math.ceil(current.getMinutes() / interval) * interval;
        current.setMinutes(nextMinute);
        if (nextMinute >= 60) {
          current.setHours(current.getHours() + 1);
          current.setMinutes(nextMinute % interval);
        }
        break;
      }

      case "hourly": {
        current.setMinutes(0, 0, 0);
        current.setHours(current.getHours() + 1);
        break;
      }

      case "daily": {
        const minute = config.minute ?? 0;
        const hour = config.hour ?? 9;
        current.setHours(hour, minute, 0, 0);
        if (current <= now) {
          current.setDate(current.getDate() + 1);
        }
        break;
      }

      case "weekly": {
        const minute = config.minute ?? 0;
        const hour = config.hour ?? 9;
        const daysOfWeek = config.daysOfWeek ?? [1];
        current.setHours(hour, minute, 0, 0);

        // Find next valid day
        for (let i = 0; i < 8; i++) {
          const checkDate = new Date(current);
          checkDate.setDate(checkDate.getDate() + i);
          if (daysOfWeek.includes(checkDate.getDay()) && checkDate > now) {
            runs.push(checkDate);
            if (runs.length >= count) break;
          }
        }
        return runs;
      }

      case "monthly": {
        const minute = config.minute ?? 0;
        const hour = config.hour ?? 9;
        const dayOfMonth = config.dayOfMonth ?? 1;
        current.setHours(hour, minute, 0, 0);
        current.setDate(dayOfMonth);
        if (current <= now) {
          current.setMonth(current.getMonth() + 1);
        }
        break;
      }

      default:
        return [];
    }

    // Add the initial run
    if (current > now) {
      runs.push(new Date(current));
    }

    // Add more runs based on frequency
    while (runs.length < count) {
      const last = new Date(runs[runs.length - 1]);
      switch (config.frequency) {
        case "minutes":
          last.setMinutes(last.getMinutes() + (config.intervalMinutes || 5));
          break;
        case "hourly":
          last.setHours(last.getHours() + 1);
          break;
        case "daily":
          last.setDate(last.getDate() + 1);
          break;
        case "monthly":
          last.setMonth(last.getMonth() + 1);
          break;
        default:
          break;
      }
      // Validate the date is valid before pushing
      if (!isNaN(last.getTime())) {
        runs.push(last);
      } else {
        break;
      }
    }
  } catch {
    return [];
  }

  return runs;
}
