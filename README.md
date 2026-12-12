# MoonEaten · 夜行食录

保留月相片头，向下进入店铺图录；地图默认以北京天安门为参考点，只列 10 公里内的记录，可切换 5 / 20 公里。手动填写或使用定位后，改为以该点为中心；位置只留在当前标签页会话。

- `web/index.html`：页面和原片头
- `web/assets/`：原样式、新图录样式、动效和独立交互模块
- `data/places.json`：正式数据；`data/demo.json`：明确标注的北京示例，不提供外部导航
- `node scripts/build.mjs`：输出 `dist/`，按 `vercel.json` 预览；`node --test` 运行数据与地图逻辑测试
- `node scripts/serve.mjs`：本地预览 `http://127.0.0.1:4173/`。
