import { Fragment, useEffect, useRef, useState } from 'react';
import { categories, classes, scheduleStore, type Schedule } from './schedules';
import { examCountdown, layoutWeek, occursOn, scheduleEndDate } from './scheduleDates';
import { supabase } from './supabase';
import { disablePush, enablePush, isPushEnabled, pushSupported, syncPushClass } from './pushNotifications';

const oauthQuery = new URLSearchParams(location.search);
const oauthFragment = new URLSearchParams(location.hash.slice(1));
const oauthCallbackError = oauthQuery.has('error') || oauthFragment.has('error');
const oauthCallbackReceived = oauthQuery.has('code') || oauthFragment.has('access_token');

const tones = ['bg-[#eaf3ef] text-[#42685b]', 'bg-[#f2eef9] text-[#624c80]', 'bg-[#faf2e6] text-[#785723]', 'bg-[#edf3fa] text-[#405f85]', 'bg-[#f0f2f4] text-[#505b66]', 'bg-[#fbefef] text-[#875253]', 'bg-[#faf2e6] text-[#785723]'];
const dots = ['bg-[#8cbcaf]', 'bg-[#aa94ce]', 'bg-[#d4a660]', 'bg-[#83a5d1]', 'bg-[#929eab]', 'bg-[#d89b9b]', 'bg-[#d4a660]'];
const control = 'min-h-11 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-emerald-600';
const studentFocus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4d793e]';
const today = new Date();
const dateKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const pretty = (s: string) => new Date(`${s}T00:00:00`).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' });
const prettyRange = (s: Schedule) => {
  const end = scheduleEndDate(s);
  if (end === s.date) return pretty(s.date);
  if (s.date.slice(0, 4) !== end.slice(0, 4)) return `${s.date} ~ ${end}`;
  return `${pretty(s.date)} ~ ${pretty(end)}`;
};
const dateRange = (s: Schedule) => scheduleEndDate(s) === s.date ? s.date : `${s.date} ~ ${scheduleEndDate(s)}`;
function Icon({ name, className = '' }: { name: string; className?: string }) {
  const paths: Record<string, string> = { calendar: 'M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2Z', search: 'm21 21-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0', left: 'm14 6-6 6 6 6', right: 'm10 6 6 6-6 6', down: 'm6 9 6 6 6-6', arrow: 'M5 12h14m-5-5 5 5-5 5', info: 'M12 11v6m0-10v1M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0', plus: 'M12 5v14M5 12h14', close: 'm6 6 12 12M6 18 18 6', download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5', book: 'M12 6v15M3 3l9 3 9-3v15l-9 3-9-3V3Z', clock: 'M12 6v6l4 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0', bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 20a2 2 0 0 0 4 0' };
  return <svg className={`h-5 w-5 shrink-0 ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name] || paths.calendar} /></svg>;
}
function Badge({ item }: { item: Schedule }) {
  return <span className={`inline-flex rounded px-2 py-1 text-xs font-medium ${tones[categories.indexOf(item.category)]}`}>{item.category}</span>;
}
function PushControl({ classTag }: { classTag: string }) {
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    let active = true;
    const sync = async () => {
      try {
        const on = await isPushEnabled();
        if (active) setEnabled(on);
        if (on && classTag) await syncPushClass(classTag);
      } catch {
        if (active) setMessage('알림 설정을 확인하지 못했어요. 인터넷 연결을 확인해 주세요.');
      }
    };
    const onVisible = () => { if (document.visibilityState === 'visible') void sync(); };
    void sync();
    window.addEventListener('online', sync);
    document.addEventListener('visibilitychange', onVisible);
    return () => { active = false; window.removeEventListener('online', sync); document.removeEventListener('visibilitychange', onVisible); };
  }, [classTag]);
  const toggle = async () => {
    setBusy(true); setMessage('');
    try {
      if (enabled) { await disablePush(); setEnabled(false); setMessage('이 기기의 알림을 껐어요.'); }
      else { await enablePush(classTag); setEnabled(true); setMessage('이 기기의 알림을 켰어요.'); }
    } catch (error) { setMessage(error instanceof Error ? error.message : '알림 설정을 변경하지 못했어요.'); }
    finally { setBusy(false); }
  };
  return <div className="relative">
    <button type="button" aria-label="알림 설정" aria-expanded={open} onClick={() => setOpen(!open)} className={`relative grid size-10 place-items-center rounded-md text-[#626963] hover:bg-[#f5f6f5] ${studentFocus}`}>
      <Icon name="bell" className="size-4" />{enabled && <span className="absolute top-2 right-2 size-1.5 rounded-full bg-emerald-600" />}
    </button>
    {open && <div role="dialog" aria-label="알림 설정" className="absolute top-11 right-0 z-30 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-[#e4e9e3] bg-white p-4 text-left shadow-lg">
      <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-bold">일정 알림</h2><button type="button" aria-label="알림 설정 닫기" onClick={() => setOpen(false)} className="rounded p-1 text-[#626963]"><Icon name="close" className="size-4" /></button></div>
      <p className="mt-2 text-xs leading-5 text-[#626963]">{classTag}과 공통 일정이 새로 등록될 때, 그리고 일정 전날 오후 7시에 알려드려요.</p>
      <button type="button" disabled={busy || !pushSupported()} onClick={toggle} className="mt-3 min-h-10 w-full rounded-lg bg-[#303632] px-3 text-xs font-semibold text-white disabled:opacity-50">{busy ? '설정 중…' : enabled ? '이 기기 알림 끄기' : '이 기기 알림 켜기'}</button>
      {!pushSupported() && <p className="mt-2 text-xs leading-5 text-[#777d79]">이 브라우저에서는 알림을 사용할 수 없어요. 삼성 인터넷이나 Chrome에서 열어 주세요.</p>}
      {message && <p role="status" className="mt-2 text-xs leading-5 text-[#626963]">{message}</p>}
    </div>}
  </div>;
}
function Dialog({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    ref.current?.focus();
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') {
        const nodes = ref.current?.querySelectorAll<HTMLElement>('button,input,select,textarea,[tabindex="0"]');
        if (!nodes?.length) return;
        const first = nodes[0], last = nodes[nodes.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { e.preventDefault(); last.focus(); }
        if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', handler);
    return () => { document.removeEventListener('keydown', handler); previous?.focus(); };
  }, []);
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" onClick={close}>
    <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="dialog-title" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 outline-none" onClick={e => e.stopPropagation()}>
      <div className="mb-6 flex items-center justify-between gap-3"><h2 id="dialog-title" className="text-xl font-bold">{title}</h2><button aria-label="닫기" onClick={close} className={`${control} border-0`}><Icon name="close" /></button></div>{children}
    </div>
  </div>;
}
function Attachment({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  return failed ? <div className="my-4 flex items-center gap-3 rounded-lg bg-slate-100 p-6 text-sm text-slate-600"><Icon name="info" />첨부 이미지를 표시할 수 없습니다.</div> : <img src={src} alt="일정 첨부 자료" className="my-4 max-h-80 w-full rounded-lg object-contain" onError={() => setFailed(true)} />;
}
function SchoolLogo({ symbol = false }: { symbol?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#416132]"><Icon name="book" />설화고등학교</span>;
  return <span className={symbol ? 'block h-7 w-6 shrink-0 overflow-hidden sm:h-8 sm:w-7' : 'block w-[216px] max-w-full'}>
    <img src={`${import.meta.env.BASE_URL}seolhwa-logo.svg`} alt="설화고등학교" width={457} height={104} onError={() => setFailed(true)} className={symbol ? 'h-full w-auto max-w-none' : 'h-auto w-full'} />
  </span>;
}
const tutorialKey = 'seolhwa-tutorial-seen-v1';
const tutorialSteps = [
  { target: '[data-tutorial="date"]', title: '날짜를 눌러보세요', text: '궁금한 날짜를 누르면 그날의 일정이 아래에 나타나요.' },
  { target: '[data-tutorial="expand"]', title: '달력 크게 보기', text: '날짜를 누르면 달력이 접혀요. 다시 펼치려면 여기를 누르세요.' },
  { target: '[data-tutorial="bell"]', title: '일정 알림 받기', text: '종 모양을 누르면 새 일정과 전날 알림을 켤 수 있어요.' },
];

function Tutorial({ step, next, finish }: { step: number; next: () => void; finish: () => void }) {
  const dialog = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState<{ top: number; left: number; width: number; height: number } | null>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') finish();
      if (event.key === 'Tab') {
        const buttons = dialog.current?.querySelectorAll<HTMLButtonElement>('button');
        if (!buttons?.length) return;
        if (event.shiftKey && (document.activeElement === buttons[0] || document.activeElement === dialog.current)) { event.preventDefault(); buttons[buttons.length - 1].focus(); }
        else if (!event.shiftKey && document.activeElement === buttons[buttons.length - 1]) { event.preventDefault(); buttons[0].focus(); }
      }
    };
    document.addEventListener('keydown', keydown);
    return () => { document.removeEventListener('keydown', keydown); previous?.focus(); };
  }, []);
  useEffect(() => {
    let frame = 0;
    const start = performance.now();
    const measure = () => {
      const rect = document.querySelector(tutorialSteps[step].target)?.getBoundingClientRect();
      if (rect && rect.width && rect.height) setSpot({ top: rect.top - 6, left: rect.left - 6, width: rect.width + 12, height: rect.height + 12 });
      if (performance.now() - start < 450) frame = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  }, [step]);
  const atTop = !!spot && spot.top > window.innerHeight * 0.48;
  return <div className="fixed inset-0 z-[100]" role="presentation">
    {spot ? <div aria-hidden="true" className="pointer-events-none fixed rounded-xl border-2 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]" style={spot} /> : <div className="absolute inset-0 bg-black/55" />}
    <div ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="tutorial-title" aria-describedby="tutorial-description" className={`fixed right-4 left-4 mx-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-white p-5 text-[#252927] shadow-xl outline-none ${atTop ? 'top-4' : 'bottom-4'}`}>
      <p className="text-xs font-semibold text-[#608659]">사용법 {step + 1} / {tutorialSteps.length}</p>
      <h2 id="tutorial-title" className="mt-2 text-lg font-bold">{tutorialSteps[step].title}</h2>
      <p id="tutorial-description" className="mt-2 text-sm leading-6 text-[#626963]">{tutorialSteps[step].text}</p>
      <div className="mt-5 flex items-center justify-between gap-3">
        <button type="button" onClick={finish} className={`min-h-10 rounded-lg px-2 text-sm text-[#777d79] ${studentFocus}`}>건너뛰기</button>
        <button type="button" onClick={step === tutorialSteps.length - 1 ? finish : next} className={`min-h-10 rounded-lg bg-[#303632] px-5 text-sm font-semibold text-white ${studentFocus}`}>{step === tutorialSteps.length - 1 ? '시작하기' : '다음'}</button>
      </div>
    </div>
  </div>;
}
function StudentView({ items, status, retry }: { items: Schedule[]; status: string; retry: () => void }) {
  const today = new Date();
  const [todayKey, setTodayKey] = useState(() => dateKey(today));
  const classOptions = classes.slice(2);
  const classKey = 'seolhwa-selected-class-v1';
  const [classTag, setClassTag] = useState(() => {
    try { const saved = localStorage.getItem(classKey); return saved && classOptions.includes(saved) ? saved : ''; } catch { return ''; }
  });
  const [started, setStarted] = useState(() => {
    try { return classOptions.includes(localStorage.getItem(classKey) || ''); } catch { return false; }
  });
  const [storageError, setStorageError] = useState(false);
  const [search, setSearch] = useState('');
  const [activeCategories, setActiveCategories] = useState<string[]>([]);
  const [month, setMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [selected, setSelected] = useState(dateKey(today));
  const [viewMode, setViewMode] = useState<'month' | 'week'>('month');
  const [agendaOpen, setAgendaOpen] = useState(false);
  const [hasSelected, setHasSelected] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [mode, setMode] = useState<'day' | 'upcoming' | 'search' | null>(null);
  const [detail, setDetail] = useState<Schedule | null>(null);
  const [tutorialStep, setTutorialStep] = useState<number | null>(null);
  const [tutorialChecked, setTutorialChecked] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const categoryStrip = useRef<HTMLDivElement>(null);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    if (!started || status !== 'ready' || tutorialChecked) return;
    setTutorialChecked(true);
    try { if (!localStorage.getItem(tutorialKey)) setTutorialStep(0); } catch { setTutorialStep(0); }
  }, [started, status, tutorialChecked]);
  useEffect(() => {
    const refreshDate = () => setTodayKey(dateKey(new Date()));
    const timer = window.setInterval(refreshDate, 60_000);
    document.addEventListener('visibilitychange', refreshDate);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', refreshDate); };
  }, []);
  useEffect(() => {
    const strip = categoryStrip.current;
    if (!strip) return;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.shiftKey || event.deltaX || !event.deltaY) return;
      const limit = strip.scrollWidth - strip.clientWidth;
      if (limit <= 0 || (event.deltaY < 0 ? strip.scrollLeft <= 0 : strip.scrollLeft >= limit - 1)) return;
      event.preventDefault();
      strip.scrollLeft += event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? strip.clientWidth : 1);
    };
    strip.addEventListener('wheel', onWheel, { passive: false });
    return () => strip.removeEventListener('wheel', onWheel);
  }, [started]);

  const saveClass = (value: string) => {
    setClassTag(value);
    try { localStorage.setItem(classKey, value); setStorageError(false); } catch { setStorageError(true); }
  };
  const keyword = search.trim().toLowerCase();
  const results = items.filter(s =>
    (s.class_tag === '공통' || s.class_tag === classTag) &&
    (!activeCategories.length || activeCategories.includes(s.category)) &&
    `${s.title} ${s.subject || ''} ${s.description}`.toLowerCase().includes(keyword)
  ).sort((a, b) => a.date.localeCompare(b.date));
  const daily = results.filter(s => occursOn(s, selected));
  const upcoming = results.filter(s => scheduleEndDate(s) >= todayKey);
  const visible = mode === 'upcoming' ? upcoming : mode === 'search' ? results : daily;
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const count = Math.max(35, Math.ceil((first.getDay() + new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()) / 7) * 7);
  const days = Array.from({ length: count }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i - first.getDay() + 1));
  const weeks = Array.from({ length: count / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));
  const activeWeek = weeks.findIndex(week => week.some(day => dateKey(day) === selected));
  const collapsed = viewMode === 'week';
  const ensureVisibleWeek = () => { if (activeWeek < 0) setSelected(dateKey(first)); };
  const openPanel = (next: 'day' | 'upcoming' | 'search') => { ensureVisibleWeek(); setDetail(null); setMode(next); setViewMode('week'); setAgendaOpen(true); setHasSelected(true); };
  const closePanel = () => { setViewMode('month'); setAgendaOpen(false); setMode(null); setDetail(null); };
  const chooseDate = (day: Date) => { setSelected(dateKey(day)); setDetail(null); setMode('day'); setHasSelected(true); setViewMode('week'); setAgendaOpen(true); panel.current?.scrollTo({ top: 0 }); };
  const finishTutorial = () => {
    try { localStorage.setItem(tutorialKey, '1'); } catch { /* Continue without persistent storage. */ }
    setTutorialStep(null); closePanel(); setHasSelected(false);
  };
  const nextTutorialStep = () => {
    if (tutorialStep === 0) chooseDate(new Date(`${todayKey}T00:00:00`));
    if (tutorialStep === 1) { closePanel(); setHasSelected(false); }
    setTutorialStep(step => step === null ? null : step + 1);
  };
  const changeMonth = (delta: number) => {
    const next = new Date(month.getFullYear(), month.getMonth() + delta, 1);
    setMonth(next);
    if (collapsed) { setSelected(dateKey(next)); setDetail(null); if (mode !== 'search') setMode('day'); }
  };
  const openDetail = (item: Schedule) => {
    if (mode !== 'day') {
      const day = new Date(`${item.date}T00:00:00`);
      setSelected(item.date);
      setMonth(new Date(day.getFullYear(), day.getMonth(), 1));
    }
    setMode('day');
    setHasSelected(true);
    setDetail(item);
    panel.current?.scrollTo({ top: 0 });
  };
  const clearFilters = () => { setSearch(''); setActiveCategories([]); setDetail(null); if (mode === 'search') setMode('day'); };

  if (!started) return <div className="grid min-h-dvh place-items-center bg-white px-6 font-sans text-[#252927]">
    <main className="w-full max-w-[320px] py-12">
      <div className="mb-8 w-[156px]"><SchoolLogo /></div>
      <h1 className="mb-8 text-[24px] leading-tight font-bold tracking-[-0.04em]">우리 반 일정 확인하기</h1>
      <form onSubmit={e => { e.preventDefault(); if (classTag) { saveClass(classTag); setStarted(true); } }}>
        <label htmlFor="welcome-class" className="mb-2 block text-sm font-medium text-[#555b57]">학급</label>
        <div className="relative">
          <select id="welcome-class" required value={classTag} onChange={e => setClassTag(e.target.value)} className={`h-12 w-full appearance-none rounded-lg border border-[#dfe2df] bg-white pr-10 pl-4 text-base ${classTag ? 'text-[#252927]' : 'text-[#777d79]'} ${studentFocus}`}>
            <option value="" disabled>학급을 선택하세요</option>{classOptions.map(c => <option key={c} value={c}>1학년 {c}</option>)}
          </select>
          <Icon name="down" className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-[#777d79]" />
        </div>
        <button type="submit" className={`mt-3 h-12 w-full rounded-lg bg-[#303632] text-sm font-semibold text-white hover:bg-[#414843] ${studentFocus}`}>시작하기</button>
      </form>
    </main>
  </div>;

  const monthButton = `grid size-9 place-items-center rounded-full text-[#555b57] hover:bg-[#f4f5f4] ${studentFocus}`;
  return <div className={`student-calendar min-h-dvh bg-white font-sans text-[#252927] ${collapsed ? 'is-week' : ''} ${showSearch ? 'search-open' : ''} ${storageError ? 'has-storage-error' : ''}`}>
    <div className="mx-auto max-w-[760px] px-3 sm:px-8">
      <header className="flex h-11 items-center justify-between gap-2 border-b border-[#f0f1f0]">
        <div className="flex min-w-0 items-center gap-1.5">
          <button onClick={() => { setStarted(false); closePanel(); }} aria-label="시작 화면으로" className={`grid size-10 shrink-0 place-items-center rounded-lg ${studentFocus}`}><SchoolLogo symbol /></button>
          <div className="relative"><select aria-label="학급 선택" value={classTag} onChange={e => { saveClass(e.target.value); setDetail(null); }} className={`h-10 appearance-none rounded-md bg-white pr-5 text-sm font-semibold ${studentFocus}`}>{classOptions.map(c => <option key={c} value={c}>1학년 {c}</option>)}</select><Icon name="down" className="pointer-events-none absolute top-1/2 right-0 size-3.5 -translate-y-1/2 text-[#777d79]" /></div>
        </div>
        <div className="flex items-center">
          <div data-tutorial="bell"><PushControl classTag={classTag} /></div>
          <button aria-label={showSearch ? '검색 닫기' : '검색 열기'} aria-expanded={showSearch} onClick={() => { if (showSearch) { setSearch(''); if (mode === 'search') closePanel(); } setShowSearch(!showSearch); }} className={`grid size-10 place-items-center rounded-md text-[#626963] hover:bg-[#f5f6f5] ${studentFocus}`}><Icon name={showSearch ? 'close' : 'search'} className="size-4" /></button>
          <button onClick={() => openPanel('upcoming')} aria-label="다가오는 일정 보기" className={`grid size-10 place-items-center rounded-md text-[#626963] hover:bg-[#f5f6f5] ${studentFocus}`}><Icon name="clock" className="size-4" /></button>
        </div>
      </header>
      {storageError && <p role="status" className="mt-2 text-xs text-[#92554b]">학급을 기억하지 못했습니다. 브라우저 저장소를 확인해 주세요.</p>}
      <main>
        <div>
          {showSearch && <div className="relative my-1 max-w-[320px]">
            <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#858b86]" />
            <input autoFocus aria-label="일정 검색" placeholder="일정 검색" value={search} onChange={e => { const value = e.target.value; setSearch(value); setDetail(null); if (value.trim()) openPanel('search'); else if (mode === 'search') setMode('day'); }} className={`h-9 w-full rounded-md bg-[#f6f7f6] pr-10 pl-9 text-base placeholder:text-[#8b918d] sm:text-sm ${studentFocus}`} />
            {search && <button aria-label="검색어 지우기" onClick={() => { setSearch(''); setDetail(null); if (mode === 'search') setMode('day'); }} className={`absolute inset-y-0 right-0 grid w-10 place-items-center rounded-md text-[#777d79] ${studentFocus}`}><Icon name="close" className="size-4" /></button>}
          </div>}
          <div ref={categoryStrip} role="group" aria-label="카테고리 필터" className="hide-scrollbar flex min-w-0 gap-0.5 overflow-x-auto overscroll-x-contain">
            {categories.map((c, i) => {
              const active = activeCategories.includes(c);
              return <button key={c} aria-pressed={active} onClick={() => { setActiveCategories(v => active ? v.filter(x => x !== c) : [...v, c]); setDetail(null); }} className={`flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-[11px] whitespace-nowrap focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#4d793e] ${active ? 'bg-[#f0f2ef] font-semibold text-[#252927]' : 'text-[#686f69]'}`}><span className={`size-1.5 shrink-0 rounded-full ${dots[i]}`} />{c}</button>;
            })}
            {activeCategories.length > 0 && <button onClick={clearFilters} className="h-8 shrink-0 px-2 text-xs text-[#686f69] underline underline-offset-4">초기화</button>}
          </div>
        </div>
        {status === 'loading' ? <p role="status" className="py-20 text-center text-sm text-[#626961]">일정을 불러오는 중입니다.</p> : status === 'error' ? <div role="alert" className="py-16 text-center text-sm"><p>저장된 일정을 불러오지 못했습니다.</p><button onClick={retry} className={`${control} mt-4`}>다시 시도</button></div> : <>
          <section aria-labelledby="month-title" onTouchStart={e => { if (collapsed) swipeStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }} onTouchEnd={e => { const start = swipeStart.current; swipeStart.current = null; if (collapsed && start && e.changedTouches[0].clientY - start.y > 60 && Math.abs(e.changedTouches[0].clientX - start.x) < 40) closePanel(); }}>
            <div className="flex h-10 items-center justify-between gap-2">
              <h1 id="month-title" aria-live="polite" aria-atomic="true" className="text-xl font-bold tracking-tight tabular-nums">{month.getFullYear()}년 {month.getMonth() + 1}월</h1>
              <div className="flex items-center gap-0.5">
                <button aria-label="이전 달" onClick={() => changeMonth(-1)} className={monthButton}><Icon name="left" className="size-4" /></button>
                <button onClick={() => { setMonth(new Date(today.getFullYear(), today.getMonth(), 1)); setSelected(todayKey); setDetail(null); if (collapsed) { setMode('day'); setHasSelected(true); } }} className={`h-9 rounded-md px-2 text-xs text-[#626963] hover:bg-[#f4f5f4] ${studentFocus}`}>오늘</button>
                <button aria-label="다음 달" onClick={() => changeMonth(1)} className={monthButton}><Icon name="right" className="size-4" /></button>
              </div>
            </div>
            <div className="grid h-7 grid-cols-7">{['일', '월', '화', '수', '목', '금', '토'].map((d, i) => <div key={d} className={`grid place-items-center text-xs ${i === 0 ? 'text-[#b46a6a]' : i === 6 ? 'text-[#6b86a5]' : 'text-[#858b86]'}`}>{d}</div>)}</div>
            <div className={`calendar-weeks ${collapsed ? 'is-week' : ''}`} style={{ '--week-count': weeks.length } as React.CSSProperties} aria-label="월간 달력">
              {weeks.map((week) => {
                const shown = true;
                const weekLayout = layoutWeek(results, week.map(dateKey));
                return <div key={dateKey(week[0])} className={`calendar-week ${shown ? 'is-visible' : ''}`} inert={!shown} aria-hidden={!shown}>
                  <div className="calendar-week-inner"><div className="calendar-week-grid relative grid grid-cols-7">{week.map((d, i) => {
                    const key = dateKey(d), current = d.getMonth() === month.getMonth(), active = hasSelected && key === selected, isToday = key === todayKey;
                    const events = results.filter(s => occursOn(s, key));
                    const color = !current ? 'text-[#afb4b0]' : i === 0 ? 'text-[#b46a6a]' : i === 6 ? 'text-[#6b86a5]' : 'text-[#414743]';
                    return <button key={key} onClick={() => chooseDate(d)} aria-pressed={active} aria-current={isToday ? 'date' : undefined} aria-label={`${pretty(key)}, 일정 ${events.length}개${events.length ? `: ${events.map(s => s.title).join(', ')}` : ''}`} className={`calendar-day group flex min-w-0 flex-col items-center pt-1 outline-none ${color}`}>
                      <span data-tutorial={isToday ? 'date' : undefined} className="grid size-8 shrink-0 place-items-center rounded-full group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-[#4d793e]"><span className={`grid place-items-center rounded-full text-sm font-medium tabular-nums ${active ? 'size-7 bg-[#303632] text-white' : isToday ? 'size-8 bg-[#eef2ec] font-semibold text-[#52704c]' : 'size-8 group-hover:bg-[#f4f5f4]'}`}>{d.getDate()}</span></span>
                    </button>;
                  })}
                    <div aria-hidden="true" className="calendar-event-layer">
                      {weekLayout.visible.map(({ item, start, end, lane }) => {
                        const category = categories.indexOf(item.category);
                        const style = {
                          '--left': `${start / 7 * 100}%`, '--width': `${(end - start + 1) / 7 * 100}%`,
                          '--compact-left': `${(start + 0.5) / 7 * 100}%`, '--compact-width': `${(end - start) / 7 * 100}%`, '--lane': lane,
                        } as React.CSSProperties;
                        return <Fragment key={item.id}>
                          <span style={style} className={`calendar-event-bar ${scheduleEndDate(item) > item.date ? 'is-range' : ''} ${tones[category]}`}>{item.title}</span>
                          <span style={style} className={`calendar-event-compact ${end > start ? 'is-range' : ''} ${dots[category]}`} />
                        </Fragment>;
                      })}
                      {weekLayout.overflow.map((extra, day) => extra > 0 && <span key={day} style={{ '--left': `${day / 7 * 100}%` } as React.CSSProperties} className="calendar-event-overflow">+{extra}</span>)}
                    </div>
                  </div></div>
                </div>;
              })}
            </div>
            {collapsed && <button data-tutorial="expand" onClick={closePanel} aria-label="달력 크게 보기" className={`mx-auto flex h-8 items-center gap-1 px-4 text-xs text-[#747b75] ${studentFocus}`}><Icon name="down" className="size-3.5" />달력 크게 보기</button>}
          </section>
          <div className={`agenda-reveal ${agendaOpen ? 'is-open' : ''}`} aria-hidden={!agendaOpen} inert={!agendaOpen}>
            <div className="agenda-reveal-inner">
              <section ref={panel} tabIndex={0} aria-label={detail ? '일정 상세' : '일정 목록'} className="agenda-panel hide-scrollbar border-t border-[#e9ebe9] outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#4d793e]">
                {detail ? <>
                  <button onClick={() => { setDetail(null); setMode('day'); panel.current?.scrollTo({ top: 0 }); }} className={`-ml-2 inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-sm text-[#626963] ${studentFocus}`}><Icon name="left" className="size-4" />일정 목록</button>
                  <h2 className="mt-2 text-xl leading-snug font-bold tracking-tight break-words">{detail.title}</h2>
                  <div className="mt-3 flex flex-wrap items-center gap-2"><Badge item={detail} /><span className="text-xs text-[#777d79]">{detail.class_tag}</span>{detail.sample && <span className="text-xs text-[#777d79]">· 테스트용 예시</span>}</div>
                  <p className="mt-4 flex items-center gap-2 text-sm text-[#626963]"><Icon name="calendar" className="size-4" /><span>{prettyRange(detail)}</span></p>
                  <p className="my-5 border-t border-[#eef0ee] pt-5 text-sm leading-7 break-words whitespace-pre-wrap">{detail.description}</p>
                  {detail.image_url && <Attachment key={detail.image_url} src={detail.image_url} />}
                  <p className="border-t border-[#eef0ee] pt-4 text-xs text-[#777d79]">최종 수정: {new Date(detail.updated_at).toLocaleString('ko-KR')}</p>
                </> : <>
                  <div className="flex items-center justify-between gap-3 pt-5 pb-3"><h2 className="text-base font-bold tracking-tight">{mode === 'search' ? '검색 결과' : mode === 'upcoming' ? '다가오는 일정' : pretty(selected)}</h2><span className="shrink-0 text-xs text-[#858b86]" aria-live="polite">{visible.length}개</span></div>
                  {!visible.length && <p className="py-12 text-center text-sm text-[#858b86]">{mode === 'day' ? '등록된 일정이 없습니다.' : mode === 'search' ? '검색 결과가 없습니다.' : '다가오는 일정이 없습니다.'}</p>}
                  {visible.map(s => <button key={s.id} onClick={() => openDetail(s)} className={`group flex w-full items-start gap-3 border-b border-[#f0f1f0] py-4 text-left ${studentFocus}`}>
                    <span className={`mt-1.5 size-2 shrink-0 rounded-full ${dots[categories.indexOf(s.category)]}`} />
                    <div className="min-w-0 flex-1"><div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#858b86]"><span>{s.category}</span>{mode !== 'day' && <span>{prettyRange(s)}</span>}<span>{s.class_tag}{s.sample ? ' · 예시' : ''}</span></div><p className="text-sm leading-6 font-semibold break-words">{s.title}{mode !== 'search' && examCountdown(s, todayKey) && <span className="ml-2 inline-block rounded-full bg-[#f9eeee] px-1.5 align-middle text-[10px] leading-5 font-semibold text-[#aa6c70]">{examCountdown(s, todayKey)}</span>}</p><p className="line-clamp-1 text-xs leading-5 break-words text-[#858b86]">{s.description}</p></div><Icon name="right" className="mt-3 size-4 text-[#a0a6a1]" />
                  </button>)}
                </>}
              </section>
            </div>
          </div>
        </>}
      </main>
      {!collapsed && <footer className="mt-2 pb-3 text-[11px] leading-5 text-[#858b86]">{supabase ? '학교 일정을 확인해 주세요.' : '예시 일정은 실제 학교 공지가 아닙니다. · 이 브라우저에만 저장됩니다.'}</footer>}
    </div>
    {tutorialStep !== null && <Tutorial step={tutorialStep} next={nextTutorialStep} finish={finishTutorial} />}
  </div>;
}
export default function App() {
  const [items, setItems] = useState<Schedule[]>([]);
  const [status, setStatus] = useState('loading');
  const [message, setMessage] = useState('');
  const [admin, setAdmin] = useState(location.hash === '#/admin' || location.pathname === '/admin');
  const [signup, setSignup] = useState(location.hash === '#/signup' || sessionStorage.getItem('calendar-google-return') === '1');
  const [signupMessage, setSignupMessage] = useState('');
  const [signupBusy, setSignupBusy] = useState(false);
  const [grantEmail, setGrantEmail] = useState('');
  const [grantClass, setGrantClass] = useState('2반');
  const [grantBusy, setGrantBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [classFilter, setClassFilter] = useState('전체');
  const [categoryFilter, setCategoryFilter] = useState<string[]>([]);
  const [detail, setDetail] = useState<Schedule | null>(null);
  const [form, setForm] = useState<Schedule | null>(null);
  const [deleting, setDeleting] = useState<Schedule | null>(null);
  const [backup, setBackup] = useState(false);
  const [authStatus, setAuthStatus] = useState<'checking' | 'authorized' | 'signed-out' | 'unconfigured'>(supabase ? 'checking' : 'unconfigured');
  const [adminScope, setAdminScope] = useState<{ is_super_admin: boolean; class_tag: string | null } | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const load = async () => { try { setItems(await scheduleStore.list()); setStatus('ready'); } catch { setStatus('error'); } };
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (!supabase) return;
    const refresh = () => { if (document.visibilityState === 'visible') void load(); };
    const interval = window.setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.clearInterval(interval); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  const checkAdmin = async () => {
    if (!supabase) { setAuthStatus('unconfigured'); return; }
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) { setAuthStatus('signed-out'); return; }
    const { data, error } = await supabase.from('calendar_admins').select('user_id,is_super_admin,class_tag').eq('user_id', user.id).maybeSingle();
    if (error || !data) { await supabase.auth.signOut(); setAuthStatus('signed-out'); setAuthMessage('관리자 권한이 없는 계정입니다.'); return; }
    setAdminScope(data); setAuthStatus('authorized');
  };
  useEffect(() => { if (admin && !signup) void checkAdmin(); }, [admin, signup]);
  const signIn = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true); setAuthMessage('');
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      setPassword('');
      await checkAdmin();
    } catch { setAuthMessage('로그인하지 못했습니다. 이메일과 비밀번호를 확인해 주세요.'); }
    finally { setBusy(false); }
  };
  useEffect(() => { const handler = () => { setAdmin(location.hash === '#/admin' || location.pathname === '/admin'); setSignup(location.hash === '#/signup' || sessionStorage.getItem('calendar-google-return') === '1'); }; window.addEventListener('popstate', handler); window.addEventListener('hashchange', handler); return () => { window.removeEventListener('popstate', handler); window.removeEventListener('hashchange', handler); }; }, []);
  const showStudent = () => { history.pushState({}, '', import.meta.env.BASE_URL); setAdmin(false); setQuery(''); setCategoryFilter([]); setClassFilter('전체'); };
  const filtered = items.filter(s => (classFilter === '전체' || s.class_tag === classFilter) && (!categoryFilter.length || categoryFilter.includes(s.category)) && `${s.title} ${s.description}`.toLowerCase().includes(query.toLowerCase())).sort((a, b) => a.date.localeCompare(b.date));
  const toggleCategory = (c: string) => setCategoryFilter(v => v.includes(c) ? v.filter(x => x !== c) : [...v, c]);
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form) return;
    if (form.end_date && form.end_date < form.date) { setMessage('종료일은 시작일보다 빠를 수 없습니다.'); return; }
    try { await scheduleStore.upsert({ ...form, updated_at: new Date().toISOString() }); await load(); setForm(null); setMessage('일정을 저장했습니다.'); }
    catch { setMessage('저장에 실패했습니다. 연결 상태와 관리자 권한을 확인해 주세요.'); }
  };
  const remove = async () => { if (!deleting) return; try { await scheduleStore.remove(deleting.id); await load(); setDeleting(null); setMessage('일정을 삭제했습니다.'); } catch { setMessage('삭제하지 못했습니다. 연결 상태와 관리자 권한을 확인해 주세요.'); } };
  const exportData = () => {
    try {
      const url = URL.createObjectURL(new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = `seolhwa-schedules-${dateKey(today)}.json`; a.click(); URL.revokeObjectURL(url);
      setBackup(false); setMessage(`${items.length}개 일정의 JSON 파일 다운로드를 요청했습니다.`);
    } catch { setMessage('백업 파일을 만들지 못했습니다. 다시 시도해 주세요.'); }
  };
  const canManage = (tag: string) => !!adminScope && (adminScope.is_super_admin || adminScope.class_tag === tag);
  const newItem = () => setForm({ id: crypto.randomUUID(), title: '', date: dateKey(today), class_tag: adminScope?.is_super_admin ? '공통' : (adminScope?.class_tag || ''), category: categories[0], description: '', image_url: '', updated_at: '', sample: false });
  const closePassword = () => { setChangingPassword(false); setNewPassword(''); setConfirmPassword(''); setPasswordError(''); };
  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase) return;
    if (newPassword.length < 8) { setPasswordError('새 비밀번호는 8자 이상으로 입력해 주세요.'); return; }
    if (newPassword !== confirmPassword) { setPasswordError('새 비밀번호가 서로 일치하지 않습니다.'); return; }
    setPasswordBusy(true); setPasswordError('');
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      closePassword(); setMessage('비밀번호를 변경했습니다. 다음 로그인부터 새 비밀번호를 사용하세요.');
    } catch { setPasswordError('변경하지 못했습니다. 다시 로그인한 뒤 새 비밀번호로 다시 시도해 주세요.'); }
    finally { setPasswordBusy(false); }
  };
  const signInWithGoogle = async () => {
    if (!supabase) return;
    setSignupBusy(true); setSignupMessage('');
    try {
      sessionStorage.setItem('calendar-google-return', '1');
      const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: new URL(import.meta.env.BASE_URL, location.href).href } });
      if (error) throw error;
    } catch { sessionStorage.removeItem('calendar-google-return'); setSignupMessage('구글 로그인을 시작하지 못했어요. 관리자에게 문의해 주세요.'); }
    finally { setSignupBusy(false); }
  };
  useEffect(() => {
    if (!signup || !supabase || sessionStorage.getItem('calendar-google-return') !== '1') return;
    if (oauthCallbackError || !oauthCallbackReceived) {
      sessionStorage.removeItem('calendar-google-return');
      history.replaceState({}, '', `${location.pathname}#/signup`);
      setSignupMessage(oauthCallbackError ? '구글 로그인에 실패했어요. 다시 시도해 주세요.' : '구글 로그인이 완료되지 않았어요. 다시 시도해 주세요.');
      return;
    }
    const complete = (email?: string) => {
      if (!email) return;
      sessionStorage.removeItem('calendar-google-return');
      history.replaceState({}, '', `${location.pathname}#/signup`);
      setSignupMessage(`구글 계정 ${email}으로 로그인했어요. 총관리자에게 이 이메일과 담당 반을 알려 주세요. 이미 승인받았다면 관리자 로그인으로 이동해 주세요.`);
    };
    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => { if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') complete(session?.user.email); });
    return () => subscription.subscription.unsubscribe();
  }, [signup]);
  const grantClassAdmin = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase || !adminScope?.is_super_admin) return;
    setGrantBusy(true);
    try {
      const { error } = await supabase.rpc('grant_calendar_class_admin', { target_email: grantEmail.trim(), target_class: grantClass });
      if (error) throw error;
      setGrantEmail(''); setMessage(`${grantClass} 관리자 권한을 등록했습니다.`);
    } catch { setMessage('권한을 등록하지 못했습니다. 가입 이메일과 이메일 인증 여부, 권한 설정을 확인해 주세요.'); }
    finally { setGrantBusy(false); }
  };
  if (signup) return <main className="grid min-h-dvh place-items-center bg-[#f8faf7] px-6 text-[#20251f]"><div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-sm"><SchoolLogo /><h1 className="mt-7 text-2xl font-bold">관리자 계정 가입</h1><p className="mt-3 text-sm leading-6 text-slate-600">구글 계정으로 로그인한 뒤 총관리자에게 이메일과 반을 알려 주세요. 승인 후 자기 반 일정만 관리할 수 있어요.</p>{signupMessage && <p role="status" className="mt-4 text-sm leading-6">{signupMessage}</p>}{supabase ? <button type="button" onClick={signInWithGoogle} disabled={signupBusy} className="mt-5 min-h-11 w-full rounded-lg !bg-emerald-800 px-4 font-semibold text-white disabled:opacity-50">{signupBusy ? '이동 중…' : 'Google 계정으로 계속하기'}</button> : <p className="mt-4 text-sm">가입 기능을 사용하려면 공유 일정 연결이 필요합니다.</p>}<a href="#/admin" className="mt-5 inline-block text-sm underline">관리자 로그인으로</a></div></main>;
  if (!admin) return <StudentView items={items} status={status} retry={load} />;
  if (authStatus !== 'authorized') return <main className="grid min-h-dvh place-items-center bg-[#f8faf7] px-6 text-[#20251f]">
    <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-sm">
      <SchoolLogo /><h1 className="mt-7 text-2xl font-bold">관리자 로그인</h1>
      {authStatus === 'unconfigured' ? <p className="mt-4 text-sm leading-6 text-slate-600">공유 일정과 관리자 로그인을 사용하려면 먼저 데이터베이스를 연결해야 합니다.</p>
        : authStatus === 'checking' ? <p className="mt-4 text-sm">확인 중입니다.</p>
        : <form onSubmit={signIn} className="mt-5 space-y-4">
          <label className="block text-sm font-medium">이메일<input required type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} className={`${control} mt-2 w-full`} /></label>
          <label className="block text-sm font-medium">비밀번호<input required type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} className={`${control} mt-2 w-full`} /></label>
          {authMessage && <p role="alert" className="text-sm text-red-700">{authMessage}</p>}
          <button disabled={busy} className="min-h-11 w-full rounded-lg bg-emerald-800 px-4 font-semibold text-white disabled:opacity-50">{busy ? '로그인 중…' : '로그인'}</button>
        </form>}
      <a href="#/signup" className="mt-5 block text-sm text-slate-600 underline">구글 계정으로 가입 또는 로그인</a><button onClick={showStudent} className="mt-5 text-sm text-slate-600 underline">학생 화면으로</button>
    </div>
  </main>;
  return <div className="min-h-screen overflow-x-hidden bg-[#f8faf7] font-sans text-[#20251f]">
    <header className="border-b border-[#e9ece7] bg-white">
      <div className="mx-auto flex min-h-16 max-w-[1160px] items-center justify-between gap-3 px-4 sm:px-8">
        <a href={import.meta.env.BASE_URL} onClick={e => { e.preventDefault(); showStudent(); }} aria-label="설화고등학교 학생 화면" className={`flex min-h-11 items-center gap-3 rounded-md ${studentFocus}`}>
          <SchoolLogo symbol /><span className="text-sm font-semibold tracking-tight sm:text-base">설화고등학교</span>
        </a>
        <button onClick={showStudent} className={`flex min-h-11 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-[#626961] hover:bg-[#f4f6f3] ${studentFocus}`}><Icon name="arrow" className="size-4" />학생 화면</button>
      </div>
    </header>
    <main className="mx-auto max-w-[1160px] px-4 py-8 sm:px-8 lg:py-10">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight md:text-[34px]">일정 관리</h1>
        <div className="flex items-center gap-2 text-sm text-slate-600"><Icon name="calendar" />{today.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })}</div>
      </div>
      <div className="mb-7 flex flex-wrap items-start gap-2.5 rounded-lg border border-[#e2e6df] bg-white px-4 py-3 text-sm text-[#515a50]"><Icon name="info" className="mt-0.5 size-4" /><p className="flex-1"><strong className="mr-2 font-semibold">공유 일정 관리</strong>관리자가 저장한 일정은 다른 기기에서도 확인할 수 있습니다.</p><button onClick={() => setChangingPassword(true)} className="shrink-0 underline">비밀번호 변경</button><button onClick={async () => { await supabase?.auth.signOut(); setAuthStatus('signed-out'); }} className="shrink-0 underline">로그아웃</button></div>
      {message && <div role="status" className="mb-5 flex items-center justify-between rounded-lg border border-emerald-200 bg-white p-4 text-sm">{message}<button onClick={() => setMessage('')} className={control} aria-label="알림 닫기"><Icon name="close" /></button></div>}
      {adminScope?.is_super_admin && <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">반 관리자 권한 등록</h2><p className="mt-2 text-sm text-slate-600">친구가 가입하고 이메일 인증을 마친 뒤 이메일과 담당 반을 확인해 등록하세요.</p><form onSubmit={grantClassAdmin} className="mt-4 flex flex-wrap gap-2"><label className="sr-only" htmlFor="grant-email">가입 이메일</label><input id="grant-email" type="email" required value={grantEmail} onChange={e => setGrantEmail(e.target.value)} placeholder="친구의 가입 이메일" className={`${control} min-w-0 flex-1`} /><label className="sr-only" htmlFor="grant-class">담당 반</label><select id="grant-class" value={grantClass} onChange={e => setGrantClass(e.target.value)} className={control}>{classes.slice(2).map(c => <option key={c}>{c}</option>)}</select><button disabled={grantBusy} className={`${control} !bg-emerald-800 text-white disabled:opacity-50`}>{grantBusy ? '등록 중…' : '권한 등록'}</button></form></section>}
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">{[['전체 일정', items.length], ['공통 일정', items.filter(s => s.class_tag === '공통').length], ['학급별 일정', items.filter(s => s.class_tag !== '공통').length], ['예시 데이터', items.filter(s => s.sample).length]].map(([label, count]) => <div key={label} className="rounded-xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-600">{label}</p><p className="mt-3 text-3xl font-semibold">{count}<span className="ml-1 text-sm font-normal text-slate-600">개</span></p></div>)}</div>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-slate-600">{classes.slice(2).map(c => `${c} ${items.filter(s => s.class_tag === c).length}개`).join(' · ')}</p><div className="flex gap-2"><button onClick={() => setBackup(true)} className={`${control} flex items-center gap-2`}><Icon name="download" />JSON 백업</button><button onClick={newItem} className={`${control} flex items-center gap-2 border-emerald-800 !bg-emerald-800 text-white`}><Icon name="plus" />새 일정 등록</button></div></div>
      <section aria-label="일정 검색 및 필터" className="mb-7 rounded-xl border border-slate-200 bg-white p-5 lg:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1 rounded-lg bg-[#f3f5f4] p-1">{classes.map(c => <button key={c} aria-pressed={classFilter === c} onClick={() => setClassFilter(c)} className={`min-h-11 rounded-md px-5 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-emerald-600 ${classFilter === c ? 'bg-emerald-800 text-white shadow-sm' : 'text-slate-600 hover:bg-white'}`}>{c}</button>)}</div>
          <div className="relative w-full lg:w-[340px]"><span className="absolute left-3 top-3 text-slate-500"><Icon name="search" /></span><input value={query} onChange={e => setQuery(e.target.value)} aria-label="일정 제목 및 내용 검색" placeholder="어떤 일정을 찾고 있나요?" className={`${control} w-full bg-[#fcfdfc] pl-10`} /></div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-slate-100 pt-4"><span className="mr-2 text-sm font-semibold text-slate-700">카테고리</span>{categories.map((c, i) => <button key={c} aria-pressed={categoryFilter.includes(c)} onClick={() => toggleCategory(c)} className={`flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm focus-visible:ring-2 focus-visible:ring-emerald-600 ${categoryFilter.includes(c) ? 'border-emerald-700 bg-emerald-50' : 'border-transparent text-slate-600 hover:bg-slate-50'}`}><span className={`h-2 w-2 rounded-full ${dots[i]}`} />{c}</button>)}{(query || categoryFilter.length > 0 || classFilter !== '전체') && <button className={`${control} ml-auto border-0 text-slate-600`} onClick={() => { setQuery(''); setCategoryFilter([]); setClassFilter('전체'); }}>초기화</button>}</div>
      </section>
      {status === 'loading' ? <p role="status" className="p-10 text-center">일정을 불러오는 중입니다.</p> : status === 'error' ? <div role="alert" className="rounded-xl border border-red-200 bg-white p-8 text-center"><p>저장된 일정을 불러오지 못했습니다. 데이터 형식을 확인해 주세요.</p><button onClick={load} className={`${control} mt-4`}>다시 시도</button></div> :
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:p-6"><div className="mb-5 flex items-center justify-between"><h2 className="text-lg font-bold">등록된 일정 <span className="ml-2 text-sm font-normal text-slate-600">{filtered.length}개</span></h2><span className="text-sm text-slate-600">날짜순</span></div><div className="overflow-x-auto"><table className="w-full min-w-[750px] text-left text-sm"><thead className="border-y border-slate-200 bg-slate-50 text-slate-600"><tr>{['일정 / 카테고리', '날짜', '대상', '최종 수정', '관리'].map(h => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead><tbody>{filtered.map(s => <tr key={s.id} className="border-b border-slate-100"><td className="p-3"><button onClick={() => setDetail(s)} className="min-h-11 text-left font-semibold hover:text-emerald-800">{s.title}</button><div className="flex items-center gap-2"><Badge item={s} />{s.sample && <span className="text-xs text-slate-600">예시</span>}</div></td><td className="p-3">{dateRange(s)}</td><td className="p-3">{s.class_tag}</td><td className="p-3">{new Date(s.updated_at).toLocaleString('ko-KR')}</td><td className="p-3"><div className="flex gap-2">{canManage(s.class_tag) && <><button onClick={() => setForm({ ...s })} className={control}>수정</button><button onClick={() => setDeleting(s)} className={`${control} text-red-700`}>삭제</button></>}</div></td></tr>)}</tbody></table>{!filtered.length && <p className="py-12 text-center text-sm text-slate-600">검색 조건에 맞는 일정이 없습니다.</p>}</div><div className="mt-6 rounded-lg bg-slate-50 p-4"><h3 className="mb-3 text-sm font-bold">최근 등록 및 수정</h3>{[...items].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 3).map(s => <button key={s.id} onClick={() => setDetail(s)} className="flex min-h-11 w-full items-center justify-between gap-4 text-left text-sm"><span>{s.title}</span><span className="shrink-0 text-xs text-slate-600">{new Date(s.updated_at).toLocaleDateString('ko-KR')}</span></button>)}</div></section>
      }
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600"><div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-700" />공유 일정<span className="mx-1">·</span>전체 {items.length}개 일정 · 예시 {items.filter(s => s.sample).length}개</div><span>실제 학교 공지는 학교의 공식 안내를 확인해 주세요.</span></div>
    </main>
    {detail && <Dialog title={detail.title} close={() => setDetail(null)}><div className="mb-5 flex flex-wrap items-center gap-2"><Badge item={detail} /><span className="text-sm">{detail.class_tag}</span>{detail.sample && <span className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-600">테스트용 예시 데이터</span>}</div><p className="flex items-center gap-2 text-sm"><Icon name="calendar" />{dateRange(detail)}</p><p className="my-6 whitespace-pre-wrap text-sm leading-7">{detail.description}</p>{detail.image_url && <Attachment src={detail.image_url} />}<p className="border-t border-slate-100 pt-4 text-xs text-slate-600">최종 수정: {new Date(detail.updated_at).toLocaleString('ko-KR')}</p></Dialog>}
    {form && <Dialog title={items.some(s => s.id === form.id) ? '일정 수정' : '새 일정 등록'} close={() => setForm(null)}><form onSubmit={save} className="space-y-4">{form.sample && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">이 일정은 수정 후에도 예시 데이터로 유지됩니다.</p>}<label className="block text-sm font-medium">일정 제목 *<input autoComplete="off" required maxLength={120} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} className={`${control} mt-2 w-full`} /></label><div className="grid grid-cols-2 gap-3"><label className="block text-sm font-medium">시작일 *<input type="date" required value={form.date} onChange={e => setForm({ ...form, date: e.target.value, end_date: form.end_date && form.end_date < e.target.value ? null : form.end_date })} className={`${control} mt-2 w-full min-w-0`} /></label><label className="block text-sm font-medium">대상 학급 *<select value={form.class_tag} onChange={e => setForm({ ...form, class_tag: e.target.value })} className={`${control} mt-2 w-full`}>{(adminScope?.is_super_admin ? classes.slice(1) : classes.slice(2).filter(c => c === adminScope?.class_tag)).map(c => <option key={c}>{c}</option>)}</select></label></div><label className="block text-sm font-medium">종료일 (선택)<input type="date" min={form.date} value={form.end_date || ''} onChange={e => setForm({ ...form, end_date: e.target.value || null })} className={`${control} mt-2 w-full`} /><span className="mt-1 block text-xs font-normal text-slate-500">며칠에 걸친 일정이면 마지막 날짜를 선택해 주세요.</span></label><label className="block text-sm font-medium">카테고리 *<select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} className={`${control} mt-2 w-full`}>{categories.map(c => <option key={c}>{c}</option>)}</select></label><label className="block text-sm font-medium">상세 설명 *<textarea required rows={4} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} className={`${control} mt-2 w-full py-3`} /></label><label className="block text-sm font-medium">이미지 첨부 (선택)<input type="file" accept="image/png,image/jpeg,image/webp" className={`${control} mt-2 w-full py-2`} onChange={e => { const file = e.target.files?.[0]; if (!file) return; if (file.size > 2 * 1024 * 1024) { setMessage('이미지는 2MB 이하로 선택해 주세요.'); e.target.value = ''; return; } const reader = new FileReader(); reader.onload = () => setForm(f => f ? { ...f, image_url: String(reader.result) } : f); reader.onerror = () => setMessage('이미지를 읽지 못했습니다.'); reader.readAsDataURL(file); }} /></label>{form.image_url && <><Attachment src={form.image_url} /><button type="button" className={control} onClick={() => setForm({ ...form, image_url: '' })}>첨부 제거</button></>}<p className="text-xs text-slate-600">* 필수 항목 · 저장한 일정은 공유됩니다.</p><div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" onClick={() => setForm(null)} className={control}>취소</button><button type="submit" className={`${control} border-emerald-800 !bg-emerald-800 text-white`}>일정 저장</button></div></form></Dialog>}
    {deleting && <Dialog title="일정을 삭제할까요?" close={() => setDeleting(null)}><p className="text-sm leading-7">‘{deleting.title}’ 일정을 삭제합니다. 삭제한 일정은 복구할 수 없습니다.</p><div className="mt-6 flex justify-end gap-2"><button onClick={() => setDeleting(null)} className={control}>취소</button><button onClick={remove} className={`${control} border-red-700 !bg-red-700 text-white`}>삭제하기</button></div></Dialog>}
    {changingPassword && <Dialog title="비밀번호 변경" close={closePassword}><form onSubmit={changePassword} className="space-y-4"><label className="block text-sm font-medium">새 비밀번호<input type="password" autoComplete="new-password" required minLength={8} value={newPassword} onChange={e => setNewPassword(e.target.value)} className={`${control} mt-2 w-full`} /></label><label className="block text-sm font-medium">새 비밀번호 확인<input type="password" autoComplete="new-password" required minLength={8} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className={`${control} mt-2 w-full`} /></label><p className="text-xs text-slate-600">8자 이상 입력해 주세요.</p>{passwordError && <p role="alert" className="text-sm text-red-700">{passwordError}</p>}<div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" onClick={closePassword} className={control}>취소</button><button type="submit" disabled={passwordBusy} className={`${control} border-emerald-800 !bg-emerald-800 text-white disabled:opacity-50`}>{passwordBusy ? '변경 중…' : '비밀번호 변경'}</button></div></form></Dialog>}
    {backup && <Dialog title="일정 데이터 백업" close={() => setBackup(false)}><p className="text-sm leading-7">전체 <strong>{items.length}개</strong> 일정(예시 {items.filter(s => s.sample).length}개 포함)을 JSON으로 내보냅니다. 첨부 이미지와 모든 데이터 필드가 포함됩니다.</p><div className="mt-6 flex justify-end gap-2"><button onClick={() => setBackup(false)} className={control}>취소</button><button onClick={exportData} className={`${control} border-emerald-800 !bg-emerald-800 text-white`}>JSON 다운로드</button></div></Dialog>}
  </div>;
}
