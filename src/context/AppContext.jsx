import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { INITIAL_INGREDIENTS } from '../data/constants';
import { getExpiryStatus } from '../utils/dateUtils';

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
    return saved ? JSON.parse(saved) : {};
  });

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

  // Check and fire notifications for expiring ingredients (3일 전, 1일 전, 당일, 초과)
  const checkExpiryNotifications = useCallback(() => {
    if (!notificationsEnabled) return;
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    const todayStr = new Date().toISOString().split('T')[0];
    const newSent = { ...sentNotifications };
    let hasNewSent = false;

    ingredients.forEach(item => {
      const { days, status } = getExpiryStatus(item.expiryDate);
      // We notify at: 3 days left (days === 3), 1 day left (days === 1), today (days === 0), and expired (days === -1)
      let notifyType = null;
      if (days === 3) notifyType = 'd_minus_3';
      else if (days === 1) notifyType = 'd_minus_1';
      else if (days === 0) notifyType = 'd_day';
      else if (days === -1) notifyType = 'expired_today';

      if (notifyType) {
        const notifKey = `${item.id}_${notifyType}_${todayStr}`;
        if (!newSent[notifKey]) {
          newSent[notifKey] = true;
          hasNewSent = true;

          let title = `[냉장고ON] 소비기한 알림: ${item.name}`;
          let body = '';
          if (days === 3) body = `${item.name}의 소비기한이 3일 남았습니다. 요리에 활용해보세요!`;
          else if (days === 1) body = `[긴급] ${item.name}의 소비기한이 내일까지입니다!`;
          else if (days === 0) body = `[오늘 만료] ${item.name}의 소비기한이 오늘까지입니다!`;
          else if (days === -1) body = `[기한 초과] ${item.name}의 소비기한이 지났습니다. 상태를 확인하세요.`;

          try {
            const notif = new Notification(title, {
              body,
              icon: item.imageUrl || '/icon.png',
              tag: notifKey
            });

            notif.onclick = () => {
              window.focus();
              setSelectedIngredientId(item.id);
              setCurrentTab('detail');
            };
          } catch (e) {
            console.warn('System notification error:', e);
          }
        }
      }
    });

    if (hasNewSent) {
      setSentNotifications(newSent);
    }
  }, [ingredients, notificationsEnabled, sentNotifications]);

  // Run notification check on mount and whenever ingredients change
  useEffect(() => {
    checkExpiryNotifications();
  }, [checkExpiryNotifications]);

  // Request browser notification permission
  const requestNotificationPermission = async () => {
    if (!('Notification' in window)) {
      alert('현재 브라우저는 시스템 알림을 지원하지 않습니다.');
      return false;
    }
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      setNotificationsEnabled(true);
      setToastMessage('브라우저 알림이 켜졌습니다. 소비기한 3일 전, 1일 전, 당일에 알림을 보내드립니다.');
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
