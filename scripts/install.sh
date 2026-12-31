#!/usr/bin/env bash
# Uso clásico (Full):
# bash -c "$(curl -fsSL https://raw.githubusercontent.com/oscarhenriquezg/msgeater/main/scripts/install.sh)"
# Light: añadir -- --light al comando anterior. También admite bash -s -- --light.
# Compatible con Bash 3.2 de macOS, sin jq, Node ni credenciales de GitHub.
set -euo pipefail

releases='https://github.com/oscarhenriquezg/msgeater/releases'
edition=full
source_dir=''
dry_run=false
force_appimage=false
work=''
stage=''
destination=''
installed=false

info() { printf '==> %s\n' "$1"; }
warn() { printf 'Aviso: %s\n' "$1" >&2; }
err() { printf 'Error: %s\n' "$1" >&2; exit 1; }

usage() {
  cat <<'EOF'
Uso: bash scripts/install.sh [--full | --light] [--appimage] [--dry-run] [--from CARPETA]
  --full       Instalar o actualizar MsgEater Full (opción predeterminada).
  --light      Instalar o actualizar MsgEater Light por separado.
  --appimage   Usar la variante portátil en Linux sin instalar paquetes del sistema.
  --dry-run    Mostrar el paquete seleccionado sin descargarlo ni instalarlo.
  --from DIR   Leer SHA256SUMS y los paquetes de una carpeta local de confianza.
EOF
}

# El trap usa variables globales también después de salir de install_macos.
cleanup() {
  local status=$?
  trap - EXIT
  if [ -n "$stage" ] && [ -d "$stage" ]; then
    if [ -d "$stage/previous.app" ] && ! "$installed"; then
      if [ -e "$destination" ] || ! mv "$stage/previous.app" "$destination"; then
        warn "Conserva la instalación anterior en $stage/previous.app"
        stage=''
      fi
    fi
    if [ -n "$stage" ]; then rm -R -- "$stage"; fi
  fi
  if [ -n "$work" ] && [ -d "$work" ]; then rm -R -- "$work"; fi
  exit "$status"
}

# Resolver la edición por el nombre COMPLETO en el manifiesto publicado.
# La versión del nombre fija el tag de descarga aunque cambie latest entretanto.
select_asset() {
  local suffix pattern hash name extra
  case "$family" in
    deb) suffix='amd64[.]deb' ;;
    rpm) suffix='x86_64[.]rpm' ;;
    appimage) suffix='x86_64[.]AppImage' ;;
    mac)
      if [ "$edition" = light ]; then suffix='macOS-universal[.]zip'
      else suffix='universal-mac[.]zip'; fi ;;
  esac
  pattern="^${prefix}-([0-9]+[.][0-9]+[.][0-9]+)-${suffix}$"
  asset=''
  while read -r hash name extra || [ -n "$hash" ]; do
    name=${name#\*}
    name=${name%$'\r'}
    [[ "$name" =~ $pattern ]] || continue
    version=${BASH_REMATCH[1]}
    [ -z "$asset" ] || err "Hay más de un paquete para $product ($family) en SHA256SUMS."
    [[ "$hash" =~ ^[a-fA-F0-9]{64}$ ]] && [ -z "$extra" ] || err "Entrada inválida en SHA256SUMS para $name."
    asset=$name
    expected=$(printf '%s' "$hash" | tr 'A-F' 'a-f')
  done < "$work/SHA256SUMS"
  [ -n "$asset" ] || err "La publicación no contiene $product ($family). Consulta $releases."
}

download() {
  curl -q -fsSL --proto '=https' --proto-redir '=https' --retry 2 \
    --connect-timeout 20 --max-time 900 -o "$2" "$1" || err "No se pudo descargar $1."
}

verify_package() {
  local digest
  if command -v sha256sum >/dev/null 2>&1; then
    digest=$(sha256sum < "$package")
  elif command -v shasum >/dev/null 2>&1; then
    digest=$(shasum -a 256 < "$package")
  else
    err 'Hace falta sha256sum o shasum para verificar la descarga.'
  fi
  [ "${digest%% *}" = "$expected" ] || err "El SHA-256 de $asset no coincide. Se cancela la instalación."
  info "SHA-256 verificado para $asset"
}

confirm() {
  local answer=''
  if { exec 3</dev/tty; } 2>/dev/null; then
    printf '%s [s/N] ' "$1" >/dev/tty
    read -r answer <&3 || answer=''
    exec 3<&-
    case "$answer" in s|S|y|Y) return 0 ;; esac
  fi
  return 1
}

linux_pkg_family() {
  if "$force_appimage"; then echo appimage; return; fi
  if [ -r /etc/os-release ]; then
    # shellcheck disable=SC1091
    . /etc/os-release
    case " ${ID:-} ${ID_LIKE:-} " in
      *' debian '*|*' ubuntu '*) echo deb; return ;;
      *' rhel '*|*' fedora '*|*' suse '*) echo rpm; return ;;
    esac
  fi
  if command -v dpkg >/dev/null 2>&1; then echo deb
  elif command -v rpm >/dev/null 2>&1; then echo rpm
  else echo appimage; fi
}

# Sólo de la edición elegida. Si la actualización falla se conserva la anterior.
reconcile_linux() {
  if [ "$family" != appimage ] && [ -f "$appimage" ] &&
      confirm "¿Retirar el AppImage anterior de $product para evitar duplicados?"; then
    rm -- "$appimage"
    if [ -f "$desktop" ]; then rm -- "$desktop"; fi
    update-desktop-database "$(dirname "$desktop")" >/dev/null 2>&1 || true
  fi
  if [ "$family" != deb ] && dpkg -s "$package_id" >/dev/null 2>&1 &&
      confirm "¿Retirar el paquete DEB anterior de $product?"; then
    sudo dpkg -r "$package_id"
  fi
  if [ "$family" != rpm ] && rpm -q "$package_id" >/dev/null 2>&1 &&
      confirm "¿Retirar el paquete RPM anterior de $product?"; then
    sudo rpm -e "$package_id"
  fi
}

can_mount_appimage() {
  [ -r /dev/fuse ] && [ -w /dev/fuse ] || return 1
  # El runtime de 0.9.0 ya incluye las bibliotecas necesarias.
  if [ "$version" != 0.8.0 ]; then return 0; fi
  local lib
  for lib in /usr/lib/libfuse.so.2 /usr/lib/*/libfuse.so.2 /lib/*/libfuse.so.2 /lib64/libfuse.so.2 /usr/lib64/libfuse.so.2; do
    if [ -f "$lib" ]; then return 0; fi
  done
  return 1
}

install_appimage() {
  local bin_dir apps_dir options=''
  bin_dir=$(dirname "$appimage")
  apps_dir=$(dirname "$desktop")
  mkdir -p "$bin_dir" "$apps_dir"
  [ ! -d "$appimage" ] && [ ! -d "$desktop" ] || err 'El destino ya existe como directorio.'
  stage=$(mktemp -d "$bin_dir/.msgeater.XXXXXXXX")
  cp "$package" "$stage/app"
  chmod 755 "$stage/app"
  if ! can_mount_appimage; then
    warn 'FUSE no está disponible. El acceso del menú usará --appimage-extract-and-run.'
    options=' --appimage-extract-and-run'
  fi
  cat > "$stage/entry" <<EOF
[Desktop Entry]
Type=Application
Name=$product
Exec="$appimage"$options %f
Icon=$package_id
MimeType=application/vnd.ms-outlook;message/rfc822;application/x-emlx;
Categories=Office;
Terminal=false
EOF
  mv -f "$stage/app" "$appimage"
  mv -f "$stage/entry" "$desktop"
  update-desktop-database "$apps_dir" >/dev/null 2>&1 || true
  info "Ejecutable en $appimage"
}

install_linux() {
  appimage="$HOME/.local/bin/$prefix.AppImage"
  desktop="$HOME/.local/share/applications/$package_id.desktop"
  case "$family" in
    deb)
      if command -v apt-get >/dev/null 2>&1; then sudo apt-get install -y "$package"
      else sudo dpkg -i "$package"; fi ;;
    rpm)
      if command -v dnf >/dev/null 2>&1; then sudo dnf install -y "$package"
      elif command -v yum >/dev/null 2>&1; then sudo yum install -y "$package"
      elif command -v zypper >/dev/null 2>&1; then sudo zypper --non-interactive install "$package"
      else sudo rpm -Uvh "$package"; fi ;;
    appimage) install_appimage ;;
  esac
  if ! "$force_appimage"; then reconcile_linux; fi
}

install_macos() {
  local apps="$HOME/Applications" new plist bundle_id
  bundle_id=io.github.oscarhenriquez.msgeater
  if [ "$edition" = light ]; then bundle_id="$bundle_id.light"; fi
  mkdir -p "$apps"
  destination="$apps/$product.app"
  stage=$(mktemp -d "$apps/.msgeater.XXXXXXXX")
  new="$stage/new/$product.app"
  ditto -x -k "$package" "$stage/new" || err 'No se pudo extraer el ZIP.'
  plist="$new/Contents/Info.plist"
  [ -x "$new/Contents/MacOS/$product" ] && [ ! -L "$new" ] &&
    [ "$(plutil -extract CFBundleIdentifier raw "$plist")" = "$bundle_id" ] &&
    [ "$(plutil -extract CFBundleShortVersionString raw "$plist")" = "$version" ] ||
    err "El ZIP no contiene la aplicación $product $version esperada."
  if [ "$version" != 0.8.0 ]; then
    codesign --verify --deep --strict "$new" || err 'La firma de la aplicación no es válida.'
  else
    warn 'La versión anterior 0.8.0 se distribuyó sin firma de macOS.'
  fi
  if [ -e "$destination" ] || [ -L "$destination" ]; then
    [ ! -L "$destination" ] &&
      [ "$(plutil -extract CFBundleIdentifier raw "$destination/Contents/Info.plist")" = "$bundle_id" ] ||
      err "Se conserva el destino desconocido en $destination."
    mv "$destination" "$stage/previous.app"
  fi
  mv "$new" "$destination"
  installed=true
  info "Aplicación en $destination"
}

main() {
  local os arch
  while [ "$#" -gt 0 ]; do
    case "$1" in
      --full|full) edition=full ;;
      --light|light) edition=light ;;
      --appimage) force_appimage=true ;;
      --dry-run) dry_run=true ;;
      --from)
        [ "$#" -ge 2 ] && [ -d "$2" ] || err 'Indica la carpeta local después de --from.'
        source_dir=$(cd -- "$2" && pwd)
        shift ;;
      -h|--help) usage; return ;;
      *) err "Opción desconocida $1. Consulta --help." ;;
    esac
    shift
  done

  if [ "$edition" = light ]; then
    prefix=MsgEater-Light; product='MsgEater Light'; package_id=msgeater-light
  else
    prefix=MsgEater; product=MsgEater; package_id=msgeater
  fi
  os=$(uname -s)
  arch=$(uname -m)
  case "$os/$arch" in
    Darwin/arm64|Darwin/x86_64)
      if "$force_appimage"; then err '--appimage solo funciona en Linux.'; fi
      family=mac ;;
    Linux/x86_64)
      family=$(linux_pkg_family)
      if [ "$edition" = light ] && [ "$family" = rpm ]; then
        info 'Light se distribuye como AppImage en este sistema.'
        family=appimage
      fi ;;
    *) err "Plataforma no compatible ($os/$arch). Usa Linux x86_64 o macOS Intel/Apple Silicon." ;;
  esac

  work=$(mktemp -d "${TMPDIR:-/tmp}/msgeater.XXXXXXXX")
  trap cleanup EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM
  trap 'exit 129' HUP
  if [ -n "$source_dir" ]; then
    cp "$source_dir/SHA256SUMS" "$work/SHA256SUMS" || err 'No se encontró SHA256SUMS.'
  else
    command -v curl >/dev/null 2>&1 || err 'Instala curl para descargar MsgEater.'
    download "$releases/latest/download/SHA256SUMS" "$work/SHA256SUMS"
  fi
  select_asset
  if [ -n "$source_dir" ] && [ ! -f "$source_dir/$asset" ]; then
    err "Falta $asset en la carpeta indicada."
  fi
  info "$os $arch · $asset"
  if "$dry_run"; then info "SHA-256 esperado $expected"; return; fi
  package="$work/$asset"
  if [ -n "$source_dir" ]; then
    cp "$source_dir/$asset" "$package" || err "No se pudo leer $asset."
  else
    download "$releases/download/v$version/$asset" "$package"
  fi
  verify_package
  if [ "$family" = mac ]; then install_macos; else install_linux; fi
  info "$product $version instalado."
}

main "$@"
