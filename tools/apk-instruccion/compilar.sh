#!/bin/bash
# APK de Instrucción sin Gradle. Uso: compilar.sh <versionCode> <versionName> <llave.keystore> <salida.apk>   (contraseña en KS_PASS)
# apt install libandroid-23-java aapt apksigner dalvik-exchange zipalign
set -e; cd "$(dirname "$0")"; T=$(mktemp -d); J=/usr/lib/android-sdk/platforms/android-23/android.jar
mkdir $T/c $T/g
aapt package -f -m -J $T/g -M AndroidManifest.xml -S res -I $J -0 arsc --min-sdk-version 26 --target-sdk-version 34 --version-code $1 --version-name $2 -F $T/a.apk
javac -nowarn --release 8 -encoding UTF-8 -cp $J -d $T/c $(find src $T/g -name '*.java') 2>&1 | grep -v "^Picked\|warning\|^Note" || true
dalvik-exchange --dex --min-sdk-version=26 --output=$T/classes.dex $T/c
(cd $T && aapt add a.apk classes.dex >/dev/null)
zipalign -f 4 $T/a.apk $T/b.apk
apksigner sign --ks "$3" --ks-pass env:KS_PASS --min-sdk-version 26 --out "$4" $T/b.apk
apksigner verify --min-sdk-version 26 --print-certs "$4"; rm -rf $T
