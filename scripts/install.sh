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
replace=false
current=''
system_version=''
deb_version=''
rpm_version=''
portable=''

info() { printf '==> %s\n' "$1"; }
warn() { printf 'Aviso: %s\n' "$1" >&2; }
err() { printf 'Error: %s\n' "$1" >&2; exit 1; }

usage() {
  cat <<'EOF'
Uso: bash scripts/install.sh [--full | --light] [--appimage] [--replace] [--dry-run] [--from CARPETA]
  --full       Instalar o actualizar MsgEater Full (opción predeterminada).
  --light      Instalar o actualizar MsgEater Light por separado.
  --appimage   Usar la variante portátil en Linux sin instalar paquetes del sistema.
  --replace    Autorizar la actualización o reinstalación en el mismo destino.
               Las copias adicionales requieren confirmación independiente.
  --dry-run    Mostrar versiones y paquete sin descargarlo ni instalarlo.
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

checksum() {
  local digest
  if command -v sha256sum >/dev/null 2>&1; then
    digest=$(sha256sum < "$1")
  elif command -v shasum >/dev/null 2>&1; then
    digest=$(shasum -a 256 < "$1")
  else
    err 'Hace falta sha256sum o shasum para verificar la descarga.'
  fi
  printf '%s\n' "${digest%% *}"
}

verify_package() {
  [ "$(checksum "$package")" = "$expected" ] || err "El SHA-256 de $asset no coincide. Se cancela la instalación."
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

# No se ejecuta la aplicación instalada para consultar sus metadatos.
mac_version() {
  local plist="$1/Contents/Info.plist" found
  [ -d "$1" ] && [ ! -L "$1" ] && [ -f "$plist" ] &&
    [ "$(plutil -extract CFBundleIdentifier raw "$plist" 2>/dev/null)" = "$bundle_id" ] || return 1
  found=$(plutil -extract CFBundleShortVersionString raw "$plist" 2>/dev/null) || return 1
  [[ "$found" =~ ^[0-9]+[.][0-9]+[.][0-9]+$ ]] || return 1
  printf '%s\n' "$found"
}

appimage_version() {
  local digest recorded
  digest=$(checksum "$appimage")
  # Las ediciones anteriores no guardaban la versión al renombrar el AppImage.
  case "$edition:$digest" in
    full:7aad4bc40c02a7b009fef477c46f9e35b36c8b4ec5a8a1eecaf0950d0d296262) echo 0.8.0 ;;
    full:42dcbfc43a9119e00441587298a16b636cb3b565ac958c1071c06c6e7c617514|light:afc683de65926077a8da191f6b43bd27454d748bf2b9937f50ed5d6f94d5d9db) echo 0.9.0 ;;
    *)
      if [ "$family" = appimage ] && [ "$digest" = "$expected" ]; then
        echo "$version"
      elif [ -f "$desktop" ] && grep -Fqx "X-MsgEater-SHA256=$digest" "$desktop"; then
        recorded=$(sed -n 's/^X-MsgEater-Version=//p' "$desktop")
        if [[ "$recorded" =~ ^[0-9]+[.][0-9]+[.][0-9]+$ ]]; then echo "$recorded"; else echo desconocida; fi
      else echo desconocida; fi ;;
  esac
}

detect_installed() {
  local status
  if [ "$family" = mac ]; then
    bundle_id=io.github.oscarhenriquez.msgeater
    if [ "$edition" = light ]; then bundle_id="$bundle_id.light"; fi
    destination="$HOME/Applications/$product.app"
    system_app="/Applications/$product.app"
    if [ -e "$destination" ] || [ -L "$destination" ]; then
      current=$(mac_version "$destination") || err "Se conserva el destino desconocido en $destination."
      info "$product $current instalado en $destination"
    fi
    if [ -d "$system_app" ] && ! [ "$system_app" -ef "$destination" ]; then
      system_version=$(mac_version "$system_app") || system_version=''
      if [ -n "$system_version" ]; then info "$product $system_version instalado en $system_app"; fi
    fi
  else
    appimage="$HOME/.local/bin/$prefix.AppImage"
    desktop="$HOME/.local/share/applications/$package_id.desktop"
    if [ -f "$appimage" ] && [ ! -L "$appimage" ]; then
      portable=$(appimage_version)
      info "$product · AppImage · versión $portable en $appimage"
    fi
    status=$(dpkg-query -W -f='${Status} ${Version}' "$package_id" 2>/dev/null || true)
    case "$status" in *" ok installed "*) deb_version=${status##* } ;; esac
    rpm_version=$(rpm -q --qf '%{VERSION}' "$package_id" 2>/dev/null) || rpm_version=''
    if [ -n "$deb_version" ]; then info "$product $deb_version instalado (DEB)"; fi
    if [ -n "$rpm_version" ]; then info "$product $rpm_version instalado (RPM)"; fi
    case "$family" in
      deb) current=$deb_version ;;
      rpm) current=$rpm_version ;;
      appimage) current=$portable ;;
    esac
  fi
}

# Compara la versión de la aplicación sin la revisión del paquete Linux.
is_newer() {
  awk -v old="$1" -v new="$version" 'BEGIN {
    sub(/^[0-9]+:/, "", old)
    split(old, a, /[.-]/); split(new, b, /[.]/)
    for (i=1; i<=3; i++) if (a[i]+0 != b[i]+0) exit !(a[i]+0 > b[i]+0)
    exit 1
  }'
}

approve_replace() {
  [ -n "$current" ] || return 0
  local question="¿Reemplazar $product $current por $version? Se eliminará la copia actual de este destino."
  if [ "$current" = "$version" ]; then
    question="Ya tienes $product $version. ¿Reinstalar y sustituir la copia actual?"
  elif is_newer "$current"; then
    warn "La instalación $current es más reciente que $version."
    question="¿Reemplazar $product $current por la versión anterior $version?"
  elif "$replace" && [ "$current" != desconocida ]; then return 0; fi
  if "$replace" && [ "$current" = "$version" ]; then return 0; fi
  if ! confirm "$question"; then
    info "Se conserva $product $current. Instalación cancelada."
    exit 0
  fi
}

# La copia global nunca se retira antes de validar e instalar la de usuario.
reconcile_macos() {
  [ -n "$system_version" ] || return 0
  if is_newer "$system_version"; then
    warn "Se conserva la versión más reciente en $system_app."
    return 0
  fi
  if confirm "¿Enviar a la Papelera la copia adicional de $product $system_version en $system_app?"; then
    if [ "$(mac_version "$system_app")" != "$system_version" ] || [ "$system_app" -ef "$destination" ]; then
      warn "La copia ha cambiado. Se conserva $system_app."
    elif ! trash "$system_app"; then
      warn "No se pudo mover a la Papelera. Se conserva $system_app."
    fi
  fi
}

# Sólo se ofrecen copias de la edición elegida, después de instalar con éxito.
reconcile_linux() {
  if [ "$family" != appimage ] && [ -n "$portable" ] && [ "$portable" != desconocida ] &&
      ! is_newer "$portable" && confirm "¿Retirar $product $portable de $appimage para evitar duplicados?"; then
    rm -- "$appimage"
    if [ -f "$desktop" ] && grep -Fq "Exec=\"$appimage\"" "$desktop"; then rm -- "$desktop"; fi
    update-desktop-database "$(dirname "$desktop")" >/dev/null 2>&1 || true
  fi
  if [ "$family" != deb ] && [ -n "$deb_version" ] && ! is_newer "$deb_version" &&
      confirm "¿Retirar el paquete DEB de $product $deb_version?"; then
    sudo dpkg -r "$package_id"
  fi
  if [ "$family" != rpm ] && [ -n "$rpm_version" ] && ! is_newer "$rpm_version" &&
      confirm "¿Retirar el paquete RPM de $product $rpm_version?"; then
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
  [ ! -L "$appimage" ] && [ ! -L "$desktop" ] || err 'Se conserva el enlace simbólico existente.'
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
X-MsgEater-Version=$version
X-MsgEater-SHA256=$expected
MimeType=application/vnd.ms-outlook;message/rfc822;application/x-emlx;
Categories=Office;
Terminal=false
EOF
  if [ -f "$appimage" ]; then ln "$appimage" "$stage/previous" || cp -p "$appimage" "$stage/previous"; fi
  mv -f "$stage/app" "$appimage"
  if ! mv -f "$stage/entry" "$desktop"; then
    if [ -f "$stage/previous" ]; then
      if ! mv -f "$stage/previous" "$appimage"; then
        warn "Conserva el AppImage anterior en $stage/previous"
        stage=''
      fi
    else rm -f "$appimage"; fi
    err 'No se pudo actualizar la entrada del menú.'
  fi
  update-desktop-database "$apps_dir" >/dev/null 2>&1 || true
  info "Ejecutable en $appimage"
}

install_linux() {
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
  reconcile_linux
}

install_macos() {
  local apps="$HOME/Applications" new plist
  mkdir -p "$apps"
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
    [ -n "$current" ] && [ "$(mac_version "$destination")" = "$current" ] ||
      err "El destino ha cambiado. Se conserva $destination."
    mv "$destination" "$stage/previous.app"
  fi
  mv "$new" "$destination"
  installed=true
  info "Aplicación en $destination"
  reconcile_macos
}

main() {
  local os arch
  while [ "$#" -gt 0 ]; do
    case "$1" in
      --full|full) edition=full ;;
      --light|light) edition=light ;;
      --appimage) force_appimage=true ;;
      --replace) replace=true ;;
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
  detect_installed
  if "$dry_run"; then info "SHA-256 esperado $expected"; return; fi
  approve_replace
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
