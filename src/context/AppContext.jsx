import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { INITIAL_INGREDIENTS } from '../data/constants';
import { getExpiryStatus } from '../utils/dateUtils';
import { findPendingNotifications, sendPendingNotifications, todayLocalStr } from '../utils/notificationUtils';

const AppContext = createContext();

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
    return INITIAL_INGREDIENTS;
  });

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

  // Toast / in-app notification banner
  const [toastMessage, setToastMessage] = useState(null);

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
    const storageKey = `fridgeon_items_${currentUser}`;
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      try {
        setIngredients(JSON.parse(saved));
      } catch (e) {
        setIngredients(INITIAL_INGREDIENTS);
      }
    } else {
      setIngredients(INITIAL_INGREDIENTS);
    }
  }, [currentUser]);

  // Persist current ingredients to localStorage
  useEffect(() => {
    const storageKey = `fridgeon_items_${currentUser}`;
    localStorage.setItem(storageKey, JSON.stringify(ingredients));
  }, [ingredients, currentUser]);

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

  // 소비기한 3일 이내, 1일 전, 당일, 기한 지남 → 식재료마다 단계별로 한 번씩 시스템 알림
  const checkExpiryNotifications = useCallback(async () => {
    if (!notificationsEnabled) return;
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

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
    });

    const { pending, nextHistory, changed } = findPendingNotifications(fridges, sentNotificationsRef.current);
    if (changed) {
      sentNotificationsRef.current = nextHistory;
      setSentNotifications(nextHistory);
    }
    await sendPendingNotifications(pending, openIngredientFromNotification);
  }, [ingredients, users, currentUser, notificationsEnabled, openIngredientFromNotification]);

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
      setToastMessage('브라우저 알림이 켜졌습니다. 소비기한 3일 이내, 1일 전, 당일, 기한이 지났을 때 알려드립니다.');
      setTimeout(() => setToastMessage(null), 4000);
      return true;
    } else {
      setNotificationsEnabled(false);
      alert('알림 권한이 차단되었거나 거부되었습니다. 브라우저 사이트 설정에서 알림을 허용해주세요.');
      return false;
    }
  };

  const toggleNotifications = async () => {
    if (notificationsEnabled) {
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
      id: `item-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      createdAt: new Date().toISOString()
    };
    setIngredients(prev => [itemWithId, ...prev]);
    return itemWithId;
  };

  const addMultipleIngredients = (newItems) => {
    const itemsWithIds = newItems.map((item, idx) => ({
      ...item,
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
    const newId = `user_${Date.now()}`;
    const newUser = { id: newId, name: userName };
    setUsers(prev => [...prev, newUser]);
    setCurrentUser(newId);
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
  }, [ingredients]);

  const value = {
    currentUser,
    users,
    switchUser,
    addNewUser,
    apiKey,
    setApiKey,
    ingredients,
    addIngredient,
    addMultipleIngredients,
    updateIngredient,
    deleteIngredient,
    consumeIngredient,
    stats,
    currentTab,
    setCurrentTab,
    selectedIngredientId,
    setSelectedIngredientId,
    notificationsEnabled,
    toggleNotifications,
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
