# 核心逻辑测试

在项目根目录运行：

```sh
node tests/core.test.cjs
```

只使用 Node.js 自带模块，无需 `npm install`，不会改写浏览器或学习记录。
33 项检查包括判分、错题回顾、自评、备份清理、立即判分偏好和答案修订后的记录兼容。

可选浏览器测试：`npm install` 后运行 `npx playwright install webkit`。
先启动 `python server.py`，再运行 `npm run test:browser`。需要 Microsoft Edge；测试使用隔离上下文。
`TEST_BASE` 可设置目标地址，`TEST_OUTPUT` 可指定报告目录，默认 `test-results/` 不提交到 Git。
浏览器模拟不等于真机实测。已完成的验收及其边界见项目 `audit/` 目录。
