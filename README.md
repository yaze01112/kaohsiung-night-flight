# 高雄夜景飛行

用 three.js 做的 40 秒網頁動畫：從愛河低空出發，穿過拱橋飛進高雄港，最後拉高看見 85 大樓的天際線。地標、船與建築構件以程式建模，天空、牆面、室內景與街道物件使用 CC0 素材，來源見 [CREDITS.md](CREDITS.md)。

線上觀看：https://yaze01112.github.io/kaohsiung-night-flight/

## 在本機執行

```
npm install
npm run dev
```

開啟 http://localhost:5191 。空白鍵播放或暫停，R 重新播放，右下角可以切換畫質（自動會依順暢度調整，手機預設低），也可以把整段以最高畫質錄成影片下載。

推送到 `main` 後，GitHub Actions 會自動打包並更新網站。repo 改名時，`vite.config.js` 裡的 `PAGES_BASE` 要一起改。
