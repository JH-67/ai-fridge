import React, { useState } from 'react';
import { useApp } from '../context/AppContext';

/**
 * 냉장고 관리 (마이페이지)
 * - 전환, 이름 수정, 기본 냉장고 지정, 삭제, 새 냉장고 추가
 */
export default function FridgeManager() {
  const {
    users, currentUser, switchUser, addNewUser, setCurrentTab,
    defaultFridgeId, fridgeItemCounts, renameFridge, setDefaultFridge, deleteFridge, setToastMessage
  } = useApp();

  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [newName, setNewName] = useState('');

  const notify = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const startEdit = (u) => {
    setEditingId(u.id);
    setEditName(u.name);
  };

  const saveEdit = (e) => {
    e.preventDefault();
    if (renameFridge(editingId, editName)) {
      notify('냉장고 이름을 바꿨어요.');
      setEditingId(null);
    }
  };

  const handleDelete = (u) => {
    const count = fridgeItemCounts[u.id] || 0;
    // 공유받은 냉장고: 삭제 대신 나가기 (식재료는 다른 사람에게 남음)
    if (u.isOwner === false) {
      if (!window.confirm(`'${u.name}'에서 나갈까요?\n식재료는 지워지지 않고 다른 사람에게 그대로 남아요.`)) return;
      if (deleteFridge(u.id)) notify(`'${u.name}'에서 나왔어요.`);
      return;
    }
    const sharedNote = u.memberCount > 1 ? `\n함께 쓰는 ${u.memberCount - 1}명에게서도 사라져요.` : '';
    const msg = count > 0
      ? `'${u.name}'을(를) 삭제할까요?\n이 냉장고의 식재료 ${count}가지도 함께 삭제되고 되돌릴 수 없어요.${sharedNote}`
      : `'${u.name}'을(를) 삭제할까요?${sharedNote}`;
    if (!window.confirm(msg)) return;
    if (deleteFridge(u.id)) notify(`'${u.name}'을(를) 삭제했어요.`);
  };

  const handleAdd = (e) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    if (users.some(u => u.name === name)) {
      notify('같은 이름의 냉장고가 이미 있어요.');
      return;
    }
    addNewUser(name);
    setNewName('');
    notify(`'${name}'을(를) 추가하고 전환했어요.`);
  };

  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        {users.map(u => {
          const isCurrent = u.id === currentUser;
          const isDefault = u.id === defaultFridgeId;
          const isEditing = editingId === u.id;

          return (
            <li
              key={u.id}
              className={`rounded-xl border p-3 space-y-2.5 ${isCurrent ? 'border-light-primary bg-mint-surface/60' : 'border-slate-200'}`}
            >
              {isEditing ? (
                <form onSubmit={saveEdit} className="flex gap-2">
                  <input
                    autoFocus
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    aria-label="냉장고 이름"
                    className="flex-1 min-w-0 px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-light-primary"
                  />
                  <button type="submit" disabled={!editName.trim()} className="px-3 rounded-lg bg-light-primary text-white text-sm font-bold cursor-pointer disabled:opacity-40">
                    저장
                  </button>
                  <button type="button" onClick={() => setEditingId(null)} className="px-3 rounded-lg border border-slate-300 text-sm font-semibold text-slate-600 cursor-pointer">
                    취소
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-xl text-light-primary shrink-0">door_sliding</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-slate-800 flex items-center gap-1.5 min-w-0">
                      <span className="truncate">{u.name}</span>
                      {isDefault && <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded-full bg-slate-800 text-white">기본</span>}
                      {isCurrent && <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded-full bg-light-primary text-white">사용 중</span>}
                    </p>
                    <p className="text-xs text-slate-500">
                      식재료 {fridgeItemCounts[u.id] ?? 0}가지
                      {u.memberCount > 1 && ` · ${u.memberCount}명이 함께 사용`}
                      {u.isOwner === false && ' · 공유받은 냉장고'}
                    </p>
                  </div>
                  {!isCurrent && (
                    <button
                      onClick={() => {
                        switchUser(u.id);
                        setCurrentTab('mypage');
                        notify(`'${u.name}'(으)로 전환했어요.`);
                      }}
                      className="h-9 px-3 rounded-lg bg-light-primary text-white text-sm font-bold cursor-pointer shrink-0"
                    >
                      전환
                    </button>
                  )}
                </div>
              )}

              {!isEditing && (
                <div className="flex flex-wrap gap-1.5">
                  <button onClick={() => startEdit(u)} className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 flex items-center gap-0.5 cursor-pointer">
                    <span className="material-symbols-outlined text-sm">edit</span>이름 수정
                  </button>
                  {!isDefault && (
                    <button
                      onClick={() => { setDefaultFridge(u.id); notify(`'${u.name}'을(를) 기본 냉장고로 정했어요.`); }}
                      className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 flex items-center gap-0.5 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-sm">star</span>기본으로
                    </button>
                  )}
                  {!isDefault && users.length > 1 && (
                    <button
                      onClick={() => handleDelete(u)}
                      className="h-8 px-2.5 rounded-lg border border-rose-200 bg-white text-xs font-semibold text-rose-600 flex items-center gap-0.5 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-sm">{u.isOwner === false ? 'logout' : 'delete'}</span>
                      {u.isOwner === false ? '나가기' : '삭제'}
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <p className="text-[11px] text-slate-500">
        기본 냉장고는 삭제할 수 없어요. 지우려면 다른 냉장고를 먼저 기본으로 정해 주세요.
      </p>

      <form onSubmit={handleAdd} className="flex gap-2">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="새 냉장고 이름 (예: 김치냉장고)"
          className="flex-1 min-w-0 px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-light-primary"
        />
        <button
          type="submit"
          disabled={!newName.trim()}
          className="px-4 rounded-lg bg-slate-800 text-white text-sm font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          추가
        </button>
      </form>
    </div>
  );
}
