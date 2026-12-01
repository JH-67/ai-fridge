import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { monthlyReport } from '../utils/fridgeExtras';
import { estimateExpiryDate } from '../utils/scanUtils';

const ROOM_TEMP = ['가공식품', '곡류/잡곡', '양념/소스'];
const compactName = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();

function Section({ icon, title, right, children }) {
  return (
    <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
          <span className="material-symbols-outlined text-lg text-light-primary">{icon}</span>
          {title}
        </h2>
        {right}
      </div>
      {children}
    </section>
  );
}

function Stat({ label, value, sub, tone = 'slate' }) {
  const tones = {
    slate: 'bg-slate-50 border-slate-200 text-slate-800',
    green: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    rose: 'bg-rose-50 border-rose-200 text-rose-700'
  };
  return (
    <div className={`rounded-xl border p-3 ${tones[tone]}`}>
      <p className="text-[11px] font-semibold opacity-80">{label}</p>
      <p className="text-2xl font-extrabold leading-tight mt-0.5">{value}</p>
      {sub && <p className="text-[11px] opacity-70 mt-0.5">{sub}</p>}
    </div>
  );
}

/**
 * 장보기 탭
 * - 장보기 목록: 가족이 함께 보고 고침 (로그인하면 공유)
 * - 자주 사는 재료: 버튼 한 번으로 목록에 추가
 * - 산 것 냉장고에 등록: 체크한 것을 등록 대기 목록으로 보냄
 * - 이번 달 리포트: 다 먹음 / 버림 기록으로 버린 식재료 수 확인 (30일 사용 계획의 기준)
 */
export default function ShoppingPage() {
  const {
    users, currentUser, account, extras, frequentItems, unpinFrequentItem,
    addShoppingItems, toggleShoppingItem, removeShoppingItems,
    addDraft, setCurrentTab, setToastMessage
  } = useApp();

  const [text, setText] = useState('');
  const [editPinned, setEditPinned] = useState(false); // 자주 사는 재료 빼기 모드
  const editing = editPinned && extras.frequent.length > 0; // 다 빼면 자동으로 편집 끝
  const fridgeName = users.find(u => u.id === currentUser)?.name || '냉장고';
  const shared = account.status === 'signedIn';

  const shopping = extras.shopping;
  const pending = shopping.filter(s => !s.done);
  const bought = shopping.filter(s => s.done);
  const pendingNames = new Set(pending.map(s => compactName(s.name)));
  const suggestions = frequentItems.filter(f => !pendingNames.has(compactName(f.name))).slice(0, 10);

  const report = useMemo(() => monthlyReport(extras.log), [extras.log]);

  const notify = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const handleAdd = (e) => {
    e.preventDefault();
    const names = text.split(/[,\n]/).map(s => s.trim()).filter(Boolean);
    if (names.length === 0) return;
    const n = addShoppingItems(names.map(name => ({ name })));
    setText('');
    notify(n ? `장보기 목록에 ${n}가지를 넣었어요.` : '이미 목록에 있어요.');
  };

  const addSuggestion = (f) => {
    const n = addShoppingItems([{ name: f.name, category: f.category }]);
    if (n) notify(`${f.name}을(를) 장보기 목록에 넣었어요.`);
  };

  // 산 것 → 등록 대기 목록 (상품 등록 화면에서 확인 후 한 번에 등록)
  const registerBought = () => {
    if (bought.length === 0) return;
    const freq = new Map(frequentItems.map(f => [compactName(f.name), f]));
    bought.forEach(s => {
      const known = freq.get(compactName(s.name));
      const category = s.category || known?.category || '기타';
      const storage = known?.storage || (ROOM_TEMP.includes(category) ? '실온보관' : '냉장실');
      addDraft({
        name: s.name,
        category,
        storage,
        quantity: 1,
        unit: known?.unit || '개',
        expiryDate: estimateExpiryDate(s.name, category, storage),
        imageUrl: '',
        memo: '장보기 목록에서 등록 (소비기한 추정)'
      });
    });
    removeShoppingItems(bought.map(s => s.id));
    notify(`산 것 ${bought.length}가지를 등록 대기 목록에 담았어요. 수량·날짜를 확인하고 등록해 주세요.`);
    setCurrentTab('register');
  };

  const copyList = async () => {
    const lines = pending.map(s => `- ${s.name}`).join('\n');
    try {
      await navigator.clipboard.writeText(`[${fridgeName} 장보기]\n${lines}`);
      notify('장보기 목록을 복사했어요. 메신저에 붙여 넣을 수 있어요.');
    } catch (e) {
      notify('복사하지 못했어요. 목록을 길게 눌러 직접 복사해 주세요.');
    }
  };

  const [, monthNum] = report.month.split('-');
  const diff = report.discarded - report.prevDiscarded;

  return (
    <div className="max-w-xl mx-auto space-y-3">
      <div className="px-1">
        <h1 className="text-lg font-bold text-slate-800">장보기</h1>
        <p className="text-xs text-slate-500">
          {fridgeName} · {shared ? '가족과 함께 보는 목록이에요.' : '로그인하면 가족과 함께 볼 수 있어요.'}
        </p>
      </div>

      {/* 장보기 목록 */}
      <Section
        icon="shopping_cart"
        title={`살 것 ${pending.length}가지`}
        right={pending.length > 0 && (
          <button onClick={copyList} className="text-xs font-bold text-light-primary flex items-center gap-0.5 cursor-pointer">
            <span className="material-symbols-outlined text-base">content_copy</span>목록 복사
          </button>
        )}
      >
        <form onSubmit={handleAdd} className="flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="살 것 입력 (여러 개는 쉼표로)"
            className="flex-1 min-w-0 px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-light-primary"
          />
          <button type="submit" className="px-4 py-2.5 bg-light-primary text-white rounded-lg text-sm font-bold cursor-pointer shrink-0">추가</button>
        </form>

        {(suggestions.length > 0 || extras.frequent.length > 0) && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <p className="text-[11px] font-semibold text-slate-500">
                {editing ? '직접 고른 재료에서 뺄 것을 누르세요' : '자주 사는 재료 (눌러서 추가)'}
              </p>
              {extras.frequent.length > 0 && (
                <button onClick={() => setEditPinned(!editing)} className="text-[11px] font-bold text-light-primary cursor-pointer">
                  {editing ? '완료' : '편집'}
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(editing ? extras.frequent : suggestions).map(f => (
                <button
                  key={f.name}
                  onClick={() => (editing ? unpinFrequentItem(f.name) : addSuggestion(f))}
                  className={`px-2.5 py-1.5 rounded-full border text-xs cursor-pointer ${
                    editing
                      ? 'border-rose-200 bg-rose-50 text-rose-700'
                      : f.pinned
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:border-light-primary'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-light-primary'
                  }`}
                >
                  {editing ? `× ${f.name}` : `${f.pinned ? '★' : '+'} ${f.name}`}
                </button>
              ))}
            </div>
            {!editing && (
              <p className="text-[10px] text-slate-400 mt-1.5">★는 직접 고른 재료예요. 식재료 상세 화면의 &apos;자주 사요&apos; 버튼이나 홈의 &apos;선택&apos;에서 고를 수 있어요.</p>
            )}
          </div>
        )}

        {shopping.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-4">
            장보기 목록이 비어 있어요. 위에서 입력하거나, 식재료 상세 화면에서 &apos;장보기 목록에도 넣기&apos;를 골라 보세요.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {[...pending, ...bought].map(s => (
              <li key={s.id} className="flex items-center gap-2.5 px-3 py-2.5 bg-white">
                <input
                  type="checkbox"
                  checked={!!s.done}
                  onChange={() => toggleShoppingItem(s.id)}
                  aria-label={`${s.name} 샀어요`}
                  className="w-5 h-5 accent-emerald-600 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-semibold truncate ${s.done ? 'line-through text-slate-400' : 'text-slate-800'}`}>{s.name}</p>
                  {s.addedBy && <p className="text-[11px] text-slate-400">{s.addedBy} 추가</p>}
                </div>
                <button
                  onClick={() => removeShoppingItems([s.id])}
                  aria-label={`${s.name} 지우기`}
                  className="w-8 h-8 rounded-lg text-slate-400 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg">close</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {bought.length > 0 && (
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={registerBought}
              className="h-11 rounded-xl bg-light-primary text-white text-sm font-bold cursor-pointer flex items-center justify-center gap-1"
            >
              <span className="material-symbols-outlined text-base">kitchen</span>
              산 것 {bought.length}가지 등록
            </button>
            <button
              onClick={() => removeShoppingItems(bought.map(s => s.id))}
              className="h-11 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold cursor-pointer"
            >
              산 것 지우기
            </button>
          </div>
        )}
      </Section>

      {/* 이번 달 리포트 */}
      <Section icon="insights" title={`${Number(monthNum)}월 리포트`}>
        {report.total === 0 ? (
          <p className="text-sm text-slate-500 leading-relaxed">
            아직 이번 달 기록이 없어요. 식재료 상세 화면에서 &apos;다 먹었어요 / 버렸어요&apos;를 누르거나, 레시피로 요리하면 여기에 쌓여요.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2">
              <Stat label="다 먹음" value={`${report.eaten}`} sub="가지" tone="green" />
              <Stat label="버림" value={`${report.discarded}`} sub={report.prevTotal ? `지난달 ${report.prevDiscarded}` : '가지'} tone="rose" />
              <Stat label="버린 비율" value={`${report.discardRate}%`} sub={`전체 ${report.total}가지 중`} />
            </div>
            {report.prevTotal > 0 && (
              <p className={`text-xs font-semibold ${diff <= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                {diff < 0 ? `지난달보다 ${-diff}가지 덜 버렸어요.` : diff === 0 ? '지난달과 버린 수가 같아요.' : `지난달보다 ${diff}가지 더 버렸어요.`}
              </p>
            )}
            {report.topDiscarded.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold text-slate-500 mb-1">자주 버린 식재료</p>
                <div className="flex flex-wrap gap-1.5">
                  {report.topDiscarded.map(t => (
                    <span key={t.name} className="px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-xs text-rose-700">
                      {t.name} {t.n}번
                    </span>
                  ))}
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">자주 버리는 재료는 조금씩 사거나, 임박 알림을 확인해 먼저 쓰면 좋아요.</p>
              </div>
            )}
            {shared && report.byPerson.length > 1 && (
              <div>
                <p className="text-[11px] font-semibold text-slate-500 mb-1">누가 기록했나</p>
                <p className="text-xs text-slate-600">{report.byPerson.map(p => `${p.name} ${p.n}`).join(' · ')}</p>
              </div>
            )}
          </>
        )}
      </Section>
    </div>
  );
}
