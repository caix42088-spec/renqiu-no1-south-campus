# 素材与致谢

## 校园复原

模型依照公开可见的校园影像、校友回忆和项目内的复原对照搭建。不同年代的细节有差异，尤其是校门与校园陈设。仓库展示的是三维渲染，未附原始照片、校友投稿原件或航拍视频。

校道展栏、诗词版面、提示牌、分类标识等采用程序绘制及重新排版。绿植、磨损和水面按场景设计生成。建筑尺寸和材质带有目视估计，模型不作为测绘资料。

## 材质与天空

下列通用纹理和天空来自 [Poly Haven](https://polyhaven.com/license)，对应原始素材采用 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 发布。每项链接指向素材页和制作人信息。浏览版另有[纹理明细](viewer/textures/来源.md)。

### 校道、铺装和运动场

- [aerial_asphalt_01](https://polyhaven.com/a/aerial_asphalt_01)
- [asphalt_02](https://polyhaven.com/a/asphalt_02)
- [asphalt_04](https://polyhaven.com/a/asphalt_04)
- [concrete_floor_03](https://polyhaven.com/a/concrete_floor_03)
- [concrete_floor_worn_001](https://polyhaven.com/a/concrete_floor_worn_001)
- [concrete_pavement](https://polyhaven.com/a/concrete_pavement)
- [concrete_pavement_02](https://polyhaven.com/a/concrete_pavement_02)
- [granular_concrete](https://polyhaven.com/a/granular_concrete)
- [rubberized_track](https://polyhaven.com/a/rubberized_track)

### 建筑、屋面和石材

- [brick_wall_001](https://polyhaven.com/a/brick_wall_001)
- [concrete_moss](https://polyhaven.com/a/concrete_moss)
- [dirty_concrete](https://polyhaven.com/a/dirty_concrete)
- [grey_plaster_02](https://polyhaven.com/a/grey_plaster_02)
- [granite_tile_03](https://polyhaven.com/a/granite_tile_03)
- [marble_rock_02](https://polyhaven.com/a/marble_rock_02)
- [white_plaster_02](https://polyhaven.com/a/white_plaster_02)

### 土层、树皮和草地

- [bark_brown_02](https://polyhaven.com/a/bark_brown_02)
- [brown_mud_dry](https://polyhaven.com/a/brown_mud_dry)
- [forest_ground_06](https://polyhaven.com/a/forest_ground_06)
- [forrest_ground_01](https://polyhaven.com/a/forrest_ground_01)
- [grass_ground](https://polyhaven.com/a/grass_ground)
- [leafy_grass](https://polyhaven.com/a/leafy_grass)
- [sparse_grass](https://polyhaven.com/a/sparse_grass)

### 天空

- [kloofendal_48d_partly_cloudy_puresky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky)
- [qwantani_late_afternoon_puresky](https://polyhaven.com/a/qwantani_late_afternoon_puresky)

## 浏览器与制作参考

- 离线浏览使用 [Three.js](https://github.com/mrdoob/three) r187，包括 OrbitControls 和 GLTFLoader。其 [MIT 许可文本](viewer/THREE-LICENSE.txt) 随本仓库和生成的 HTML 保留。
- [esbuild](https://github.com/evanw/esbuild) 用于本地构建。
- 校园场景的空间组织与观察方式参考了 [Edinburgh Through the Lens](https://github.com/w1379/Edinburgh-Through-the-Lens)。植被的层级和叶片姿态设计参考了 [ez-tree](https://github.com/dgreenheck/ez-tree) 与 [tree-gen](https://github.com/friggog/tree-gen)。

上述第三方许可各自适用于对应资源。项目未另行指定覆盖整套模型、代码和渲染图的统一授权协议。校园名称和标识用于辨认复原对象。
