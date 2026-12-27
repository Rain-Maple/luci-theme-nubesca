# Nubesca · 云岫

**下载** · [Releases](https://github.com/Rain-Maple/luci-theme-nubesca/releases/latest) 提供编译好的 `.apk`；从源码编译见下文。

Nubesca（云岫）是给 OpenWrt 25.12 起 ucode 模板版 LuCI 做的第三方主题。界面改成卡片式布局，提供浅色、深色两套配色和可折叠侧栏；主色、圆角、侧栏宽度、毛玻璃这些外观参数，以及三种页面背景，都能在 LuCI 里直接调，不用改文件。

主题不引入 Bootstrap 的样式表，直接复用 LuCI 自带的 `cascade.css` 作结构层，只覆盖视觉，不改动原有交互。

A soft, card-based theme for the ucode-template LuCI on OpenWrt 25.12+.

<p align="center">
  <img src="docs/screenshots/overview-light-en.png" width="48%" alt="浅色 · 概览">
  <img src="docs/screenshots/overview-dark-en.png" width="48%" alt="深色 · 概览">
</p>

_实机截图，外观全默认：内置蓝主色、无背景图、毛玻璃关闭、侧栏 264px、圆角 16；深浅两套配色在界面里切换。_

## 适用版本

- **OpenWrt 25.12 及以后**：ucode 模板版 LuCI（`26.3xx`），包管理器是 **apk**
- 依赖：`luci-base`
- 实测：OpenWrt 25.12.6 r33311 / LuCI 26.358.38238~4f54d58
- 24.10 及更早是 `opkg` + Lua CBI 版 LuCI（`.ipk`），本主题不适用

## 编译

### 1. 宿主机准备

x86_64 的 Debian / Ubuntu（在 Debian 12 上验证过）。装构建依赖：

```sh
sudo apt update
sudo apt install -y build-essential clang flex bison g++ gawk \
    gcc-multilib g++-multilib gettext git libncurses-dev libssl-dev \
    python3 rsync unzip zlib1g-dev file wget zstd
```

说明：

- **不需要**自己装交叉编译器，SDK 里已带完整的 target 工具链，上面这些只是编译 SDK 自身 tools 和打包脚本要用的宿主工具。
- `gcc-multilib` / `g++-multilib` 只在 x86_64 宿主上需要（某些 host 工具要编 32 位）；arm64 宿主请去掉这两项。
- `zstd` 用来解压新版 SDK（`.tar.zst`），`rsync` 给 `feeds` 用。
- 磁盘留出 5 GB 以上，编译 luci 依赖时会下载源码包，需要联网。

### 2. 取 SDK

SDK 要和路由器同版本。先看一眼官方目录里 SDK 的准确文件名（gcc 版本会变）：

```sh
VER=25.12.6
curl -s "https://downloads.openwrt.org/releases/${VER}/targets/x86/64/" \
  | grep -o 'openwrt-sdk-[^"]*\.tar\.zst'
```

拿到的名字直接下载并解压：

```sh
VER=25.12.6
SDK=openwrt-sdk-${VER}-x86-64_gcc-14.3.0_musl.Linux-x86_64    # 换成上一步看到的文件名（去掉 .tar.zst）
wget "https://downloads.openwrt.org/releases/${VER}/targets/x86/64/${SDK}.tar.zst"
tar --zstd -xf "${SDK}.tar.zst"
cd "${SDK}"
```

> 换成自己的 target 就把 `targets/x86/64` 替换掉（例如 `targets/mediatek/filogic`）。主题是 `PKGARCH:=all`，用哪个 target 的 SDK 编出来的包都一样能用。

### 3. 把主题放进 package/

```sh
git clone https://github.com/Rain-Maple/luci-theme-nubesca.git package/luci-theme-nubesca
```

目录名不影响包名，包名由 `Makefile` 里的 `PKG_NAME:=luci-theme-nubesca` 决定。

### 4. 安装 feeds

`luci-base` 在 luci feed 里，编译前必须让 SDK 认得它：

```sh
./scripts/feeds update -a
./scripts/feeds install -a
```

只想拉 luci 也可以（快很多）：

```sh
./scripts/feeds update luci
./scripts/feeds install -a -p luci
```

### 5. 编译

```sh
make defconfig
make package/luci-theme-nubesca/compile V=s
```

产物（25.12 是 **apk**，不是 ipk）：

```sh
find bin/packages -name 'luci-theme-nubesca-*.apk'
# 典型路径：bin/packages/x86_64/base/luci-theme-nubesca-1.0.1-r1.apk
```

如果 `bin/packages` 下没有产物，先清掉这一包的构建目录再重来：

```sh
make package/luci-theme-nubesca/clean
make package/luci-theme-nubesca/compile V=s
```

文件名规则是 `<包名>-<PKG_VERSION>-r<PKG_RELEASE>.apk`；`-r1` 来自 `Makefile` 里的 `PKG_RELEASE:=1`。

仓库自带打包前自检，clone 下来可以先跑一遍（核对源路径、换行、关键文件）：

```sh
sh tools/check-package.sh
```

### 6. 装到路由器

```sh
scp bin/packages/*/base/luci-theme-nubesca-1.0.1-r1.apk root@192.168.1.1:/tmp/
ssh root@192.168.1.1
cd /tmp
apk add --allow-untrusted ./luci-theme-nubesca-1.0.1-r1.apk
```

- **`--allow-untrusted` 是必须的**：SDK 编出来的 apk 不带签名，不加这个参数 apk 会拒绝安装。在 LuCI 的「软件包」页上传也一样会提示未签名。
- 路由器没外网时再加 `--network=no`，否则 apk 会先去拉 `packages.adb` 索引然后卡住：
  ```sh
  apk add --network=no --allow-untrusted ./luci-theme-nubesca-1.0.1-r1.apk
  ```
- 装完主题会自动注册并切成默认主题；没切的话手动指定：
  ```sh
  uci set luci.main.mediaurlbase='/luci-static/nubesca'
  uci set luci.themes.Nubesca='/luci-static/nubesca'
  uci commit luci
  /etc/init.d/uhttpd restart
  ```

卸载：

```sh
apk del luci-theme-nubesca
```

`/etc/config/nubesca` 已登记为 conffile，卸载不会丢你的外观参数。

## 许可

本项目以 [Apache License 2.0](LICENSE) 发布。

主题的模板骨架改写自 LuCI 自带的主题模板（LuCI 本身是 Apache-2.0），因此沿用同一许可；页面里用到的 Bootstrap 样式由 LuCI 提供（MIT），本仓库不重复分发。
