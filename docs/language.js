function say(english, translated) {
  return LocaleUI.text(english, translated)
}

const LocaleUI = (() => {
  // Capture the original interface before app.js reads files or builds tables.
  // Never search through transcripts, file names, imported rows or editor text.
  const labels = {
    'Local processing · No uploads': '本机处理 · 文件不上传',
    Documentation: '使用说明',
    'Report an issue': '反馈问题',
    Example: '示例',
    'Show more': '显示更多',
    'All findings': '全部问题',
    'Filter by severity': '按影响程度筛选',
    'Swap snapshots': '互换两份快照',
    'Can old clients still call?': '升级后，旧客户端还能调用吗？',
    'Compare two MCP': '对比两份 MCP',
    'snapshots. Inspect exactly what changed before deploying a new server.':
      '快照。部署新服务前，先核对接口改动。',
    Compare: '对比',
    Baseline: '基准版本',
    'Load JSON': '读取 JSON',
    Candidate: '候选版本',
    'Change set': '变更清单',
    Breaking: '不兼容',
    Review: '需复核',
    Info: '提示',
    Inspection: '查看差异',
    'Save Markdown': '保存 Markdown',
    'Save JSON': '保存 JSON',
    'How to use these findings': '如何阅读报告',
    'Breaking identifies common input restrictions and removed tools. Review covers uncertain compatibility, output changes and behavior hints. Info covers additions, relaxations and documentation. Always review agent behavior separately. This tool does not call an MCP server or resolve schema references.':
      '不兼容项包括常见的输入限制收紧和工具删除。需复核项包括兼容性不确定、输出结构和行为提示的变化。提示项包括新增、放宽限制和文档变更。请另行验证智能体的实际行为。本工具不连接 MCP 服务，也不解析外部引用。',
    'MCP SchemaDiff · MIT · No telemetry': 'MCP SchemaDiff · MIT · 无遥测',
    'Tool count': '工具数量',
    'No findings': '没有结果',
    'Try another filter or snapshot.': '请尝试其他筛选条件或快照。',
    'A / Baseline': 'A / 基准版本',
    'B / Candidate': 'B / 候选版本',
    Absent: '不存在',
    'No changes in this view.': '当前筛选条件下没有变化。',
    'Changes pending. Select Compare to refresh.': '内容已改变，点击“对比”更新结果。',
    breaking: '不兼容',
    review: '需复核',
    info: '提示',
    'Tool added': '新增工具',
    'Tool removed': '移除工具',
    'Boolean schema changed': '布尔模式变化',
    'Input is now required': '输入变为必填',
    'Input no longer required': '输入改为选填',
    'Declared input removed': '移除已声明输入',
    'Optional input added': '新增可选输入',
    'Allowed type narrowed or replaced': '允许类型收紧或替换',
    'Allowed type widened': '允许类型放宽',
    'Enum restricts previous values': '枚举不再接受部分原值',
    'Enum widened': '枚举范围扩大',
    'Bound tightened': '边界收紧',
    'Bound relaxed': '边界放宽',
    'Unknown keys rejected': '拒绝未声明的键',
    'Extra property policy changed': '额外属性规则变化',
    'Constant constraint changed': '常量约束变化',
    'Documentation changed': '说明文档变化',
    'Constraint changed, inspect manually': '约束变化，请手动检查',
    'Behavior hint changed': '行为提示变化',
    'Output contract changed': '输出结构变化',
    'Tool metadata changed': '工具元数据变化',
  }
  const toggle = document.getElementById('language')
  const url = new URL(location.href)
  const preference = url.searchParams.get('lang')
  let chinese =
    preference === 'zh' || (!preference && navigator.language?.toLowerCase().startsWith('zh'))
  const text = (en, zh) => (chinese ? (zh ?? (Object.hasOwn(labels, en) ? labels[en] : en)) : en)
  const slots = []
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    if (node.parentElement.closest('script,textarea,style,code,pre,noscript,svg')) continue
    const original = node.data
    const key = original.trim().replace(/\s+/g, ' ')
    if (!Object.hasOwn(labels, key)) continue
    // Preserve whitespace around inline code, labels and buttons.
    const zh =
      original.slice(0, original.indexOf(original.trim())) +
      labels[key] +
      original.slice(original.trimEnd().length)
    const target = node
    slots.push(() => {
      if (target.isConnected) target.data = chinese ? zh : original
    })
  }
  for (const el of document.querySelectorAll('[placeholder],[aria-label]')) {
    for (const attr of ['placeholder', 'aria-label']) {
      const original = el.getAttribute(attr)
      if (original && Object.hasOwn(labels, original))
        slots.push(() => el.setAttribute(attr, text(original)))
    }
  }
  function apply() {
    document.documentElement.lang = chinese ? 'zh-CN' : 'en'
    toggle.textContent = chinese ? 'English' : '中文'
    toggle.lang = chinese ? 'en' : 'zh-CN'
    for (const change of slots) change()
  }
  let refresh = () => {}
  toggle.onclick = () => {
    chinese = !chinese
    if (location.protocol === 'http:' || location.protocol === 'https:') {
      url.searchParams.set('lang', chinese ? 'zh' : 'en')
      try {
        history.replaceState(null, '', url)
      } catch {}
    }
    apply()
    refresh()
  }
  apply()
  return {
    text,
    onChange(handler) {
      refresh = handler
    },
  }
})()
