include $(TOPDIR)/rules.mk

PKG_NAME:=luci-theme-nubesca
PKG_VERSION:=1.0.3
PKG_RELEASE:=1

PKG_LICENSE:=Apache-2.0
PKG_LICENSE_FILES:=LICENSE
PKG_MAINTAINER:=RainMaple <sonsq@msn.com>

LUCI_DEPENDS:=+luci-base

include $(INCLUDE_DIR)/package.mk

define Package/luci-theme-nubesca
  SECTION:=luci
  CATEGORY:=LuCI
  SUBMENU:=Themes
  TITLE:=Nubesca - soft Bootstrap 5 styled LuCI theme
  DEPENDS:=$(LUCI_DEPENDS)
  PKGARCH:=all
endef

define Package/luci-theme-nubesca/description
  Nubesca is a soft, card based LuCI theme built on top of the Bootstrap 5.3
  design tokens. It provides a collapsible sidebar, a light and a dark palette,
  a theme settings page (accent colour, corner radius, sidebar width, frosted
  glass) and optional custom page backgrounds, while keeping the native LuCI
  ucode template layout, menu, ACL and CBI behaviour untouched.
endef

define Package/luci-theme-nubesca/conffiles
/etc/config/nubesca
endef

# The theme carries its files in the package tree (usr/, www/, etc/) and has no PKG_SOURCE, so the default
# prepare leaves PKG_BUILD_DIR missing and the build stops at the .built stamp; an empty directory is enough.
define Build/Prepare
	mkdir -p $(PKG_BUILD_DIR)
endef

define Build/Compile
endef

define Package/luci-theme-nubesca/install
	$(INSTALL_DIR) $(1)/usr/share/ucode/luci/template/themes/nubesca
	$(INSTALL_DATA) ./usr/share/ucode/luci/template/themes/nubesca/*.ut \
		$(1)/usr/share/ucode/luci/template/themes/nubesca/

	$(INSTALL_DIR) $(1)/www/luci-static/nubesca/css
	$(INSTALL_DIR) $(1)/www/luci-static/nubesca/js
	$(INSTALL_DIR) $(1)/www/luci-static/nubesca/bg
	$(INSTALL_DATA) ./www/luci-static/nubesca/css/*.css $(1)/www/luci-static/nubesca/css/
	$(INSTALL_DATA) ./www/luci-static/nubesca/js/*.js $(1)/www/luci-static/nubesca/js/
	$(INSTALL_DATA) ./www/luci-static/nubesca/bg/*.jpg $(1)/www/luci-static/nubesca/bg/
	$(INSTALL_DATA) ./www/luci-static/nubesca/logo.svg \
		./www/luci-static/nubesca/logo_48.png \
		./www/luci-static/nubesca/app-icon-192.png \
		./www/luci-static/nubesca/apple-touch-icon.png \
		./www/luci-static/nubesca/manifest.json \
		$(1)/www/luci-static/nubesca/

	$(INSTALL_DIR) $(1)/www/luci-static/resources
	$(INSTALL_DATA) ./www/luci-static/resources/menu-nubesca.js $(1)/www/luci-static/resources/

	$(INSTALL_DIR) $(1)/www/luci-static/resources/view/nubesca
	$(INSTALL_DATA) ./www/luci-static/resources/view/nubesca/sysauth.js \
		$(1)/www/luci-static/resources/view/nubesca/
	$(INSTALL_DATA) ./www/luci-static/resources/view/nubesca/appearance.js \
		$(1)/www/luci-static/resources/view/nubesca/

	$(INSTALL_DIR) $(1)/usr/share/luci/menu.d
	$(INSTALL_DATA) ./usr/share/luci/menu.d/luci-theme-nubesca.json $(1)/usr/share/luci/menu.d/

	$(INSTALL_DIR) $(1)/usr/share/rpcd/acl.d
	$(INSTALL_DATA) ./usr/share/rpcd/acl.d/luci-theme-nubesca.json $(1)/usr/share/rpcd/acl.d/

	$(INSTALL_DIR) $(1)/www/cgi-bin
	$(INSTALL_BIN) ./www/cgi-bin/nubesca-bg $(1)/www/cgi-bin/
	$(INSTALL_BIN) ./www/cgi-bin/nubesca-bing $(1)/www/cgi-bin/

	$(INSTALL_DIR) $(1)/etc/config
	$(INSTALL_CONF) ./etc/config/nubesca $(1)/etc/config/nubesca

	$(INSTALL_DIR) $(1)/etc/uci-defaults
	$(INSTALL_BIN) ./etc/uci-defaults/30_luci-theme-nubesca $(1)/etc/uci-defaults/

	$(INSTALL_DIR) $(1)/lib/upgrade/keep.d
	echo "luci-theme-nubesca" > $(1)/lib/upgrade/keep.d/luci-theme-nubesca
	echo "/etc/config/nubesca" >> $(1)/lib/upgrade/keep.d/luci-theme-nubesca
	echo "/etc/nubesca" >> $(1)/lib/upgrade/keep.d/luci-theme-nubesca
endef

$(eval $(call BuildPackage,luci-theme-nubesca))
