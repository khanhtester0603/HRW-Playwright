#!/bin/zsh -l

cd -- "${0:A:h}" || exit 1

port=${PORT:-4173}
url="http://localhost:$port"

platform_ready() {
  /usr/bin/curl --noproxy '*' --fail --silent --max-time 1 "$url/" |
    /usr/bin/grep -Fq '<title>HRW Playwright · Regression Testing</title>'
}

if platform_ready; then
  open "$url"
  exit $?
fi

if ! command -v npm >/dev/null; then
  print -u2 'Không tìm thấy npm. Hãy cài Node.js để mở Platform.'
  exit 1
fi

unsetopt BG_NICE
(
  for attempt in {1..30}; do
    if platform_ready; then
      open "$url"
      exit $?
    fi
    /bin/sleep 1
  done
  print -u2 "Platform chưa sẵn sàng tại $url. Xem thông báo trong Terminal."
) &

exec npm start
