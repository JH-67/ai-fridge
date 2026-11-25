export const INITIAL_INGREDIENTS = [
  {
    id: "item-1",
    name: "Tomato",
    category: "Vegetables",
    storage: "Refrigerator",
    quantity: 4,
    unit: "pcs",
    expiryDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    imageUrl: "https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=400&auto=format&fit=crop&q=80",
    memo: "Fresh tomato",
    createdAt: new Date().toISOString()
  },
  {
    id: "item-2",
    name: "Milk",
    category: "Dairy",
    storage: "Refrigerator",
    quantity: 1,
    unit: "L",
    expiryDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    imageUrl: "https://images.unsplash.com/photo-1550583724-b2692b85b150?w=400&auto=format&fit=crop&q=80",
    memo: "Milk 900ml",
    createdAt: new Date().toISOString()
  },
  {
    id: "item-3",
    name: "Salmon",
    category: "Seafood",
    storage: "Freezer",
    quantity: 300,
    unit: "g",
    expiryDate: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    imageUrl: "https://images.unsplash.com/photo-1467003909585-2f8a72700288?w=400&auto=format&fit=crop&q=80",
    memo: "For cooking",
    createdAt: new Date().toISOString()
  },
  {
    id: "item-4",
    name: "Processed Food",
    category: "Processed Food",
    storage: "Refrigerator",
    quantity: 1,
    unit: "pcs",
    expiryDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    imageUrl: "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400&auto=format&fit=crop&q=80",
    memo: "Ready to eat",
    createdAt: new Date().toISOString()
  },
  {
    id: "item-5",
    name: "Broccoli",
    category: "Vegetables",
    storage: "Refrigerator",
    quantity: 1,
    unit: "pcs",
    expiryDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    imageUrl: "https://images.unsplash.com/photo-1459411621453-7b03977f4bfc?w=400&auto=format&fit=crop&q=80",
    memo: "Fresh broccoli",
    createdAt: new Date().toISOString()
  },
  {
    id: "item-6",
    name: "Eggs",
    category: "Meat and Eggs",
    storage: "Refrigerator",
    quantity: 8,
    unit: "pcs",
    expiryDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    imageUrl: "https://images.unsplash.com/photo-1506976785307-8732e854ad03?w=400&auto=format&fit=crop&q=80",
    memo: "Fresh eggs",
    createdAt: new Date().toISOString()
  },
  {
    id: "item-7",
    name: "Chicken",
    category: "Meat and Eggs",
    storage: "Freezer",
    quantity: 5,
    unit: "pcs",
    expiryDate: new Date(Date.now() + 65 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    imageUrl: "https://images.unsplash.com/photo-1604503468506-a8da13d82791?w=400&auto=format&fit=crop&q=80",
    memo: "Frozen chicken",
    createdAt: new Date().toISOString()
  },
  {
    id: "item-8",
    name: "Yogurt",
    category: "Dairy",
    storage: "Refrigerator",
    quantity: 1,
    unit: "pcs",
    expiryDate: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    imageUrl: "https://images.unsplash.com/photo-1488477181946-6428a0291777?w=400&auto=format&fit=crop&q=80",
    memo: "Check expiration date",
    createdAt: new Date().toISOString()
  }
];

export const CATEGORIES = [
  "All",
  "Vegetables",
  "Fruits",
  "Meat and Eggs",
  "Seafood",
  "Dairy",
  "Processed Food",
  "Grains",
  "Sauces",
  "Other"
];

export const STORAGE_TYPES = [
  "Refrigerator",
  "Freezer",
  "Pantry",
  "Room Temperature"
];

export const UNITS = [
  "pcs",
  "pack",
  "g",
  "kg",
  "ml",
  "L",
  "bottle",
  "can",
  "bag",
  "box"
];