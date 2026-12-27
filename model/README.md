# 南校区空间模型

仓库保留了一份可离线恢复的 GLB。单独的 GLB 和完整的 Blender 写实工程在 [Releases](https://github.com/caix42088-spec/renqiu-no1-south-campus/releases) 中。

`rqyz-south-campus.glb.gz` 是用 gzip 无损压缩的 glTF 2.0 二进制文件，解压一次即可导入 Blender。模型以米为单位，共有 5,094 个节点，内含 19 张程序绘制的图像。模型已简化树木、草地、路缘碎料和周边街区，浏览版的实时日照、镜面倒影和地面着色器在 [viewer](../viewer/) 中。

如果已安装 Node.js 20 或更新版本，在仓库根目录运行以下命令即可生成 `viewer/dist/rqyz-south-campus.glb`，这一步无需安装依赖。

```sh
node viewer/build.cjs --glb-only
```

解压后文件长度为 163,569,344 字节，SHA-256 为 `5ae09de199401238c770b366eab6053dcf3b3e664cc38cad27235e3556350ded`。

