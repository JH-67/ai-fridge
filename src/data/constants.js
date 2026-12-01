export const INITIAL_INGREDIENTS = [
  {
    id: "item-1",
    name: "토마토",
    category: "채소류",
    storage: "냉장실",
    quantity: 4,
    unit: "개",
    expiryDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    imageUrl: "https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=400&auto=format&fit=crop&q=80",
    memo: "완숙 토마토",
    createdAt: new Date().toISOString()
  },
  {
    id: "item-2",
    name: "우유",
    category: "유제품",
    storage: "냉장실",
    quantity: 1,
    unit: "L",
    expiryDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    imageUrl: "https://images.unsplash.com/photo-1550583724-b2692b85b150?w=400&auto=format&fit=crop&q=80",
    memo: "900ml 팩",
    createdAt: new Date().toISOString()
  },
  {
    id: "item-3",
    name: "연어",
    category: "수산물",
    storage: "냉동실",
    quantity: 300,
    unit: "g",
    expiryDate: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    imageUrl: "https://images.unsplash.com/photo-1467003909585-2f8a72700288?w=400&auto=format&fit=crop&q=80",
    memo: "요리용",
    createdAt: new Date().toISOString()
  },
  {
    id: "item-4",
    name: "가공식품",
    category: "가공식품",
    storage: "냉장실",
    quantity: 1,
    unit: "개",
    expiryDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    imageUrl: "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400&auto=format&fit=crop&q=80",
    memo: "바로 먹을 수 있음",
    createdAt: new Date().toISOString()
  },
  {
    id: "item-5",
    name: "브로콜리",
    category: "채소류",
    storage: "냉장실",
    quantity: 1,
    unit: "개",
    expiryDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    imageUrl: "https://images.unsplash.com/photo-1459411621453-7b03977f4bfc?w=400&auto=format&fit=crop&q=80",
    memo: "신선한 브로콜리",
    createdAt: new Date().toISOString()
  },
  {
    id: "item-6",
    name: "계란",
    category: "육류/계란",
    storage: "냉장실",
    quantity: 8,
    unit: "개",
    expiryDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    imageUrl: "https://images.unsplash.com/photo-1506976785307-8732e854ad03?w=400&auto=format&fit=crop&q=80",
    memo: "신선란",
    createdAt: new Date().toISOString()
  },
  {
    id: "item-7",
    name: "닭고기",
    category: "육류/계란",
    storage: "냉동실",
    quantity: 5,
    unit: "개",
    expiryDate: new Date(Date.now() + 65 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    imageUrl: "https://images.unsplash.com/photo-1604503468506-a8da13d82791?w=400&auto=format&fit=crop&q=80",
    memo: "냉동 닭다리",
    createdAt: new Date().toISOString()
  },
  {
    id: "item-8",
    name: "요거트",
    category: "유제품",
    storage: "냉장실",
    quantity: 1,
    unit: "개",
    expiryDate: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    imageUrl: "https://images.unsplash.com/photo-1488477181946-6428a0291777?w=400&auto=format&fit=crop&q=80",
    memo: "소비기한 확인 필요",
    createdAt: new Date().toISOString()
  }
];

export const CATEGORIES = [
  "전체",
  "채소류",
  "과일류",
  "육류/계란",
  "수산물",
  "유제품",
  "가공식품",
  "곡류/잡곡",
  "양념/소스",
  "기타"
];

export const STORAGE_TYPES = [
  "냉장실",
  "냉동실",
  "신선실",
  "실온보관"
];

export const UNITS = [
  "개",
  "팩",
  "g",
  "kg",
  "ml",
  "L",
  "병",
  "캔",
  "봉",
  "박스"
];

// 하단 메뉴(스마트폰)와 상단 메뉴(PC)에서 함께 쓰는 메뉴 목록
// activeFor: 이 메뉴가 선택된 것으로 보일 화면들
export const NAV_ITEMS = [
  { id: 'dashboard', label: '홈', icon: 'home', activeFor: ['dashboard', 'detail'] },
  { id: 'scanner', label: '상품 등록', icon: 'add_circle', activeFor: ['register', 'scanner', 'barcode'] },
  { id: 'recipes', label: '레시피', icon: 'restaurant_menu', activeFor: ['recipes'] },
  { id: 'shopping', label: '장보기', icon: 'shopping_cart', activeFor: ['shopping'] },
  { id: 'mypage', label: '마이페이지', icon: 'person', activeFor: ['mypage'] }
];
