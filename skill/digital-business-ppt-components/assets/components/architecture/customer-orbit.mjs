import { TOKENS } from "../shared/tokens.mjs";
import { componentFactory, list, palette } from "./_helpers.mjs";

export function renderCustomerCentricOrbit(slide, options = {}) {
  const componentId = "relation-customer-centric-orbit-001";
  const colors = palette(options.colors);
  const f = componentFactory(slide, componentId);
  const labels = list(options.orbitLabels ?? options.items ?? options.labels, [
    "客群分层", "需求洞察", "精准触达", "陪伴运营", "价值提升", "复盘优化",
  ]).slice(0, 6);
  const descriptions = list(options.orbitDescriptions, [
    "示例：细分客群", "示例：识别需求", "示例：匹配渠道",
    "示例：持续陪伴", "示例：提升贡献", "示例：沉淀经验",
  ]).slice(0, 6);
  const centerX = TOKENS.slide.width / 2;
  const centerY = 400;
  const radiusX = 400;
  const radiusY = 190;
  const nodeWidth = 190;
  const nodeHeight = 86;

  f.addText("title", {
    text: options.title ?? "以客户为中心的精细化运营",
    position: { left: 184, top: 48, width: 912, height: 58 },
    fontSize: options.titleFontSize ?? TOKENS.fontSizes.title,
    color: colors.darkBlue,
    bold: true,
  });

  // Orbit ring and directional connectors precede every node.
  f.addShape("connector:orbit", {
    geometry: "ellipse",
    position: { left: centerX - radiusX, top: centerY - radiusY, width: radiusX * 2, height: radiusY * 2 },
    fill: "none",
    line: { style: "dash", fill: colors.border, width: 2 },
  });
  f.addText("center", {
    text: options.centerLabel ?? "客户",
    position: { left: centerX - 100, top: centerY - 70, width: 200, height: 140 },
    geometry: "ellipse",
    fill: colors.darkBlue,
    fontSize: 30,
    color: colors.white,
    bold: true,
  });
  labels.forEach((label, index) => {
    const angle = (Math.PI * 2 * index) / labels.length - Math.PI / 2;
    const left = centerX + radiusX * Math.cos(angle) - nodeWidth / 2;
    const top = centerY + radiusY * Math.sin(angle) - nodeHeight / 2;
    f.addText(`node:${index + 1}`, {
      text: label,
      position: { left, top, width: nodeWidth, height: nodeHeight },
      geometry: "roundRect",
      fill: colors.white,
      line: { style: "solid", fill: colors.primary, width: 2 },
      fontSize: 20,
      color: colors.darkBlue,
      bold: true,
      shadow: "shadow-sm",
    });
    const descriptionTop = top + nodeHeight + 6;
    f.addText(`detail:${index + 1}`, {
      text: descriptions[index] ?? "",
      position: { left: left - 15, top: descriptionTop, width: nodeWidth + 30, height: 30 },
      fontSize: TOKENS.fontSizes.body,
      color: colors.mutedText,
    });
  });
  f.addLogoSlot(options.logoSlot, colors);
  return f.finish();
}
