import * as XLSX from 'xlsx';
import { Member } from '@/types';

interface RawRow {
  [key: string]: string | number | undefined;
}

const columnKeywords: Record<string, string[]> = {
  originalTeam: ['기존 조', '기존조', '조'],
  grade: ['학년'],
  name: ['이름', '성명'],
  gender: ['성별'],
  attendance: ['출석', '참석'],
  role: ['역할'],
};

// Parse original team - handle date format like "2월 2일" -> "2-2"
function parseOriginalTeam(value: string | number | undefined): string | null {
  if (value === undefined || value === null || value === '') return null;

  const str = String(value).trim();
  if (!str) return null;

  // Check if it looks like a date "X월 Y일" or "X월Y일"
  const dateMatch = str.match(/(\d+)월\s*(\d+)일?/);
  if (dateMatch) {
    const result = `${dateMatch[1]}-${dateMatch[2]}`;
    console.log(`날짜 형식 변환: "${str}" -> "${result}"`);
    return result;
  }

  // Check for date formats like "2/2", "02/02", "2025-02-02", etc.
  const slashDateMatch = str.match(/^(\d{1,2})\/(\d{1,2})(?:\/\d+)?$/);
  if (slashDateMatch) {
    const result = `${parseInt(slashDateMatch[1])}-${parseInt(slashDateMatch[2])}`;
    console.log(`슬래시 날짜 형식 변환: "${str}" -> "${result}"`);
    return result;
  }

  // Check if it's an Excel serial date number (e.g., 44928 for a date)
  const num = Number(str);
  if (!isNaN(num) && num > 100 && num < 100000) {
    // This might be an Excel date serial, try to convert
    // Excel dates: days since 1900-01-01 (with a bug for 1900 leap year)
    const date = new Date((num - 25569) * 86400 * 1000);
    if (!isNaN(date.getTime())) {
      const month = date.getMonth() + 1;
      const day = date.getDate();
      const result = `${month}-${day}`;
      console.log(`엑셀 시리얼 날짜 변환: "${str}" -> "${result}"`);
      return result;
    }
  }

  return str;
}

function findColumn(headers: string[], keywords: string[]): string | null {
  // 키워드가 긴 것부터 먼저 매칭 (더 정확한 매칭 우선)
  const sortedKeywords = [...keywords].sort((a, b) => b.length - a.length);

  for (const keyword of sortedKeywords) {
    for (const header of headers) {
      // 공백 제거 후 비교도 시도
      if (header.includes(keyword) || header.replace(/\s/g, '').includes(keyword.replace(/\s/g, ''))) {
        return header;
      }
    }
  }
  return null;
}

export function parseExcel(file: ArrayBuffer): Member[] {
  // cellDates: false로 날짜 변환 방지, raw: true로 원본 값 유지
  const workbook = XLSX.read(file, { type: 'array', cellDates: false, raw: true });
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];
  // rawNumbers: false로 숫자 변환 방지
  const data = XLSX.utils.sheet_to_json<RawRow>(worksheet, { defval: '', rawNumbers: false });

  if (data.length === 0) {
    throw new Error('엑셀 파일에 데이터가 없습니다.');
  }

  const headers = Object.keys(data[0]);
  console.log('엑셀 헤더:', headers);
  console.log('첫번째 행:', data[0]);

  const columns = {
    originalTeam: findColumn(headers, columnKeywords.originalTeam),
    grade: findColumn(headers, columnKeywords.grade),
    name: findColumn(headers, columnKeywords.name),
    gender: findColumn(headers, columnKeywords.gender),
    attendance: findColumn(headers, columnKeywords.attendance),
    role: findColumn(headers, columnKeywords.role),
  };

  console.log('매핑된 컬럼:', columns);

  if (!columns.name || !columns.gender || !columns.grade) {
    throw new Error('필수 컬럼이 없습니다: 이름, 성별, 학년');
  }

  const members: Member[] = data.map((row, index) => {
    const grade = Number(row[columns.grade!]) || 1;
    const role = columns.role ? String(row[columns.role] || '').trim() : '';

    return {
      id: `member-${index + 1}`,
      name: String(row[columns.name!] || '').trim(),
      gender: String(row[columns.gender!] || '남').trim() as '남' | '여',
      birthYear: 2025 - (18 + (grade - 1) * 5), // 학년에서 대략적인 출생연도 역산
      attendance: columns.attendance ? Number(row[columns.attendance]) || 0 : 0,
      originalTeam: columns.originalTeam
        ? parseOriginalTeam(row[columns.originalTeam])
        : null,
      assignedTeam: null,
      isLeader: role === '순장',
      isSubLeader: role === '팀장' || role === '헬퍼',
      grade,
    };
  });

  return members
    .filter((m) => m.name.trim() !== '')
    .sort((a, b) => {
      // 1. 조장 먼저
      if (a.isLeader && !b.isLeader) return -1;
      if (!a.isLeader && b.isLeader) return 1;
      // 2. 부조장 그 다음
      if (a.isSubLeader && !b.isSubLeader) return -1;
      if (!a.isSubLeader && b.isSubLeader) return 1;
      // 3. 출석률 내림차순
      return b.attendance - a.attendance;
    });
}

export function exportToExcel(members: Member[]): Blob {
  const data = members
    .sort((a, b) => (a.assignedTeam || 0) - (b.assignedTeam || 0))
    .map((m) => ({
      새조: m.assignedTeam || '',
      기존조: m.originalTeam || '',
      출생연도: m.birthYear,
      학년: `${m.grade}학년`,
      이름: m.name,
      성별: m.gender,
      연락처: m.contact || '',
      출석률: m.attendance,
      조장: m.isLeader ? 'O' : '',
      부조장: m.isSubLeader ? 'O' : '',
    }));

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, '조 배치 결과');

  const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  return new Blob([excelBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}
