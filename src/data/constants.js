// Initial sample ingredients matching the Stitch mockup
export const INITIAL_INGREDIENTS = [
  {
    id: "item-1",
    name: "완숙 토마토",
    category: "채소류",
    storage: "냉장실",
    quantity: 4,
    unit: "개",
    expiryDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // D-2
    imageUrl: "https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=400&auto=format&fit=crop&q=80",
    memo: "샌드위치 또는 파스타용",
    createdAt: new Date().toISOString()
  },
  {
    id: "item-2",
    name: "유기농 흰우유",
    category: "유제품",
    storage: "냉장실",
    quantity: 1,
    unit: "팩",
    expiryDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // D-5
    imageUrl: "https://images.unsplash.com/photo-1550583724-b2692b85b150?w=400&auto=format&fit=crop&q=80",
    memo: "냉장도어 보관 900ml",
    createdAt: new Date().toISOString()
  },
  {
    id: "item-3",
    name: "노르웨이 생연어",
    category: "수산물",
    storage: "신선실",
    quantity: 300,
    unit: "g",
    expiryDate: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // D-1
    imageUrl: "https://images.unsplash.com/photo-1467003909585-2f8a72700288?w=400&auto=format&fit=crop&q=80",
    memo: "회 또는 스테이크",
    createdAt: new Date().toISOString()
  },
  {
    id: "item-4",
    name: "찌개용 국산 두부",
    category: "가공식품",
    storage: "냉장실",
    quantity: 1,
    unit: "모",
    expiryDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // D-3
    imageUrl: "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400&auto=format&fit=crop&q=80",
    memo: "된장찌개용 300g",
    createdAt: new Date().toISOString()
  },
  {
    id: "item-5",
    name: "제주 유기농 브로콜리",
    category: "채소류",
    storage: "냉장실",
    quantity: 1,
    unit: "송이",
    expiryDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // D-7
    imageUrl: "https://images.unsplash.com/photo-1459411621453-7b03977f4bfc?w=400&auto=format&fit=crop&q=80",
    memo: "데쳐서 초고추장에 찍어먹기",
    createdAt: new Date().toISOString()
  },
  {
    id: "item-6",
    name: "무항생제 신선란 (10구)",
    category: "축산물",
    storage: "냉장실",
    quantity: 8,
    unit: "개",
    expiryDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // D-14
    imageUrl: "https://images.unsplash.com/photo-1506976785307-8732e854ad03?w=400&auto=format&fit=crop&q=80",
    memo: "달걀말이 또는 삶은계란",
    createdAt: new Date().toISOString()
  },
  {
    id: "item-7",
    name: "개별냉동 닭가슴살",
    category: "육류",
    storage: "냉동실",
    quantity: 5,
    unit: "팩",
    expiryDate: new Date(Date.now() + 65 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // Safe
    imageUrl: "https://images.unsplash.com/photo-1604503468506-a8da13d82791?w=400&auto=format&fit=crop&q=80",
    memo: "단백질 식단",
    createdAt: new Date().toISOString()
  },
  {
    id: "item-8",
    name: "플레인 그릭요거트",
    category: "유제품",
    storage: "냉장실",
    quantity: 1,
    unit: "개",
    expiryDate: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // Expired (D+1)
    imageUrl: "https://images.unsplash.com/photo-1488477181946-6428a0291777?w=400&auto=format&fit=crop&q=80",
    memo: "확인 후 소비/폐기 권장",
    createdAt: new Date().toISOString()
  }
];

export const CATEGORIES = [
  "전체", "채소류", "과일류", "육류", "수산물", "유제품", "축산물", "가공식품", "양념/소스", "기타"
];

export const STORAGE_TYPES = [
  "냉장실", "냉동실", "신선실", "실온보관"
];

export const UNITS = [
  "개", "팩", "g", "kg", "ml", "L", "모", "송이", "봉", "줄", "마리", "캔", "병"
];
