#!/bin/bash
# 올리기 전에 실행: version.json을 새로 써서 폰이 옛 파일(캐시)을 붙잡고 있지 않게 한다.
cd "$(dirname "$0")/.." || exit 1
files=$(ls css/*.css js/*.js js/views/*.js | sed 's/.*/"&"/' | paste -sd, -)
printf '{"v":"%s","files":[%s]}\n' "$(date +%Y%m%d%H%M%S)" "$files" > version.json
cat version.json
