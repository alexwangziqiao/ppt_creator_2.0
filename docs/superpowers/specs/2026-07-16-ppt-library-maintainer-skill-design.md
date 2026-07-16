# PPT 组件库维护 Skill 设计

## 目标

创建独立 Skill `digital-business-ppt-library-maintainer`，让用户只需提供一份新 PPT 的路径和“先扫描让我选择”，即可安全执行组件库增量维护。该 Skill 面向 Claude Code，也保持标准 Agent Skills 结构，供其他兼容工具读取。

现有 `digital-business-ppt-components` 继续负责检索和使用已发布组件；新 Skill 只负责导入、萃取、查重、开发、验证和发布。

## 方案选择

### 方案 A：扩展现有消费 Skill

优点是只维护一个 Skill。缺点是“制作 PPT”和“修改组件库”权限边界混在一起，容易在普通调用时误触发写操作，因此不采用。

### 方案 B：独立维护 Skill，复用项目已有脚本（采用）

新 Skill 只保存维护流程、门禁和项目约定，不复制 300MB 以上的来源与工作文件。运行时定位原始项目并调用现有归档、扫描、构建、发布和验证工具。职责清晰，能直接复用已测试代码。

### 方案 C：新建单体“一键导入”程序

优点是自动化程度最高。缺点是页面精选和去重包含视觉与业务判断，完全自动化会削弱用户确认门禁。本轮不采用；后续可以在 Skill 稳定后增加确定性编排脚本。

## 存放位置与项目定位

维护 Skill 的源文件保存在：

```text
skill/digital-business-ppt-library-maintainer/
```

本轮不安装到 Claude Code 个人目录，也不写入 `~/.claude/skills/`。项目内 Skill 通过标准 Agent Skills 结构完成兼容性验证；用户以后明确要求时再单独安装。

Skill 不硬编码当前 worktree 的绝对路径。按以下顺序定位组件库项目：

1. 从 Claude Code 当前目录向上查找项目标记；
2. 如果设置了 `PPT_COMPONENT_LIBRARY_ROOT`，验证并使用该目录；
3. 如果仍未找到，停止并只询问一次项目根目录。

项目标记必须同时存在：

```text
scripts/archive_source.py
src/ppt_components/
library/component-registry.yaml
skill/digital-business-ppt-components/
```

## 调用方式

显式调用：

```text
/digital-business-ppt-library-maintainer /absolute/path/to/source.pptx
```

自然语言调用：

```text
把这份 PPT 纳入组件库，先扫描让我选择：/absolute/path/to/source.pptx
```

如果没有提供 PPT 路径，Skill 只询问路径，不猜测文件。

## 两阶段工作流

### 第一阶段：只读导入与候选萃取

第一阶段允许写入 `source-decks/`、`work/` 和临时 QA 目录，但不得修改正式资产、组件实现、配置、Skill 或发布报告。

顺序如下：

1. 记录 Git 状态和正式目录基线；
2. 校验输入是可读取的 PPTX；
3. 使用内容哈希只读归档原文件；
4. 提取 PPT 标题、原文件名、页数、SHA-256 和导入批次；
5. 扫描全部页面及其形状、图片、图表、连接线、SmartArt 和嵌入对象；
6. 仅在兼容性需要时生成标准化工作副本，原文件保持不变；
7. 按“架构与关系、流程与演进、数据与经营呈现”生成候选页面；
8. 渲染候选页面单图和联系表；
9. 与现有登记表比较结构与视觉指纹，标记 `new`、`merge-variant` 或 `review`；
10. 生成候选报告并再次确认正式目录没有变化；
11. 向用户展示候选名称、来源 PPT 标题、文件名、源页码、源页标题、可编辑性和重复判断；
12. 停止，等待用户选择。

第一阶段产物放在：

```text
work/inspection/<deck-id>/deck-inventory.json
work/inspection/<deck-id>/candidate-slides.json
work/inspection/<deck-id>/candidate-report.md
work/qa/<deck-id>/slides/
work/qa/<deck-id>/contact-sheet.png
```

### 第二阶段：开发与发布

仅当用户明确给出选中页码或候选 ID 并要求继续时进入第二阶段。

顺序如下：

1. 对选中候选完成新增、合并、变体、替换、并存或放弃决策；
2. 永不复用旧组件 ID，保留完整来源历史；
3. 去除可见品牌、Logo、人物和敏感经营数据；
4. 将动态节点、阶段、数组、系列和表格实现为参数化原生组件；
5. 保持文字、形状、连接线、图表和表格可编辑，不用截图冒充组件；
6. 从当前版本创建新版本配置，不覆盖旧版发布配置；
7. 首次扩充时先移除首版代码中固定的 28 组件、10 模板和 0.1.0 报告路径约束；
8. 重建组件 PPT、模板 PPT、预览、登记表和网页目录；
9. 运行测试、逐页视觉检查、溢出检查、关系检查和重新导入检查；
10. 发布新版消费 Skill；
11. 验证项目内维护 Skill 与新版消费 Skill；
12. Microsoft PowerPoint 未人工打开确认时，不创建正式版本标签。

## 写入边界

第一阶段允许写入：

```text
source-decks/
work/
.superpowers/
```

第一阶段禁止写入：

```text
library/
components/
config/
src/
scripts/
skill/
reports/
tests/
```

若正式目录在第一阶段发生变化，立即停止并报告差异，不继续执行。

## 失败处理

- 输入缺失或不是有效 PPTX：停止并要求正确路径；
- 来源已归档：复用同一内容哈希档案，不重复复制；
- WPS 或 OOXML 关系异常：使用标准化工作副本并保留原始文件；
- 页面无法安全转换为可编辑对象：标记“仅视觉参考”，不得静默扁平化；
- 重复判断处于 `review`：交给用户决定，不自动新增；
- 工作树存在正式目录的未提交改动：第一阶段可以只读扫描，但必须防止覆盖；第二阶段开始前必须明确处理冲突；
- 任一发布门禁失败：保留工作产物，停止发布和安装同步。

## Skill 内容

```text
digital-business-ppt-library-maintainer/
├── SKILL.md
├── agents/
│   └── openai.yaml
└── references/
    ├── project-contract.md
    └── candidate-report-contract.md
```

`SKILL.md` 保持简洁，保存阶段门禁和资源导航。项目标记、命令、目录边界和候选报告字段放入 references。现有项目脚本作为唯一执行实现，不复制到维护 Skill。

## 验证

至少覆盖以下场景：

1. 用户只说“扩充组件库”且未给路径时，只询问 PPT 路径；
2. 用户提供新 PPT 并要求先扫描时，完成第一阶段后停止，正式目录无变化；
3. 候选与现有组件相似时，输出重复判断而不是直接新增；
4. 用户未明确选择时，拒绝进入第二阶段；
5. 用户明确选择并继续时，才允许修改正式目录；
6. 项目根目录无法定位时，不在错误目录创建新项目；
7. Skill 通过结构校验，并符合 Claude Code 的标准 Skills 目录结构，但本轮不安装到个人 Skills 目录。

## 成功标准

- 用户日常只需提供新 PPT 路径和一句“先扫描让我选择”；
- 第一阶段不会修改正式组件库；
- 候选报告包含三类候选、完整来源和重复判断；
- 第二阶段必须经过用户显式选择；
- 新版组件库通过完整验证后才发布并同步消费 Skill；
- 维护 Skill 保存在项目中；以后复制到 Claude Code Skills 目录后，可通过 `/digital-business-ppt-library-maintainer` 调用。
