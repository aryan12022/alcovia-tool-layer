import fs from 'node:fs';
import path from 'node:path';
import {DateTime} from 'luxon';
import {
  normalizeDateString,
  toIstDateTime,
  toIstIso,
} from './clock';
import {
  Coach,
  Faq,
  Meta,
  Parent,
  ProgressLog,
  Roadmap,
  Session,
  Student,
} from './types';

export interface StoreOptions {
  dataDir?: string;
  actionsLogPath?: string;
}

export class DataStore {
  readonly dataDir: string;
  readonly actionsLogPath: string;

  meta!: Meta;
  now!: DateTime;

  students: Student[] = [];
  studentsById = new Map<string, Student>();

  parents: Parent[] = [];
  parentsById = new Map<string, Parent>();

  coaches: Coach[] = [];
  coachesById = new Map<string, Coach>();

  roadmapsByStudentId = new Map<string, Roadmap>();

  sessions: Session[] = [];
  sessionsById = new Map<string, Session>();

  progressLogs: ProgressLog[] = [];
  faqs: Faq[] = [];

  private rescheduleCounts = new Map<string, number>();
  private taskCounter = 0;
  private feedbackCounter = 0;

  constructor(options: StoreOptions = {}) {
    this.dataDir = options.dataDir ?? path.join(__dirname, '..', 'data');
    this.actionsLogPath =
      options.actionsLogPath ?? path.join(__dirname, '..', 'actions_log.jsonl');
    this.load();
  }

  private readJson<T>(filename: string): T {
    const raw = fs.readFileSync(path.join(this.dataDir, filename), 'utf8');
    return JSON.parse(raw) as T;
  }

  load(): void {
    this.meta = this.readJson<Meta>('meta.json');
    this.now = toIstDateTime(this.meta.now);

    // 1. Students (trim names like " aarav khanna")
    const rawStudents = this.readJson<Student[]>('students.json');
    this.students = rawStudents.map(s => ({
      ...s,
      student_id: s.student_id.trim().toUpperCase(),
      name: s.name.trim(),
      coach_id: s.coach_id.trim().toUpperCase(),
      parent_ids: s.parent_ids.map(id => id.trim().toUpperCase()),
    }));
    this.studentsById = new Map(this.students.map(s => [s.student_id, s]));

    // 2. Parents
    const rawParents = this.readJson<Parent[]>('parents.json');
    this.parents = rawParents.map(p => ({
      ...p,
      parent_id: p.parent_id.trim().toUpperCase(),
      name: p.name.trim(),
      student_ids: p.student_ids.map(id => id.trim().toUpperCase()),
    }));
    this.parentsById = new Map(this.parents.map(p => [p.parent_id, p]));

    // 3. Coaches
    const rawCoaches = this.readJson<Coach[]>('coaches.json');
    this.coaches = rawCoaches.map(c => ({
      ...c,
      coach_id: c.coach_id.trim().toUpperCase(),
      name: c.name.trim(),
      student_ids: c.student_ids.map(id => id.trim().toUpperCase()),
    }));
    this.coachesById = new Map(this.coaches.map(c => [c.coach_id, c]));

    // 4. Roadmaps
    const rawRoadmaps = this.readJson<Roadmap[]>('roadmaps.json');
    this.roadmapsByStudentId = new Map(
      rawRoadmaps.map(r => [r.student_id.trim().toUpperCase(), structuredClone(r)]),
    );

    // 5. Sessions (dedupe by session_id, normalize start to +05:30, normalize empty strings to null)
    const rawSessions = this.readJson<Session[]>('sessions.json');
    const seenSessions = new Set<string>();
    this.sessions = [];
    for (const s of rawSessions) {
      const id = s.session_id.trim().toUpperCase();
      if (seenSessions.has(id)) continue;
      seenSessions.add(id);

      const normalized: Session = {
        ...s,
        session_id: id,
        student_id: s.student_id.trim().toUpperCase(),
        mentor_id: s.mentor_id.trim().toUpperCase(),
        start: toIstIso(toIstDateTime(s.start)),
        internal_note:
          s.internal_note && s.internal_note.trim() !== ''
            ? s.internal_note
            : null,
        summary_for_family:
          s.summary_for_family && s.summary_for_family.trim() !== ''
            ? s.summary_for_family
            : null,
      };
      this.sessions.push(normalized);
    }
    this.sessionsById = new Map(this.sessions.map(s => [s.session_id, s]));

    // 6. Progress logs (normalize student_id & mixed dates, sort chronologically)
    const rawLogs = this.readJson<ProgressLog[]>('progress_logs.json');
    this.progressLogs = [];
    for (const log of rawLogs) {
      const normalizedDate = normalizeDateString(log.date);
      if (!normalizedDate) continue;
      this.progressLogs.push({
        ...log,
        log_id: log.log_id.trim().toUpperCase(),
        student_id: log.student_id.trim().toUpperCase(),
        date: normalizedDate,
        logged_by: log.logged_by.trim().toUpperCase(),
      });
    }
    this.progressLogs.sort((a, b) => {
      const cmp = a.date.localeCompare(b.date);
      return cmp !== 0 ? cmp : a.log_id.localeCompare(b.log_id);
    });

    // 7. FAQs (deduplicate identical questions keeping the most recent updated_at)
    const rawFaqs = this.readJson<Faq[]>('faqs.json');
    const latestByQuestion = new Map<string, Faq>();
    for (const faq of rawFaqs) {
      const key = faq.question.trim().toLowerCase();
      const existing = latestByQuestion.get(key);
      if (!existing || faq.updated_at > existing.updated_at) {
        latestByQuestion.set(key, faq);
      }
    }
    this.faqs = Array.from(latestByQuestion.values());

    this.rescheduleCounts.clear();
    this.taskCounter = 0;
    this.feedbackCounter = 0;
  }

  reset(): void {
    this.load();
    fs.writeFileSync(this.actionsLogPath, '', 'utf8');
  }

  getRescheduleCount(studentId: string, yearMonth: string): number {
    return this.rescheduleCounts.get(`${studentId}:${yearMonth}`) ?? 0;
  }

  incrementRescheduleCount(studentId: string, yearMonth: string): void {
    const key = `${studentId}:${yearMonth}`;
    this.rescheduleCounts.set(key, (this.rescheduleCounts.get(key) ?? 0) + 1);
  }

  nextTaskId(): string {
    this.taskCounter += 1;
    return `T-${String(this.taskCounter).padStart(4, '0')}`;
  }

  nextFeedbackId(): string {
    this.feedbackCounter += 1;
    return `FB-${String(this.feedbackCounter).padStart(4, '0')}`;
  }

  appendActionLog(record: Record<string, unknown>): void {
    fs.appendFileSync(this.actionsLogPath, JSON.stringify(record) + '\n', 'utf8');
  }
}
