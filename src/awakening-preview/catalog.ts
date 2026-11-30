import {
  GRADE_ORDER,
  TALENT_RULES,
  type TalentGrade,
} from "../system/talent.ts";

export type { TalentGrade } from "../system/talent.ts";

export type TrialMode =
  | "restore"
  | "strike"
  | "element"
  | "bind"
  | "guard"
  | "reveal"
  | "shift"
  | "resonate"
  | "summon"
  | "build"
  | "transform"
  | "rewind";

export interface TalentAbility {
  id: string;
  name: string;
  familyId: string;
  family: string;
  color: string;
  icon: string;
  description: string;
  limit: string;
  trial: {
    mode: TrialMode;
    action: string;
    target: string;
    result: string;
  };
}

type AbilitySeed = readonly [
  id: string,
  name: string,
  icon: string,
  description: string,
  limit: string,
  action: string,
  target: string,
  result: string,
];

type FamilySeed = readonly [
  id: string,
  name: string,
  color: string,
  mode: TrialMode,
  abilities: readonly [AbilitySeed, AbilitySeed, AbilitySeed, AbilitySeed],
];

const SEEDS: readonly FamilySeed[] = [
  [
    "healing",
    "治疗",
    "#78efba",
    "restore",
    [
      [
        "lifeflow",
        "生息回流",
        "✚",
        "将分散的生命光纹引回虚拟目标。",
        "锁定一个仍在线的目标。",
        "引导生息",
        "受损训练体",
        "绿色光流汇入训练体，生命刻度回升。",
      ],
      [
        "light-suture",
        "微光缝合",
        "✜",
        "用可控光线缝合外壳裂缝。",
        "可修复外壳，内部损伤保留。",
        "投射光丝",
        "破裂外壳",
        "交叉光丝收紧，外壳裂痕闭合。",
      ],
      [
        "purge-pulse",
        "净化脉冲",
        "✧",
        "扫除训练目标身上的干扰印记。",
        "只清除一种已识别的印记。",
        "释放脉冲",
        "受干扰训练体",
        "绿金脉冲掠过，干扰印记消散。",
      ],
      [
        "revival-echo",
        "复苏回响",
        "✣",
        "让短暂离线的训练体重新响应。",
        "只对尚存核心信号的目标生效。",
        "唤回信号",
        "离线训练体",
        "核心回响扩散，训练体重新上线。",
      ],
    ],
  ],
  [
    "assault",
    "强攻",
    "#ffc47c",
    "strike",
    [
      [
        "rift-strike",
        "裂空击",
        "◈",
        "压缩一束力量，沿直线打穿试炼靶。",
        "只命中瞄准线内的首个目标。",
        "发出裂击",
        "装甲训练靶",
        "金色裂纹贯穿靶心，训练靶碎裂。",
      ],
      [
        "shock-fist",
        "震荡拳",
        "✶",
        "将贴身冲击传进训练靶的支架。",
        "需接近目标，离开近距后失效。",
        "打出震荡",
        "立柱训练靶",
        "靶柱震动，地面展开一圈金色波纹。",
      ],
      [
        "gravity-hammer",
        "重力锤",
        "▼",
        "在目标上方短暂聚起重力冲击。",
        "须先锁定一块地面区域。",
        "落下重锤",
        "加固底座",
        "锤影砸下，底座沿中心塌陷。",
      ],
      [
        "star-arc",
        "星弧斩",
        "◒",
        "沿弧线切开侧方排列的训练靶。",
        "仅命中同一弧线上的目标。",
        "扫出星弧",
        "弧形靶阵",
        "斩光横扫，数个靶面依次亮起。",
      ],
    ],
  ],
  [
    "elemental",
    "元素",
    "#80cbff",
    "element",
    [
      [
        "thunder-vein",
        "雷脉",
        "ϟ",
        "让雷光沿临近目标传导。",
        "远离导电节点后雷链中断。",
        "接通雷链",
        "导电脉冲靶",
        "电弧沿节点连续跳跃，靶阵逐一点亮。",
      ],
      [
        "frost-field",
        "霜域",
        "❄",
        "冻结一片训练地面。",
        "霜域离开投射范围后消退。",
        "凝成霜域",
        "移动训练靶",
        "霜纹铺开，移动训练靶速度下降。",
      ],
      [
        "ember",
        "余烬",
        "✦",
        "在目标上留下持续发光的灼印。",
        "灼印在短时间后熄灭。",
        "点亮余烬",
        "热响应靶",
        "炽色刻线绕靶蔓延，热感计上升。",
      ],
      [
        "wind-edge",
        "风刃",
        "≋",
        "压缩气流，在横向制造切线。",
        "障碍会切断风刃。",
        "释放风刃",
        "悬浮薄靶",
        "气纹掠过，薄靶沿切线分离。",
      ],
    ],
  ],
  [
    "hemokinesis",
    "血液操控",
    "#ff637f",
    "bind",
    [
      [
        "scarlet-thread",
        "绯线",
        "⌁",
        "将红色能量牵成丝线，约束训练靶。",
        "限试炼场内的能量媒介。",
        "收束绯线",
        "移动全息靶",
        "红色丝线交叉缠绕，训练靶停止移动。",
      ],
      [
        "red-tide",
        "赤潮",
        "∿",
        "让红色能量沿地面袭向靶阵。",
        "地面高差会阻隔波峰。",
        "推起赤潮",
        "低位靶阵",
        "赤色浪纹掠过，整排矮靶被压制。",
      ],
      [
        "blood-crystal",
        "血晶壁",
        "⬡",
        "凝出一面红晶结构阻截虚拟冲击。",
        "晶壁只覆盖已锁定的正面。",
        "凝成晶壁",
        "正面冲击阵",
        "红晶层叠展开，正面冲击被拦下。",
      ],
      [
        "pulse-mark",
        "脉印",
        "⊙",
        "给快速移动的目标留下红色追踪印。",
        "同一时间仅可追踪一个目标。",
        "刻下脉印",
        "高速全息靶",
        "追踪印随靶移动，轨迹在暗处持续可见。",
      ],
    ],
  ],
  [
    "defense",
    "防御",
    "#97e5ff",
    "guard",
    [
      [
        "refraction-shield",
        "折光盾",
        "◇",
        "把正面冲击折向侧方。",
        "侧后方无防护。",
        "展开折光盾",
        "正面冲击源",
        "盾面折出光纹，冲击转向两侧。",
      ],
      [
        "layered-armor",
        "叠甲",
        "▤",
        "在自身外侧叠上数层缓冲结构。",
        "每一层吸收一次命中后消散。",
        "叠加护甲",
        "连击训练靶",
        "护甲层被逐层耗尽，主体完好。",
      ],
      [
        "mirror-barrier",
        "镜面结界",
        "◫",
        "让一发直射试炼光束沿原路反弹。",
        "只对单束直射光生效。",
        "张开结界",
        "直射光束",
        "镜面亮起，光束被反向送回标靶。",
      ],
      [
        "still-field",
        "静场",
        "⊞",
        "在窄范围内削弱移动冲击。",
        "静场固定在投射位置。",
        "建立静场",
        "滚动冲击球",
        "冲击球越过边界后减速并停下。",
      ],
    ],
  ],
  [
    "perception",
    "感知",
    "#ffe28a",
    "reveal",
    [
      [
        "echo-sight",
        "残响视界",
        "◉",
        "读取目标离开后的移动残影。",
        "残影只保留短时间。",
        "捕捉残响",
        "空置通道",
        "通道里显出一条刚消失的移动轨迹。",
      ],
      [
        "danger-omen",
        "危机预兆",
        "△",
        "找出即将启动的训练机关。",
        "只显示危险方向。",
        "读取预兆",
        "待触发机关",
        "黄色三角亮起，标明下一个来袭方向。",
      ],
      [
        "heat-trace",
        "热纹追踪",
        "♨",
        "透过薄遮挡识别温差轮廓。",
        "强热源会遮住远端轮廓。",
        "扫描热纹",
        "暗室训练靶",
        "靶体以热纹轮廓在暗室中显形。",
      ],
      [
        "blind-echo",
        "盲区回声",
        "◌",
        "沿墙面把探测波送进视野盲区。",
        "无反射表面的区域暂不可见。",
        "发出回声",
        "转角盲区",
        "回波绕过转角，标记隐藏训练靶。",
      ],
    ],
  ],
  [
    "spatial",
    "空间",
    "#ae9eff",
    "shift",
    [
      [
        "fold-distance",
        "折距",
        "⌑",
        "折叠两个坐标之间的距离。",
        "落点必须是可见安全区。",
        "折叠距离",
        "远端标识点",
        "场景向内收束，标识点滑到面前。",
      ],
      [
        "anchor-return",
        "锚点回返",
        "⚓",
        "将一个训练体拉回已放置的锚点。",
        "锚点失效后需要重新设置。",
        "启动回返",
        "已标记训练体",
        "训练体消散，随后在锚点重新出现。",
      ],
      [
        "phase-passage",
        "相位穿梭",
        "⋇",
        "在两道相位门之间开一条通道。",
        "两道门必须同时可用。",
        "开启相位门",
        "双门训练区",
        "试炼标记穿过相位门抵达另一端。",
      ],
      [
        "airspace-lock",
        "空域封锁",
        "⊠",
        "封住一个区域的空间跳跃。",
        "离开封锁区即可正常移动。",
        "锁定空域",
        "跳跃训练靶",
        "网格锁紧，训练靶的跳跃被中止。",
      ],
    ],
  ],
  [
    "support",
    "精神与辅助",
    "#bfa8ff",
    "resonate",
    [
      [
        "thought-boost",
        "思维加速",
        "✴",
        "缩短虚拟控制器的反应延迟。",
        "仅强化当前连接的终端。",
        "加速推演",
        "模拟控制器",
        "多条判断线路并行，终端响应提前。",
      ],
      [
        "will-screen",
        "意志屏障",
        "▣",
        "阻断训练中的精神噪声。",
        "持续干扰会逐步削弱屏障。",
        "建立屏障",
        "噪声信号源",
        "紫色屏障稳定下来，干扰波被截断。",
      ],
      [
        "resonance-link",
        "共鸣链接",
        "∞",
        "把数个模拟节点接进同一频率。",
        "断开任意一端后该节点脱离链接。",
        "建立共鸣",
        "分散训练节点",
        "紫色波纹在节点间传递并逐一亮起。",
      ],
      [
        "silent-jam",
        "静默干扰",
        "◍",
        "短暂打断虚拟目标的指令广播。",
        "同一广播只能打断一次。",
        "送出干扰",
        "广播训练靶",
        "讯号闪烁后安静，靶阵停止同步。",
      ],
    ],
  ],
  [
    "summoning",
    "召唤与契约",
    "#8bdbff",
    "summon",
    [
      [
        "star-falcon",
        "星隼契约",
        "✷",
        "召来能沿高空巡航的星隼投影。",
        "限一个高空侦察目标。",
        "派星隼侦察",
        "高空观察点",
        "星隼掠出，回传屋顶另一侧的影像。",
      ],
      [
        "sentinel-projection",
        "哨兵投影",
        "⚑",
        "召来守住一个路口的投影哨兵。",
        "投影只在指定区域内驻守。",
        "布置哨兵",
        "虚拟警戒线",
        "哨兵接管入口，入侵指示灯逐格点亮。",
      ],
      [
        "shadow-hound",
        "影犬寻迹",
        "◬",
        "让影犬追踪已识别的试炼轨迹。",
        "需先提供一段明确的踪迹。",
        "派影犬追踪",
        "失联训练靶",
        "影犬沿地面光迹追踪，标出靶体位置。",
      ],
      [
        "hover-swarm",
        "浮游蜂群",
        "✺",
        "调度一群浮游单体围住训练靶。",
        "蜂群范围随召唤者位置变化。",
        "编成蜂群",
        "浮空训练靶",
        "蜂群散开重组，围成闪动的环形阵列。",
      ],
    ],
  ],
  [
    "construction",
    "造物与机关",
    "#ffca8c",
    "build",
    [
      [
        "light-foundry",
        "光铸工坊",
        "⬢",
        "临时铸造一个符合接口的部件。",
        "一次只可装配一个部件。",
        "铸造部件",
        "缺件训练装置",
        "光铸部件嵌入凹槽，训练装置恢复运转。",
      ],
      [
        "construct-arm",
        "构装手臂",
        "⚙",
        "将控制信号延伸到机械手臂。",
        "只操纵遥控范围内的机关。",
        "驱动机械臂",
        "远端拉杆",
        "机械臂越过障碍，把远处拉杆拉下。",
      ],
      [
        "woven-bridge",
        "浮桥编织",
        "▰",
        "在两个已匹配的支点间织出临时浮桥。",
        "只有一端可用时无法搭桥。",
        "搭建浮桥",
        "断开的通道",
        "数块光板依次咬合，连通断开的两端。",
      ],
      [
        "rune-array",
        "符阵刻印",
        "✥",
        "将数个训练机关连上一条触发链。",
        "机关必须按顺序触发。",
        "刻下符阵",
        "联动机关组",
        "符号沿线路依次点亮，远端机关同步开启。",
      ],
    ],
  ],
  [
    "transformation",
    "分身与变身",
    "#ff9fd7",
    "transform",
    [
      [
        "mirror-body",
        "镜身",
        "◧",
        "让一个镜像同步重复虚拟动作。",
        "镜身与本体保持对称。",
        "唤出镜身",
        "对称压力板",
        "镜像踩下另一块压力板，双侧门同时打开。",
      ],
      [
        "shadow-swap",
        "群影换位",
        "◩",
        "在已布置的数个影身之间交换位置。",
        "可换位的影身位置提前确定。",
        "交换影身",
        "交错移动靶",
        "本体与远端影身交换，绕开移动障碍。",
      ],
      [
        "mist-form",
        "雾化",
        "≈",
        "短时间化成雾流穿过窄缝。",
        "雾化期间无法操作机关。",
        "化作雾流",
        "窄缝屏障",
        "雾流越过缝隙，在屏障另一侧聚合。",
      ],
      [
        "crystal-shell",
        "晶壳化",
        "◆",
        "将外层转成短时承压的晶壳。",
        "晶化期间移动速度下降。",
        "转化晶壳",
        "下落冲击靶",
        "晶壳层覆满主体，外壳吸收冲击。",
      ],
    ],
  ],
  [
    "temporal",
    "时间与因果",
    "#f2da90",
    "rewind",
    [
      [
        "breath-rewind",
        "一息回溯",
        "↶",
        "将虚拟目标还原到刚才的位置。",
        "只能回拨训练场最近一个状态。",
        "回拨一息",
        "移动标靶",
        "时序刻度逆转，标靶返回上一坐标。",
      ],
      [
        "stasis-domain",
        "迟滞领域",
        "◷",
        "延长投射区域内的机关周期。",
        "离开领域后速度复原。",
        "展开迟滞域",
        "循环机关",
        "机关速度降低，开放窗口明显延长。",
      ],
      [
        "time-mark",
        "时序标记",
        "◴",
        "为当前训练场状态标记一个回看时间点。",
        "同一时间只保存一个标记。",
        "标记时序",
        "双相训练靶",
        "时间线上出现书签，可对照两个姿态。",
      ],
      [
        "aftermath-preview",
        "余波预演",
        "◵",
        "显示一次虚拟动作的下一步投影。",
        "只能预演当前路径。",
        "预演下一步",
        "待启动试炼靶",
        "金色残影先一步划过地面，标出预测落点。",
      ],
    ],
  ],
];

export const TALENT_FAMILIES = SEEDS.map(([id, name, color, mode, seeds]) => ({
  id,
  name,
  color,
  abilities: seeds.map(
    ([
      abilityId,
      abilityName,
      icon,
      description,
      limit,
      action,
      target,
      result,
    ]): TalentAbility => ({
      id: abilityId,
      name: abilityName,
      familyId: id,
      family: name,
      color,
      icon,
      description,
      limit,
      trial: { mode, action, target, result },
    }),
  ),
}));

export const TALENT_CATALOG = TALENT_FAMILIES.flatMap(
  ({ abilities }) => abilities,
);

export function getTalentAbility(id: string) {
  return TALENT_CATALOG.find((ability) => ability.id === id);
}

const BASE_DISTRIBUTION = GRADE_ORDER.map(
  (grade) => TALENT_RULES[grade].probability,
);
const PERFECT_ASSESSMENT_DISTRIBUTION = [0, 25, 28, 25, 15, 7];

function highestInitialScore(scores: readonly number[]) {
  const validScores = scores.filter(
    (score) => Number.isFinite(score) && score >= 0 && score <= 100,
  );
  return validScores.length ? Math.max(...validScores) : undefined;
}

export function previewTalentProbabilities(
  scores: readonly number[],
  useAssessment: boolean,
) {
  const bestScore = useAssessment ? highestInitialScore(scores) : undefined;
  const weight = (bestScore ?? 0) / 100;
  return BASE_DISTRIBUTION.map(
    (base, index) =>
      base + (PERFECT_ASSESSMENT_DISTRIBUTION[index] - base) * weight,
  );
}

export function drawPreviewTalent(draw: {
  branch: number;
  grade: number;
  ability: number;
  scores: readonly number[];
}) {
  for (const roll of [draw.branch, draw.grade, draw.ability]) {
    if (!Number.isFinite(roll) || roll < 0 || roll >= 1) {
      throw new RangeError("Talent draws must fall in [0, 1)");
    }
  }
  const usedAssessment =
    draw.branch >= 0.9 && highestInitialScore(draw.scores) !== undefined;
  const distribution = previewTalentProbabilities(draw.scores, usedAssessment);
  let boundary = 0;
  const grade =
    GRADE_ORDER.find((_, index) => {
      boundary += distribution[index];
      return draw.grade < boundary / 100;
    }) ?? "S";
  const ability =
    TALENT_CATALOG[Math.floor(draw.ability * TALENT_CATALOG.length)];
  return { grade, ability, usedAssessment };
}
