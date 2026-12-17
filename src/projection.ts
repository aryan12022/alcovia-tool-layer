import {DateTime} from 'luxon';
import {isWinterBreak, toIstDateTime} from './clock';
import {DataStore} from './store';
import {Faq, ProgressLog, Roadmap, Role, Session, Student} from './types';

export function projectStudent(student: Student) {
  return {
    student_id: student.student_id,
    name: student.name,
    grade: student.grade,
    coach_id: student.coach_id,
    status: student.status,
  };
}

export function projectSession(session: Session, role: Role, now: DateTime) {
  const startDt = toIstDateTime(session.start);
  const effectiveStatus =
    session.status === 'scheduled' && startDt <= now
      ? 'unconfirmed'
      : session.status;

  const projected: Record<string, unknown> = {
    session_id: session.session_id,
    student_id: session.student_id,
    type: session.type,
    mentor_name: session.mentor_name,
    start: session.start,
    duration_min: session.duration_min,
    status: effectiveStatus,
    summary: session.summary_for_family ?? null,
  };

  // D2: Coaches may see internal_note; teens and parents never see it.
  if (role === 'coach' && session.internal_note) {
    projected.internal_note = session.internal_note;
  }

  // D5: Warn if a scheduled session falls during winter break (e.g., S068 on 2027-01-03).
  if (session.status === 'scheduled' && isWinterBreak(startDt)) {
    projected.warnings = [
      'Session is scheduled during the winter break (30 Dec - 3 Jan).',
    ];
  }

  return projected;
}

export function projectRoadmap(
  roadmap: Roadmap,
  now: DateTime,
  store: DataStore,
) {
  const todayIst = now.toISODate()!;
  const goals = roadmap.goals.map(g => ({
    goal_id: g.goal_id,
    title: g.title,
    milestones: g.milestones.map(m => {
      const projected: Record<string, unknown> = {
        milestone_id: m.milestone_id,
        title: m.title,
        status: m.status,
        due_date: m.due_date,
      };
      if (m.status !== 'done' && m.due_date < todayIst) {
        projected.overdue = true;
      }
      return projected;
    }),
  }));

  const result: Record<string, unknown> = {
    student_id: roadmap.student_id,
    updated_at: roadmap.updated_at,
    goals,
  };

  // D5: Surface data contradiction if a newer progress log marks a "done" milestone as still pending.
  const studentLogs = store.progressLogs.filter(
    l => l.student_id === roadmap.student_id && l.date > roadmap.updated_at,
  );
  const warnings: string[] = [];
  for (const goal of roadmap.goals) {
    for (const m of goal.milestones) {
      if (m.status !== 'done') continue;
      const titleLower = m.title.toLowerCase();
      const contradictingLog = studentLogs.find(
        l =>
          l.text.toLowerCase().includes(titleLower) &&
          /(pending|not submitted|incomplete)/i.test(l.text),
      );
      if (contradictingLog) {
        warnings.push(
          `Progress log ${contradictingLog.log_id} (${contradictingLog.date}) reports "${m.title}" as still pending, contradicting the roadmap (${roadmap.updated_at}).`,
        );
      }
    }
  }
  if (warnings.length > 0) {
    result.warnings = warnings;
  }

  return result;
}

export function projectProgressLog(log: ProgressLog) {
  return {
    log_id: log.log_id,
    student_id: log.student_id,
    date: log.date,
    text: log.text,
  };
}

export function projectFaq(faq: Faq) {
  return {
    faq_id: faq.faq_id,
    question: faq.question,
    answer: faq.answer,
    updated_at: faq.updated_at,
  };
}
