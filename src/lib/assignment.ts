import { Member, Couple, MustTogether, Team, AssignmentResult } from '@/types';

interface AssignmentInput {
  members: Member[];
  couples: Couple[];
  mustTogether: MustTogether[];
  totalTeams: number;
}

// Union-Find for building together groups
function buildTogetherGroups(mustTogether: MustTogether[]): Set<string>[] {
  const parent = new Map<string, string>();

  function find(x: string): string {
    if (!parent.has(x)) parent.set(x, x);
    if (parent.get(x) !== x) {
      parent.set(x, find(parent.get(x)!));
    }
    return parent.get(x)!;
  }

  function union(x: string, y: string) {
    const px = find(x);
    const py = find(y);
    if (px !== py) parent.set(px, py);
  }

  for (const { person1Id, person2Id } of mustTogether) {
    union(person1Id, person2Id);
  }

  const groups = new Map<string, Set<string>>();
  for (const id of parent.keys()) {
    const root = find(id);
    if (!groups.has(root)) groups.set(root, new Set());
    groups.get(root)!.add(id);
  }

  return Array.from(groups.values()).filter((g) => g.size > 1);
}

// Check if member can be assigned to team
function canAssignToTeam(
  team: Team,
  member: Member,
  couples: Couple[]
): boolean {
  // 1. Check former teammates (문자열 비교 - "2-1" 같은 형식도 지원)
  if (member.originalTeam) {
    const hasFormerTeammate = team.members.some(
      (m) => m.originalTeam === member.originalTeam && m.id !== member.id
    );
    if (hasFormerTeammate) return false;
  }

  // 2. Check couples
  for (const couple of couples) {
    const isInCouple =
      couple.person1Id === member.id || couple.person2Id === member.id;
    if (!isInCouple) continue;

    const partnerId =
      couple.person1Id === member.id ? couple.person2Id : couple.person1Id;
    if (team.members.some((m) => m.id === partnerId)) {
      return false;
    }
  }

  return true;
}

// Global target distributions (will be set before assignment)
let targetGradePerTeam: Record<number, number> = {};
let targetMalePerTeam = 0;
let targetFemalePerTeam = 0;
let targetActivePerTeam = 0; // 80% 이상
let targetMidPerTeam = 0; // 50% 이상 80% 미만

export function setTargetDistributions(members: Member[], totalTeams: number) {
  // Calculate total by grade
  const gradeCount: Record<number, number> = {1:0, 2:0, 3:0, 4:0, 5:0};
  let maleCount = 0;
  let femaleCount = 0;
  let activeCount = 0;
  let midCount = 0;

  members.forEach(m => {
    gradeCount[m.grade] = (gradeCount[m.grade] || 0) + 1;
    if (m.gender === '남') maleCount++;
    else femaleCount++;
    if (m.attendance >= 80) activeCount++;
    else if (m.attendance >= 50) midCount++;
  });

  // Target per team
  targetGradePerTeam = {};
  for (let g = 1; g <= 5; g++) {
    targetGradePerTeam[g] = gradeCount[g] / totalTeams;
  }
  targetMalePerTeam = maleCount / totalTeams;
  targetFemalePerTeam = femaleCount / totalTeams;
  targetActivePerTeam = activeCount / totalTeams;
  targetMidPerTeam = midCount / totalTeams;
}

// Calculate team score (lower is better)
function calculateTeamScore(team: Team, member: Member): number {
  const teamMembers = team.members;

  // 1. Team size (prefer smaller teams) - high weight
  const sizeScore = teamMembers.length * 15;

  // 2. Gender balance - compare to target
  const currentMale = teamMembers.filter((m) => m.gender === '남').length;
  const currentFemale = teamMembers.filter((m) => m.gender === '여').length;
  const newMale = currentMale + (member.gender === '남' ? 1 : 0);
  const newFemale = currentFemale + (member.gender === '여' ? 1 : 0);
  const genderScore = (Math.abs(newMale - targetMalePerTeam) + Math.abs(newFemale - targetFemalePerTeam)) * 8;

  // 3. Grade distribution - prioritize teams that don't have this grade yet
  const currentGradeCount: Record<number, number> = {1:0, 2:0, 3:0, 4:0, 5:0};
  teamMembers.forEach((m) => {
    currentGradeCount[m.grade] = (currentGradeCount[m.grade] || 0) + 1;
  });
  const memberGradeCount = currentGradeCount[member.grade] || 0;
  const gradeTarget = targetGradePerTeam[member.grade] || 0;

  let gradeScore = 0;
  if (memberGradeCount === 0 && gradeTarget > 0) {
    // Bonus for adding first member of this grade to team (negative = good)
    gradeScore = -15;
  } else if (memberGradeCount >= Math.ceil(gradeTarget)) {
    // Heavy penalty if already at or over target for this grade
    gradeScore = (memberGradeCount - gradeTarget + 1) * 25;
  } else {
    // Small penalty based on how close to target
    gradeScore = memberGradeCount * 5;
  }

  // 4. Attendance balance - distribute high attendance (80%+) and mid attendance (50-80%) evenly
  const currentActive = teamMembers.filter(m => m.attendance >= 80).length;
  const currentMid = teamMembers.filter(m => m.attendance >= 50 && m.attendance < 80).length;
  const isActive = member.attendance >= 80;
  const isMid = member.attendance >= 50 && member.attendance < 80;

  let attendanceScore = 0;
  if (isActive) {
    if (currentActive === 0 && targetActivePerTeam > 0) {
      // Bonus for adding first active member to team
      attendanceScore = -20;
    } else if (currentActive >= Math.ceil(targetActivePerTeam)) {
      // Heavy penalty if already at or over target
      attendanceScore = (currentActive - targetActivePerTeam + 1) * 25;
    } else {
      // Small penalty based on how close to target
      attendanceScore = currentActive * 3;
    }
  } else if (isMid) {
    if (currentMid === 0 && targetMidPerTeam > 0) {
      // Bonus for adding first mid member to team
      attendanceScore = -15;
    } else if (currentMid >= Math.ceil(targetMidPerTeam)) {
      // Penalty if already at or over target
      attendanceScore = (currentMid - targetMidPerTeam + 1) * 20;
    } else {
      attendanceScore = currentMid * 3;
    }
  }

  // Add small random factor to break ties
  const randomFactor = Math.random() * 2;

  return sizeScore + genderScore + gradeScore + attendanceScore + randomFactor;
}

// Shuffle array randomly
function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

// Find best team for a member
function findBestTeam(
  teams: Team[],
  member: Member,
  couples: Couple[]
): Team | null {
  let bestTeam: Team | null = null;
  let bestScore = Infinity;

  // Shuffle teams to avoid always filling in order
  const shuffledTeams = shuffleArray(teams);

  for (const team of shuffledTeams) {
    if (!canAssignToTeam(team, member, couples)) continue;

    const score = calculateTeamScore(team, member);
    if (score < bestScore) {
      bestScore = score;
      bestTeam = team;
    }
  }

  return bestTeam;
}

// Find best team for a group
function findBestTeamForGroup(
  teams: Team[],
  groupMembers: Member[],
  couples: Couple[]
): Team | null {
  let bestTeam: Team | null = null;
  let bestScore = Infinity;

  // Shuffle teams to avoid always filling in order
  const shuffledTeams = shuffleArray(teams);

  for (const team of shuffledTeams) {
    const canFit = groupMembers.every((m) => canAssignToTeam(team, m, couples));
    if (!canFit) continue;

    const score = groupMembers.reduce(
      (sum, m) => sum + calculateTeamScore(team, m),
      0
    );
    if (score < bestScore) {
      bestScore = score;
      bestTeam = team;
    }
  }

  return bestTeam;
}

export function runAssignment(input: AssignmentInput): AssignmentResult {
  const { members, couples, mustTogether, totalTeams } = input;
  const warnings: string[] = [];

  // Set target distributions for balanced assignment
  setTargetDistributions(members, totalTeams);

  // Get leaders
  const leaders = members.filter((m) => m.isLeader);
  if (leaders.length !== totalTeams) {
    warnings.push(`조장이 ${leaders.length}명입니다. ${totalTeams}명이 필요합니다.`);
  }

  // Step 1: Initialize teams with leaders
  const teams: Team[] = [];
  for (let i = 0; i < totalTeams; i++) {
    const leader = leaders[i] || null;
    teams.push({
      id: i + 1,
      leader,
      subLeaders: [],  // 조당 2명의 부조장
      members: leader ? [leader] : [],
    });
  }

  // Step 2: Apply manual assignments first (including sub-leaders)
  const manuallyAssigned = new Set<string>(leaders.map((l) => l.id));

  for (const member of members) {
    if (member.assignedTeam && !manuallyAssigned.has(member.id)) {
      const team = teams[member.assignedTeam - 1];
      if (team && canAssignToTeam(team, member, couples)) {
        team.members.push(member);
        manuallyAssigned.add(member.id);
        // If this is a sub-leader and team has less than 2 sub-leaders, add to sub-leaders
        if (member.isSubLeader && team.subLeaders.length < 2) {
          team.subLeaders.push(member);
        }
      }
    }
  }

  // Step 3: Assign remaining sub-leaders who weren't manually placed (2명씩 배치)
  const subLeaders = members.filter((m) => m.isSubLeader && !m.isLeader && !manuallyAssigned.has(m.id));

  for (const subLeader of subLeaders) {
    // Find a team with less than 2 sub-leaders
    const teamNeedingSubLeader = teams.find(t => t.subLeaders.length < 2 && canAssignToTeam(t, subLeader, couples));
    if (teamNeedingSubLeader) {
      teamNeedingSubLeader.subLeaders.push(subLeader);
      teamNeedingSubLeader.members.push(subLeader);
      manuallyAssigned.add(subLeader.id);
    }
  }

  // Step 4: Build and assign together groups
  const togetherGroups = buildTogetherGroups(mustTogether);

  for (const group of togetherGroups) {
    const groupMembers = Array.from(group)
      .map((id) => members.find((m) => m.id === id))
      .filter((m): m is Member => m !== undefined && !manuallyAssigned.has(m.id));

    if (groupMembers.length === 0) continue;

    const bestTeam = findBestTeamForGroup(teams, groupMembers, couples);
    if (bestTeam) {
      for (const member of groupMembers) {
        bestTeam.members.push(member);
        manuallyAssigned.add(member.id);
      }
    } else {
      warnings.push(
        `함께 배치 그룹을 배치할 수 없습니다: ${groupMembers.map((m) => m.name).join(', ')}`
      );
    }
  }

  // Step 5: Assign remaining members - group by grade and distribute evenly
  const remainingMembers = members
    .filter((m) => !manuallyAssigned.has(m.id));

  // Group by grade
  const byGrade: Record<number, Member[]> = {1:[], 2:[], 3:[], 4:[], 5:[]};
  remainingMembers.forEach(m => {
    byGrade[m.grade].push(m);
  });

  // Shuffle each grade first, then sort by attendance (high first)
  // This ensures randomness among members with similar attendance
  for (let g = 1; g <= 5; g++) {
    byGrade[g] = shuffleArray(byGrade[g]);
    byGrade[g].sort((a, b) => b.attendance - a.attendance);
  }

  // Round-robin by grade to ensure even distribution
  let hasMore = true;
  while (hasMore) {
    hasMore = false;
    for (let g = 1; g <= 5; g++) {
      if (byGrade[g].length > 0) {
        hasMore = true;
        const member = byGrade[g].shift()!;
        const bestTeam = findBestTeam(teams, member, couples);
        if (bestTeam) {
          bestTeam.members.push(member);
        } else {
          const smallestTeam = teams.reduce((min, t) =>
            t.members.length < min.members.length ? t : min
          );
          smallestTeam.members.push(member);
          warnings.push(
            `${member.name}을(를) 제약조건 무시하고 ${smallestTeam.id}조에 배치했습니다.`
          );
        }
      }
    }
  }

  // Update assigned teams
  for (const team of teams) {
    for (const member of team.members) {
      member.assignedTeam = team.id;
    }
  }

  return { teams, warnings };
}
