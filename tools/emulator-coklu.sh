#!/usr/bin/env bash
# Çoklu Android emülatör yönetimi (kurye1, kurye2, restoran) + APK kurulumu.
#
#   ./tools/emulator-coklu.sh --kur            # 3 AVD oluştur (2 GB RAM, Pixel 6)
#   ./tools/emulator-coklu.sh --baslat         # hepsini başlat (RAM kontrolü ile)
#   ./tools/emulator-coklu.sh --apk            # TWA APK'yı emülatörlere kur + bildirim izni
#   ./tools/emulator-coklu.sh --geo            # İstanbul konumu (geo fix)
#   ./tools/emulator-coklu.sh --liste          # AVD + bağlı cihazlar
#   ./tools/emulator-coklu.sh --kapat          # hepsini kapat
#
# Gereksinim: JDK 17+ (sdkmanager), KVM (/dev/kvm), ~4 GB boş RAM (2 AVD) veya 6 GB (3 AVD).
set -euo pipefail
export JAVA_HOME="${JAVA_HOME:-/usr/lib/jvm/java-21-openjdk-amd64}"
export PATH="$JAVA_HOME/bin:$PATH"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"

SDKM="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
AVDM="$ANDROID_HOME/cmdline-tools/latest/bin/avdmanager"
EMU="$ANDROID_HOME/emulator/emulator"
ADB="$ANDROID_HOME/platform-tools/adb"
IMG="system-images;android-35;google_apis_playstore;x86_64"
AVDLER=(kurye1 kurye2 restoran)
APK="${APK:-$ANDROID_HOME/../Masaüstü/telegram kurye paket restoran/cf/public/indir/kurye.apk}"
PAKET="com.packonexpress.kurye"
EMU_RAM=${EMU_RAM:-3072}   # 2 GB'da Chrome/TWA çok yavaş kalıyor

bilgi() { printf "\033[1;36m▸ %s\033[0m\n" "$*"; }
hata() { printf "\033[1;31m✘ %s\033[0m\n" "$*"; exit 1; }

bos_ram_gb() { awk '/MemAvailable/ {printf "%d", $2/1024/1024}' /proc/meminfo; }

kur() {
  [[ -x "$SDKM" ]] || hata "sdkmanager yok: $SDKM"
  local imaj_dizin="$ANDROID_HOME/system-images/android-35/google_apis_playstore/x86_64"
  if [[ -x "$EMU" && -f "$imaj_dizin/system.img" ]]; then
    bilgi "emulator + sistem imajı kurulu"
  else
    bilgi "emulator + sistem imajı indiriliyor (~3 GB)…"
    yes | "$SDKM" "emulator" "$IMG" >/dev/null || true
    [[ -f "$imaj_dizin/system.img" ]] || hata "sistem imajı indirilemedi"
  fi
  for ad in "${AVDLER[@]}"; do
    if "$AVDM" list avd 2>/dev/null | grep -q "Name: $ad"; then
      bilgi "$ad zaten var"
      continue
    fi
    bilgi "$ad oluşturuluyor"
    echo "no" | "$AVDM" create avd -n "$ad" -k "$IMG" -d pixel_6 --force >/dev/null
    cfg="$HOME/.android/avd/$ad.avd/config.ini"
    {
      echo "hw.ramSize=$EMU_RAM"
      echo "vm.heapSize=256"
      echo "disk.dataPartition.size=6G"
      echo "hw.keyboard=yes"
      echo "hw.gpu.enabled=yes"
      echo "hw.gpu.mode=swiftshader_indirect"
      echo "showDeviceFrame=no"
      echo "fastboot.forceColdBoot=no"
    } >> "$cfg"
  done
  bilgi "AVD'ler hazır: ${AVDLER[*]}"
}

baslat() {
  local bos; bos=$(bos_ram_gb)
  local adet=${#AVDLER[@]}
  local gerek=$(( adet * 3 ))
  (( bos >= gerek )) || echo "⚠ boş RAM ${bos} GB · ${adet} AVD için ~${gerek} GB önerilir (yine de denenir)"
  mkdir -p /tmp/emu
  for ad in "${AVDLER[@]}"; do
    if "$ADB" devices | grep -q "emulator-.*device" && "$ADB" -s "$("$ADB" devices | awk '/emulator-/{print $1; exit}')" shell getprop ro.kernel.qemu.avd_name 2>/dev/null | grep -qx "$ad"; then
      bilgi "$ad çalışıyor"; continue
    fi
    bilgi "$ad başlatılıyor (headless)"
    "$EMU" -avd "$ad" -no-window -no-audio -no-boot-anim -no-snapshot \
      -gpu swiftshader_indirect -memory "$EMU_RAM" -camera-back virtualscene \
      > "/tmp/emu/$ad.log" 2>&1 &
    sleep 3
  done
  bilgi "açılış bekleniyor…"
  for _ in $(seq 1 90); do
    local hazir; hazir=$("$ADB" devices | grep -c "device$" || true)
    [[ "$hazir" -ge "$adet" ]] && break
    sleep 4
  done
  "$ADB" devices
}

apk_kur() {
  [[ -f "$APK" ]] || hata "APK bulunamadı: $APK"
  for s in $("$ADB" devices | awk '/emulator-.*device$/{print $1}'); do
    bilgi "$s → APK kuruluyor"
    "$ADB" -s "$s" install -r "$APK" >/dev/null && echo "  ✔ kuruldu"
    "$ADB" -s "$s" shell pm grant "$PAKET" android.permission.POST_NOTIFICATIONS 2>/dev/null || true
    # Emülatörü hızlandır: Digital Wellbeing + animasyonlar kapat
    "$ADB" -s "$s" shell pm disable-user --user 0 com.google.android.apps.wellbeing >/dev/null 2>&1 || true
    for a in window_animation_scale transition_animation_scale animator_duration_scale; do
      "$ADB" -s "$s" shell settings put global "$a" 0 >/dev/null 2>&1 || true
    done
    "$ADB" -s "$s" shell am start -n "$PAKET/com.google.androidbrowserhelper.trusted.LauncherActivity" >/dev/null 2>&1 || true
  done
}

geo() {
  for s in $("$ADB" devices | awk '/emulator-.*device$/{print $1}'); do
    "$ADB" -s "$s" emu geo fix 29.0270 40.9901 >/dev/null && echo "  ✔ $s konum: İstanbul"
  done
}

liste() {
  bilgi "AVD'ler"; "$AVDM" list avd 2>/dev/null | grep -E "Name:|Target:" || true
  bilgi "Bağlı cihazlar"; "$ADB" devices -l
}

kapat() {
  for s in $("$ADB" devices | awk '/emulator-/{print $1}'); do
    "$ADB" -s "$s" emu kill >/dev/null 2>&1 || true
  done
  bilgi "emülatörler kapatıldı"
}

case "${1:-}" in
  --kur) kur ;;
  --baslat) baslat ;;
  --apk) apk_kur ;;
  --geo) geo ;;
  --liste) liste ;;
  --kapat) kapat ;;
  *) sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//' ;;
esac
