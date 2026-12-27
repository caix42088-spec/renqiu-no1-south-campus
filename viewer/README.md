# 南校区离线三维漫步

如果只想查看模型，可以在 [Releases](https://github.com/caix42088-spec/renqiu-no1-south-campus/releases) 下载 `rqyz-walk.html`，用支持 WebGL 2 和 gzip 解码的现代桌面浏览器打开，无需另外启动服务器。场景资源均在网页内，只有打开 GitHub 反馈链接时需要联网。

## 本地构建

使用 Node.js 20 或更新版本。在仓库根目录运行以下命令。

```sh
cd viewer
npm ci
npm run build
```

构建使用 `../model/rqyz-south-campus.glb.gz`、`textures/` 下的纹理及林下植物原型，以及 `src/` 内的浏览器脚本与着色器。生成的 `dist/rqyz-walk.html` 可独立打开，`dist/rqyz-south-campus.glb` 可导入通用软件。只恢复 GLB 时可直接运行 `node build.cjs --glb-only`，无需安装 npm 包。

## 常用操作

| 操作 | 功能 |
| --- | --- |
| 鼠标拖动、滚轮 | 改变视角、调整取景 |
| W A S D、Shift | 行走、加速 |
| F、R、H | 切换漫步和环视、重置机位、隐藏界面 |
| 左右方向键 | 切换机位 |
| 左上角校名 | 打开当前机位的纠错表单，只有提交后才会发布 |

可以在文件名后加 `?view=07` 从新版西门开始，或加 `?view=27&time=sunset` 从落日下的主席台开始。实际效果受设备显存、浏览器和画质设置影响。

## 修改场景

- [浏览机位](src/浏览机位.js) 使用 Blender 的米制坐标。每行包括机位名、视点、目标、焦距和编号。
- [浏览光照](src/浏览光照.js) 和 [日影](src/日影.glsl) 负责日照方向、阴影和地面倒影。
- [表面](src/表面.js)、[地表](src/地表.glsl) 与 [纹理来源](textures/来源.md) 记录了材质的处理方式。
- [浏览页面](src/浏览模板.html) 和 [交互逻辑](src/浏览.js) 包含资料征集及机位纠错入口。

本项目的 GLB 带有校园与周边街区分组，并沿用特定的材质名称。更换模型时需要一起检查这些分组和材质映射。
