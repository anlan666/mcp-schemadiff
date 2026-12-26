# MCP SchemaDiff · MCP 工具变更检查

[在线试用](https://anlan666.github.io/mcp-schemadiff/?lang=zh) · [English](README.md) · [完整示例](examples/summary.md)

页面右上角可切换中英文。文中的英文按钮名对应英文界面。

将旧版和新版的 `tools/list` 快照分别放入 A、B 两栏，点击 **Compare**。选择一条发现，就能看到变更前后的值。工具不会连接 MCP 服务器。支持工具数组、带 tools 的对象和 JSON-RPC 的 result.tools。先合并全部分页，并保持客户端权限一致。

示例中，搜索工具新增了必填参数，枚举范围和最大值收窄，另一个工具被移除，合计 4 项可能破坏兼容性的修改。只读提示和输出结构的变化需要人工复核。

解压源码后可直接打开 `docs/index.html`，浏览器单文件上限 8 MiB。命令行需要 Node.js 20 或更新版本。

```sh
node cli.js examples/before.json examples/after.json --fail-on never
node cli.js examples/before.json examples/after.json --format md --fail-on breaking
node --test
```

第二条命令预期返回 1。默认拦截 breaking。review 同时拦截待核对项，any 拦截全部变更，never 仅输出报告。输入错误返回 2。可以使用 [GitHub Action](action.yml) 把报告写入任务摘要，接入方式见[英文说明](README.md)。

检查规则覆盖常见的嵌套属性、必填字段、类型、枚举和数值边界。复杂引用与组合约束需人工复核。工具注解无法保证运行时行为。报告含工具名与字段路径，公开前请检查。

<!-- portable -->

## 打包为单个网页

在仓库根目录用 Node.js 20 或更新版本运行下面的命令。生成的 `mcp-schemadiff.html` 自带脚本、样式、图标和 MIT 许可证。可以复制到另一台机器离线使用，外部文档链接仍需要联网。

```sh
node scripts/standalone.js > mcp-schemadiff.html
node --test
```

<!-- related -->

## 相关工具

[用 SSE Tape 检查升级后事件流的断开与续传](https://github.com/anlan666/sse-tape) · [浏览全部十款工具](https://anlan666.github.io/anlan3422/?lang=zh)
