import type { Schedule } from './schedules';

type DatedSchedule = Pick<Schedule, 'date' | 'end_date'>;

export const scheduleEndDate = (item: DatedSchedule) => item.end_date || item.date;
export const occursOn = (item: DatedSchedule, date: string) => item.date <= date && date <= scheduleEndDate(item);

export function examCountdown(item: Pick<Schedule, 'date' | 'end_date' | 'category'>, today: string): string | null {
  if (item.category !== '시험' || scheduleEndDate(item) < today) return null;
  if (item.date <= today) return '시험 기간';
  const days = (Date.parse(`${item.date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000;
  return Number.isInteger(days) && days > 0 ? `D-${days}` : null;
}

export function layoutWeek<T extends DatedSchedule>(items: T[], days: string[], maxLanes = 2) {
  const lanes: boolean[][] = Array.from({ length: maxLanes }, () => Array(days.length).fill(false));
  const overflow = Array<number>(days.length).fill(0);
  const spans = items
    .filter(item => item.date <= days[days.length - 1] && scheduleEndDate(item) >= days[0])
    .map(item => ({
      item,
      start: Math.max(0, days.findIndex(day => day >= item.date)),
      end: days.length - 1 - [...days].reverse().findIndex(day => day <= scheduleEndDate(item)),
    }))
    .sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start) || a.item.date.localeCompare(b.item.date));
  const visible: { item: T; start: number; end: number; lane: number }[] = [];
  for (const span of spans) {
    const lane = lanes.findIndex(used => used.slice(span.start, span.end + 1).every(day => !day));
    if (lane < 0) {
      for (let day = span.start; day <= span.end; day++) overflow[day]++;
      continue;
    }
    for (let day = span.start; day <= span.end; day++) lanes[lane][day] = true;
    visible.push({ ...span, lane });
  }
  return { visible, overflow };
}
