import React, { useState } from 'react';
import { useApp } from '../context/AppContext';

/**
 * 마이페이지 > 계정
 * - Firebase 설정 전: 설정이 필요하다고 사실대로 안내 (동작하지 않는 로그인 버튼은 보여 주지 않음)
 * - 로그아웃 상태: 구글 로그인 / 이메일 로그인·회원가입 / 비밀번호 재설정
 * - 로그인 상태: 닉네임 확인·수정, 이메일, 동기화 상태, 로그아웃
 */
export default function AccountSection() {
  const { account, accountActions, setToastMessage } = useApp();
  const [mode, setMode] = useState('login'); // login | signup
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editingNick, setEditingNick] = useState(false);
  const [nickDraft, setNickDraft] = useState('');

  const notify = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const run = async (fn, successMsg) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      if (successMsg) notify(successMsg);
    } catch (err) {
      setError(accountActions.friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  if (account.status === 'unconfigured') {
    return (
      <div className="space-y-2 text-sm text-slate-600 leading-relaxed">
        <p>지금은 로그인 없이 사용 중이에요. 식재료와 냉장고 정보는 <strong>이 기기의 브라우저에만</strong> 저장됩니다.</p>
        <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
          로그인·여러 기기 동기화·가족 공유를 쓰려면 앱 관리자가 Firebase를 연결해야 해요.
          (프로젝트 폴더의 <code className="bg-white px-1 rounded">FIREBASE_SETUP.md</code> 안내서 참고)
        </p>
      </div>
    );
  }

  if (account.status === 'loading' || account.status === 'syncing') {
    return (
      <p className="text-sm text-slate-600 flex items-center gap-2 py-2">
        <span className="material-symbols-outlined animate-spin text-base">progress_activity</span>
        {account.status === 'loading' ? '로그인 상태를 확인하는 중...' : '계정 데이터를 불러오는 중...'}
      </p>
    );
  }

  if (account.status === 'signedIn') {
    const profile = account.profile || {};
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <span className="w-12 h-12 rounded-full bg-mint-surface border border-sage-tint flex items-center justify-center text-xl font-bold text-light-primary shrink-0">
            {(profile.nickname || account.user?.email || '?').slice(0, 1).toUpperCase()}
          </span>
          <div className="flex-1 min-w-0">
            {editingNick ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    await accountActions.updateNickname(nickDraft);
                    setEditingNick(false);
                  }, '닉네임을 바꿨어요.');
                }}
                className="flex gap-1.5"
              >
                <input
                  autoFocus
                  maxLength={20}
                  value={nickDraft}
                  onChange={(e) => setNickDraft(e.target.value)}
                  aria-label="닉네임"
                  className="flex-1 min-w-0 px-2.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-light-primary"
                />
                <button type="submit" disabled={busy} className="px-3 rounded-lg bg-light-primary text-white text-sm font-bold cursor-pointer disabled:opacity-50">저장</button>
                <button type="button" onClick={() => setEditingNick(false)} className="px-2.5 rounded-lg border border-slate-300 text-sm text-slate-600 cursor-pointer">취소</button>
              </form>
            ) : (
              <p className="text-base font-bold text-slate-800 flex items-center gap-1 min-w-0">
                <span className="truncate">{profile.nickname || '닉네임 없음'}</span>
                <button
                  onClick={() => { setNickDraft(profile.nickname || ''); setEditingNick(true); }}
                  aria-label="닉네임 수정"
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer shrink-0"
                >
                  <span className="material-symbols-outlined text-base">edit</span>
                </button>
              </p>
            )}
            <p className="text-xs text-slate-500 truncate">{account.user?.email}</p>
          </div>
        </div>

        <p className="text-xs text-emerald-800 bg-mint-surface border border-sage-tint rounded-lg px-2.5 py-2 flex items-start gap-1">
          <span className="material-symbols-outlined text-sm">cloud_done</span>
          동기화 켜짐 · 같은 계정으로 로그인한 기기와 공유받은 가족에게 냉장고·식재료가 자동으로 맞춰져요.
        </p>
        {account.error && <p className="text-xs text-rose-600">{account.error}</p>}
        {error && <p className="text-xs text-rose-600">{error}</p>}

        <button
          onClick={() => {
            if (!window.confirm('로그아웃할까요?\n계정 데이터는 서버에 그대로 남고, 이 기기는 로그인 전 데이터로 돌아가요.')) return;
            run(() => accountActions.signOut());
          }}
          disabled={busy}
          className="w-full h-11 rounded-lg border border-slate-300 text-sm font-bold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
        >
          로그아웃
        </button>
      </div>
    );
  }

  // 로그아웃 상태: 로그인 / 회원가입
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">로그인하면 여러 기기에서 같은 냉장고를 쓰고, 가족과 냉장고를 함께 관리할 수 있어요.</p>

      <button
        onClick={() => run(() => accountActions.signInWithGoogle())}
        disabled={busy}
        className="w-full h-12 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-800 hover:bg-slate-50 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
      >
        <span className="w-5 h-5 rounded-full bg-gradient-to-br from-blue-500 via-red-500 to-yellow-400 text-white text-[11px] font-bold flex items-center justify-center">G</span>
        Google 계정으로 계속하기
      </button>

      <div className="flex items-center gap-2 text-xs text-slate-400">
        <span className="flex-1 h-px bg-slate-200" />또는 이메일<span className="flex-1 h-px bg-slate-200" />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (mode === 'signup') {
            run(() => accountActions.signUpWithEmail(email, password, nickname), '회원가입을 완료했어요.');
          } else {
            run(() => accountActions.signInWithEmail(email, password));
          }
        }}
        className="space-y-2"
      >
        {mode === 'signup' && (
          <input
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            maxLength={20}
            placeholder="닉네임 (예: 엄마, 지민)"
            className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-light-primary"
          />
        )}
        <input
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="이메일"
          className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-light-primary"
        />
        <input
          type="password"
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={mode === 'signup' ? '비밀번호 (6자 이상)' : '비밀번호'}
          className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-light-primary"
        />
        {error && <p className="text-xs text-rose-600">{error}</p>}
        <button
          type="submit"
          disabled={busy || !email || !password}
          className="w-full h-12 rounded-xl bg-light-primary text-white text-sm font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {busy ? '처리 중...' : mode === 'signup' ? '이메일로 회원가입' : '이메일로 로그인'}
        </button>
      </form>

      <div className="flex justify-between text-xs">
        <button
          onClick={() => { setMode(mode === 'signup' ? 'login' : 'signup'); setError(''); }}
          className="font-semibold text-light-primary py-1.5 cursor-pointer"
        >
          {mode === 'signup' ? '이미 계정이 있어요 · 로그인' : '처음이에요 · 회원가입'}
        </button>
        {mode === 'login' && (
          <button
            onClick={() => {
              if (!email) {
                setError('비밀번호를 재설정할 이메일을 먼저 입력해 주세요.');
                return;
              }
              run(() => accountActions.sendPasswordReset(email), '비밀번호 재설정 메일을 보냈어요. 메일함을 확인해 주세요.');
            }}
            className="text-slate-500 py-1.5 cursor-pointer"
          >
            비밀번호를 잊었어요
          </button>
        )}
      </div>
    </div>
  );
}
