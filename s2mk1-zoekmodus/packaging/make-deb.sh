#!/bin/sh
# Builds mixxx-zoekmodus_<version>_<arch>.deb from a configured and built
# Mixxx build directory. The package installs below /opt/mixxx-zoekmodus and
# does not conflict with a regular "mixxx" package.
#
# Usage: make-deb.sh <build-dir> <output-dir>
set -eu

BUILD_DIR=$(realpath "$1")
OUT_DIR=$(realpath "$2")
HERE=$(dirname "$(realpath "$0")")
REPO=$(realpath "$HERE/../..")
PREFIX=/opt/mixxx-zoekmodus
VERSION="2.5.6+zoekmodus1"
ARCH=$(dpkg --print-architecture)

STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT

DESTDIR="$STAGE" cmake --install "$BUILD_DIR" --prefix "$PREFIX" >/dev/null
strip --strip-unneeded "$STAGE$PREFIX/bin/mixxx"

# Our own menu entry and launcher instead of the stock ones.
rm -rf "$STAGE$PREFIX/share/applications" "$STAGE$PREFIX/share/metainfo"
rm -rf "$STAGE$PREFIX/share/mixxx/udev"
install -D -m 0755 "$HERE/mixxx-zoekmodus" "$STAGE$PREFIX/bin/mixxx-zoekmodus"
install -D -m 0644 "$HERE/mixxx-zoekmodus.desktop" \
    "$STAGE/usr/share/applications/mixxx-zoekmodus.desktop"
for f in "$REPO/s2mk1-zoekmodus/mapping/"*; do
    install -D -m 0644 "$f" "$STAGE$PREFIX/share/mixxx-zoekmodus/mapping/$(basename "$f")"
done
# USB permissions for HID controllers, under a name that doesn't clash with
# the rule file of the regular mixxx package.
install -D -m 0644 "$REPO/res/linux/mixxx-usb-uaccess.rules" \
    "$STAGE/lib/udev/rules.d/69-mixxx-zoekmodus-usb-uaccess.rules"

# Runtime dependencies of the binary
SHLIB=$(mktemp -d)
mkdir -p "$SHLIB/debian"
printf 'Source: mixxx-zoekmodus\n\nPackage: mixxx-zoekmodus\nArchitecture: any\n' \
    > "$SHLIB/debian/control"
DEPENDS=$(cd "$SHLIB" && dpkg-shlibdeps -O -e"$STAGE$PREFIX/bin/mixxx" 2>/dev/null |
    sed -n 's/^shlibs:Depends=//p')
rm -rf "$SHLIB"
DEPENDS="$DEPENDS, libqt6sql6-sqlite, qt6-qpa-plugins, fonts-open-sans"

INSTALLED_SIZE=$(du -sk "$STAGE" | cut -f1)
mkdir -p "$STAGE/DEBIAN"
cat > "$STAGE/DEBIAN/control" <<EOF
Package: mixxx-zoekmodus
Version: $VERSION
Architecture: $ARCH
Maintainer: mixxx-text-search <noreply@example.invalid>
Installed-Size: $INSTALLED_SIZE
Depends: $DEPENDS
Recommends: qt6-translations-l10n
Section: sound
Priority: optional
Homepage: https://github.com/martijn80/mixxx-text-search
Description: Mixxx 2.5.6 with search text input for the Traktor Kontrol S2 MK1
 Mixxx 2.5.6 plus [Library] controls to enter search text from a controller
 (search_char_preview, search_append_char, search_delete_char) and a Traktor
 Kontrol S2 MK1 mapping with a search mode. Installs below
 /opt/mixxx-zoekmodus next to a regular Mixxx installation and uses its own
 settings folder ~/.mixxx-zoekmodus (a copy of ~/.mixxx made on first start).
EOF
cat > "$STAGE/DEBIAN/postinst" <<'EOF'
#!/bin/sh
set -e
if command -v udevadm >/dev/null 2>&1; then
    udevadm control --reload-rules || true
    udevadm trigger --subsystem-match=usb --subsystem-match=hidraw || true
fi
EOF
chmod 0755 "$STAGE/DEBIAN/postinst"

mkdir -p "$OUT_DIR"
dpkg-deb --root-owner-group -Zxz --build "$STAGE" \
    "$OUT_DIR/mixxx-zoekmodus_${VERSION}_${ARCH}.deb"
