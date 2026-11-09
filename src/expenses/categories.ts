export const expenseCategories = [
  {
    key: "food",
    label: "餐饮",
    keywords: [
      "早餐",
      "午餐",
      "晚餐",
      "食堂",
      "外卖",
      "餐厅",
      "饭店",
      "咖啡",
      "奶茶",
      "小吃",
      "餐饮",
    ],
  },
  {
    key: "clothing",
    label: "服饰鞋包",
    keywords: ["服饰", "衣服", "羽绒服", "鞋子", "鞋店", "背包", "服装"],
  },
  {
    key: "housing",
    label: "住房家居",
    keywords: ["房租", "物业费", "家具", "家居", "装修", "租房", "住房"],
  },
  {
    key: "transport",
    label: "交通出行",
    keywords: [
      "地铁",
      "公交",
      "打车",
      "出租车",
      "网约车",
      "加油",
      "停车费",
      "高铁",
      "交通出行",
    ],
  },
  {
    key: "utilities",
    label: "水电通信",
    keywords: ["水费", "电费", "燃气费", "话费", "宽带", "流量费", "通信费"],
  },
  {
    key: "daily_goods",
    label: "日用百货",
    keywords: [
      "日用品",
      "纸巾",
      "洗发水",
      "牙膏",
      "洗衣液",
      "百货",
      "家用杂物",
    ],
  },
  {
    key: "education",
    label: "学习教育",
    keywords: [
      "学费",
      "课程",
      "培训",
      "教材",
      "图书",
      "文具",
      "考试费",
      "教育",
    ],
  },
  {
    key: "entertainment",
    label: "娱乐休闲",
    keywords: [
      "电影票",
      "游戏会员",
      "视频会员",
      "演唱会",
      "ktv",
      "娱乐",
      "游乐园",
    ],
  },
  {
    key: "sports",
    label: "运动健身",
    keywords: ["健身", "运动", "球馆", "游泳馆", "体育", "瑜伽课"],
  },
  {
    key: "healthcare",
    label: "医疗健康",
    keywords: ["医院", "药费", "药店", "挂号费", "体检", "医疗", "看病"],
  },
  {
    key: "travel",
    label: "旅行",
    keywords: ["旅行", "旅游", "景区", "民宿", "酒店", "机票"],
  },
  {
    key: "gifts",
    label: "人情礼物",
    keywords: ["礼物", "礼品", "红包", "礼金", "随礼"],
  },
  { key: "other", label: "其他", keywords: [] },
] as const;

export type ExpenseCategoryKey = (typeof expenseCategories)[number]["key"];

export function expenseCategoryLabel(key: ExpenseCategoryKey | null) {
  return expenseCategories.find((item) => item.key === key)?.label ?? "未分类";
}

export function classifyExpenseDescription(
  description: string,
): ExpenseCategoryKey | null {
  const normalized = description.trim().toLocaleLowerCase("zh-CN");
  if (!normalized) return null;
  const matches = expenseCategories.filter((category) =>
    category.keywords.some((keyword) =>
      normalized.includes(keyword.toLocaleLowerCase("zh-CN")),
    ),
  );
  return matches.length === 1 ? matches[0].key : null;
}
