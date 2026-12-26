#!/bin/sh
# Nubesca pre-build self-check (run from the repo root, or: sh tools/check-package.sh)
#   1) every source path referenced by the Makefile must exist
#   2) no stray CRLF (CRLF in the Makefile / .ut / sh breaks the build or the run)
#   3) all critical files present
# Exits 0 when everything passes, so it can gate make inside the SDK.

set -u
cd "$(dirname "$0")/.." || exit 1

fail=0
say() { printf '%s\n' "$*"; }

say "== 1. Makefile 源路径 =="
for p in $(grep -o '\./[^[:space:]\\]*' Makefile | sort -u); do
	if ls $p >/dev/null 2>&1; then
		say "  ok    $p"
	else
		say "  MISS  $p"
		fail=1
	fi
done

say "== 2. 换行符 =="
cr=$(grep -rl "$(printf '\r')" \
	--include='Makefile' --include='*.ut' --include='*.css' --include='*.js' \
	--include='*.json' --include='*.sh' --include='nubesca-bg' --include='nubesca-bing' \
	. 2>/dev/null | head -n 10)
if [ -n "$cr" ]; then
	say "  CRLF 出现在："
	printf '%s\n' "$cr" | sed 's/^/    /'
	fail=1
else
	say "  ok    全部 LF"
fi

say "== 3. 关键文件 =="
for f in Makefile LICENSE README.md \
	etc/config/nubesca etc/uci-defaults/30_luci-theme-nubesca \
	usr/share/luci/menu.d/luci-theme-nubesca.json \
	usr/share/rpcd/acl.d/luci-theme-nubesca.json \
	www/luci-static/nubesca/css/nubesca.css \
	www/luci-static/nubesca/js/nubesca.js; do
	if [ -e "$f" ]; then
		say "  ok    $f"
	else
		say "  MISS  $f"
		fail=1
	fi
done

if [ "$fail" -ne 0 ]; then
	say ""
	say "自检未通过，先修上面的项再打包。"
	exit 1
fi

say ""
say "自检通过。接下来："
say "  cp -r . <sdk>/package/luci-theme-nubesca"
say "  cd <sdk> && ./scripts/feeds update -a && ./scripts/feeds install -a"
say "  make defconfig && make package/luci-theme-nubesca/compile V=s"
say "  # 25.12 产物是 bin/packages/<arch>/base/luci-theme-nubesca-1.0.0-r1.apk"
say "  # 装机：apk add --allow-untrusted ./luci-theme-nubesca-1.0.0-r1.apk"
