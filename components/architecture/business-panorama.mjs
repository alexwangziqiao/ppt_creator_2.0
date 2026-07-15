import { TOKENS } from "../shared/tokens.mjs";
import { componentFactory, list, palette } from "./_helpers.mjs";

const DEFAULT_DOMAINS = [
  { title: "客户经营", items: ["客户洞察", "分层服务", "旅程运营"] },
  { title: "产品创新", items: ["需求识别", "产品设计", "价值评估"] },
  { title: "渠道协同", items: ["场景触达", "渠道联动", "服务闭环"] },
  { title: "组织赋能", items: ["人才培养", "机制建设", "知识复用"] },
];

export function renderBusinessPanorama(slide, options = {}) {
  const componentId = "relation-business-panorama-001";
  const colors = palette(options.colors);
  const f = componentFactory(slide, componentId);
  const inputDomains = list(options.items ?? options.labels, DEFAULT_DOMAINS);
  const domainLabels = list(options.domainLabels, inputDomains.map((domain, index) =>
    typeof domain === "string" ? domain : domain.title ?? `业务域${index + 1}`,
  ));
  const capabilityItems = list(options.capabilityItems, inputDomains.map((domain) =>
    typeof domain === "string" ? ["能力一", "能力二", "能力三"] : domain.items,
  ));
  const domains = domainLabels.map((title, index) => ({ title, items: capabilityItems[index] }));
  const cardPositions = [
    { left: 82, top: 132, width: 342, height: 186 },
    { left: 856, top: 132, width: 342, height: 186 },
    { left: 82, top: 388, width: 342, height: 186 },
    { left: 856, top: 388, width: 342, height: 186 },
  ];

  // Relationship paths are authored before the center and domain nodes.
  [
    { left: 410, top: 225, width: 210, height: 130, rotation: 20 },
    { left: 660, top: 225, width: 210, height: 130, rotation: 160 },
    { left: 410, top: 365, width: 210, height: 130, rotation: 340 },
    { left: 660, top: 365, width: 210, height: 130, rotation: 200 },
  ].forEach((position, index) => f.addShape(`connector:${index + 1}`, {
    geometry: "line",
    position,
    line: { style: "solid", fill: index % 2 ? colors.cyan : colors.primary, width: 4 },
  }));
  f.addText("center", {
    text: options.centerLabel ?? "业务实践\n全景",
    position: { left: 500, top: 240, width: 280, height: 240 },
    geometry: "ellipse",
    fill: colors.darkBlue,
    fontSize: 30,
    color: colors.white,
    bold: true,
  });
  domains.slice(0, 4).forEach((domain, index) => {
    const position = cardPositions[index];
    f.addText(`node:${index + 1}:title`, {
      text: domain.title ?? `业务域${index + 1}`,
      position: { ...position, height: 60 },
      geometry: "roundRect",
      fill: index % 2 ? colors.secondary : colors.primary,
      fontSize: TOKENS.fontSizes.subtitle,
      color: colors.white,
      bold: true,
    });
    f.addText(`node:${index + 1}:items`, {
      text: list(domain.items, ["能力一", "能力二", "能力三"]).slice(0, 3).join("  ·  "),
      position: { left: position.left, top: position.top + 68, width: position.width, height: 118 },
      geometry: "roundRect",
      fill: colors.white,
      line: { style: "solid", fill: colors.border, width: 1 },
      fontSize: 18,
      color: colors.text,
      bold: true,
      shadow: "shadow-sm",
    });
  });
  f.addText("foundation", {
    text: options.foundationLabel ?? "统一数据与技术能力底座",
    position: { left: 260, top: 626, width: 760, height: 46 },
    geometry: "roundRect",
    fill: colors.darkBlue,
    fontSize: TOKENS.fontSizes.body,
    color: colors.white,
    bold: true,
  });
  f.addLogoSlot(options.logoSlot, colors);
  return f.finish();
}

export function renderFourDomainFoundation(slide, options = {}) {
  const componentId = "relation-four-domain-foundation-001";
  const colors = palette(options.colors);
  const f = componentFactory(slide, componentId);
  const domains = list(options.domainLabels ?? options.items ?? options.labels, ["客户域", "产品域", "渠道域", "管理域"]);

  f.addShape("connector:foundation", {
    geometry: "upArrow",
    position: { left: 590, top: 430, width: 100, height: 92 },
    fill: colors.accent,
  });
  domains.slice(0, 4).forEach((label, index) => f.addText(`node:${index + 1}`, {
    text: label,
    position: { left: 82 + index * 292, top: 198, width: 250, height: 170 },
    geometry: "roundRect",
    fill: index % 2 ? colors.secondary : colors.primary,
    fontSize: 26,
    color: colors.white,
    bold: true,
    shadow: "shadow-sm",
  }));
  f.addText("foundation", {
    text: options.foundationLabel ?? "统一数据与技术能力底座",
    position: { left: 82, top: 500, width: 1126, height: 104 },
    geometry: "roundRect",
    fill: colors.darkBlue,
    fontSize: 28,
    color: colors.white,
    bold: true,
  });
  f.addText("caption", {
    text: options.caption ?? "标准化资产 · 服务化能力 · 持续化运营",
    position: { left: 260, top: 626, width: 760, height: 40 },
    fontSize: TOKENS.fontSizes.body,
    color: colors.mutedText,
    bold: true,
  });
  f.addLogoSlot(options.logoSlot, colors);
  return f.finish();
}
