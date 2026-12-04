import {
  ChartNoAxesCombined,
  Coins,
  Layers3,
  ReceiptText,
  Settings2,
} from "lucide-react";
import "./preview-tool-nav.css";

export const toolRoutes = [
  { key: "rewards", label: "商店", icon: Coins },
  { key: "reports", label: "报告", icon: ChartNoAxesCombined },
  { key: "expenses", label: "记账", icon: ReceiptText },
  { key: "settings", label: "设置", icon: Settings2 },
] as const;

export type ToolPage = (typeof toolRoutes)[number]["key"];

export function ToolNavigation({
  current,
  onNavigate,
}: {
  current: ToolPage;
  onNavigate: (page: ToolPage) => void;
}) {
  return (
    <nav className="preview-tool-nav" aria-label="全部功能">
      <span className="preview-tool-nav-caption">
        <Layers3 size={16} /> 全部功能
      </span>
      <div className="preview-tool-nav-links">
        {toolRoutes.map(({ key, label, icon: Icon }) => (
          <a
            key={key}
            href={"#" + key}
            aria-current={current === key ? "page" : undefined}
            onClick={(event) => {
              if (
                event.button !== 0 ||
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey
              )
                return;
              event.preventDefault();
              onNavigate(key);
            }}
          >
            <Icon size={17} aria-hidden="true" />
            <span>{label}</span>
          </a>
        ))}
      </div>
    </nav>
  );
}
