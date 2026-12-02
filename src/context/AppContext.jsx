import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { INITIAL_INGREDIENTS, CATEGORIES } from '../data/constants';
import { getExpiryStatus } from '../utils/dateUtils';
import { findPendingNotifications, sendPendingNotifications, todayLocalStr } from '../utils/notificationUtils';
import { useAccountSync, newFridgeId, safeSetItem } from './useAccountSync';
import { loadNotifySettings, saveNotifySettings, setWarningDays } from '../utils/notifySettings';
import { isPushOnThisDevice } from '../services/pushClient';
import { loadIconOverrides, rememberIconForName } from '../data/foodIcons';
import {
  loadExtras, saveExtrasLocal, removeExtrasLocal, normalizeExtras,
  addToShopping, makeLogEntries, frequentItems as computeFrequentItems, LOG_LIMIT,
  pinFrequent, unpinFrequent, sameName
} from '../utils/fridgeExtras';

const AppContext = createContext();

const DEFAULT_CATEGORIES = CATEGORIES.filter(c => c !== '전체');

// 한 번도 쓰지 않은 냉장고의 시작 목록: 처음 기본 냉장고(user_demo)만 예시 식재료, 나머지는 빈 목록
const startingItems = (fridgeId) => (fridgeId === 'user_demo' ? INITIAL_INGREDIENTS : []);

export function AppProvider({ children }) {
  // Current user account (multi-user separation)
  const [currentUser, setCurrentUser] = useState(() => {
    return localStorage.getItem('fridgeon_current_user') || 'user_demo';
  });

  // User list
  const [users, setUsers] = useState(() => {
    const saved = localStorage.getItem('fridgeon_users');
    return saved ? JSON.parse(saved) : [
      { id: 'user_demo', name: '우리집 냉장고' },
      { id: 'user_office', name: '사무실 탕비실' },
      { id: 'user_studio', name: '자취방 미니냉장고' }
    ];
  });

  // Custom Gemini API key (fallback stored locally in browser, never committed)
  const [apiKey, setApiKey] = useState(() => {
    return localStorage.getItem('fridgeon_gemini_api_key') || '';
  });

  // Ingredients for the current user
  const [ingredients, setIngredients] = useState(() => {
    const storageKey = `fridgeon_items_${currentUser}`;
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return INITIAL_INGREDIENTS;
      }
    }
    return startingItems(currentUser);
  });

  // 지금 ingredients가 어느 냉장고의 목록인지 (냉장고 전환 직후 다른 냉장고에 잘못 저장되지 않도록)
  const ingredientsFidRef = useRef(currentUser);

  // Active navigation tab: 'dashboard' | 'register' | 'scanner' | 'recipes' | 'detail'
  const [currentTab, setCurrentTab] = useState('dashboard');
  const [selectedIngredientId, setSelectedIngredientId] = useState(null);

  // Browser Notification Settings
  const [notificationsEnabled, setNotificationsEnabled] = useState(() => {
    return localStorage.getItem('fridgeon_notifications_enabled') === 'true';
  });

  // Track sent notifications to prevent repeated duplicates
  const [sentNotifications, setSentNotifications] = useState(() => {
    const saved = localStorage.getItem('fridgeon_sent_notifications');
    try {
      return saved ? JSON.parse(saved) : {};
    } catch (e) {
      return {};
    }
  });
  // 확인이 연달아 실행돼도 같은 알림이 두 번 가지 않도록 최신 기록을 바로 참조
  const sentNotificationsRef = useRef(sentNotifications);

  // 사용자가 추가한 카테고리 (새 저장 이름: fridgeon_custom_categories)
  const [customCategories, setCustomCategories] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('fridgeon_custom_categories') || '[]');
      return Array.isArray(saved) ? saved.filter(c => typeof c === 'string' && c.trim()) : [];
    } catch (e) {
      return [];
    }
  });
  useEffect(() => {
    localStorage.setItem('fridgeon_custom_categories', JSON.stringify(customCategories));
  }, [customCategories]);

  // 알림 설정 (임박 기준 일수, 알림 종류, 하루 요약, 냉장고 범위)
  const [notifySettings, setNotifySettings] = useState(loadNotifySettings);
  const updateNotifySettings = (changes) => {
    setNotifySettings(prev => {
      const next = { ...prev, ...changes };
      saveNotifySettings(next);
      setWarningDays(next.warningDays);
      return next;
    });
  };

  // 화면 설정: 목록 그림 ('icon' 간단한 그림 | 'photo' 찍은 사진) — 이 기기에 저장
  const [displaySettings, setDisplaySettings] = useState(() => {
    try {
      return { listImage: 'icon', ...(JSON.parse(localStorage.getItem('fridgeon_display_settings') || '{}') || {}) };
    } catch (e) {
      return { listImage: 'icon' };
    }
  });
  const updateDisplaySettings = (changes) => {
    setDisplaySettings(prev => {
      const next = { ...prev, ...changes };
      localStorage.setItem('fridgeon_display_settings', JSON.stringify(next));
      return next;
    });
  };

  // '같은 이름은 이 그림' 기억 (그림 고르기에서 바꾸면 화면이 바로 다시 그려지도록 상태로 보관)
  const [iconOverrides, setIconOverrides] = useState(loadIconOverrides);

  // Toast / in-app notification banner
  const [toastMessage, setToastMessage] = useState(null);

  // 지금 냉장고의 장보기 목록·다 먹음/버림 기록 (로그인하면 가족과 공유)
  const [extras, setExtras] = useState(() => loadExtras(currentUser));
  useEffect(() => {
    setExtras(loadExtras(currentUser));
  }, [currentUser]);

  // 계정 로그인·동기화 (Firebase 설정이 없으면 아무것도 하지 않음)
  const { account, accountActions, remoteRef, itemsVersion } = useAccountSync({
    users, setUsers, currentUser, setCurrentUser,
    ingredients, setIngredients, ingredientsFidRef,
    customCategories, setCustomCategories, setToastMessage,
    extras, setExtras
  });

  // 기록·등록에 남길 내 이름 (로그인했을 때만: 닉네임 → 구글 이름 → 이메일 앞부분)
  const myName = account.status === 'signedIn'
    ? (account.profile?.nickname || account.user?.displayName || String(account.user?.email || '').split('@')[0] || '').trim()
    : '';

  // 장보기·기록 바꾸기: 화면 → 이 기기 사본 → (로그인 중이면) 서버
  const updateExtras = (change) => {
    const fid = currentUser;
    setExtras(prev => {
      const next = normalizeExtras(change(prev));
      saveExtrasLocal(fid, next);
      remoteRef.current?.updateExtras(fid, next);
      return next;
    });
  };

  const addShoppingItems = (entries) => {
    let added = [];
    updateExtras(prev => {
      const r = addToShopping(prev.shopping, entries, myName);
      added = r.added;
      return { ...prev, shopping: r.list };
    });
    return added.length;
  };
  const toggleShoppingItem = (id) => updateExtras(prev => ({
    ...prev, shopping: prev.shopping.map(s => (s.id === id ? { ...s, done: !s.done } : s))
  }));
  const removeShoppingItems = (ids) => {
    const set = new Set(ids);
    updateExtras(prev => ({ ...prev, shopping: prev.shopping.filter(s => !set.has(s.id)) }));
  };

  const frequentItems = useMemo(
    () => computeFrequentItems(extras.log, ingredients, 12, extras.frequent),
    [extras.log, ingredients, extras.frequent]
  );

  // 자주 사는 재료로 직접 고정 / 빼기 (가족과 공유)
  const isPinnedFrequent = (name) => extras.frequent.some(f => sameName(f.name, name));
  const pinFrequentItems = (items) => updateExtras(prev => ({ ...prev, frequent: pinFrequent(prev.frequent, items) }));
  const unpinFrequentItem = (name) => updateExtras(prev => ({ ...prev, frequent: unpinFrequent(prev.frequent, name) }));

  // 냉장고 선택 창 열림 여부 (홈 상단, 헤더, 마이페이지 어디서나 열 수 있도록 공유)
  const [fridgeModalOpen, setFridgeModalOpen] = useState(false);

  // 등록 대기 목록: 직접 입력·바코드로 담아 두었다가 한 번에 등록 (탭을 바꿔도 유지, 브라우저 탭을 닫으면 비워짐)
  const [draftItems, setDraftItems] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem('fridgeon_register_drafts') || '[]');
    } catch (e) {
      return [];
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem('fridgeon_register_drafts', JSON.stringify(draftItems));
    } catch (e) {
      // 저장 공간이 부족해도 화면의 목록은 그대로 사용 가능
    }
  }, [draftItems]);

  const addDraft = (item) => {
    const draft = { ...item, draftId: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` };
    setDraftItems(prev => [...prev, draft]);
    return draft;
  };
  const updateDraft = (draftId, fields) => {
    setDraftItems(prev => prev.map(d => (d.draftId === draftId ? { ...d, ...fields } : d)));
  };
  const removeDraft = (draftId) => {
    setDraftItems(prev => prev.filter(d => d.draftId !== draftId));
  };
  const clearDrafts = () => setDraftItems([]);

  // Sync users to localStorage
  useEffect(() => {
    localStorage.setItem('fridgeon_users', JSON.stringify(users));
  }, [users]);

  // Sync API key to localStorage
  useEffect(() => {
    localStorage.setItem('fridgeon_gemini_api_key', apiKey);
  }, [apiKey]);

  // Sync notification settings
  useEffect(() => {
    localStorage.setItem('fridgeon_notifications_enabled', notificationsEnabled ? 'true' : 'false');
  }, [notificationsEnabled]);

  useEffect(() => {
    localStorage.setItem('fridgeon_sent_notifications', JSON.stringify(sentNotifications));
  }, [sentNotifications]);

  // When switching user, reload their specific ingredients
  useEffect(() => {
    localStorage.setItem('fridgeon_current_user', currentUser);
    ingredientsFidRef.current = currentUser;
    const storageKey = `fridgeon_items_${currentUser}`;
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      try {
        setIngredients(JSON.parse(saved));
      } catch (e) {
        setIngredients(INITIAL_INGREDIENTS);
      }
    } else {
      setIngredients(startingItems(currentUser));
    }
  }, [currentUser]);

  // Persist current ingredients to localStorage
  useEffect(() => {
    const storageKey = `fridgeon_items_${ingredientsFidRef.current}`;
    // 저장 공간이 모자라도 화면은 계속 동작 (로그인 중이면 서버에 저장되어 있음)
    if (!safeSetItem(storageKey, JSON.stringify(ingredients))) {
      setToastMessage('브라우저 저장 공간이 부족해요. 사진이 많은 식재료를 정리하거나, 로그인하면 계정에 안전하게 저장돼요.');
      setTimeout(() => setToastMessage(null), 5000);
    }
  }, [ingredients]);

  // ---------- 소비기한 알림 ----------
  // 알림 클릭 시 해당 식재료 상세 화면으로 이동
  const openIngredientFromNotification = useCallback((data = {}) => {
    const { itemId, fridgeId } = data;
    if (fridgeId && fridgeId !== currentUser && users.some(u => u.id === fridgeId)) {
      setCurrentUser(fridgeId);
    }
    if (itemId) {
      setSelectedIngredientId(itemId);
      setCurrentTab('detail');
    } else {
      setCurrentTab('dashboard');
    }
  }, [currentUser, users]);

  // 앱이 켜져 있는 동안 주기적으로 다시 확인하기 위한 신호 (30분마다, 화면으로 돌아올 때마다)
  const [notifyTick, setNotifyTick] = useState(0);
  useEffect(() => {
    const bump = () => setNotifyTick(t => t + 1);
    const onVisible = () => { if (document.visibilityState === 'visible') bump(); };
    const timer = setInterval(bump, 30 * 60 * 1000);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // 임박(설정한 일수 이내), 1일 전, 당일, 기한 지남 → 식재료마다 단계별로 한 번씩 시스템 알림
  const checkExpiryNotifications = useCallback(async () => {
    if (!notificationsEnabled) return;
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    // 이 기기에서 서버 푸시(매일 9시)를 켰다면 앱이 따로 보내지 않음 (같은 알림 두 번 방지)
    if (isPushOnThisDevice()) return;

    // 모든 냉장고를 확인합니다. (현재 냉장고는 화면의 최신 상태 사용)
    const fridges = users.map(u => {
      let items = [];
      if (u.id === currentUser) {
        items = ingredients;
      } else {
        try {
          items = JSON.parse(localStorage.getItem(`fridgeon_items_${u.id}`) || '[]');
        } catch (e) {
          items = [];
        }
      }
      return { fridgeId: u.id, fridgeName: users.length > 1 ? u.name : '', items };
    }).filter(f => notifySettings.allFridges || f.fridgeId === currentUser);

    const { pending, nextHistory, changed } = findPendingNotifications(
      fridges,
      sentNotificationsRef.current,
      (stage) => (stage === 'expired' ? notifySettings.notifyExpired : notifySettings.notifySoon)
    );
    if (changed) {
      sentNotificationsRef.current = nextHistory;
      setSentNotifications(nextHistory);
    }
    await sendPendingNotifications(pending, openIngredientFromNotification);
  }, [ingredients, users, currentUser, notificationsEnabled, openIngredientFromNotification, notifySettings]);

  // 앱을 열 때, 식재료가 바뀔 때, 주기적으로 확인
  useEffect(() => {
    checkExpiryNotifications();
  }, [checkExpiryNotifications, notifyTick]);

  // 서비스 워커 알림을 눌렀을 때 (sw.js가 보내는 메시지 / 앱이 닫혀 있었다면 주소의 ?item=)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const itemId = params.get('item');
    if (itemId) {
      openIngredientFromNotification({ itemId, fridgeId: params.get('fridge') || undefined });
      window.history.replaceState(null, '', window.location.pathname);
    }

    if (!('serviceWorker' in navigator)) return;
    const onMessage = (event) => {
      if (event.data?.type === 'OPEN_INGREDIENT') {
        openIngredientFromNotification(event.data);
      }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 하루 한 번, 앱을 열면 화면 안에서 오늘 확인할 식재료를 알려줍니다. (알림 권한이 없어도 표시)
  useEffect(() => {
    const today = todayLocalStr();
    const summaryKey = `${currentUser}_${today}`;
    if (!notifySettings.dailySummary) return;
    if (localStorage.getItem('fridgeon_last_daily_summary') === summaryKey) return;

    let soon = 0;
    let expired = 0;
    ingredients.forEach(item => {
      const { status } = getExpiryStatus(item.expiryDate);
      if (status === 'expired') expired++;
      else if (status === 'warning') soon++;
    });
    localStorage.setItem('fridgeon_last_daily_summary', summaryKey);
    if (soon + expired === 0) return;

    const parts = [];
    if (soon > 0) parts.push(`임박 ${soon}가지`);
    if (expired > 0) parts.push(`기한 지남 ${expired}가지`);
    setToastMessage(`오늘 확인할 식재료: ${parts.join(' · ')}`);
    const timer = setTimeout(() => setToastMessage(null), 5000);
    return () => clearTimeout(timer);
    // 냉장고를 바꿨을 때만 다시 확인 (식재료 수정할 때마다 뜨지 않도록)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser]);

  // Request browser notification permission
  const requestNotificationPermission = async () => {
    if (!('Notification' in window)) {
      alert('현재 브라우저는 시스템 알림을 지원하지 않습니다.');
      return false;
    }
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      setNotificationsEnabled(true);
      setToastMessage(`브라우저 알림이 켜졌어요. 소비기한 ${notifySettings.warningDays}일 이내, 하루 전, 당일, 기한이 지났을 때 알려드려요.`);
      setTimeout(() => setToastMessage(null), 4000);
      return true;
    } else {
      setNotificationsEnabled(false);
      alert('알림 권한이 차단되었거나 거부되었습니다. 브라우저 사이트 설정에서 알림을 허용해주세요.');
      return false;
    }
  };

  const toggleNotifications = async () => {
    // 켜져 있어도 브라우저에서 권한이 막혔다면 다시 허용을 요청
    const granted = typeof Notification !== 'undefined' && Notification.permission === 'granted';
    if (notificationsEnabled && granted) {
      setNotificationsEnabled(false);
      setToastMessage('브라우저 알림이 꺼졌습니다.');
      setTimeout(() => setToastMessage(null), 3000);
    } else {
      await requestNotificationPermission();
    }
  };

  // Actions
  const addIngredient = (newItem) => {
    const itemWithId = {
      ...newItem,
      ...(myName && !newItem.addedBy ? { addedBy: myName } : {}), // 가족 중 누가 등록했는지
      id: `item-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      createdAt: new Date().toISOString()
    };
    setIngredients(prev => [itemWithId, ...prev]);
    return itemWithId;
  };

  const addMultipleIngredients = (newItems) => {
    const itemsWithIds = newItems.map((item, idx) => ({
      ...item,
      ...(myName && !item.addedBy ? { addedBy: myName } : {}),
      id: `item-${Date.now()}-${idx}-${Math.random().toString(36).substr(2, 4)}`,
      createdAt: new Date().toISOString()
    }));
    setIngredients(prev => [...itemsWithIds, ...prev]);
    return itemsWithIds;
  };

  const updateIngredient = (id, updatedFields) => {
    setIngredients(prev => prev.map(item => {
      if (item.id === id) {
        return { ...item, ...updatedFields };
      }
      return item;
    }));
  };

  const deleteIngredient = (id) => {
    setIngredients(prev => prev.filter(item => item.id !== id));
    if (selectedIngredientId === id) {
      setSelectedIngredientId(null);
      setCurrentTab('dashboard');
    }
  };

  /**
   * 식재료 그림 직접 고르기
   * emoji가 ''이면 '자동(이름으로 찾기)'으로 되돌림. rememberName이면 같은 이름의 다른 식재료에도 적용
   */
  const setItemIcon = (id, emoji, rememberName = true) => {
    const item = ingredients.find(i => i.id === id);
    updateIngredient(id, { icon: emoji || '' });
    if (item && rememberName) {
      rememberIconForName(item.name, emoji || '');
      setIconOverrides(loadIconOverrides());
    }
  };

  // 여러 식재료 한 번에 삭제
  const deleteIngredients = (ids) => {
    const idSet = new Set(ids);
    setIngredients(prev => prev.filter(item => !idSet.has(item.id)));
    if (selectedIngredientId && idSet.has(selectedIngredientId)) {
      setSelectedIngredientId(null);
      setCurrentTab('dashboard');
    }
  };

  /**
   * 다 먹음 / 버림: 기록을 남기고 냉장고에서 뺌
   * @param {string[]} ids 식재료 id
   * @param {'eaten'|'discarded'} type
   * @param {{ toShopping?: boolean }} options toShopping이면 장보기 목록에도 넣음
   */
  const finishIngredients = (ids, type, options = {}) => {
    const idSet = new Set(ids);
    const targets = ingredients.filter(i => idSet.has(i.id));
    if (targets.length === 0) return 0;
    const entries = makeLogEntries(targets, type, myName);
    updateExtras(prev => {
      const shopping = options.toShopping ? addToShopping(prev.shopping, targets, myName).list : prev.shopping;
      return { shopping, log: [...prev.log, ...entries].slice(-LOG_LIMIT) };
    });
    deleteIngredients(ids);
    return targets.length;
  };

  // 즐겨찾기 켜기/끄기 (식재료에 favorite 필드만 추가, 기존 데이터는 그대로)
  const toggleFavorite = (id) => {
    setIngredients(prev => prev.map(item =>
      item.id === id ? { ...item, favorite: !item.favorite } : item
    ));
  };

  // Consume / Deduct quantity
  const consumeIngredient = (id, amount = 1) => {
    setIngredients(prev => {
      return prev.map(item => {
        if (item.id === id) {
          const newQty = Math.max(0, Number(item.quantity) - Number(amount));
          return { ...item, quantity: newQty };
        }
        return item;
      }).filter(item => item.quantity > 0);
    });
  };

  const switchUser = (userId) => {
    setCurrentUser(userId);
    setSelectedIngredientId(null);
    setCurrentTab('dashboard');
  };

  const addNewUser = (userName) => {
    const newId = newFridgeId();
    const newUser = { id: newId, name: userName };
    remoteRef.current?.createFridge(newUser);
    // 새 냉장고는 빈 목록으로 시작 (예전에는 예시 식재료가 채워져 있었음)
    localStorage.setItem(`fridgeon_items_${newId}`, '[]');
    setUsers(prev => [...prev, newUser]);
    setCurrentUser(newId);
  };

  // ---------- 카테고리 관리 ----------
  // 기본 카테고리 + 사용자가 추가한 카테고리 (모든 냉장고에서 함께 사용)
  const categories = useMemo(() => [...DEFAULT_CATEGORIES, ...customCategories], [customCategories]);

  // 현재 냉장고의 카테고리별 식재료 개수
  const categoryCounts = useMemo(() => {
    const counts = {};
    ingredients.forEach(i => {
      const c = i.category || '기타';
      counts[c] = (counts[c] || 0) + 1;
    });
    return counts;
  }, [ingredients]);

  /** 모든 냉장고(+등록 대기 목록)의 식재료 카테고리를 한꺼번에 바꿉니다. 데이터는 지우지 않습니다. */
  const reassignCategory = (from, to) => {
    const fix = (item) => (item.category === from ? { ...item, category: to } : item);
    remoteRef.current?.reassignCategory(users.filter(u => u.id !== currentUser).map(u => u.id), from, to);
    setIngredients(prev => prev.map(fix));
    setDraftItems(prev => prev.map(fix));
    users.forEach(u => {
      if (u.id === currentUser) return;
      const key = `fridgeon_items_${u.id}`;
      try {
        const list = JSON.parse(localStorage.getItem(key) || 'null');
        if (Array.isArray(list) && list.some(i => i.category === from)) {
          localStorage.setItem(key, JSON.stringify(list.map(fix)));
        }
      } catch (e) {
        // 읽을 수 없는 목록은 건드리지 않음
      }
    });
  };

  // 다른 냉장고까지 포함해 이 카테고리를 쓰는 식재료 개수 (삭제 안내용)
  const countCategoryEverywhere = (name) => {
    let total = 0;
    users.forEach(u => {
      if (u.id === currentUser) {
        total += ingredients.filter(i => i.category === name).length;
        return;
      }
      try {
        const list = JSON.parse(localStorage.getItem(`fridgeon_items_${u.id}`) || '[]');
        total += list.filter(i => i.category === name).length;
      } catch (e) {
        // 무시
      }
    });
    return total;
  };

  const validateCategoryName = (name, except = null) => {
    const n = String(name || '').trim();
    if (!n) return '카테고리 이름을 입력해 주세요.';
    if (n.length > 12) return '카테고리 이름은 12자까지 쓸 수 있어요.';
    if (n === '전체' || (n !== except && categories.includes(n))) return '이미 있는 카테고리 이름이에요.';
    return '';
  };

  const addCategory = (name) => {
    const error = validateCategoryName(name);
    if (error) return error;
    setCustomCategories(prev => [...prev, name.trim()]);
    return '';
  };

  const renameCategory = (oldName, newName) => {
    if (!customCategories.includes(oldName)) return '기본 카테고리는 이름을 바꿀 수 없어요.';
    const error = validateCategoryName(newName, oldName);
    if (error) return error;
    const n = newName.trim();
    if (n === oldName) return '';
    setCustomCategories(prev => prev.map(c => (c === oldName ? n : c)));
    reassignCategory(oldName, n);
    return '';
  };

  // 삭제해도 식재료는 지우지 않고 '기타'로 옮깁니다.
  const deleteCategory = (name) => {
    if (!customCategories.includes(name)) return false;
    setCustomCategories(prev => prev.filter(c => c !== name));
    reassignCategory(name, '기타');
    return true;
  };

  // ---------- 냉장고 관리 (users 목록 = 냉장고 목록) ----------
  // 기본 냉장고: isDefault 표시가 있는 냉장고, 없으면 목록의 첫 번째
  const defaultFridgeId = (users.find(u => u.isDefault) || users[0])?.id;

  // 냉장고별 식재료 개수 (현재 냉장고는 화면의 최신 상태 사용)
  const fridgeItemCounts = useMemo(() => {
    const counts = {};
    users.forEach(u => {
      if (u.id === currentUser) {
        counts[u.id] = ingredients.length;
        return;
      }
      try {
        counts[u.id] = JSON.parse(localStorage.getItem(`fridgeon_items_${u.id}`) || 'null')?.length ?? 0;
      } catch (e) {
        counts[u.id] = 0;
      }
    });
    return counts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [users, currentUser, ingredients, itemsVersion]);

  const renameFridge = (id, name) => {
    const trimmed = String(name || '').trim();
    if (!trimmed) return false;
    setUsers(prev => prev.map(u => (u.id === id ? { ...u, name: trimmed } : u)));
    remoteRef.current?.renameFridge(id, trimmed);
    return true;
  };

  const setDefaultFridge = (id) => {
    setUsers(prev => prev.map(u => ({ ...u, isDefault: u.id === id })));
    remoteRef.current?.setDefaultFridge(id);
  };

  /**
   * 냉장고 삭제: 그 냉장고의 식재료·레시피 기록도 함께 지웁니다.
   * 기본 냉장고는 지울 수 없고(먼저 다른 냉장고를 기본으로 지정), 마지막 남은 냉장고도 지울 수 없습니다.
   */
  const deleteFridge = (id) => {
    if (users.length <= 1 || id === defaultFridgeId) return false;
    if (id === currentUser) {
      setCurrentUser(defaultFridgeId);
      setSelectedIngredientId(null);
    }
    setUsers(prev => prev.filter(u => u.id !== id));
    localStorage.removeItem(`fridgeon_items_${id}`);
    localStorage.removeItem(`fridgeon_recipes_${id}`);
    removeExtrasLocal(id);
    // 로그인 중: 내가 만든 냉장고면 서버에서도 삭제, 공유받은 냉장고면 나만 빠지기
    remoteRef.current?.removeFridge(id);
    return true;
  };

  // Stats calculation
  const stats = useMemo(() => {
    let total = ingredients.length;
    let warning = 0;
    let expired = 0;
    let safe = 0;

    let storageCounts = {
      '냉장실': 0,
      '냉동실': 0,
      '신선실': 0,
      '실온보관': 0
    };

    ingredients.forEach(item => {
      const { status } = getExpiryStatus(item.expiryDate);
      if (status === 'expired') expired++;
      else if (status === 'warning') warning++;
      else safe++;

      const st = item.storage || '냉장실';
      storageCounts[st] = (storageCounts[st] || 0) + 1;
    });

    return { total, warning, expired, safe, storageCounts };
  }, [ingredients, notifySettings.warningDays]);

  const value = {
    currentUser,
    users,
    switchUser,
    addNewUser,
    account,
    accountActions,
    categories,
    customCategories,
    defaultCategories: DEFAULT_CATEGORIES,
    categoryCounts,
    countCategoryEverywhere,
    addCategory,
    renameCategory,
    deleteCategory,
    defaultFridgeId,
    fridgeItemCounts,
    renameFridge,
    setDefaultFridge,
    deleteFridge,
    apiKey,
    setApiKey,
    ingredients,
    addIngredient,
    addMultipleIngredients,
    updateIngredient,
    deleteIngredient,
    deleteIngredients,
    finishIngredients,
    extras,
    addShoppingItems,
    toggleShoppingItem,
    removeShoppingItems,
    frequentItems,
    isPinnedFrequent,
    pinFrequentItems,
    unpinFrequentItem,
    myName,
    toggleFavorite,
    consumeIngredient,
    fridgeModalOpen,
    setFridgeModalOpen,
    draftItems,
    addDraft,
    updateDraft,
    removeDraft,
    clearDrafts,
    stats,
    currentTab,
    setCurrentTab,
    selectedIngredientId,
    setSelectedIngredientId,
    notificationsEnabled,
    toggleNotifications,
    notifySettings,
    updateNotifySettings,
    displaySettings,
    updateDisplaySettings,
    iconOverrides,
    setItemIcon,
    openIngredientFromNotification,
    toastMessage,
    setToastMessage
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
