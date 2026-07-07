#!/usr/bin/env bash
# ============================================================
# dev-service.sh — AIGC Media Hub 开发服务管理
#
# 用法:
#   bash ./scripts/dev-service.sh start|stop|restart|status|health|logs
#
# 核心思路: port → PID → kill → start。极简，可靠。
# 兼容: Git Bash (Windows) / macOS / Linux
# ============================================================
set -e

# ── 路径 ──
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
LOG_DIR="$PROJECT_ROOT/.pids/logs"

FRONTEND_PORT=1420
BACKEND_PORT=18080
FRONTEND_URL="http://127.0.0.1:${FRONTEND_PORT}"
BACKEND_HEALTH_URL="http://127.0.0.1:${BACKEND_PORT}/api/v1/health"
MAX_WAIT=${DEV_SERVICE_TIMEOUT:-300}

# ── 平台 ──
case "$(uname -s)" in
    MINGW*|MSYS*|CYGWIN*) OS=win ;;
    Darwin)                OS=mac ;;
    Linux)                 OS=linux ;;
    *)                     OS=unknown ;;
esac

# ── 颜色 ──
R='\033[0;31m' G='\033[0;32m' Y='\033[0;33m'
C='\033[0;36m' A='\033[0;90m' N='\033[0m'
step() { echo -e "${C}>>>${N} $*"; }
ok()   { echo -e "  ${G}✔${N} $*"; }
warn() { echo -e "  ${Y}⚠${N} $*"; }
err()  { echo -e "  ${R}✘${N} $*"; }

# ── 端口 → PID（跨平台） ──
port_to_pid() {
    local port="$1"
    case "$OS" in
        win)
            MSYS_NO_PATHCONV=1 netstat -ano 2>/dev/null \
                | grep ":$port " | grep -i LISTENING \
                | awk '{print $NF}' | head -1
            ;;
        mac)
            lsof -ti ":$port" -sTCP:LISTEN 2>/dev/null | head -1
            ;;
        *)
            ss -tlnp 2>/dev/null | grep ":$port " \
                | sed -n 's/.*pid=\([0-9]*\).*/\1/p' | head -1
            ;;
    esac
}

# ── 杀进程 ──
kill_port() {
    local port="$1" pid
    pid=$(port_to_pid "$port")
    [ -z "$pid" ] && return 0

    local name="port-${port}-pid-${pid}"
    echo -e "  ${Y}→${N} 关闭端口 ${port} (PID: ${pid})"

    case "$OS" in
        win)
            MSYS_NO_PATHCONV=1 taskkill /PID "$pid" >/dev/null 2>&1 || true
            sleep 2
            if MSYS_NO_PATHCONV=1 tasklist /FI "PID eq $pid" 2>/dev/null | grep -q "$pid"; then
                MSYS_NO_PATHCONV=1 taskkill /F /PID "$pid" >/dev/null 2>&1 || true
                sleep 1
            fi
            ;;
        *)
            kill "$pid" 2>/dev/null || true; sleep 2
            kill -9 "$pid" 2>/dev/null || true; sleep 1
            ;;
    esac

    if [ -z "$(port_to_pid "$port")" ]; then
        ok "端口 ${port} 已释放"
    else
        err "端口 ${port} 未能释放 (PID: $pid)"
        return 1
    fi
}

# ── 等待端口就绪 ──
wait_port() {
    local url="$1" label="$2" timeout="${3:-$MAX_WAIT}"
    for i in $(seq 1 "$timeout"); do
        if curl -s -m 2 "$url" >/dev/null 2>&1; then
            echo -e "  ${G}✔${N} $label (+${i}s)"
            return 0
        fi
        if [ $((i % 30)) -eq 0 ]; then
            echo -e "  ${A}${label} 等待中... +${i}s${N}"
        fi
        sleep 1
    done
    echo -e "  ${R}✘${N} $label — 超时 (${timeout}s)"
    return 1
}

# ============================================================
# START
# ============================================================
do_start() {
    step "=== AIGC Media Hub — 启动开发服务 ==="

    # 检查端口是否已占用
    local f_pid b_pid
    f_pid=$(port_to_pid "$FRONTEND_PORT")
    b_pid=$(port_to_pid "$BACKEND_PORT")

    if [ -n "$f_pid" ] || [ -n "$b_pid" ]; then
        [ -n "$f_pid" ] && warn "前端端口 ${FRONTEND_PORT} 已被 PID ${f_pid} 占用"
        [ -n "$b_pid" ] && warn "后端端口 ${BACKEND_PORT} 已被 PID ${b_pid} 占用"
        step "尝试停止已有服务..."
        do_stop
        sleep 1
    fi

    # 环境检查
    step "环境检查..."
    command -v node  >/dev/null 2>&1 && ok "Node $(node --version)"  || { err "Node.js 未安装"; exit 1; }
    command -v cargo >/dev/null 2>&1 && ok "Cargo $(cargo --version)" || { err "Cargo 未安装"; exit 1; }
    command -v npm   >/dev/null 2>&1 && ok "npm $(npm --version)"     || { err "npm 未安装"; exit 1; }
    command -v curl  >/dev/null 2>&1 && ok "curl: 可用" || warn "curl 不可用"

    # 启动
    mkdir -p "$LOG_DIR"
    local ts
    ts=$(date '+%Y%m%d-%H%M%S')
    echo "$ts" > "$LOG_DIR/.last-start"

    step "启动 Tauri 开发模式 (前后端)..."
    local stdout_log="$LOG_DIR/tauri-stdout-${ts}.log"
    local stderr_log="$LOG_DIR/tauri-stderr-${ts}.log"
    cd "$PROJECT_ROOT"

    nohup npm run tauri dev >"$stdout_log" 2>"$stderr_log" &
    local launch_pid=$!
    ok "已启动 (launch PID: $launch_pid, 日志: $LOG_DIR)"

    # 等待
    step "等待服务就绪 (最长 ${MAX_WAIT}s)..."

    local front_ok=false back_ok=false
    wait_port "$FRONTEND_URL"        "前端 Vite (:${FRONTEND_PORT})"    "$MAX_WAIT" && front_ok=true
    wait_port "$BACKEND_HEALTH_URL"  "后端 Axum (:${BACKEND_PORT})"     "$MAX_WAIT" && back_ok=true

    echo ""
    step "结果:"
    [ "$front_ok" = true ] && ok "前端 $FRONTEND_URL"   || err "前端未就绪"
    [ "$back_ok" = true ]  && ok "后端 $BACKEND_HEALTH_URL" || err "后端未就绪"
    ok "Tauri 桌面 → 查看弹出的桌面窗口"
    echo ""
    echo -e "  ${A}日志: ${LOG_DIR}/${N}"
    echo -e "  ${A}状态: bash ./scripts/dev-service.sh status${N}"
}

# ============================================================
# STOP
# ============================================================
do_stop() {
    step "=== AIGC Media Hub — 停止开发服务 ==="

    kill_port "$FRONTEND_PORT" || true
    kill_port "$BACKEND_PORT" || true

    echo ""
    if [ -z "$(port_to_pid "$FRONTEND_PORT")$(port_to_pid "$BACKEND_PORT")" ]; then
        ok "所有服务已停止"
    else
        warn "部分端口仍被占用"
    fi
}

# ============================================================
# RESTART
# ============================================================
do_restart() {
    do_stop
    echo ""
    sleep 1
    do_start
}

# ============================================================
# STATUS
# ============================================================
do_status() {
    step "=== 服务状态 ==="
    echo ""

    local f_pid b_pid
    f_pid=$(port_to_pid "$FRONTEND_PORT")
    b_pid=$(port_to_pid "$BACKEND_PORT")

    _port_status "$FRONTEND_PORT" "$f_pid" "Vite 前端"
    _port_status "$BACKEND_PORT"  "$b_pid" "Axum 后端"

    echo ""
    if [ -d "$LOG_DIR" ]; then
        local last
        last=$(cat "$LOG_DIR/.last-start" 2>/dev/null || echo "?")
        echo -e "  ${A}最近启动: ${last}${N}"
    fi
    echo ""
}

_port_status() {
    local port="$1" pid="$2" label="$3"
    if [ -n "$pid" ]; then
        local name="unknown"
        case "$OS" in
            win) name=$(MSYS_NO_PATHCONV=1 tasklist /FI "PID eq $pid" /FO CSV 2>/dev/null \
                        | tail -1 | cut -d',' -f1 | tr -d '"' || echo "?") ;;
            *)   name=$(ps -p "$pid" -o comm= 2>/dev/null || echo "?") ;;
        esac
        echo -e "  ${G}●${N} ${label} :${port} — ${name} (PID: $pid)"
    else
        echo -e "  ${R}●${N} ${label} :${port} — 未运行"
    fi
}

# ============================================================
# HEALTH
# ============================================================
do_health() {
    step "=== 健康检查 ==="
    echo ""

    _check "前端 Vite"          "$FRONTEND_URL"         200
    _check "后端 Health"         "$BACKEND_HEALTH_URL"    200
    _check "存储挂载 API"       "http://127.0.0.1:${BACKEND_PORT}/api/v1/storage-mounts" 200
    _check "资产列表 API"       "http://127.0.0.1:${BACKEND_PORT}/api/v1/assets"          200
    _check "插件列表 API"       "http://127.0.0.1:${BACKEND_PORT}/api/v1/plugins"         200
    echo ""
}

_check() {
    local label="$1" url="$2" expected="${3:-200}"
    local code
    code=$(curl -s -m 5 -o /dev/null -w "%{http_code}" "$url" 2>/dev/null || echo "000")
    case "$code" in
        000)         err  "${label} → 不可达" ;;
        "$expected") ok   "${label} → HTTP ${code}" ;;
        200)         ok   "${label} → HTTP ${code}" ;;
        *)           warn "${label} → HTTP ${code} (期望 ${expected})" ;;
    esac
}

# ============================================================
# LOGS
# ============================================================
do_logs() {
    local n="${2:-30}"
    step "=== 最近 ${n} 行日志 ==="
    echo ""

    for f in "$LOG_DIR"/tauri-stdout-*.log "$LOG_DIR"/tauri-stderr-*.log; do
        if [ -f "$f" ]; then
            echo -e "${A}── $(basename "$f") ──${N}"
            tail -n "$n" "$f" 2>/dev/null || true
            echo ""
        fi
    done

    if [ ! "$(ls "$LOG_DIR"/tauri-*.log 2>/dev/null)" ]; then
        warn "暂无日志"
    fi
}

# ============================================================
# ENTRY
# ============================================================
ACTION="${1:-status}"
case "$ACTION" in
    start)   do_start ;;
    stop)    do_stop ;;
    restart) do_restart ;;
    status)  do_status ;;
    health)  do_health ;;
    logs)    do_logs "$@" ;;
    *)
        echo "用法: bash $0 {start|stop|restart|status|health|logs [N]}"
        echo ""
        echo "  start   — 后台启动开发服务"
        echo "  stop    — 停止服务 (按端口杀进程)"
        echo "  restart — 重启"
        echo "  status  — 查看端口/进程状态"
        echo "  health  — HTTP 健康检查"
        echo "  logs N  — 查看最近 N 行日志"
        exit 1
        ;;
esac
