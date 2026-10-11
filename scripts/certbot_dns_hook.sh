#!/usr/bin/env bash
# certbot manual-auth-hook：把需要添加的 TXT 值写出来，并等待放行标记。
#
# 为什么需要这个 hook：
#   服务器 80 端口被另一个项目（inkverse-frontend）占用，
#   所以只能用 DNS-01 验证。而 certbot 标准的 --manual 模式是**交互式**的
#   （打印 TXT 值后等你按回车），SSH 断开就中断。
#   用 hook 可以非交互：hook 负责"把值交出去 + 等待"，certbot 只管验证。
#
# 流程：
#   1. certbot 调用本脚本，环境变量里带 CERTBOT_DOMAIN / CERTBOT_VALIDATION
#   2. 本脚本把值写入 $VALUE_FILE
#   3. 本脚本轮询 $READY_FILE，直到出现（或超时）
#   4. 返回后 certbot 立即向 Let's Encrypt 验证 TXT 记录
#
# 放行标记由外部在**确认 TXT 已生效**后创建 —— 不做"盲等固定秒数"，
# 否则要么等太久，要么在 DNS 还没传播时就验证失败。

set -u

VALUE_FILE="/tmp/mianba-acme-txt-value"
READY_FILE="/tmp/mianba-acme-txt-ready"
LOG_FILE="/tmp/mianba-acme-hook.log"

MAX_WAIT_SECONDS=1800   # 最多等 30 分钟
POLL_INTERVAL=5

{
  echo "=== $(date -Is) hook invoked ==="
  echo "CERTBOT_DOMAIN=$CERTBOT_DOMAIN"
  echo "CERTBOT_VALIDATION=$CERTBOT_VALIDATION"
} >> "$LOG_FILE"

if [ -n "${CERTBOT_VALIDATION:-}" ]; then
  printf '%s' "$CERTBOT_VALIDATION" > "$VALUE_FILE"
  chmod 644 "$VALUE_FILE"
  # 清掉上一轮的放行标记，避免复用时直接放行
  rm -f "$READY_FILE"
  echo "$(date -Is) wrote value, waiting for $READY_FILE" >> "$LOG_FILE"

  elapsed=0
  while [ ! -f "$READY_FILE" ]; do
    if [ "$elapsed" -ge "$MAX_WAIT_SECONDS" ]; then
      echo "$(date -Is) TIMEOUT after ${elapsed}s" >> "$LOG_FILE"
      exit 1
    fi
    sleep "$POLL_INTERVAL"
    elapsed=$((elapsed + POLL_INTERVAL))
  done
  echo "$(date -Is) ready marker found after ${elapsed}s" >> "$LOG_FILE"
fi

exit 0
