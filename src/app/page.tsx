'use client';

import { useState } from 'react';
import { useStore } from '@/store/useStore';
import { parseExcel, exportToExcel } from '@/lib/excel';
import { runAssignment } from '@/lib/assignment';
import { Member, getGradeLabel } from '@/types';

const TOTAL_TEAMS = 20;

export default function Home() {
  const {
    members,
    setMembers,
    updateMember,
    couples,
    addCouple,
    removeCouple,
    mustTogether,
    addMustTogether,
    removeMustTogether,
    teams,
    setTeams,
    currentStep,
    setCurrentStep,
  } = useStore();

  const [warnings, setWarnings] = useState<string[]>([]);
  const [selectMode, setSelectMode] = useState<'couple' | 'together' | null>(null);
  const [selectedPerson, setSelectedPerson] = useState<string | null>(null);
  const [manualAssignMember, setManualAssignMember] = useState<string | null>(null);

  // Step 1: Excel Upload
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const buffer = await file.arrayBuffer();
      const parsedMembers = parseExcel(buffer);
      setMembers(parsedMembers);
      setCurrentStep(2);
    } catch (error) {
      alert(error instanceof Error ? error.message : '파일 파싱 오류');
    }
  };

  // Step 2: Leader/SubLeader Selection
  const toggleLeader = (id: string) => {
    const member = members.find((m) => m.id === id);
    if (!member) return;

    const currentLeaders = members.filter((m) => m.isLeader);
    if (!member.isLeader && currentLeaders.length >= TOTAL_TEAMS) {
      alert(`조장은 ${TOTAL_TEAMS}명까지만 선택 가능합니다.`);
      return;
    }

    updateMember(id, { isLeader: !member.isLeader });
  };

  const toggleSubLeader = (id: string) => {
    const member = members.find((m) => m.id === id);
    if (!member) return;

    const currentSubLeaders = members.filter((m) => m.isSubLeader);
    // 부조장은 조당 2명씩 = 40명
    if (!member.isSubLeader && currentSubLeaders.length >= TOTAL_TEAMS * 2) {
      alert(`부조장은 ${TOTAL_TEAMS * 2}명까지만 선택 가능합니다.`);
      return;
    }

    updateMember(id, { isSubLeader: !member.isSubLeader });
  };

  // Step 3: Constraints
  const handleMemberClick = (id: string) => {
    if (!selectMode) return;

    if (!selectedPerson) {
      setSelectedPerson(id);
    } else if (selectedPerson === id) {
      setSelectedPerson(null);
    } else {
      if (selectMode === 'couple') {
        const exists = couples.some(
          (c) =>
            (c.person1Id === selectedPerson && c.person2Id === id) ||
            (c.person1Id === id && c.person2Id === selectedPerson)
        );
        if (!exists) {
          addCouple({
            id: `couple-${Date.now()}`,
            person1Id: selectedPerson,
            person2Id: id,
          });
        }
      } else {
        const exists = mustTogether.some(
          (mt) =>
            (mt.person1Id === selectedPerson && mt.person2Id === id) ||
            (mt.person1Id === id && mt.person2Id === selectedPerson)
        );
        if (!exists) {
          addMustTogether({
            id: `together-${Date.now()}`,
            person1Id: selectedPerson,
            person2Id: id,
          });
        }
      }
      setSelectedPerson(null);
      setSelectMode(null);
    }
  };

  // Step 4: Manual Assignment
  const handleManualAssign = (teamNum: number) => {
    if (!manualAssignMember) return;
    updateMember(manualAssignMember, { assignedTeam: teamNum });
    setManualAssignMember(null);
  };

  // 부조장 자동 배치: 클릭하면 2명 미만인 조에 순서대로 배치
  const handleSubLeaderAutoAssign = (memberId: string) => {
    const member = members.find((m) => m.id === memberId);
    if (!member || !member.isSubLeader) {
      setManualAssignMember(memberId);
      return;
    }

    // 부조장이 2명 미만인 첫 번째 조 찾기
    for (let i = 1; i <= TOTAL_TEAMS; i++) {
      const subLeadersInTeam = members.filter(
        (m) => m.isSubLeader && m.assignedTeam === i
      ).length;
      if (subLeadersInTeam < 2) {
        updateMember(memberId, { assignedTeam: i });
        return;
      }
    }
    // 모든 조에 부조장이 2명씩 있으면 일반 선택 모드
    setManualAssignMember(memberId);
  };

  const clearManualAssignment = (id: string) => {
    updateMember(id, { assignedTeam: null });
  };

  // Step 5: Run Assignment
  const handleAssign = () => {
    const result = runAssignment({
      members,
      couples,
      mustTogether,
      totalTeams: TOTAL_TEAMS,
    });
    setTeams(result.teams);
    setWarnings(result.warnings);

    // Update members store with assigned teams
    const allAssignedMembers = result.teams.flatMap(t => t.members);
    for (const m of allAssignedMembers) {
      updateMember(m.id, { assignedTeam: m.assignedTeam });
    }

    setCurrentStep(6);
  };

  // Step 6: Export
  const handleExport = () => {
    const allMembers = teams.flatMap((t) => t.members);
    const blob = exportToExcel(allMembers);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '조_배치_결과.xlsx';
    a.click();
    URL.revokeObjectURL(url);
  };

  const getMemberById = (id: string) => members.find((m) => m.id === id);

  const leaderCount = members.filter((m) => m.isLeader).length;
  const subLeaderCount = members.filter((m) => m.isSubLeader).length;

  return (
    <div className="max-w-7xl mx-auto p-6">
      <h1 className="text-3xl font-bold mb-8 text-center">조 배치 프로그램</h1>

      {/* Step Progress */}
      <div className="flex justify-center mb-8">
        {[1, 2, 3, 4, 5, 6].map((step) => (
          <div
            key={step}
            className={`w-10 h-10 rounded-full flex items-center justify-center mx-2 cursor-pointer
              ${currentStep === step ? 'bg-blue-600 text-white' :
                currentStep > step ? 'bg-green-500 text-white' : 'bg-gray-300'}`}
            onClick={() => step <= currentStep && setCurrentStep(step)}
          >
            {step}
          </div>
        ))}
      </div>

      {/* Step 1: Upload */}
      {currentStep === 1 && (
        <div className="text-center p-10 border-2 border-dashed border-gray-300 rounded-lg">
          <h2 className="text-xl font-semibold mb-4">Step 1: 엑셀 업로드</h2>
          <p className="text-gray-600 mb-4">기존 조, 학년, 이름, 성별, 출석률, 역할</p>
          <input
            type="file"
            accept=".xlsx,.xls"
            onChange={handleFileUpload}
            className="block mx-auto"
          />
        </div>
      )}

      {/* Step 2: Leaders */}
      {currentStep === 2 && (
        <div>
          <h2 className="text-xl font-semibold mb-4">Step 2: 조장/부조장 설정</h2>
          <div className="mb-4 flex gap-4">
            <span className="bg-blue-100 px-3 py-1 rounded">조장: {leaderCount}/{TOTAL_TEAMS}</span>
            <span className="bg-purple-100 px-3 py-1 rounded">부조장: {subLeaderCount}/{TOTAL_TEAMS * 2}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border">
              <thead>
                <tr className="bg-gray-100">
                  <th className="border p-2">조장</th>
                  <th className="border p-2">부조장</th>
                  <th className="border p-2">기존조</th>
                  <th className="border p-2">이름</th>
                  <th className="border p-2">성별</th>
                  <th className="border p-2">학년</th>
                  <th className="border p-2">출석률</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id} className="hover:bg-gray-50">
                    <td className="border p-2 text-center">
                      <input
                        type="checkbox"
                        checked={m.isLeader}
                        onChange={() => toggleLeader(m.id)}
                      />
                    </td>
                    <td className="border p-2 text-center">
                      <input
                        type="checkbox"
                        checked={m.isSubLeader}
                        onChange={() => toggleSubLeader(m.id)}
                        disabled={m.isLeader}
                      />
                    </td>
                    <td className="border p-2 text-center">{m.originalTeam || '-'}</td>
                    <td className="border p-2">{m.name}</td>
                    <td className="border p-2 text-center">
                      <span className={m.gender === '남' ? 'text-blue-600' : 'text-pink-600'}>
                        {m.gender}
                      </span>
                    </td>
                    <td className="border p-2 text-center">{getGradeLabel(m.grade)}</td>
                    <td className="border p-2 text-center">{m.attendance}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex justify-end">
            <button
              onClick={() => setCurrentStep(3)}
              disabled={leaderCount !== TOTAL_TEAMS}
              className="bg-blue-600 text-white px-6 py-2 rounded disabled:bg-gray-400"
            >
              다음
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Constraints */}
      {currentStep === 3 && (
        <div>
          <h2 className="text-xl font-semibold mb-4">Step 3: 제약조건 설정</h2>
          <div className="flex gap-4 mb-4">
            <button
              onClick={() => { setSelectMode('couple'); setSelectedPerson(null); }}
              className={`px-4 py-2 rounded ${selectMode === 'couple' ? 'bg-red-600 text-white' : 'bg-red-100'}`}
            >
              커플 추가 (같은 조 불가)
            </button>
            <button
              onClick={() => { setSelectMode('together'); setSelectedPerson(null); }}
              className={`px-4 py-2 rounded ${selectMode === 'together' ? 'bg-green-600 text-white' : 'bg-green-100'}`}
            >
              함께 배치 추가
            </button>
            {selectMode && (
              <button onClick={() => { setSelectMode(null); setSelectedPerson(null); }} className="px-4 py-2 bg-gray-200 rounded">
                취소
              </button>
            )}
          </div>

          {selectMode && (
            <p className="mb-4 text-gray-600">
              {selectedPerson
                ? `${getMemberById(selectedPerson)?.name} 선택됨. 두 번째 사람을 클릭하세요.`
                : '첫 번째 사람을 클릭하세요.'}
            </p>
          )}

          <div className="grid grid-cols-2 gap-8">
            {/* Member Grid */}
            <div>
              <h3 className="font-semibold mb-2">멤버 목록</h3>
              <div className="grid grid-cols-4 gap-2 max-h-96 overflow-y-auto">
                {members.map((m) => (
                  <div
                    key={m.id}
                    onClick={() => selectMode && handleMemberClick(m.id)}
                    className={`p-2 text-sm rounded cursor-pointer text-center
                      ${selectedPerson === m.id ? 'bg-yellow-400' :
                        m.gender === '남' ? 'bg-blue-100' : 'bg-pink-100'}
                      ${selectMode ? 'hover:opacity-70' : ''}`}
                  >
                    {m.name}
                  </div>
                ))}
              </div>
            </div>

            {/* Relationship Lists */}
            <div>
              <h3 className="font-semibold mb-2 text-red-600">커플 목록</h3>
              <div className="mb-4 space-y-1">
                {couples.map((c) => (
                  <div key={c.id} className="flex items-center justify-between bg-red-50 p-2 rounded">
                    <span>{getMemberById(c.person1Id)?.name} ↔ {getMemberById(c.person2Id)?.name}</span>
                    <button onClick={() => removeCouple(c.id)} className="text-red-600">삭제</button>
                  </div>
                ))}
                {couples.length === 0 && <p className="text-gray-400">없음</p>}
              </div>

              <h3 className="font-semibold mb-2 text-green-600">함께 배치 목록</h3>
              <div className="space-y-1">
                {mustTogether.map((mt) => (
                  <div key={mt.id} className="flex items-center justify-between bg-green-50 p-2 rounded">
                    <span>{getMemberById(mt.person1Id)?.name} + {getMemberById(mt.person2Id)?.name}</span>
                    <button onClick={() => removeMustTogether(mt.id)} className="text-red-600">삭제</button>
                  </div>
                ))}
                {mustTogether.length === 0 && <p className="text-gray-400">없음</p>}
              </div>
            </div>
          </div>

          <div className="mt-4 flex justify-between">
            <button onClick={() => setCurrentStep(2)} className="bg-gray-300 px-6 py-2 rounded">
              이전
            </button>
            <button onClick={() => setCurrentStep(4)} className="bg-blue-600 text-white px-6 py-2 rounded">
              다음
            </button>
          </div>
        </div>
      )}

      {/* Step 4: Manual Assignment */}
      {currentStep === 4 && (
        <div>
          <h2 className="text-xl font-semibold mb-4">Step 4: 수동 배치</h2>
          <p className="text-gray-600 mb-4">특정 멤버를 원하는 조에 미리 배치할 수 있습니다.</p>

          <div className="grid grid-cols-2 gap-8">
            {/* Unassigned Members */}
            <div>
              <h3 className="font-semibold mb-2">미배치 멤버 (클릭하여 선택)</h3>
              <div className="mb-2 text-sm text-gray-500">
                <span className="inline-block w-3 h-3 bg-purple-400 rounded mr-1"></span> 부조장
              </div>
              <div className="grid grid-cols-3 gap-2 max-h-96 overflow-y-auto">
                {members
                  .filter((m) => !m.isLeader && !m.assignedTeam)
                  .sort((a, b) => {
                    // 부조장 먼저
                    if (a.isSubLeader && !b.isSubLeader) return -1;
                    if (!a.isSubLeader && b.isSubLeader) return 1;
                    return b.attendance - a.attendance;
                  })
                  .map((m) => (
                    <div
                      key={m.id}
                      onClick={() => setManualAssignMember(m.id)}
                      className={`p-2 text-sm rounded cursor-pointer text-center border-2
                        ${manualAssignMember === m.id ? 'border-yellow-600' : m.isSubLeader ? 'border-purple-500 border-2' : 'border-transparent'}
                        ${m.gender === '남' ? 'bg-blue-100' : 'bg-pink-100'}
                        ${m.isSubLeader ? 'font-semibold' : ''}`}
                    >
                      {m.name}{m.isSubLeader && ' ◆'}
                    </div>
                  ))}
              </div>
            </div>

            {/* Team Slots */}
            <div>
              <h3 className="font-semibold mb-2">조 슬롯 (클릭하여 배치)</h3>
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: TOTAL_TEAMS }, (_, i) => i + 1).map((teamNum) => {
                  const leader = members.find((m) => m.isLeader &&
                    (members.filter(m => m.isLeader).indexOf(m) + 1) === teamNum);
                  const subLeaders = members.filter((m) => m.isSubLeader && m.assignedTeam === teamNum);
                  const assigned = members.filter((m) => m.assignedTeam === teamNum && !m.isLeader && !m.isSubLeader);

                  return (
                    <div
                      key={teamNum}
                      onClick={() => manualAssignMember && handleManualAssign(teamNum)}
                      className={`p-2 border rounded w-[calc(25%-0.5rem)] ${manualAssignMember ? 'cursor-pointer hover:bg-blue-50' : ''}`}
                    >
                      <div className="font-bold text-center border-b mb-1">{teamNum}조 <span className="text-xs font-normal text-gray-400">({subLeaders.length}/2)</span></div>
                      {leader && (
                        <div className={`text-xs rounded px-1 mb-1 border-2 border-yellow-500 ${leader.gender === '남' ? 'bg-blue-100' : 'bg-pink-100'}`}>{leader.name} ★</div>
                      )}
                      {subLeaders.map((subLeader) => (
                        <div key={subLeader.id} className={`text-xs rounded px-1 mb-1 flex justify-between items-center border-2 border-purple-500 ${subLeader.gender === '남' ? 'bg-blue-100' : 'bg-pink-100'}`}>
                          <span>{subLeader.name} ◆</span>
                          <button onClick={(e) => { e.stopPropagation(); clearManualAssignment(subLeader.id); }} className="text-red-500">×</button>
                        </div>
                      ))}
                      {assigned.map((m) => (
                        <div key={m.id} className={`text-xs flex justify-between items-center rounded px-1 mb-1 ${m.gender === '남' ? 'bg-blue-100' : 'bg-pink-100'}`}>
                          <span>{m.name}</span>
                          <button onClick={(e) => { e.stopPropagation(); clearManualAssignment(m.id); }} className="text-red-500">×</button>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-4 flex justify-between">
            <button onClick={() => setCurrentStep(3)} className="bg-gray-300 px-6 py-2 rounded">
              이전
            </button>
            <button onClick={() => setCurrentStep(5)} className="bg-blue-600 text-white px-6 py-2 rounded">
              다음
            </button>
          </div>
        </div>
      )}

      {/* Step 5: Run Assignment */}
      {currentStep === 5 && (
        <div className="text-center">
          <h2 className="text-xl font-semibold mb-4">Step 5: 자동 배치 실행</h2>
          <div className="bg-gray-100 p-6 rounded-lg inline-block mb-6">
            <p>총 인원: {members.length}명</p>
            <p>조장: {leaderCount}명</p>
            <p>부조장: {subLeaderCount}명</p>
            <p>커플: {couples.length}쌍</p>
            <p>함께 배치: {mustTogether.length}쌍</p>
            <p>수동 배치: {members.filter((m) => m.assignedTeam && !m.isLeader).length}명</p>
          </div>
          <div>
            <button
              onClick={handleAssign}
              className="bg-green-600 text-white px-8 py-3 rounded-lg text-lg font-semibold hover:bg-green-700"
            >
              자동 배치 실행
            </button>
          </div>
          <div className="mt-4">
            <button onClick={() => setCurrentStep(4)} className="bg-gray-300 px-6 py-2 rounded">
              이전
            </button>
          </div>
        </div>
      )}

      {/* Step 6: Results */}
      {currentStep === 6 && (
        <div>
          <h2 className="text-xl font-semibold mb-4">Step 6: 배치 결과</h2>

          {warnings.length > 0 && (
            <div className="bg-yellow-100 p-4 rounded mb-4">
              <h3 className="font-semibold text-yellow-800">경고</h3>
              <ul className="list-disc list-inside">
                {warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* 미배치 인원 */}
          {(() => {
            const allAssigned = teams.flatMap(t => t.members.map(m => m.id));
            const unassigned = members.filter(m => !allAssigned.includes(m.id));
            if (unassigned.length === 0) return null;
            return (
              <div className="bg-red-100 p-4 rounded mb-4">
                <h3 className="font-semibold text-red-800 mb-2">미배치 인원 ({unassigned.length}명)</h3>
                <div className="flex flex-wrap gap-2">
                  {unassigned.map(m => (
                    <span key={m.id} className={`px-2 py-1 rounded text-sm ${m.gender === '남' ? 'bg-blue-200' : 'bg-pink-200'}`}>
                      {m.name} ({m.grade}학년)
                    </span>
                  ))}
                </div>
                <p className="text-sm text-red-600 mt-2">→ 수동 배치 페이지에서 직접 배치해주세요.</p>
              </div>
            );
          })()}

          <div className="mb-4 flex gap-2 items-center">
            <button
              onClick={handleExport}
              className="bg-green-600 text-white px-6 py-2 rounded"
            >
              엑셀 다운로드
            </button>
            <button
              onClick={() => setCurrentStep(4)}
              className="bg-gray-300 px-6 py-2 rounded"
            >
              다시 배치
            </button>
            <span className="ml-4 text-sm text-gray-500">
              <span className="inline-block w-3 h-3 bg-green-400 rounded-full mr-1"></span> 실출석 (80%↑)
              <span className="inline-block w-3 h-3 bg-orange-400 rounded-full mr-1 ml-3"></span> 중간출석 (50-80%)
            </span>
          </div>

          <div className="flex flex-wrap gap-4">
            {teams.map((team) => {
              const gradeCount: Record<number, number> = {1:0, 2:0, 3:0, 4:0, 5:0};
              team.members.forEach(m => { gradeCount[m.grade] = (gradeCount[m.grade] || 0) + 1; });
              const activeCount = team.members.filter(m => m.attendance >= 80).length;
              const midCount = team.members.filter(m => m.attendance >= 50 && m.attendance < 80).length;

              return (
                <div key={team.id} className="border rounded p-3 w-[calc(25%-0.75rem)]">
                  <div className="font-bold text-lg border-b pb-1 mb-2 flex justify-between">
                    <span>{team.id}조</span>
                    <span className="text-sm font-normal text-gray-500">{team.members.length}명</span>
                  </div>

                  {/* 학년별 분포 */}
                  <div className="text-xs mb-2 flex gap-1">
                    {[1,2,3,4,5].map(g => (
                      <span key={g} className={`px-1 rounded ${gradeCount[g] > 0 ? 'bg-gray-200' : 'text-gray-300'}`}>
                        {g}학년:{gradeCount[g]}
                      </span>
                    ))}
                  </div>

                  {/* 남녀 + 실출석 + 중간출석 */}
                  <div className="text-xs text-gray-500 mb-2">
                    남 {team.members.filter((m) => m.gender === '남').length} /
                    여 {team.members.filter((m) => m.gender === '여').length} |
                    <span className="text-green-600 font-semibold"> 실{activeCount}</span>
                    <span className="text-orange-500 font-semibold"> 중{midCount}</span>
                  </div>

                  {/* 멤버 목록 */}
                  {team.members.map((m) => (
                    <div
                      key={m.id}
                      className={`text-sm py-0.5 px-1 rounded mb-0.5 flex items-center gap-1
                        ${m.gender === '남' ? 'bg-blue-50' : 'bg-pink-50'}
                        ${m.isLeader ? 'border-l-4 border-yellow-500' : ''}
                        ${m.isSubLeader ? 'border-l-4 border-purple-500' : ''}`}
                    >
                      {m.attendance >= 80 && <span className="w-2 h-2 bg-green-400 rounded-full flex-shrink-0"></span>}
                      {m.attendance >= 50 && m.attendance < 80 && <span className="w-2 h-2 bg-orange-400 rounded-full flex-shrink-0"></span>}
                      <span className={m.isLeader || m.isSubLeader ? 'font-semibold' : ''}>
                        {m.name}
                      </span>
                      <span className="text-xs text-gray-400">{m.grade}학년</span>
                      {m.isLeader && <span className="text-yellow-600">★</span>}
                      {m.isSubLeader && <span className="text-purple-600">◆</span>}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
