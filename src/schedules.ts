import { supabase } from './supabase';

export interface Schedule {
  id: string;
  title: string;
  date: string;
  end_date?: string | null;
  class_tag: string;
  category: string;
  description: string;
  subject?: string;
  image_url: string;
  updated_at: string;
  sample: boolean;
}
export const categories = ['학사 일정', '수행평가 및 과제', '준비물 및 제출 안내', '학급 행사', '기타 공지', '시험', '준비물 및 출력물 검사'];
export const classes = ['전체', '공통', '2반', '7반', '9반', '13반'];
const titles = [
  '전교생 재난 대피 훈련', '수학 3단원 단원평가', '과학 탐구 보고서 제출',
  '체육 한마당 준비 회의', '2학기 지필평가 시간표 공지', '반 대항 피구 대회',
  '영어 말하기 수행평가', '도서관 연장 운영 안내', '국어 시 감상문 제출',
  '미술 실습 도구 준비', '진로 체험의 날 운영', '12월 학급 회비 납부 안내',
  '1차 지필평가 이의신청 마감', '반 문집 원고 마감',
];
const categoryIndices = [0, 1, 1, 3, 0, 3, 1, 4, 1, 2, 0, 2, 4, 2];
const classTags = ['공통', '2반', '7반', '9반', '공통', '2반', '9반', '공통', '7반', '2반', '공통', '9반', '공통', '7반'];
function seed(): Schedule[] {
  const now = new Date();
  return titles.map((title, i) => {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i - 2);
    const date = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
    return {
      id: `sample-${String(i + 1).padStart(2, '0')}`, title, date,
      class_tag: classTags[i], category: categories[categoryIndices[i]],
      description: `‘${title}’ 기능 확인을 위한 테스트용 일정입니다.\n기존 원본 데이터가 제공되지 않아 날짜·학급·분류는 시연용으로 배정했습니다. 실제 학교 공지가 아니며, 정확한 내용은 학교의 공식 안내를 확인해 주세요.`,
      image_url: '', updated_at: now.toISOString(), sample: true,
    };
  });
}
const key = 'seolhwa-schedules-v1';
export interface ScheduleRepository {
  list(): Promise<Schedule[]>;
  upsert(item: Schedule): Promise<void>;
  remove(id: string): Promise<void>;
}
export const scheduleStore: ScheduleRepository = {
  async list() {
    if (supabase) {
      const { data, error } = await supabase.from('schedules').select('*').order('date');
      if (error) throw error;
      return data as Schedule[];
    }
    const raw = localStorage.getItem(key);
    if (!raw) {
      const initial = seed();
      localStorage.setItem(key, JSON.stringify(initial));
      return initial;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.some(s => !s || typeof s.id !== 'string' || typeof s.title !== 'string' || typeof s.date !== 'string' || typeof s.description !== 'string' || !categories.includes(s.category) || !classes.slice(1).includes(s.class_tag) || typeof s.updated_at !== 'string' || typeof s.sample !== 'boolean' || typeof s.image_url !== 'string')) throw new Error('Invalid schedule data');
    return parsed as Schedule[];
  },
  async upsert(item) {
    if (!item.title.trim() || !item.description.trim() || !item.date) throw new Error('Required fields');
    if (item.end_date && item.end_date < item.date) throw new Error('End date precedes start date');
    if (supabase) {
      const { error } = await supabase.from('schedules').upsert(item);
      if (error) throw error;
      return;
    }
    const all = await this.list();
    const existing = all.find(s => s.id === item.id);
    const next = { ...item, sample: existing?.sample ?? false };
    localStorage.setItem(key, JSON.stringify(existing ? all.map(s => s.id === item.id ? next : s) : [...all, next]));
  },
  async remove(id) {
    if (supabase) {
      const { data, error } = await supabase.from('schedules').delete().eq('id', id).select('id');
      if (error || !data?.length) throw error || new Error('삭제 권한이 없거나 일정이 없습니다.');
      return;
    }
    localStorage.setItem(key, JSON.stringify((await this.list()).filter(s => s.id !== id)));
  },
};
