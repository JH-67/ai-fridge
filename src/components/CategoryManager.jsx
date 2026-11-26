import React, { useState } from 'react';
import { useApp } from '../context/AppContext';

/**
 * 카테고리 관리 (마이페이지)
 * - 기본 카테고리: 그대로 사용 (수정·삭제 불가)
 * - 내가 만든 카테고리: 추가, 이름 수정, 삭제
 * - 카테고리를 누르면 홈에서 그 카테고리의 식재료만 보여 줌
 * - 삭제해도 식재료는 지우지 않고 '기타'로 옮김
 */
export default function CategoryManager() {
  const {
    defaultCategories, customCategories, categoryCounts, countCategoryEverywhere,
    addCategory, renameCategory, deleteCategory, setCurrentTab, setToastMessage
  } = useApp();

  const [newName, setNewName] = useState('');
  const [editing, setEditing] = useState(null);
  const [editName, setEditName] = useState('');
  const [error, setError] = useState('');

  const notify = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const openOnHome = (name) => {
    sessionStorage.setItem('fridgeon_home_category', name);
    setCurrentTab('dashboard');
  };

  const handleAdd = (e) => {
    e.preventDefault();
    const err = addCategory(newName);
    setError(err);
    if (!err) {
      notify(`'${newName.trim()}' 카테고리를 추가했어요.`);
      setNewName('');
    }
  };

  const handleRename = (e) => {
    e.preventDefault();
    const err = renameCategory(editing, editName);
    setError(err);
    if (!err) {
      notify('카테고리 이름을 바꿨어요. 해당 식재료에도 함께 반영했어요.');
      setEditing(null);
    }
  };

  const handleDelete = (name) => {
    const count = countCategoryEverywhere(name);
    const msg = count > 0
      ? `'${name}' 카테고리를 삭제할까요?\n이 카테고리의 식재료 ${count}가지는 지워지지 않고 '기타'로 옮겨져요.`
      : `'${name}' 카테고리를 삭제할까요?`;
    if (!window.confirm(msg)) return;
    deleteCategory(name);
    notify(count > 0 ? `삭제했어요. 식재료 ${count}가지는 '기타'로 옮겼어요.` : '카테고리를 삭제했어요.');
  };

  const CountButton = ({ name }) => (
    <button
      onClick={() => openOnHome(name)}
      className="flex-1 min-w-0 text-left flex items-center gap-1.5 py-1 cursor-pointer"
      title={`홈에서 ${name} 식재료 보기`}
    >
      <span className="text-sm font-semibold text-slate-800 truncate">{name}</span>
      <span className="text-xs text-slate-400 shrink-0">{categoryCounts[name] || 0}</span>
    </button>
  );

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">카테고리 이름을 누르면 홈에서 그 카테고리의 식재료만 볼 수 있어요. (숫자는 현재 냉장고 기준)</p>

      {/* 기본 카테고리 */}
      <div>
        <p className="text-xs font-bold text-slate-500 mb-1">기본 카테고리</p>
        <div className="grid grid-cols-2 gap-x-3">
          {defaultCategories.map(name => (
            <div key={name} className="flex items-center border-b border-slate-100">
              <CountButton name={name} />
            </div>
          ))}
        </div>
      </div>

      {/* 내가 만든 카테고리 */}
      <div>
        <p className="text-xs font-bold text-slate-500 mb-1">내가 만든 카테고리</p>
        {customCategories.length === 0 ? (
          <p className="text-sm text-slate-400 py-2">아직 없어요. 아래에서 추가해 보세요. (예: 반찬, 소스, 간식)</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {customCategories.map(name => (
              <li key={name} className="py-1.5">
                {editing === name ? (
                  <form onSubmit={handleRename} className="flex gap-2">
                    <input
                      autoFocus
                      value={editName}
                      maxLength={12}
                      onChange={(e) => setEditName(e.target.value)}
                      aria-label="카테고리 이름"
                      className="flex-1 min-w-0 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-light-primary"
                    />
                    <button type="submit" className="px-3 rounded-lg bg-light-primary text-white text-sm font-bold cursor-pointer">저장</button>
                    <button type="button" onClick={() => { setEditing(null); setError(''); }} className="px-3 rounded-lg border border-slate-300 text-sm text-slate-600 cursor-pointer">취소</button>
                  </form>
                ) : (
                  <div className="flex items-center gap-1">
                    <CountButton name={name} />
                    <button
                      onClick={() => { setEditing(name); setEditName(name); setError(''); }}
                      aria-label={`${name} 이름 수정`}
                      className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-lg">edit</span>
                    </button>
                    <button
                      onClick={() => handleDelete(name)}
                      aria-label={`${name} 삭제`}
                      className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-lg">delete</span>
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {error && <p className="text-xs text-rose-600">{error}</p>}

      <form onSubmit={handleAdd} className="flex gap-2">
        <input
          value={newName}
          maxLength={12}
          onChange={(e) => { setNewName(e.target.value); setError(''); }}
          placeholder="새 카테고리 (예: 반찬)"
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
