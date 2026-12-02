import type { Schedule } from './schedules';

type DatedSchedule = Pick<Schedule, 'date' | 'end_date'>;

export const scheduleEndDate = (item: DatedSchedule) => item.end_date || item.date;
export const occursOn = (item: DatedSchedule, date: string) => item.date <= date && date <= scheduleEndDate(item);
