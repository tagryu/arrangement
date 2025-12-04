export interface Member {
  id: string;
  name: string;
  gender: '남' | '여';
  birthYear: number;
  contact?: string;
  attendance: number;
  originalTeam: string | null;
  assignedTeam: number | null;
  isLeader: boolean;
  isSubLeader: boolean;
  grade: number;
}

export interface Couple {
  id: string;
  person1Id: string;
  person2Id: string;
}

export interface MustTogether {
  id: string;
  person1Id: string;
  person2Id: string;
}

export interface Team {
  id: number;
  leader: Member | null;
  subLeaders: Member[];  // 조당 2명의 부조장
  members: Member[];
}

export interface AssignmentResult {
  teams: Team[];
  warnings: string[];
}

export function calculateGrade(birthYear: number): number {
  const currentYear = new Date().getFullYear();
  const age = currentYear - birthYear;

  if (age <= 19) return 1;
  if (age <= 24) return 2;
  if (age <= 29) return 3;
  if (age <= 34) return 4;
  return 5;
}

export function getGradeLabel(grade: number): string {
  const labels: Record<number, string> = {
    1: '1학년',
    2: '2학년',
    3: '3학년',
    4: '4학년',
    5: '5학년',
  };
  return labels[grade] || '기타';
}
