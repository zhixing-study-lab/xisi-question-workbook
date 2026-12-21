# 本地开源字体

- Study Kai：LXGW WenKai Regular v1.530，SIL Open Font License 1.1。
- Study Times：Tinos Regular（Times-compatible），SIL Open Font License 1.1。
- 原始字体来源与许可证见本目录；只做字形子集与 WOFF2 转换，保留字体版权元数据。
- 桌面优先使用已安装的 Times New Roman；移动设备若未安装，拉丁字母和数字使用开源兼容字体 Tinos，中文使用霞鹜文楷。未覆盖的极少数符号交由系统字体回退。
- 字体内嵌在 fonts.css 的 data URL 中，避免 file:// 打开时的字体跨域拦截；无需第三方字体服务。WOFF2 同时保留，便于复用和检查。内容更新后需重新生成子集。
