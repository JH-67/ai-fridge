import React, { useState } from 'react';
import { useApp } from '../context/AppContext';

/**
 * 마이페이지 > 가족과 냉장고 함께 쓰기 (로그인했을 때만 보임)
 * - 지금 냉장고의 초대 코드 만들기 (7일 유효)
 * - 받은 초대 코드로 다른 사람의 냉장고에 참여
 */
export default function ShareSection() {
  const { account, accountActions, users, currentUser, setToastMessage } = useApp();
  const [invite, setInvite] = useState(null); // { code, expiresAt, fridgeId }
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (account.status !== 'signedIn') return null;

  const fridge = users.find(u => u.id === currentUser);
  const notify = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const run = async (fn) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (err) {
      setError(accountActions.friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const shownInvite = invite && invite.fridgeId === currentUser ? invite : null;

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-sm text-slate-700">
          <strong>{fridge?.name}</strong>
          {fridge?.memberCount > 1 && <span className="text-xs text-slate-500"> · 함께 쓰는 사람 {fridge.memberCount}명</span>}
        </p>
        {shownInvite ? (
          <div className="rounded-xl border-2 border-dashed border-light-primary/50 bg-mint-surface/50 p-3 text-center space-y-1.5">
            <p className="text-xs text-slate-500">가족에게 이 코드를 알려 주세요</p>
            <p className="text-3xl font-extrabold tracking-[0.3em] text-light-primary font-mono">{shownInvite.code}</p>
            <p className="text-[11px] text-slate-500">
              {shownInvite.expiresAt.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' })}까지 사용할 수 있어요
            </p>
            {navigator.clipboard && (
              <button
                onClick={() => navigator.clipboard.writeText(shownInvite.code).then(() => notify('초대 코드를 복사했어요.'))}
                className="h-9 px-3 rounded-lg bg-white border border-slate-300 text-sm font-semibold text-slate-700 cursor-pointer"
              >
                코드 복사
              </button>
            )}
          </div>
        ) : (
          <button
            onClick={() => run(async () => {
              const result = await accountActions.createInvite(currentUser, fridge?.name || '냉장고');
              setInvite({ ...result, fridgeId: currentUser });
            })}
            disabled={busy}
            className="w-full h-11 rounded-lg bg-light-primary text-white text-sm font-bold cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1"
          >
            <span className="material-symbols-outlined text-base">group_add</span>
            이 냉장고 초대 코드 만들기
          </button>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            const result = await accountActions.joinWithInvite(joinCode);
            setJoinCode('');
            notify(result.alreadyMember ? `이미 '${result.fridgeName}'을(를) 함께 쓰고 있어요.` : `'${result.fridgeName}'에 참여했어요.`);
          });
        }}
        className="space-y-1.5"
      >
        <label className="text-xs font-semibold text-slate-600">받은 초대 코드로 참여하기</label>
        <div className="flex gap-2">
          <input
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
            placeholder="6자리 코드"
            autoCapitalize="characters"
            className="flex-1 min-w-0 px-3 py-2.5 text-base tracking-widest font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-light-primary"
          />
          <button
            type="submit"
            disabled={busy || joinCode.length !== 6}
            className="px-4 rounded-lg bg-slate-800 text-white text-sm font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            참여
          </button>
        </div>
      </form>

      {error && <p className="text-xs text-rose-600">{error}</p>}
      <p className="text-[11px] text-slate-500">함께 쓰는 사람은 식재료를 보고 추가·수정·삭제할 수 있어요. 냉장고 삭제는 만든 사람만 할 수 있고, 다른 사람은 '나가기'만 할 수 있어요.</p>
    </div>
  );
}
